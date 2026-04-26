
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Mic, MicOff, AlertCircle, Sparkles, Loader2, Waveform } from 'lucide-react';
import { useFirebase, useDoc, updateDocumentNonBlocking, addDocumentNonBlocking, useMemoFirebase } from '@/firebase';
import { doc, collection, getDocs } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import type { UserProfile, TrustedContact } from '@/lib/models';
import { notifyContactsAction } from '@/app/actions/sos-actions';

export function VoiceSOSCard() {
  const { firestore, user } = useFirebase();
  const { toast } = useToast();
  const router = useRouter();
  
  const [isListening, setIsListening] = useState(false);
  const [lastPhrase, setLastPhrase] = useState<string>('');
  const [isTriggered, setIsTriggered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const lastTriggerTimeRef = useRef<number>(0);
  const restartTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc<UserProfile>(userDocRef);
  const isActive = profile?.safetySettings?.voiceActivation ?? false;

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setError('Voice recognition not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onend = () => {
      setIsListening(false);
      // Automatically restart if it was supposed to be active and wasn't manually stopped or triggered
      if (isActive && !isTriggered) {
        if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = setTimeout(() => {
           try {
            recognition.start();
          } catch (e) {
            // Benign error if it's already running
          }
        }, 300);
      }
    };

    recognition.onerror = (event: any) => {
      // "aborted" and "no-speech" are common and shouldn't crash the app or alert the user
      if (event.error === 'aborted' || event.error === 'no-speech') {
        return;
      }

      console.warn('Speech recognition status:', event.error);
      
      if (event.error === 'not-allowed') {
        setError('Microphone access denied.');
        updateVoiceSetting(false);
      } else {
        // Only set the error state for critical failures
        if (event.error !== 'audio-capture') {
            setError(`Status: ${event.error}`);
        }
      }
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[event.results.length - 1][0].transcript.toLowerCase();
      setLastPhrase(transcript);
      
      const keywords = ['help me', 'sos', 'emergency', 'help help'];
      const found = keywords.some(keyword => transcript.includes(keyword));

      if (found) {
        handleTriggerSOS(transcript);
      }
    };

    recognitionRef.current = recognition;

    if (isActive && !isTriggered) {
      try {
        recognition.start();
      } catch (e) {
        // Silently handle if already started
      }
    }

    return () => {
      if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        recognitionRef.current.onend = null; // Prevent restart loops on unmount
        recognitionRef.current.stop();
      }
    };
  }, [isActive, isTriggered]);

  const updateVoiceSetting = (enabled: boolean) => {
    if (!userDocRef || !profile) return;
    updateDocumentNonBlocking(userDocRef, {
      safetySettings: {
        ...(profile.safetySettings || {}),
        voiceActivation: enabled
      }
    });
  };

  const handleTriggerSOS = async (phrase: string) => {
    const now = Date.now();
    // 10s Debounce
    if (now - lastTriggerTimeRef.current < 10000) return;
    lastTriggerTimeRef.current = now;

    setIsTriggered(true);
    
    // UI Feedback: Toast and Sound (optional)
    toast({
      variant: 'destructive',
      title: '🚨 VOICE SOS TRIGGERED',
      description: `Keyword detected: "${phrase}"`,
    });

    // 1. Get Location
    let lat = 0, lng = 0;
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) => {
        navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true });
      });
      lat = pos.coords.latitude;
      lng = pos.coords.longitude;
    } catch (e) {
      console.error('Location error:', e);
    }

    // 2. Alert Contacts via Twilio (Logic mirrored from emergency page)
    if (user && firestore) {
      try {
        const contactsRef = collection(firestore, `users/${user.uid}/trustedContacts`);
        const contactsSnap = await getDocs(contactsRef);
        const contacts = contactsSnap.docs.map(doc => doc.data() as TrustedContact);

        if (contacts.length > 0) {
          await notifyContactsAction(
            contacts.map(c => ({ phone: c.phone, name: c.name })),
            `${profile?.name || user.email} (Voice Alert)`,
            { latitude: lat, longitude: lng }
          );
        }

        // 3. Save to Firestore
        const emergencyCollection = collection(firestore, `users/${user.uid}/emergencyEvents`);
        addDocumentNonBlocking(emergencyCollection, {
          timestamp: new Date().toISOString(),
          latitude: lat,
          longitude: lng,
          status: 'active',
          triggerType: 'voice',
          detectedPhrase: phrase,
          message: `Voice Activation detected keywords in: "${phrase}"`,
        });

      } catch (err) {
        console.error('SOS handling error:', err);
      }
    }

    // 4. Navigate to emergency page for full sequence
    router.push('/emergency');
  };

  return (
    <Card className={`relative overflow-hidden transition-all duration-500 border-2 ${
      isActive ? 'border-primary/40 shadow-[0_0_20px_rgba(249,115,22,0.1)]' : 'border-border'
    } ${isTriggered ? 'animate-pulse bg-destructive/10' : ''}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2 font-headline uppercase tracking-tight">
            <Mic className={`h-5 w-5 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
            Voice Trigger
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-widest ${isActive ? 'text-green-500' : 'text-muted-foreground'}`}>
              {isActive ? 'Listening' : 'Disabled'}
            </span>
            <Switch 
              checked={isActive} 
              onCheckedChange={updateVoiceSetting}
              disabled={!!error || isTriggered}
            />
          </div>
        </div>
        <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-70">
          Hands-free emergency activation
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {error ? (
          <div className="flex items-center gap-2 p-2 rounded bg-destructive/10 text-destructive text-[10px] font-bold uppercase">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        ) : (
          <div className="space-y-3">
            <div className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${isActive ? 'bg-primary/5 border-primary/20' : 'bg-muted/30 border-dashed'}`}>
               <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase text-muted-foreground">Keyword Detection</p>
                  <p className="text-xs font-semibold">{lastPhrase || 'Waiting for speech...'}</p>
               </div>
               {isActive && (
                 <div className="flex gap-0.5 items-center h-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div 
                        key={i} 
                        className="w-0.5 bg-primary rounded-full animate-bounce" 
                        style={{ height: `${Math.random() * 100}%`, animationDelay: `${i * 0.1}s` }} 
                      />
                    ))}
                 </div>
               )}
            </div>
            
            <div className="p-2 border rounded-lg bg-card/50">
               <p className="text-[9px] text-muted-foreground uppercase leading-tight font-medium">
                Instructions: Say <span className="text-primary font-bold">"HELP ME"</span>, <span className="text-primary font-bold">"SOS"</span>, or <span className="text-primary font-bold">"EMERGENCY"</span> to trigger the SOS sequence instantly.
               </p>
            </div>
          </div>
        )}
      </CardContent>
      
      {isTriggered && (
        <div className="absolute inset-0 bg-destructive/20 backdrop-blur-sm flex flex-col items-center justify-center gap-2 animate-in fade-in duration-300">
           <Loader2 className="h-8 w-8 text-destructive animate-spin" />
           <p className="font-black text-destructive uppercase tracking-tighter text-sm">SOS Sequence Initiated</p>
        </div>
      )}
    </Card>
  );
}
