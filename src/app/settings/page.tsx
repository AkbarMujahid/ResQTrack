
"use client";

import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { 
  Shield, Lock, HeartPulse, Car, Smartphone, User, 
  Zap, MonitorSmartphone, BatteryWarning
} from "lucide-react";
import Link from "next/link";
import { useFirebase, useDoc, updateDocumentNonBlocking, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { UserProfile } from "@/lib/models";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";

export default function SettingsPage() {
  const { firestore, user } = useFirebase();
  const { toast } = useToast();

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, "users", user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc<UserProfile>(userDocRef);

  const updateSetting = (key: string, value: boolean) => {
    if (!userDocRef || !profile) return;
    
    const currentSettings = profile.safetySettings || {
      fallDetection: false,
      crashDetection: false,
      shakeToSos: false,
      lowBatterySos: false,
      lockScreenActivation: false,
    };

    updateDocumentNonBlocking(userDocRef, {
      safetySettings: {
        ...currentSettings,
        [key]: value
      }
    });

    toast({
      title: "Setting updated",
      description: `${key.replace(/([A-Z])/g, ' $1').toLowerCase()} is now ${value ? 'enabled' : 'disabled'}.`
    });
  };

  const settings = profile?.safetySettings || {
    fallDetection: false,
    crashDetection: false,
    shakeToSos: false,
    lowBatterySos: false,
    lockScreenActivation: false,
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-5xl mx-auto">
        <div>
            <h1 className="text-3xl font-bold font-headline tracking-tight uppercase">Safety Settings</h1>
            <p className="text-muted-foreground">Manage your hardware shortcuts and automated safety protocols.</p>
        </div>
        
        <Alert className="bg-primary/10 border-primary/20">
          <Zap className="h-4 w-4 text-primary" />
          <AlertTitle className="font-bold">Hardware Shortcut Active</AlertTitle>
          <AlertDescription className="text-sm">
            Press the <strong>Volume Down</strong> button three times rapidly to trigger an SOS instantly from any screen.
          </AlertDescription>
        </Alert>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Profile Management</CardTitle>
              <CardDescription>Update your personal information and trusted contacts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                  Access your full identity profile, safety code, and connected guardians.
              </p>
              <Button asChild variant="outline" className="w-full font-bold">
                  <Link href="/profile"><User className="mr-2 h-4 w-4"/> View Public Profile</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="border-accent/20">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <MonitorSmartphone className="h-5 w-5 text-accent" /> Lock Screen Activation
              </CardTitle>
              <CardDescription>Keep app active even when locked.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-row items-center justify-between rounded-xl border p-4 bg-accent/5">
                  <div className="space-y-0.5">
                      <Label className="text-sm font-bold flex items-center gap-2">
                        <Lock className="h-4 w-4" /> Wake Lock API
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                          Prevents screen from turning off during active monitoring.
                      </p>
                  </div>
                  <Switch 
                    checked={settings.lockScreenActivation} 
                    onCheckedChange={(checked) => updateSetting('lockScreenActivation', checked)}
                  />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Automatic Emergency Detection</CardTitle>
            <CardDescription>
              Real-time monitoring using device sensors and system status.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { id: 'fallDetection', icon: HeartPulse, label: 'Fall Detection', desc: 'Detects sudden impacts followed by inactivity.' },
              { id: 'crashDetection', icon: Car, label: 'Crash Detection', desc: 'Detects extreme G-force spikes from collisions.' },
              { id: 'shakeToSos', icon: Smartphone, label: 'Shake-to-SOS', desc: 'Trigger SOS sequence by vigorously shaking device.' },
              { id: 'lowBatterySos', icon: BatteryWarning, label: 'Low Battery SOS', desc: 'Auto-SOS if battery drops below 5% to share last location.' },
            ].map((item) => (
              <div key={item.id} className="flex flex-row items-center justify-between rounded-xl border p-4 bg-card/50">
                <div className="space-y-0.5">
                  <Label className="text-sm font-bold flex items-center gap-2">
                    <item.icon className="h-4 w-4 text-primary" /> {item.label}
                  </Label>
                  <p className="text-[10px] text-muted-foreground leading-tight">
                    {item.desc}
                  </p>
                </div>
                <Switch 
                  checked={(settings as any)[item.id]} 
                  onCheckedChange={(checked) => updateSetting(item.id, checked)}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
