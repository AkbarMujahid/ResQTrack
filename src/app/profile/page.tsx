
"use client";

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
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useFirebase, useDoc, updateDocumentNonBlocking, useMemoFirebase, useCollection, deleteDocumentNonBlocking } from "@/firebase";
import { collection, doc } from "firebase/firestore";
import { useEffect, useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import type { UserProfile, Guardian } from "@/lib/models";
import { Copy, ShieldCheck, Trash2, User, Phone, Mail, Fingerprint, LogOut, ChevronLeft, Upload } from "lucide-react";
import Link from "next/link";
import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email(),
  phoneNumber: z.string().min(10, "Please enter a valid phone number."),
});

type ProfileFormData = z.infer<typeof profileSchema>;

const generateReferralCode = (length = 6) => {
    const chars = 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
};

export default function ProfilePage() {
  const { user, auth, firestore, isUserLoading } = useFirebase();
  const { toast } = useToast();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  
  const userDocRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, "users", user.uid);
  }, [user, firestore]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userDocRef);
  
  const guardiansCollectionRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return collection(firestore, `users/${user.uid}/guardians`);
  }, [user, firestore]);

  const { data: guardians } = useCollection<Guardian>(guardiansCollectionRef);

  const form = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: "",
      email: "",
      phoneNumber: "",
    },
  });
  
  useEffect(() => {
    if (userProfile) {
      form.reset({
        name: userProfile.name || "",
        email: userProfile.email || "",
        phoneNumber: userProfile.phoneNumber || "",
      });
      
      if (userProfile.photoUrl) {
          setSelectedPhoto(userProfile.photoUrl);
      } else {
          // Default fallback
          const defaultAvatar = PlaceHolderImages.find((img) => img.id === "user-avatar-1");
          if (defaultAvatar) setSelectedPhoto(defaultAvatar.imageUrl);
      }

      if (!userProfile.referralCode && userDocRef) {
          const newCode = generateReferralCode();
          updateDocumentNonBlocking(userDocRef, { referralCode: newCode });
      }
    }
  }, [userProfile, form, userDocRef]);

  const onSubmit = (data: ProfileFormData) => {
    if (!userDocRef) return;
    updateDocumentNonBlocking(userDocRef, { ...data, photoUrl: selectedPhoto });
    toast({
        title: "Profile Updated",
        description: "Your information has been successfully saved.",
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 1024 * 1024) { // 1MB limit for MVP base64 storage
        toast({
          variant: "destructive",
          title: "File too large",
          description: "Please select an image smaller than 1MB.",
        });
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setSelectedPhoto(base64String);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCopyToClipboard = () => {
    if (userProfile?.referralCode) {
        navigator.clipboard.writeText(userProfile.referralCode);
        toast({
            title: "Code Copied",
            description: "Your safety code is now on your clipboard."
        });
    }
  };

  const handleRemoveGuardian = (guardianId: string) => {
      if (!user || !firestore) return;
      const guardianDocRef = doc(firestore, `users/${user.uid}/guardians`, guardianId);
      deleteDocumentNonBlocking(guardianDocRef);
      toast({
          title: "Access Revoked",
          description: "This guardian can no longer monitor your status."
      });
  };

  const handleLogout = async () => {
    await signOut(auth);
    router.push("/login");
  };

  const isLoading = isUserLoading || isProfileLoading;

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-8 pb-12">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <Link href="/home" className="text-sm text-primary flex items-center gap-1 hover:underline mb-2">
              <ChevronLeft className="h-4 w-4" /> Back to Dashboard
            </Link>
            <h1 className="text-3xl font-bold font-headline tracking-tight">Account Settings</h1>
            <p className="text-muted-foreground">Manage your identity and safety connections.</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout} className="text-destructive border-destructive/20 hover:bg-destructive/10">
            <LogOut className="h-4 w-4 mr-2" /> Sign Out
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card className="border-primary/10">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                  <CardHeader>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <User className="h-5 w-5 text-primary" /> Personal Details
                    </CardTitle>
                    <CardDescription>Your public identity on ResQtrack.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-dashed">
                      <Avatar className="h-24 w-24 border-4 border-background shadow-xl ring-2 ring-primary/20">
                        {selectedPhoto && <AvatarImage src={selectedPhoto} alt="Profile" className="object-cover" />}
                        <AvatarFallback className="text-2xl font-bold bg-primary/10 text-primary">
                          {userProfile?.name?.charAt(0) || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div className="text-center sm:text-left space-y-2">
                        <Button variant="outline" type="button" size="sm" onClick={() => fileInputRef.current?.click()}>
                          <Upload className="h-4 w-4 mr-2" /> Change Photo
                        </Button>
                        <input 
                          type="file" 
                          ref={fileInputRef} 
                          className="hidden" 
                          accept="image/*" 
                          onChange={handleFileUpload}
                        />
                        <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Joined {userProfile?.createdAt ? new Date(userProfile.createdAt.seconds * 1000).toLocaleDateString() : 'recently'}</p>
                      </div>
                    </div>

                    <div className="grid gap-6">
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider">Display Name</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                <Input placeholder="Full Name" className="pl-10" {...field} />
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider">Email Address</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                <Input type="email" placeholder="email@example.com" className="pl-10 bg-muted/50" {...field} disabled />
                              </div>
                            </FormControl>
                            <FormDescription className="text-[10px]">Email cannot be changed for security reasons.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="phoneNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider">Mobile Number</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                <Input type="tel" placeholder="+1 (555) 000-0000" className="pl-10" {...field} />
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </CardContent>
                  <CardFooter className="bg-muted/30 px-6 py-4 border-t">
                    <Button type="submit" className="w-full sm:w-auto font-bold" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? "Updating..." : "Save Profile Updates"}
                    </Button>
                  </CardFooter>
                </form>
              </Form>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="border-primary/20 bg-primary/5">
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Fingerprint className="h-4 w-4 text-primary" /> Safety Code
                    </CardTitle>
                    <CardDescription className="text-xs">Your permanent referral identifier.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="bg-card border-2 border-primary/20 rounded-xl p-4 shadow-sm text-center">
                        <Label className="text-[9px] font-black uppercase text-muted-foreground block mb-2">Private Referral Code</Label>
                        <p className="font-mono text-3xl font-black tracking-[0.2em] text-primary py-2">
                          {userProfile?.referralCode || "------"}
                        </p>
                        <Button variant="secondary" size="sm" className="w-full mt-4 h-9 font-bold" onClick={handleCopyToClipboard}>
                            <Copy className="h-3.5 w-3.5 mr-2" /> Copy to Clipboard
                        </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-relaxed italic text-center">
                      Give this code to someone you trust. They can enter it in their "Guardian Connect" tab to see your live status.
                    </p>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" /> Active Guardians
                    </CardTitle>
                    <CardDescription className="text-xs">People monitoring your safety.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-3">
                        {(!guardians || guardians.length === 0) ? (
                            <div className="text-center py-6 border-2 border-dashed rounded-lg bg-muted/20">
                                <ShieldCheck className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30"/>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">No Guardians Connected</p>
                            </div>
                        ) : (
                          guardians.map((guardian) => (
                             <div key={guardian.id} className="flex items-center justify-between p-3 bg-card border rounded-lg shadow-sm group">
                                 <div className="flex items-center gap-3">
                                      <Avatar className="h-8 w-8 ring-1 ring-border">
                                        <AvatarFallback className="text-[10px] bg-muted">{guardian.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                     <div className="overflow-hidden">
                                         <p className="font-bold text-xs truncate max-w-[120px]">{guardian.name}</p>
                                         <p className="text-[9px] text-muted-foreground truncate max-w-[120px]">{guardian.email}</p>
                                     </div>
                                 </div>
                                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleRemoveGuardian(guardian.id)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                             </div>
                          ))
                        )}
                    </div>
                </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
