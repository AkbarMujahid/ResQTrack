"use client";

import { useState } from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useFirebase, useCollection, useMemoFirebase } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { collection, query, where, getDocs, doc, serverTimestamp, setDoc } from "firebase/firestore";
import type { MonitoredUser } from "@/lib/models";
import { GuardianDashboard } from "@/components/guardian-dashboard";
import { Loader2, ShieldPlus, Fingerprint, Info, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

const formSchema = z.object({
  code: z.string().min(6, "Referral code must be 6 characters.").max(6),
});

type FormData = z.infer<typeof formSchema>;

const ConnectForm = () => {
    const { firestore, user, isUserLoading } = useFirebase();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const form = useForm<FormData>({
        resolver: zodResolver(formSchema),
        defaultValues: {
        code: "",
        },
    });

    const onSubmit: SubmitHandler<FormData> = async (values) => {
        if (!firestore || !user) {
            toast({ variant: "destructive", title: "Authentication required", description: "You must be signed in to connect." });
            return;
        }
        setIsSubmitting(true);

        try {
            const usersRef = collection(firestore, "users");
            const q = query(usersRef, where("referralCode", "==", values.code.toUpperCase()));
            const querySnapshot = await getDocs(q);

            if (querySnapshot.empty) {
                toast({ 
                    variant: "destructive", 
                    title: "Invalid Code", 
                    description: "No user found with that referral code. Please check and try again." 
                });
                setIsSubmitting(false);
                return;
            }
            
            const monitoredUserDoc = querySnapshot.docs[0];
            const monitoredUserId = monitoredUserDoc.id;
            const monitoredUserData = monitoredUserDoc.data();

            if (monitoredUserId === user.uid) {
                toast({ 
                    variant: "destructive", 
                    title: "Connection Error", 
                    description: "You cannot be your own guardian." 
                });
                setIsSubmitting(false);
                return;
            }

            const now = serverTimestamp();

            const guardianDocRef = doc(firestore, 'users', monitoredUserId, 'guardians', user.uid);
            const guardianData = {
                guardianUserId: user.uid,
                name: user.displayName || user.email || "Guardian",
                email: user.email,
                connectedAt: now,
            };

            await setDoc(guardianDocRef, guardianData, { merge: true });

            const monitoredUserRef = doc(firestore, 'users', user.uid, 'monitoredUsers', monitoredUserId);
            const monitoredData = {
                userId: monitoredUserId,
                name: monitoredUserData.name || "User",
                email: monitoredUserData.email,
                connectedAt: now,
            };
            
            await setDoc(monitoredUserRef, monitoredData, { merge: true });

            toast({
                title: "Connection Successful!",
                description: `You are now a guardian for ${monitoredUserData.name || 'this user'}.`,
            });
            form.reset();

        } catch (error: any) {
            console.error("Guardian connection error:", error);
            if (error.code === 'permission-denied') {
                toast({ 
                    variant: "destructive", 
                    title: "Access Denied", 
                    description: "You don't have permission to connect to this user. Please verify the code." 
                });
            } else {
                toast({ 
                    variant: "destructive", 
                    title: "Connection Failed", 
                    description: "An unexpected error occurred. Please try again later." 
                });
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Card className="border-primary/20 shadow-2xl overflow-hidden bg-card/80 backdrop-blur-sm">
            <div className="h-2 bg-primary" />
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl font-headline tracking-tighter uppercase">
                        <Fingerprint className="h-6 w-6 text-primary" />
                        Guardian Authorization
                    </CardTitle>
                    <CardDescription className="text-sm font-medium">
                      Establish a secure monitoring link using a 6-digit Safety Code.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <FormField
                    control={form.control}
                    name="code"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                           Verification Key Required
                        </FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input
                                    placeholder="••••••"
                                    {...field}
                                    onChange={e => field.onChange(e.target.value.toUpperCase())}
                                    className="font-mono text-3xl h-20 tracking-[0.6em] text-center uppercase border-2 focus-visible:ring-primary/20 bg-muted/30"
                                    maxLength={6}
                                    disabled={isSubmitting}
                                />
                                <div className="absolute inset-0 border-primary/10 rounded-md pointer-events-none group-focus-within:border-primary/30 transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage className="font-bold text-xs uppercase" />
                        </FormItem>
                    )}
                    />
                    
                    <Alert className="bg-primary/5 border-primary/10 py-3">
                        <Info className="h-4 w-4 text-primary" />
                        <AlertDescription className="text-[10px] font-bold uppercase tracking-wider leading-relaxed text-muted-foreground">
                            Entering this code grants you real-time access to the user's GPS coordinates, battery status, and emergency audio/photo logs.
                        </AlertDescription>
                    </Alert>
                </CardContent>
                <CardFooter>
                    <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-base shadow-lg" disabled={isSubmitting || isUserLoading}>
                        {isSubmitting ? (
                            <>
                                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                Validating Authorization...
                            </>
                        ) : (
                            <>
                                <ShieldCheck className="mr-2 h-5 w-5" />
                                Connect as Guardian
                            </>
                        )}
                    </Button>
                </CardFooter>
                </form>
            </Form>
        </Card>
    )
}

export default function GuardianPage() {
  const { firestore, user } = useFirebase();
  
  const monitoredUsersCollection = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, `users/${user.uid}/monitoredUsers`);
  }, [firestore, user]);

  const { data: monitoredUsers, isLoading } = useCollection<MonitoredUser>(monitoredUsersCollection);

  return (
    <AppLayout>
      <div className="space-y-8 max-w-5xl mx-auto pb-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-6">
          <div className="space-y-1">
            <h1 className="text-4xl font-black font-headline tracking-tighter uppercase text-foreground">
                Guardian Connect
            </h1>
            <p className="text-muted-foreground font-medium flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              Real-time monitoring and safety network management.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-muted px-4 py-2 rounded-full border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
             <ShieldPlus className="h-3 w-3" /> Encrypted Link Active
          </div>
        </div>
        
        {isLoading ? (
            <div className="flex flex-col items-center justify-center p-20 gap-4">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                <p className="text-xs font-black uppercase tracking-[0.3em] text-muted-foreground">Synchronizing Safety Feeds...</p>
            </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-8 space-y-10">
                    {monitoredUsers && monitoredUsers.length > 0 ? (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                             <GuardianDashboard monitoredUsers={monitoredUsers} />
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center p-16 bg-muted/30 border-4 border-dashed rounded-3xl text-center space-y-6">
                            <div className="p-6 bg-background rounded-full shadow-inner">
                                <ShieldPlus className="h-16 w-16 text-muted-foreground/30" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">No Active Targets</h3>
                                <p className="text-muted-foreground text-sm max-w-xs mx-auto font-medium">
                                    You are not currently monitoring anyone. Enter a Safety Code to establish a protective link.
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <div className="lg:col-span-4 space-y-8">
                    <ConnectForm />
                    
                    <Card className="bg-primary/5 border-primary/20">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2">
                                <Info className="h-4 w-4 text-primary" /> How it works
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex gap-4">
                                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-black">1</div>
                                <p className="text-[11px] leading-relaxed font-medium">Get a <span className="text-primary font-bold">Safety Code</span> from your contact's profile page.</p>
                            </div>
                            <div className="flex gap-4">
                                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-black">2</div>
                                <p className="text-[11px] leading-relaxed font-medium">Enter the code above to authorize the <span className="text-primary font-bold">Guardian Link</span>.</p>
                            </div>
                            <div className="flex gap-4">
                                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-black">3</div>
                                <p className="text-[11px] leading-relaxed font-medium">Monitor their <span className="text-primary font-bold">Live Status</span> and receive instant SOS alerts.</p>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        )}
      </div>
    </AppLayout>
  );
}
