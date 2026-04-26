
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import {
  Bell,
  Home,
  Shield,
  Users,
  Settings,
  AlertTriangle,
  RadioTower,
  LifeBuoy,
  LogOut,
  Map,
  ShieldCheck,
} from "lucide-react";

import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarInset,
  SidebarFooter,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useFirebase, useDoc, useMemoFirebase } from "@/firebase";
import { signOut } from "firebase/auth";
import { doc } from "firebase/firestore";
import type { UserProfile } from "@/lib/models";

const navItems = [
  { href: "/home", icon: Home, label: "Home" },
  { href: "/alerts", icon: AlertTriangle, label: "My Alerts" },
  { href: "/notifications", icon: RadioTower, label: "Disaster Notifications" },
  { href: "/map", icon: Map, label: "Map" },
  { href: "/safety-guides", icon: LifeBuoy, label: "Safety Guides" },
  { href: "/contacts", icon: Users, label: "Trusted Contacts" },
  { href: "/guardian", icon: ShieldCheck, label: "Guardian Connect" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { auth, user, firestore, isUserLoading } = useFirebase();

  // Fetch real-time user profile for the name and photo
  const userDocRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, "users", user.uid);
  }, [user, firestore]);
  const { data: userProfile } = useDoc<UserProfile>(userDocRef);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.push("/login");
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const displayName = userProfile?.name || user?.displayName || user?.email || "User";
  const fallback = displayName.charAt(0).toUpperCase();
  const photoUrl = userProfile?.photoUrl;

  const getIcon = (href: string) => {
    const item = navItems.find(item => item.href === href);
    return item?.icon;
  };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarContent>
          <SidebarHeader className="p-4">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
                <Shield className="h-6 w-6 text-primary-foreground" />
              </div>
              <span className="font-semibold font-headline text-lg">
                ResQtrack
              </span>
            </div>
          </SidebarHeader>

          <div className="p-4 flex flex-col items-center text-center border-y border-sidebar-border">
            <Avatar className="h-20 w-20 mb-2">
              {photoUrl ? (
                <AvatarImage src={photoUrl} alt="User Avatar" className="object-cover" />
              ) : (
                <AvatarFallback>{fallback}</AvatarFallback>
              )}
            </Avatar>
            <p className="font-semibold">{isUserLoading ? "Loading..." : displayName}</p>
            <Button asChild variant="link" size="sm" className="mt-1 text-primary h-auto p-0">
              <Link href="/profile">Edit Profile</Link>
            </Button>
          </div>

          <SidebarMenu className="p-2 flex-1">
            {navItems.map((item) => {
              const Icon = getIcon(item.href);
              if (!Icon) return null;
              
              const isActive = item.href === "/home" 
                ? pathname === item.href 
                : pathname.startsWith(item.href) && item.href !== "/home";
              
              return (
                <SidebarMenuItem key={item.href}>
                  <Button asChild variant="ghost" className={`w-full justify-start ${isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : ''}`}>
                    <Link href={item.href}>
                        <Icon className="h-5 w-5" />
                        <span>{item.label}</span>
                    </Link>
                  </Button>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
          <SidebarSeparator />
          <SidebarFooter>
             <SidebarMenu className="p-2">
                <SidebarMenuItem>
                    <Button onClick={handleLogout} variant="ghost" className="w-full justify-start text-muted-foreground hover:text-destructive">
                        <LogOut className="h-5 w-5" />
                        <span>Logout</span>
                    </Button>
                </SidebarMenuItem>
             </SidebarMenu>
          </SidebarFooter>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 items-center gap-4 border-b bg-card px-4 lg:h-[60px] lg:px-6">
          <SidebarTrigger />
          <div className="w-full flex-1">
            {/* Can add search or other header items here */}
          </div>
          <Button variant="ghost" size="icon" className="rounded-full">
            <Bell className="h-5 w-5" />
            <span className="sr-only">Toggle notifications</span>
          </Button>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
