
"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useFirebase, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { UserProfile } from "@/lib/models";
import { useToast } from "@/hooks/use-toast";

export function SafetyMonitor() {
  const { firestore, user } = useFirebase();
  const router = useRouter();
  const { toast } = useToast();
  
  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, "users", user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc<UserProfile>(userDocRef);
  const settings = profile?.safetySettings;

  const lastShakeTime = useRef(0);
  const lastMotionTime = useRef(Date.now());
  const isSosTriggered = useRef(false);
  const wakeLockRef = useRef<any>(null);

  const shortcutCount = useRef(0);
  const lastShortcutTime = useRef(0);

  // Monitor Wake Lock for "Lock Screen Activation"
  useEffect(() => {
    const requestWakeLock = async () => {
      if ('wakeLock' in navigator && settings?.lockScreenActivation) {
        try {
          if (wakeLockRef.current) return;
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
          
          const handleVisibilityChange = async () => {
            if (wakeLockRef.current !== null && document.visibilityState === 'visible') {
              try {
                wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
              } catch (e) {}
            }
          };
          document.addEventListener('visibilitychange', handleVisibilityChange);
          
          wakeLockRef.current.addEventListener('release', () => {
            wakeLockRef.current = null;
          });
        } catch (err: any) {
          // Gracefully handle permission errors or non-secure contexts
          console.warn(`WakeLock blocked: ${err.message}`);
        }
      }
    };

    if (settings) {
      requestWakeLock();
    }

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().then(() => {
          wakeLockRef.current = null;
        });
      }
    };
  }, [settings]);

  // Monitor Sensors, Hardware Keys, and Battery
  useEffect(() => {
    if (!settings || isSosTriggered.current) return;

    const SHAKE_THRESHOLD = 25;
    const FALL_THRESHOLD = 18; 
    const CRASH_THRESHOLD = 40; 

    const triggerSos = (reason: string) => {
      if (isSosTriggered.current) return;
      isSosTriggered.current = true;
      
      toast({
        variant: "destructive",
        title: "Automated SOS Triggered",
        description: `Reason: ${reason}`,
      });
      
      router.push("/emergency");
    };

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;

      const totalAcc = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const now = Date.now();

      lastMotionTime.current = now;

      if (settings.shakeToSos && totalAcc > SHAKE_THRESHOLD) {
        if (now - lastShakeTime.current > 2000) {
          lastShakeTime.current = now;
          triggerSos("Device Shake Detected");
        }
      }

      if (settings.crashDetection && totalAcc > CRASH_THRESHOLD) {
        triggerSos("Severe Impact Detected (Possible Crash)");
      }

      if (settings.fallDetection && totalAcc > FALL_THRESHOLD) {
        setTimeout(() => {
          if (Date.now() - lastMotionTime.current > 3000) {
            triggerSos("Impact followed by inactivity (Possible Fall)");
          }
        }, 3000);
      }
    };

    const handleShortcutTrigger = () => {
      const now = Date.now();
      if (now - lastShortcutTime.current < 1500) {
        shortcutCount.current += 1;
      } else {
        shortcutCount.current = 1;
      }
      lastShortcutTime.current = now;

      if (shortcutCount.current >= 3) {
        triggerSos("Hardware Shortcut Detected (Volume Down x3)");
        shortcutCount.current = 0;
      }
    };

    const handleKeyInteraction = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase();
      // Listen for standard volume down or 's' panic key
      if (key === 's' || key === 'volumedown' || key === 'audiovolumedown') {
        handleShortcutTrigger();
      }
    };

    // Listen for custom native events from APK bridges
    const handleNativeVolumeEvent = () => {
      handleShortcutTrigger();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", handleKeyInteraction as any);
      window.addEventListener("volume-button-down", handleNativeVolumeEvent as any);

      if (window.DeviceMotionEvent) {
        if ((DeviceMotionEvent as any).requestPermission) {
          (DeviceMotionEvent as any).requestPermission().catch(() => {});
        }
        window.addEventListener("devicemotion", handleMotion);
      }

      // Reactive Battery Monitoring
      let batteryObj: any = null;
      if (settings.lowBatterySos && 'getBattery' in navigator) {
        (navigator as any).getBattery().then((battery: any) => {
          batteryObj = battery;
          const checkBattery = () => {
            const level = battery.level * 100;
            if (level <= 5 && !isSosTriggered.current) {
              triggerSos("Critical Battery (Battery is at 5% or less)");
            }
          };
          
          checkBattery();
          battery.addEventListener('levelchange', checkBattery);
        });
      }

      return () => {
        window.removeEventListener("keydown", handleKeyInteraction as any);
        window.removeEventListener("volume-button-down", handleNativeVolumeEvent as any);
        window.removeEventListener("devicemotion", handleMotion);
        if (batteryObj) {
           batteryObj.removeEventListener('levelchange', () => {});
        }
      };
    }
  }, [settings, router, toast]);

  return null;
}
