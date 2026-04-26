'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert, MapPin, Phone, X, Siren } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { siren } from '@/lib/audio';
import type { EmergencyEvent, UserProfile } from '@/lib/models';
import { useRouter } from 'next/navigation';

interface GuardianSOSModalProps {
  alert: EmergencyEvent;
  userProfile: UserProfile;
  onDismiss: () => void;
}

export function GuardianSOSModal({ alert, userProfile, onDismiss }: GuardianSOSModalProps) {
  const router = useRouter();
  const [isVibrating, setIsVibrating] = useState(false);

  useEffect(() => {
    // Start Alarm and Vibration
    siren.start();
    
    if ('vibrate' in navigator) {
      const interval = setInterval(() => {
        navigator.vibrate([500, 200, 500]);
        setIsVibrating(v => !v);
      }, 1000);
      return () => {
        clearInterval(interval);
        siren.stop();
      };
    }

    // Auto-dismiss safety: stop alarm after 60 seconds if no interaction
    const safetyTimer = setTimeout(() => {
        siren.stop();
    }, 60000);

    return () => {
      clearTimeout(safetyTimer);
      siren.stop();
    };
  }, []);

  const handleViewLocation = () => {
    siren.stop();
    router.push(`/map?lat=${alert.latitude}&lng=${alert.longitude}`);
    onDismiss();
  };

  const handleCall = () => {
    if (userProfile.phoneNumber) {
      window.location.href = `tel:${userProfile.phoneNumber}`;
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-destructive animate-in fade-in duration-500">
      {/* Background Pulse Animation */}
      <div className="absolute inset-0 bg-black/20 animate-pulse" />
      
      <div className="relative w-full max-w-md bg-background rounded-3xl overflow-hidden shadow-2xl border-4 border-white animate-in zoom-in-95 duration-300">
        <div className="p-8 space-y-6 text-center">
          <div className="relative mx-auto w-24 h-24">
             <div className="absolute inset-0 bg-destructive rounded-full animate-ping opacity-25" />
             <div className="relative flex items-center justify-center w-24 h-24 bg-destructive rounded-full shadow-lg border-4 border-background">
                <ShieldAlert className="w-12 h-12 text-white" />
             </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl font-black font-headline tracking-tighter uppercase text-destructive">🚨 Emergency Alert</h2>
            <p className="text-xl font-bold">
              <span className="text-primary">{userProfile.name}</span> needs help immediately!
            </p>
          </div>

          <div className="grid gap-3">
             <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-2xl border text-left">
                <MapPin className="w-5 h-5 text-primary shrink-0" />
                <div>
                   <p className="text-[10px] font-black uppercase text-muted-foreground">Last Known Location</p>
                   <p className="text-xs font-mono font-bold truncate">
                      {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
                   </p>
                </div>
             </div>
             
             {alert.message && (
                <div className="p-4 bg-destructive/5 rounded-2xl border border-destructive/20 text-left italic text-sm">
                    "{alert.message}"
                </div>
             )}
          </div>

          <div className="grid gap-3 pt-2">
            <Button size="lg" className="h-14 text-lg font-black uppercase shadow-xl" onClick={handleViewLocation}>
              <MapPin className="mr-2 h-6 w-6" /> View on Map
            </Button>
            
            <div className="grid grid-cols-2 gap-3">
               <Button size="lg" variant="outline" className="h-14 font-bold border-2" onClick={handleCall} disabled={!userProfile.phoneNumber}>
                 <Phone className="mr-2 h-5 w-5" /> Call User
               </Button>
               <Button size="lg" variant="secondary" className="h-14 font-bold" onClick={onDismiss}>
                 <X className="mr-2 h-5 w-5" /> Dismiss
               </Button>
            </div>
          </div>
        </div>
        
        <div className="bg-destructive text-white p-3 text-center text-[10px] font-black uppercase tracking-[0.2em] animate-pulse">
           Siren Active - Responding...
        </div>
      </div>
    </div>
  );
}
