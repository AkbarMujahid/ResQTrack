
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  Siren,
  MapPin,
  Smartphone,
  Mic,
  BrainCircuit,
  AlertTriangle,
  MoveUpRight,
  ShieldCheck,
  Camera,
  Volume2,
  Navigation,
  BatteryMedium,
  Loader2,
  AlertCircle,
  Thermometer,
  CloudRain,
  StopCircle,
  VolumeX,
  Copy,
  ArrowRight,
  Clock,
  ShieldAlert,
  Zap,
  CheckCircle2,
  Info,
} from "lucide-react";
import { useFirebase, useCollection, useMemoFirebase, useDoc, updateDocumentNonBlocking, addDocumentNonBlocking } from "@/firebase";
import { collection, query, orderBy, limit, getDocs, doc, serverTimestamp } from "firebase/firestore";
import type { EmergencyEvent, TrustedContact, UserProfile, VoiceAssistantOutput } from "@/lib/models";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import MapWidget from '@/components/map';
import { fetchLocalAlertsAction, type LocalAlertsData } from "@/app/actions/weather-actions";
import { notifyContactsAction } from "@/app/actions/sos-actions";
import { processVoiceEmergency } from "@/ai/flows/voice-assistant-flow";
import { VoiceSOSCard } from "@/components/voice-sos-card";
import { Badge } from "@/components/ui/badge";
import Image from "next/image";

