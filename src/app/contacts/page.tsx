
"use client";

type TrustedContact = {
  id: string;
  name: string;
  phone: string;
  email: string;
  photoUrl?: string;
};

import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlusCircle, Trash2, Mail, Phone, Check, Upload, Image as ImageIcon } from "lucide-react";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useCollection, useFirebase, addDocumentNonBlocking, deleteDocumentNonBlocking, useMemoFirebase } from "@/firebase";
import { collection, doc } from "firebase/firestore";
import { useState, useRef } from "react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  name: z.string().min(2, { message: "Name must be at least 2 characters." }),
  phone: z.string().min(10, { message: "Please enter a valid phone number." }),
  email: z.string().email({ message: "Please enter a valid email address." }),
  photoUrl: z.string().optional(),
});

type FormData = z.infer<typeof formSchema>;

export default function ContactsPage() {
  const { firestore, user } = useFirebase();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(PlaceHolderImages[0].imageUrl);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const trustedContactsCollection = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, `users/${user.uid}/trustedContacts`);
  }, [firestore, user]);

  const { data: contacts, isLoading } = useCollection<TrustedContact>(trustedContactsCollection);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      photoUrl: PlaceHolderImages[0].imageUrl,
    },
  });

  const onSubmit: SubmitHandler<FormData> = (values) => {
    if (!trustedContactsCollection) return;
    addDocumentNonBlocking(trustedContactsCollection, { ...values, photoUrl: selectedAvatar });
    form.reset();
    setOpen(false);
    setSelectedAvatar(PlaceHolderImages[0].imageUrl);
  };
  
  const handleDelete = (contactId: string) => {
    if (!firestore || !user) return;
    const contactDoc = doc(firestore, `users/${user.uid}/trustedContacts`, contactId);
    deleteDocumentNonBlocking(contactDoc);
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
        setSelectedAvatar(base64String);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <AppLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold font-headline">Trusted Contacts</h1>
          <p className="text-muted-foreground">Manage who gets notified in an emergency.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <PlusCircle className="mr-2 h-4 w-4" /> Add Contact
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add New Trusted Contact</DialogTitle>
              <DialogDescription>
                This person will be notified when you trigger an SOS.
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 py-4">
                
                <div className="space-y-3">
                  <FormLabel className="text-xs font-bold uppercase tracking-wider">Select Contact Photo</FormLabel>
                  <div className="flex flex-wrap gap-2">
                    {PlaceHolderImages.slice(0, 4).map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setSelectedAvatar(img.imageUrl)}
                        className={cn(
                          "relative rounded-full overflow-hidden h-14 w-14 border-2 transition-all shrink-0",
                          selectedAvatar === img.imageUrl ? "border-primary ring-2 ring-primary/20 scale-95" : "border-transparent opacity-60 hover:opacity-100"
                        )}
                      >
                        <Avatar className="h-full w-full">
                          <AvatarImage src={img.imageUrl} className="object-cover" />
                          <AvatarFallback>CN</AvatarFallback>
                        </Avatar>
                        {selectedAvatar === img.imageUrl && (
                          <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                            <Check className="h-5 w-5 text-white" />
                          </div>
                        )}
                      </button>
                    ))}
                    
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={cn(
                        "relative rounded-full overflow-hidden h-14 w-14 border-2 border-dashed flex items-center justify-center transition-all shrink-0",
                        selectedAvatar?.startsWith('data:') ? "border-primary bg-primary/10 ring-2 ring-primary/20 scale-95" : "border-muted-foreground/30 hover:border-primary/50"
                      )}
                    >
                      {selectedAvatar?.startsWith('data:') ? (
                        <div className="relative h-full w-full">
                           <Avatar className="h-full w-full">
                              <AvatarImage src={selectedAvatar} className="object-cover" />
                              <AvatarFallback><ImageIcon className="h-4 w-4" /></AvatarFallback>
                           </Avatar>
                           <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                              <Check className="h-5 w-5 text-white" />
                           </div>
                        </div>
                      ) : (
                        <Upload className="h-6 w-6 text-muted-foreground" />
                      )}
                    </button>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      onChange={handleFileUpload}
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">Choose an avatar or upload a photo from your gallery.</p>
                </div>

                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="grid grid-cols-4 items-center gap-4">
                      <FormLabel className="text-right">Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Jane Doe" className="col-span-3" {...field} />
                      </FormControl>
                      <FormMessage className="col-start-2 col-span-3" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem className="grid grid-cols-4 items-center gap-4">
                      <FormLabel className="text-right">Phone</FormLabel>
                      <FormControl>
                        <Input type="tel" placeholder="+1 (555) 123-4567" className="col-span-3" {...field} />
                      </FormControl>
                      <FormMessage className="col-start-2 col-span-3" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem className="grid grid-cols-4 items-center gap-4">
                      <FormLabel className="text-right">Email</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="jane@example.com" className="col-span-3" {...field} />
                      </FormControl>
                      <FormMessage className="col-start-2 col-span-3" />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="submit">Save Contact</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
      <Card>
        <CardContent className="p-0">
          <div className="divide-y divide-border">
            {isLoading && <p className="p-4 text-muted-foreground">Loading contacts...</p>}
            {!isLoading && (!contacts || contacts.length === 0) && <p className="p-4 text-muted-foreground">No trusted contacts yet. Add one to get started.</p>}
            {contacts?.map((contact) => (
              <div key={contact.id} className="flex items-center justify-between p-4 hover:bg-accent/50">
                <div className="flex items-center gap-4">
                  <Avatar className="h-12 w-12 border shadow-sm">
                    {contact.photoUrl && <AvatarImage src={contact.photoUrl} alt={contact.name} className="object-cover" />}
                    <AvatarFallback>{contact.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold">{contact.name}</p>
                    <div className="flex items-center gap-4 mt-1">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Phone className="h-3 w-3" /> {contact.phone}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Mail className="h-3 w-3" /> {contact.email}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                   <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => handleDelete(contact.id)}>
                     <Trash2 className="h-5 w-5" />
                     <span className="sr-only">Remove contact</span>
                   </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </AppLayout>
  );
}
