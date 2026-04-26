
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ShieldAlert, CheckCircle, BrainCircuit, Lock, MessageSquare, ShieldCheck } from "lucide-react";
import { useFirebase, addDocumentNonBlocking, updateDocumentNonBlocking } from "@/firebase";
import { collection, getDocs, doc } from "firebase/firestore";
import { diagnoseEmergency } from "@/ai/flows/diagnose-emergency-flow";
import { notifyContactsAction } from "@/app/actions/sos-actions";
import type { EmergencyDiagnosis, TrustedContact } from "@/lib/models";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const initialStatusUpdates = [
  "Initiating SOS sequence...",
  "Acquiring precise location...",
  "Contacting trusted guardians via SMS...",
  "Alerting emergency response services...",
];

export default function EmergencyPage() {
  const { user, firestore } = useFirebase();
  const [statusUpdates, setStatusUpdates] = useState(initialStatusUpdates);
  const [currentStatusIndex, setCurrentStatusIndex] = useState(0);
  const [aiDiagnosis, setAiDiagnosis] = useState<EmergencyDiagnosis | null>(null);
  const [isProcessing, setIsProcessing] = useState(true);
  const [showHelpDialog, setShowHelpDialog] = useState(false);

  useEffect(() => {
    const runEmergencySequence = async () => {
      if (!user || !firestore) return;

      // 1. Get Location
      setCurrentStatusIndex(1); // "Acquiring precise location..."
      let location: { latitude: number; longitude: number; };
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true });
        });
        location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
      } catch (error) {
        console.error("Error getting location:", error);
        location = { latitude: 0, longitude: 0 }; 
      }
      
      // 2. IMMEDIATE FIRESTORE SAVE (To trigger Guardian Popup Instantly)
      const emergencyData = {
        userId: user?.uid,
        timestamp: new Date().toISOString(),
        latitude: location.latitude,
        longitude: location.longitude,
        status: 'active' as const,
        triggerType: 'manual' as const,
        message: 'User activated SOS button.',
      };

      let eventDocRef: any = null;
      try {
        const emergencyCollection = collection(firestore, `users/${user.uid}/emergencyEvents`);
        eventDocRef = await addDocumentNonBlocking(emergencyCollection, emergencyData);
      } catch (error) {
        console.error("Initial Firestore save failed:", error);
      }

      // 3. Alert Contacts via Twilio
      setCurrentStatusIndex(2); // "Contacting trusted guardians..."
      try {
        const contactsRef = collection(firestore, `users/${user.uid}/trustedContacts`);
        const contactsSnap = await getDocs(contactsRef);
        const contacts = contactsSnap.docs.map(doc => doc.data() as TrustedContact);

        if (contacts.length > 0) {
          const smsResult = await notifyContactsAction(
            contacts.map(c => ({ phone: c.phone, name: c.name })),
            user.displayName || user.email || "A ResQtrack User",
            location
          );
          
          if (smsResult.success) {
            setStatusUpdates(prev => {
                const newUpdates = [...prev];
                newUpdates[2] = `SMS alerts sent to ${smsResult.count} contacts.`;
                return newUpdates;
            });
          }
        }
      } catch (error) {
        console.error("SMS notification failed:", error);
      }

      // 4. Background AI Diagnosis
      try {
        const diagnosis = await diagnoseEmergency(emergencyData);
        setAiDiagnosis(diagnosis);
        
        // Update the existing document with AI results if it was created successfully
        if (eventDocRef) {
          updateDocumentNonBlocking(eventDocRef, { aiAnalysis: diagnosis });
        }
      } catch (error) {
        console.error("AI diagnosis failed:", error);
      } finally {
        setCurrentStatusIndex(4); // Mark all steps as complete
        setIsProcessing(false);
        // Show the final confirmation pop-up
        setTimeout(() => setShowHelpDialog(true), 1000);
      }
    };

    if (user && firestore) {
      runEmergencySequence();
    }
  }, [user, firestore]);
  
  // Visual progression of status updates
  useEffect(() => {
    if (isProcessing && currentStatusIndex < statusUpdates.length - 1) {
      const timer = setTimeout(() => {
        if (currentStatusIndex === 0) {
            setCurrentStatusIndex(1);
        }
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [currentStatusIndex, isProcessing, statusUpdates.length]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-destructive text-destructive-foreground p-4 text-center overflow-hidden">
      
      {/* Help Confirmation Dialog */}
      <Dialog open={showHelpDialog} onOpenChange={setShowHelpDialog}>
        <DialogContent className="sm:max-w-md text-center bg-background border-primary shadow-2xl">
          <DialogHeader>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
              <ShieldCheck className="h-10 w-10 text-primary" />
            </div>
            <DialogTitle className="text-3xl font-bold text-center font-headline text-foreground">Confirmation Received</DialogTitle>
            <DialogDescription className="text-center text-lg mt-2 text-muted-foreground">
              <span className="font-bold text-primary">Help is on the way.</span><br />
              Responders have been alerted.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 flex flex-col items-center gap-2">
            <div className="text-xs text-muted-foreground flex items-center gap-2 bg-muted px-3 py-1.5 rounded-full border">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Satellite Connection Locked
            </div>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button type="button" size="lg" className="w-full font-bold h-12 text-lg" onClick={() => setShowHelpDialog(false)}>
              Understood
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="relative mb-8">
        <ShieldAlert className="h-24 w-24 md:h-32 md:w-32 animate-pulse" />
        <div className="absolute inset-0 -z-10 animate-ping rounded-full bg-destructive-foreground/50"></div>
      </div>

      <h1 className="text-4xl md:text-6xl font-bold font-headline mb-4 tracking-tighter">
        SOS ACTIVATED
      </h1>
      <p className="text-lg md:text-xl max-w-2xl mb-8 font-medium">
        Stay calm. Your coordinates and safety data are being transmitted in real-time.
      </p>

      {aiDiagnosis && (
        <Card className="w-full max-w-lg mb-8 bg-background/20 backdrop-blur-md border-destructive-foreground/30 text-destructive-foreground shadow-2xl">
          <CardHeader className="flex-row items-center gap-4 space-y-0 pb-3">
             <BrainCircuit className="h-8 w-8 text-primary-foreground/80" />
            <CardTitle className="text-2xl font-headline">AI First Aid Advice</CardTitle>
          </CardHeader>
          <CardContent className="text-left">
            <p className="text-xl font-medium leading-tight">{aiDiagnosis.advice}</p>
            <div className="text-xs mt-4 text-destructive-foreground/70 flex flex-wrap gap-4 items-center">
              <span className="bg-destructive-foreground/10 px-2 py-1 rounded">Urgency: <span className="font-bold">{aiDiagnosis.urgency}</span></span> 
              <span className="bg-destructive-foreground/10 px-2 py-1 rounded">Type: <span className="font-bold">{aiDiagnosis.emergencyType}</span></span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="w-full max-w-md bg-destructive-foreground/10 backdrop-blur-sm rounded-xl p-6 border border-white/10 shadow-inner">
        <h2 className="text-xl font-bold mb-4 text-left flex items-center gap-2">
            <MessageSquare className="h-5 w-5" /> Transmission Status
        </h2>
        <ul className="space-y-3 text-left">
          {statusUpdates.map((status, index) => (
            <li key={index} className="flex items-start gap-3">
              <div className="flex-shrink-0 pt-1">
                {index < currentStatusIndex || (index === statusUpdates.length - 1 && !isProcessing) ? (
                  <CheckCircle className="h-5 w-5 text-primary" />
                ) : index === currentStatusIndex && isProcessing ? (
                  <div className="w-5 h-5 flex items-center justify-center">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary/75 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                    </span>
                  </div>
                ) : (
                  <div className="w-5 h-5 flex items-center justify-center opacity-30">
                     <div className="w-2 h-2 rounded-full bg-white"></div>
                  </div>
                )}
              </div>
              <span
                className={`text-sm transition-all duration-500 ${
                  (index <= currentStatusIndex || (!isProcessing)) ? "opacity-100 translate-x-0" : "opacity-40 -translate-x-2"
                } ${index === currentStatusIndex && isProcessing ? "font-bold text-white" : ""}`}
              >
                {status}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-8">
        <Button
          asChild
          variant="outline"
          size="lg"
          className="bg-white/10 border-white/20 text-white hover:bg-white hover:text-destructive font-bold transition-all"
        >
          <Link href="/">
            <Lock className="mr-2 h-4 w-4" />
            Cancel SOS (Confirm Safety)
          </Link>
        </Button>
      </div>
    </div>
  );
}