export default function HomePage() {
  const { firestore, user, isUserLoading } = useFirebase();
  const { toast } = useToast();
  const router = useRouter();
  
  const [location, setLocation] = useState<{ latitude: number, longitude: number } | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const [batterySupported, setBatterySupported] = useState(true);
  const [isClient, setIsClient] = useState(false);
  
  const [showCountdown, setShowCountdown] = useState(false);
  const [countdown, setCountdown] = useState(5);
  
  const [alertsData, setAlertsData] = useState<LocalAlertsData | null>(null);
  const [isAlertsLoading, setIsAlertsLoading] = useState(false);

  const [isListeningAi, setIsListeningAi] = useState(false);
  const [aiResult, setAiResult] = useState<VoiceAssistantOutput | null>(null);
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [isTtsPlaying, setIsTtsPlaying] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState(false);
  const [cameraCountdown, setCameraCountdown] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [isSirenActive, setIsSirenActive] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const lfoRef = useRef<OscillatorNode | null>(null);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, "users", user.uid);
  }, [firestore, user]);
  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  const trustedContactsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/trustedContacts`), limit(3));
  }, [firestore, user]);
  const { data: trustedContacts } = useCollection<TrustedContact>(trustedContactsQuery);

  const handleSosClick = useCallback(() => {
    setCountdown(5);
    setShowCountdown(true);
  }, []);

  const handleCancelSos = useCallback(() => {
    setShowCountdown(false);
  }, []);

  const handleNavigateHelp = useCallback(() => {
    if (location) {
      window.open(`https://www.google.com/maps/search/hospital/@${location.latitude},${location.longitude}`, '_blank');
    } else {
      toast({ 
        title: "Location unavailable", 
        description: "Please enable GPS to find the nearest hospital.",
        variant: "destructive"
      });
    }
  }, [location, toast]);

  const handleCopyCode = () => {
    if (userProfile?.referralCode) {
      navigator.clipboard.writeText(userProfile.referralCode);
      toast({
        title: "Code copied",
        description: "Your unique safety code has been copied to your clipboard.",
      });
    }
  };

  const startVoiceAssistant = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ variant: "destructive", title: "Not Supported", description: "Voice recognition is not available in this browser." });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.onstart = () => setIsListeningAi(true);
    recognition.onend = () => setIsListeningAi(false);
    recognition.onresult = async (event: any) => {
      const transcript = event.results[0][0].transcript;
      setIsAiProcessing(true);
      try {
        const result = await processVoiceEmergency(transcript);
        setAiResult(result);
        speakAiResponse(result);
      } catch (err) {
        console.error("AI Assistant Error:", err);
        toast({ variant: "destructive", title: "Assistant Error", description: "Could not process your emergency request." });
      } finally {
        setIsAiProcessing(false);
      }
    };
    recognition.start();
  };

  const speakAiResponse = (result: VoiceAssistantOutput) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    
    const text = `${result.reassurance}. For ${result.title}, follow these steps. ${result.steps.join(". ")}. Stay safe.`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.onstart = () => setIsTtsPlaying(true);
    utterance.onend = () => setIsTtsPlaying(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopTts = () => {
    window.speechSynthesis.cancel();
    setIsTtsPlaying(false);
  };

  const updatePulse = useCallback(() => {
      if (!userProfileRef || !location || batteryLevel === null) return;
      updateDocumentNonBlocking(userProfileRef, {
          lastStatus: {
              batteryLevel,
              latitude: location.latitude,
              longitude: location.longitude,
              updatedAt: serverTimestamp(),
          }
      });
  }, [userProfileRef, location, batteryLevel]);

  useEffect(() => {
      const interval = setInterval(updatePulse, 30000);
      return () => clearInterval(interval);
  }, [updatePulse]);

  const getAlerts = useCallback(async (lat: number, lng: number) => {
    setIsAlertsLoading(true);
    const data = await fetchLocalAlertsAction(lat, lng);
    setAlertsData(data);
    setIsAlertsLoading(false);
  }, []);

  const startSiren = () => {
    try {
      const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      audioContextRef.current = ctx;

      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const masterGain = ctx.createGain();

      osc.type = 'square';
      lfo.frequency.value = 1.5; 
      lfoGain.gain.value = 500; 
      masterGain.gain.value = 0.5;

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(masterGain);
      masterGain.connect(ctx.destination);

      osc.start();
      lfo.start();

      oscillatorRef.current = osc;
      lfoRef.current = lfo;
      setIsSirenActive(true);
      toast({ title: "Siren activated", description: "High-decibel distress signal enabled." });
    } catch (e) {
      console.error("Audio error:", e);
    }
  };

  const stopSiren = () => {
    if (oscillatorRef.current) {
      try { oscillatorRef.current.stop(); } catch (e) {}
      oscillatorRef.current = null;
    }
    if (lfoRef.current) {
      try { lfoRef.current.stop(); } catch (e) {}
      lfoRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setIsSirenActive(false);
  };

  const toggleSiren = () => {
    if (isSirenActive) stopSiren(); else startSiren();
  };

  useEffect(() => {
    setIsClient(true);

    const handleStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", handleStatus);
    window.addEventListener("offline", handleStatus);
    handleStatus();

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          setLocation(coords);
          getAlerts(coords.latitude, coords.longitude);
        },
        () => console.warn("Location permission denied.")
      );
    }

    if ('getBattery' in navigator) {
        (navigator as any).getBattery().then((battery: any) => {
            setBatteryLevel(Math.round(battery.level * 100));
            battery.addEventListener('levelchange', () => setBatteryLevel(Math.round(battery.level * 100)));
        });
    } else {
        setBatterySupported(false);
    }

    return () => {
      window.removeEventListener("online", handleStatus);
      window.removeEventListener("offline", handleStatus);
      stopSiren();
    };
  }, [getAlerts]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (showCountdown && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    } else if (showCountdown && countdown === 0) {
      router.push('/emergency');
      setShowCountdown(false);
    }
    return () => clearTimeout(timer);
  }, [showCountdown, countdown, router]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (showCamera && hasCameraPermission && cameraCountdown !== null && cameraCountdown > 0) {
      timer = setTimeout(() => setCameraCountdown(cameraCountdown - 1), 1000);
    } else if (showCamera && hasCameraPermission && cameraCountdown === 0) {
      takePhoto();
    }
    return () => clearTimeout(timer);
  }, [showCamera, hasCameraPermission, cameraCountdown]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mediaRecorder.onstop = async () => {
        setIsRecording(false);
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64Audio = reader.result as string;
          if (user && firestore && location) {
            const contactsSnap = await getDocs(collection(firestore, `users/${user.uid}/trustedContacts`));
            const contacts = contactsSnap.docs.map(doc => doc.data() as TrustedContact);
            if (contacts.length > 0) {
                 await notifyContactsAction(contacts.map(c => ({ phone: c.phone, name: c.name })), `${userProfile?.name || user.email} (Audio Alert)`, location);
            }

            const emergencyCollection = collection(firestore, `users/${user.uid}/emergencyEvents`);
            addDocumentNonBlocking(emergencyCollection, {
                timestamp: new Date().toISOString(),
                latitude: location.latitude,
                longitude: location.longitude,
                status: 'active',
                message: 'Audio Alert recorded by user',
                mediaUrl: base64Audio,
            });
            toast({ title: "Audio log shared", description: "Guardians can now hear your status." });
          }
        };
        reader.readAsDataURL(audioBlob);
      };
      mediaRecorder.start();
      setIsRecording(true);
      toast({ title: "Recording started" });
    } catch (err) {
      toast({ variant: "destructive", title: "Microphone access denied" });
    }
  };

  const stopRecording = () => { if (mediaRecorderRef.current && isRecording) mediaRecorderRef.current.stop(); };

  const handleCameraToggle = async (open: boolean) => {
    setShowCamera(open);
    if (open) {
      setCameraCountdown(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setHasCameraPermission(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraCountdown(3);
        }
      } catch (err) {
        setHasCameraPermission(false);
        toast({ variant: "destructive", title: "Camera access denied" });
      }
    } else {
      setCameraCountdown(null);
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    }
  };

  const takePhoto = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.7); // Compressed for Firestore
      toast({ title: "Photo snapshot captured", description: "Shared with guardians." });
      handleCameraToggle(false);
      
      if (user && firestore && location) {
          const contactsSnap = await getDocs(collection(firestore, `users/${user.uid}/trustedContacts`));
          const contacts = contactsSnap.docs.map(doc => doc.data() as TrustedContact);
          if (contacts.length > 0) {
                await notifyContactsAction(contacts.map(c => ({ phone: c.phone, name: c.name })), `${userProfile?.name || user.email} (Photo Alert)`, location);
          }

          const emergencyCollection = collection(firestore, `users/${user.uid}/emergencyEvents`);
          addDocumentNonBlocking(emergencyCollection, {
              timestamp: new Date().toISOString(),
              latitude: location.latitude,
              longitude: location.longitude,
              status: 'active',
              message: 'Photo Alert captured by user',
              mediaUrl: dataUrl,
          });
      }
    }
  };

  const recentEventsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/emergencyEvents`), orderBy("timestamp", "desc"), limit(1));
  }, [firestore, user]);
  const { data: recentEvents } = useCollection<EmergencyEvent>(recentEventsQuery);
  const isEmergencyActive = recentEvents?.[0]?.status === 'active';

  if (isUserLoading || !user || !isClient) {
    return (
        <div className="flex items-center justify-center h-screen bg-background">
            <Loader2 className="w-12 h-12 animate-spin text-primary" />
        </div>
    );
  }

  return (
    <AppLayout>
      <Dialog open={showCountdown} onOpenChange={setShowCountdown}>
        <DialogContent className="sm:max-w-md text-center">
          <DialogHeader>
            <DialogTitle className="text-3xl font-bold text-center">Emergency sequence initiated</DialogTitle>
            <DialogDescription className="text-center">Your SOS will be sent in...</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-center my-8">
            <div className="text-8xl font-bold text-destructive animate-pulse">{countdown}</div>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button type="button" variant="destructive" size="lg" className="w-full" onClick={handleCancelSos}>Cancel SOS</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCamera} onOpenChange={handleCameraToggle}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Auto-capture photo</DialogTitle>
            <DialogDescription>Snapshot will be captured automatically.</DialogDescription>
          </DialogHeader>
          <div className="relative aspect-video bg-muted rounded-lg overflow-hidden border">
             <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
             {hasCameraPermission && cameraCountdown !== null && (
                 <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                     <div className="text-6xl font-bold text-white animate-ping">{cameraCountdown}</div>
                 </div>
             )}
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={takePhoto} disabled={!hasCameraPermission}>Capture manually</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isListeningAi} onOpenChange={setIsListeningAi}>
        <DialogContent className="sm:max-w-md bg-primary text-primary-foreground border-none">
          <DialogHeader className="sr-only">
            <DialogTitle>Listening for Emergency</DialogTitle>
            <DialogDescription>Speak your emergency situation clearly into the microphone.</DialogDescription>
          </DialogHeader>
          <div className="py-12 flex flex-col items-center gap-6">
            <div className="relative">
              <div className="h-24 w-24 rounded-full bg-white/20 animate-ping absolute inset-0" />
              <div className="relative h-24 w-24 rounded-full bg-white flex items-center justify-center shadow-xl">
                <Mic className="h-10 w-10 text-primary" />
              </div>
            </div>
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-black uppercase tracking-tighter">Listening...</h2>
              <p className="text-primary-foreground/80 font-medium">Describe your emergency out loud.</p>
            </div>
            <div className="flex gap-1 h-8 items-end">
               {[...Array(8)].map((_, i) => (
                 <div key={i} className="w-1 bg-white/40 rounded-full animate-pulse" style={{ height: `${Math.random() * 100}%`, animationDelay: `${i * 0.1}s` }} />
               ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAiProcessing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>Processing Information</DialogTitle>
            <DialogDescription>Our AI is currently analyzing your spoken emergency data.</DialogDescription>
          </DialogHeader>
          <div className="py-12 flex flex-col items-center gap-4">
             <Loader2 className="h-12 w-12 text-primary animate-spin" />
             <p className="font-bold text-muted-foreground uppercase tracking-widest text-xs">AI is analyzing your situation...</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!aiResult} onOpenChange={(open) => { if(!open) { setAiResult(null); stopTts(); } }}>
        <DialogContent className="sm:max-w-2xl max-h-[95vh] overflow-y-auto border-4 border-primary p-0 overflow-hidden">
          {aiResult && (
            <div className="flex flex-col h-full">
              {aiResult.imageUrl && (
                 <div className="relative w-full aspect-video">
                    <Image 
                      src={aiResult.imageUrl} 
                      alt={aiResult.title} 
                      fill 
                      className="object-cover"
                      unoptimized 
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4">
                       <Badge className="mb-1 uppercase tracking-widest text-[10px]">{aiResult.emergencyType}</Badge>
                       <DialogTitle className="text-2xl font-black text-white font-headline tracking-tighter uppercase">{aiResult.title}</DialogTitle>
                    </div>
                 </div>
              )}
              
              <div className="p-6 space-y-6">
                {!aiResult.imageUrl && (
                   <DialogHeader className="text-center sm:text-left flex-row items-center gap-4 space-y-0">
                      <div className={`p-3 rounded-2xl ${aiResult.severity === 'Critical' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                         <ShieldAlert className="h-8 w-8" />
                      </div>
                      <div>
                         <Badge className="mb-1 uppercase tracking-widest text-[10px]">{aiResult.emergencyType}</Badge>
                         <DialogTitle className="text-3xl font-black font-headline tracking-tighter uppercase">{aiResult.title}</DialogTitle>
                      </div>
                   </DialogHeader>
                )}

                <div className="p-4 bg-muted/50 rounded-2xl border-l-8 border-primary relative">
                   <p className="text-xl font-bold leading-tight italic">"{aiResult.reassurance}"</p>
                   <div className="absolute -top-3 -right-3">
                      <Button variant={isTtsPlaying ? "destructive" : "secondary"} size="icon" className="rounded-full shadow-lg" onClick={isTtsPlaying ? stopTts : () => speakAiResponse(aiResult)}>
                         {isTtsPlaying ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                      </Button>
                   </div>
                </div>

                <div className="space-y-4">
                   <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <Navigation className="h-4 w-4 text-primary" /> Immediate protocol
                   </h3>
                   <div className="grid gap-3">
                      {aiResult.steps.map((step, i) => (
                        <div key={i} className="flex gap-4 p-4 rounded-xl bg-card border shadow-sm group hover:border-primary transition-colors">
                           <span className="flex-shrink-0 flex items-center justify-center h-8 w-8 rounded-full bg-primary/10 border border-primary/20 font-black text-sm text-primary">{i+1}</span>
                           <p className="font-semibold text-lg leading-tight">{step}</p>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="pt-6 border-t flex flex-col sm:flex-row gap-4">
                   <Button variant="destructive" className="flex-1 font-black h-12 text-lg shadow-lg uppercase" onClick={() => { setAiResult(null); stopTts(); handleSosClick(); }}>
                      <Siren className="mr-2 h-6 w-6" /> Trigger SOS
                   </Button>
                   <Button variant="outline" className="flex-1 font-bold h-12" onClick={() => { setAiResult(null); stopTts(); }}>
                      <CheckCircle2 className="mr-2 h-5 w-5 text-green-500" /> I am Safe
                   </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold font-headline tracking-tight">Safety dashboard</h1>
            <p className="text-muted-foreground">Welcome back, {userProfile?.name || user.displayName || user.email}</p>
          </div>
          <div className="flex items-center gap-2 bg-card border rounded-full px-4 py-2 shadow-sm">
             <div className={`w-2 h-2 rounded-full ${isEmergencyActive ? 'bg-destructive animate-pulse' : 'bg-green-500'}`}></div>
             <span className="text-sm font-semibold">{isEmergencyActive ? "Emergency Active" : "Status: Protected"}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <Card className="relative overflow-hidden border-none bg-gradient-to-br from-destructive to-destructive/80 text-destructive-foreground shadow-2xl">
               <CardContent className="relative z-10 p-8 flex flex-col md:flex-row items-center justify-between gap-8">
                  <div className="space-y-2 text-center md:text-left">
                    <h2 className="text-4xl font-black tracking-tighter uppercase">Emergency SOS</h2>
                    <p className="text-destructive-foreground/80 max-w-xs font-medium uppercase text-xs tracking-widest">Immediate response sequence with one touch or hardware key.</p>
                  </div>
                  <button onClick={handleSosClick} className="group relative w-40 h-40 md:w-48 md:h-48 rounded-full bg-background/20 backdrop-blur-md border-4 border-white/30 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-2xl">
                    <Siren className="w-16 h-16 md:w-20 md:h-20 animate-pulse text-white" />
                  </button>
               </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2 font-headline uppercase tracking-tighter"><MapPin className="text-primary h-5 w-5"/> Live Google Map</CardTitle>
                    <CardDescription>Interactive real-time location monitoring.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="relative aspect-video rounded-xl overflow-hidden border bg-muted">
                   {location ? <MapWidget userPosition={[location.latitude, location.longitude]} /> : (
                       <div className="flex flex-col items-center justify-center h-full gap-4">
                           <Loader2 className="h-10 w-10 text-primary animate-spin" />
                           <p className="text-sm text-muted-foreground font-semibold uppercase tracking-widest">Identifying precise GPS coordinates...</p>
                       </div>
                   )}
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                    <Button variant="ghost" className="text-xs h-10 font-bold uppercase tracking-wider" size="sm" onClick={handleNavigateHelp}>
                      <Navigation className="mr-2 h-4 w-4 text-primary" /> Navigate help
                    </Button>
                    <Button variant="ghost" className="text-xs h-10 font-bold uppercase tracking-wider" size="sm" asChild>
                      <Link href="/map"><MoveUpRight className="mr-2 h-4 w-4 text-primary" /> Full screen map</Link>
                    </Button>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Button variant="secondary" className={`h-24 flex-col gap-2 shadow-sm transition-colors ${isRecording ? 'bg-destructive/10 animate-pulse border-destructive' : 'hover:bg-primary/10'}`} onClick={isRecording ? stopRecording : startRecording}>
                    {isRecording ? <StopCircle className="h-6 w-6 text-destructive" /> : <Mic className="h-6 w-6 text-primary" />}
                    <span className="text-[10px] font-bold uppercase tracking-wider">{isRecording ? 'Stop Recording' : 'Record Audio'}</span>
                </Button>
                <Button variant="secondary" className="h-24 flex-col gap-2 shadow-sm hover:bg-primary/10 transition-colors" onClick={() => handleCameraToggle(true)}>
                    <Camera className="h-6 w-6 text-primary" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">Click Photo</span>
                </Button>
                <Button variant="secondary" className={`h-24 flex-col gap-2 shadow-sm transition-colors ${isSirenActive ? 'bg-destructive/10 animate-pulse border-destructive' : 'hover:bg-primary/10'}`} onClick={toggleSiren}>
                    {isSirenActive ? <VolumeX className="h-6 w-6 text-destructive" /> : <Volume2 className="h-6 w-6 text-primary" />}
                    <span className="text-[10px] font-bold uppercase tracking-wider">{isSirenActive ? 'Stop Siren' : 'Loud Siren'}</span>
                </Button>
                <Button variant="secondary" className="h-24 flex-col gap-2 shadow-sm bg-primary/10 hover:bg-primary/20 border-2 border-primary/20 transition-all group" onClick={startVoiceAssistant}>
                    <BrainCircuit className="h-6 w-6 text-primary group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Safety AI</span>
                </Button>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <VoiceSOSCard />

            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2 font-headline uppercase tracking-tight"><ShieldCheck className="text-primary h-5 w-5" /> Security Connections</CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-wider">Manage your guardians and contacts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3 bg-card border rounded-lg shadow-sm">
                  <Label className="text-[10px] font-black uppercase text-muted-foreground mb-1 block">Your safety code</Label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 font-mono font-bold text-lg tracking-widest bg-muted px-3 py-1.5 rounded border text-center">{userProfile?.referralCode || "------"}</div>
                    <Button variant="outline" size="icon" className="shrink-0" onClick={handleCopyCode}><Copy className="h-4 w-4" /></Button>
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-2 leading-tight uppercase font-medium">Share this code with your guardians so they can monitor your live status.</p>
                </div>
                <div className="space-y-2">
                  <h3 className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Emergency Alerts</h3>
                  <Link href="/contacts">
                    <div className="flex items-center justify-between p-3 bg-card border rounded-lg shadow-sm hover:border-primary/50 transition-colors group">
                      <div className="flex items-center gap-3">
                        <div className="bg-primary/10 p-2 rounded-full group-hover:bg-primary/20 transition-colors"><ShieldCheck className="h-4 w-4 text-primary" /></div>
                        <div><p className="text-xs font-bold uppercase">Manage contacts</p><p className="text-[10px] text-muted-foreground font-medium">{trustedContacts?.length || 0} active recipients</p></div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card className="border-primary/20 bg-gradient-to-br from-background to-primary/5">
              <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
                <div className="space-y-1">
                  <CardTitle className="text-base flex items-center gap-2 font-headline uppercase tracking-tight"><AlertTriangle className="text-primary h-5 w-5" /> Local Status</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest">Real-time GPS Monitoring</CardDescription>
                </div>
                {alertsData?.weather && (
                  <div className="text-right">
                    <p className="text-2xl font-black text-primary leading-none">{alertsData.weather.temp}°</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">{alertsData.weather.condition}</p>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {alertsData?.weather && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-card border rounded-lg p-3 flex flex-col items-center justify-center gap-1 shadow-sm">
                      <Thermometer className="h-4 w-4 text-primary" /><span className="text-[10px] font-bold text-muted-foreground uppercase">Feels like</span><span className="text-sm font-black">{alertsData.weather.temp}°C</span>
                    </div>
                    <div className={`bg-card border rounded-lg p-3 flex flex-col items-center justify-center gap-1 shadow-sm ${alertsData.weather.isRainy ? 'border-primary/50 bg-primary/5' : ''}`}>
                      <CloudRain className={`h-4 w-4 ${alertsData.weather.isRainy ? 'text-primary' : 'text-muted-foreground'}`} /><span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">Rain chance</span><span className="text-sm font-black">{alertsData.weather.precipitationProbability}%</span>
                    </div>
                  </div>
                )}
                <div className="space-y-3 pt-2 border-t">
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Emergency feed</h3>
                  {isAlertsLoading ? <Loader2 className="h-4 w-4 animate-spin text-primary mx-auto my-4" /> : alertsData?.disasters.map((disaster, i) => (
                    <div key={i} className={`p-3 rounded-lg border shadow-sm ${disaster.severity === 'critical' ? 'bg-destructive/10 border-destructive/30' : disaster.severity === 'warning' ? 'bg-orange-500/10 border-orange-500/30' : 'bg-muted/50 border-border'}`}>
                         <p className={`text-xs font-black uppercase mb-1 ${disaster.severity === 'critical' ? 'text-destructive' : disaster.severity === 'warning' ? 'text-orange-600' : 'text-primary'}`}>{disaster.type}</p>
                         <p className="text-[11px] font-medium text-foreground">{disaster.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-bold uppercase tracking-widest flex items-center gap-2"><Smartphone className="h-4 w-4 text-primary" /> System Health</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold uppercase tracking-tighter">
                        <span className="flex items-center gap-1.5"><BatteryMedium className="h-3.5 w-3.5 text-primary" /> Battery</span>
                        <span className={batteryLevel && batteryLevel < 20 ? "text-destructive" : ""}>
                            {batteryLevel !== null ? `${batteryLevel}%` : batterySupported ? '---' : 'Native Required'}
                        </span>
                    </div>
                    <Progress value={batteryLevel || 0} className="h-1.5" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
