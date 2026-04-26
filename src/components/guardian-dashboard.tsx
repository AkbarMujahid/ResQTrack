'use client';

import { useFirebase, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import type { MonitoredUser, EmergencyEvent, UserProfile } from '@/lib/models';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { MapPin, ShieldAlert, Clock, Battery, BatteryMedium, BatteryLow, Signal, Navigation, Zap, AlertCircle, Loader2, Activity } from 'lucide-react';
import { collection, query, orderBy, limit, doc } from 'firebase/firestore';
import MapWidget from '@/components/map';
import { cn } from '@/lib/utils';

const MonitoredUserCard = ({ monitoredUser }: { monitoredUser: MonitoredUser & { id: string } }) => {
  const { firestore } = useFirebase();

  const profileRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'users', monitoredUser.userId);
  }, [firestore, monitoredUser.userId]);
  const { data: profile } = useDoc<UserProfile>(profileRef);

  const emergencyEventsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'users', monitoredUser.userId, 'emergencyEvents'), 
      orderBy('timestamp', 'desc'), 
      limit(15)
    );
  }, [firestore, monitoredUser.userId]);

  const { data: events, isLoading: isLoadingEvents } = useCollection<EmergencyEvent>(emergencyEventsQuery);

  const latestEvent = events?.[0];
  const isActiveSOS = latestEvent?.status === 'active';
  
  const userPositionForMap = profile?.lastStatus 
    ? [profile.lastStatus.latitude, profile.lastStatus.longitude] as [number, number] 
    : latestEvent ? [latestEvent.latitude, latestEvent.longitude] as [number, number] : null;

  const battery = profile?.lastStatus?.batteryLevel ?? null;
  const isBatteryLow = battery !== null && battery < 20;

  return (
    <AccordionItem value={monitoredUser.id} className={cn(
        "border-2 rounded-2xl mb-4 overflow-hidden transition-all duration-500",
        isActiveSOS ? "border-destructive bg-destructive/5 shadow-[0_0_30px_rgba(239,68,68,0.1)]" : "border-border bg-card/40 hover:border-primary/30"
    )}>
      <AccordionTrigger className="p-5 hover:no-underline [&[data-state=open]]:bg-muted/50 transition-colors" suppressHydrationWarning>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full pr-4 gap-4">
            <div className="flex items-center gap-4">
                <div className="relative">
                    <Avatar className="h-14 w-14 border-2 border-background shadow-md">
                        {profile?.photoUrl && <AvatarImage src={profile.photoUrl} className="object-cover" />}
                        <AvatarFallback className="font-bold text-lg bg-primary/10 text-primary">{monitoredUser.name.charAt(0)}</AvatarFallback>
                    </Avatar>
                    {isActiveSOS && (
                        <div className="absolute -top-1 -right-1 h-5 w-5 bg-destructive rounded-full border-2 border-background animate-ping" />
                    )}
                </div>
                <div className="text-left space-y-0.5">
                    <p className="font-black text-lg tracking-tight uppercase">{monitoredUser.name}</p>
                    <div className="flex items-center gap-3">
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1">
                           <Signal className="h-3 w-3 text-green-500" /> Active
                        </p>
                        {battery !== null && (
                            <div className={cn(
                                "flex items-center gap-1 text-[10px] font-black uppercase tracking-tighter",
                                isBatteryLow ? "text-destructive" : "text-primary"
                            )}>
                                {battery > 80 ? <Battery className="h-3 w-3" /> : battery > 30 ? <BatteryMedium className="h-3 w-3" /> : <BatteryLow className="h-3 w-3" />}
                                {battery}%
                            </div>
                        )}
                    </div>
                </div>
            </div>
            
            <div className="flex items-center gap-3">
                {isActiveSOS ? (
                    <Badge variant="destructive" className="h-9 px-4 rounded-full flex items-center gap-2 animate-pulse font-black uppercase tracking-widest text-[10px] shadow-lg">
                        <ShieldAlert className="h-4 w-4" /> SOS SIGNAL ACTIVE
                    </Badge>
                ) : (
                    <Badge variant="secondary" className="h-9 px-4 rounded-full bg-green-500/10 text-green-600 border-green-500/20 hover:bg-green-500/15 font-black uppercase tracking-widest text-[10px]">
                        <Activity className="h-4 w-4 mr-2" /> All Systems Clear
                    </Badge>
                )}
            </div>
        </div>
      </AccordionTrigger>
      
      <AccordionContent className="p-0 border-t">
        <div className="grid lg:grid-cols-12 gap-0">
          <div className="lg:col-span-7 p-6 space-y-6">
             <div className="flex items-center justify-between">
                <div className="space-y-1">
                    <h4 className="font-black flex items-center gap-2 font-headline uppercase tracking-tighter text-xs">
                        <MapPin className="h-4 w-4 text-primary"/> Intelligence Mirror
                    </h4>
                    <p className="text-[10px] text-muted-foreground font-medium uppercase">Encrypted Real-Time Satellite Feed</p>
                </div>
                {profile?.lastStatus?.updatedAt && (
                    <div className="bg-muted px-3 py-1 rounded-full border flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                        <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">
                            Sync: {new Date(profile.lastStatus.updatedAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                )}
             </div>
             
             <div className="relative aspect-[16/10] rounded-2xl overflow-hidden border-2 shadow-2xl bg-muted group">
              {userPositionForMap ? (
                 <MapWidget userPosition={userPositionForMap} />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3 bg-muted/50">
                  <Navigation className="h-10 w-10 animate-bounce text-primary/30"/>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em]">Acquiring Coordinate Lock...</p>
                </div>
              )}
              <div className="absolute bottom-4 left-4 bg-background/90 backdrop-blur-md px-4 py-2 rounded-xl border shadow-lg">
                 <p className="text-[9px] font-black uppercase text-muted-foreground mb-0.5">Location Hash</p>
                 <p className="text-xs font-mono font-bold tracking-tighter">
                    {userPositionForMap ? `${userPositionForMap[0].toFixed(5)}, ${userPositionForMap[1].toFixed(5)}` : "AUTH_PENDING"}
                 </p>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-muted/40 border space-y-1">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Signal Health</p>
                    <div className="flex items-center gap-2">
                        <div className="flex gap-0.5 h-4 items-end">
                            <div className="w-1 bg-primary h-1" />
                            <div className="w-1 bg-primary h-2" />
                            <div className="w-1 bg-primary h-3" />
                            <div className="w-1 bg-primary h-4" />
                        </div>
                        <span className="text-xs font-black uppercase">98% Precise</span>
                    </div>
                </div>
                <div className="p-4 rounded-2xl bg-muted/40 border space-y-1">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Network Mode</p>
                    <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-primary fill-current" />
                        <span className="text-xs font-black uppercase">Low Latency</span>
                    </div>
                </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 bg-muted/20 border-l">
            <div className="space-y-6">
                <div className="space-y-1">
                    <h4 className="font-black flex items-center gap-2 font-headline uppercase tracking-tighter text-xs">
                        <Clock className="h-4 w-4 text-primary"/> Security Stream
                    </h4>
                    <p className="text-[10px] text-muted-foreground font-medium uppercase">Audit Logs & Media Intercepts</p>
                </div>
                
                <div className="space-y-4 max-h-[550px] overflow-y-auto pr-3 scrollbar-hide">
                    {isLoadingEvents && (
                        <div className="flex flex-col items-center py-10 gap-3">
                             <Loader2 className="h-6 w-6 animate-spin text-primary" />
                             <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Streaming data...</p>
                        </div>
                    )}
                    {!isLoadingEvents && (!events || events.length === 0) && (
                        <div className="text-center py-20 border-2 border-dashed rounded-3xl opacity-40">
                            <Activity className="h-10 w-10 mx-auto mb-3" />
                            <p className="text-[10px] font-black uppercase tracking-widest">No Incident Logs Recorded</p>
                        </div>
                    )}
                    {events?.map(event => (
                        <div key={event.id} className={cn(
                            "relative pl-6 pb-6 border-l-2 last:border-l-0 last:pb-0",
                            event.status === 'active' ? "border-destructive" : "border-border"
                        )}>
                            <div className={cn(
                                "absolute -left-[9px] top-0 w-4 h-4 rounded-full border-4 border-background",
                                event.status === 'active' ? "bg-destructive animate-pulse" : "bg-muted-foreground"
                            )} />
                            
                            <Card className={cn(
                                "shadow-sm border overflow-hidden",
                                event.status === 'active' ? "border-destructive bg-destructive/5" : "bg-background"
                            )}>
                                <CardContent className="p-3 space-y-3">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-0.5">
                                            <p className="text-[10px] font-black uppercase tracking-wider text-primary">
                                                {event.aiAnalysis?.emergencyType || (event.mediaUrl?.startsWith('data:audio') ? 'Audio Alert' : event.mediaUrl?.startsWith('data:image') ? 'Photo Intercept' : 'Safety Check-in')}
                                            </p>
                                            <div className="flex items-center gap-2 text-[9px] text-muted-foreground font-bold uppercase">
                                                <Clock className="h-3 w-3" />
                                                {new Date(event.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                            </div>
                                        </div>
                                        <Badge variant={event.status === 'active' ? 'destructive' : 'outline'} className="text-[8px] px-1.5 h-4 font-black uppercase tracking-tighter">
                                            {event.status}
                                        </Badge>
                                    </div>
                                    
                                    {event.mediaUrl && (
                                        <div className="rounded-xl border bg-muted/50 overflow-hidden">
                                            {event.mediaUrl.startsWith('data:image') ? (
                                                <div className="relative aspect-video w-full group cursor-zoom-in">
                                                    <img src={event.mediaUrl} alt="Alert Capture" className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                                                </div>
                                            ) : event.mediaUrl.startsWith('data:audio') ? (
                                                <div className="flex flex-col items-center gap-2 p-3 w-full">
                                                    <div className="flex items-center justify-between w-full">
                                                        <div className="flex items-center gap-2 text-primary font-black text-[9px] uppercase">
                                                            <Activity className="h-3 w-3 animate-pulse" /> Audio Intercept
                                                        </div>
                                                        <span className="text-[8px] font-mono opacity-50 uppercase">Webm_Secure</span>
                                                    </div>
                                                    <audio src={event.mediaUrl} controls className="h-8 w-full scale-90" />
                                                </div>
                                            ) : null}
                                        </div>
                                    )}

                                    {event.message && (
                                        <div className="p-2.5 rounded-xl bg-muted/40 border border-dashed flex items-start gap-2">
                                            <AlertCircle className="h-3 w-3 text-muted-foreground mt-0.5" />
                                            <p className="text-[10px] font-medium leading-relaxed italic">
                                                {event.message}
                                            </p>
                                        </div>
                                    )}

                                    {event.aiAnalysis?.advice && (
                                        <div className="p-2.5 rounded-xl bg-primary/10 border-l-4 border-primary">
                                            <div className="flex items-center gap-1.5 mb-1">
                                                <Zap className="h-3 w-3 text-primary" />
                                                <p className="text-[8px] font-black uppercase tracking-[0.2em] text-primary/80">AI Emergency Protocol</p>
                                            </div>
                                            <p className="text-[10px] font-bold leading-tight">"{event.aiAnalysis.advice}"</p>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    ))}
                </div>
            </div>
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
};

export const GuardianDashboard = ({ monitoredUsers }: { monitoredUsers: MonitoredUser[] }) => {
  return (
    <Card className="border-none bg-transparent shadow-none">
      <CardHeader className="px-0 pt-0 pb-6">
        <div className="flex items-center justify-between">
            <div className="space-y-1">
                <CardTitle className="text-xl font-black font-headline uppercase tracking-tighter flex items-center gap-3">
                    <ShieldAlert className="text-primary h-7 w-7" /> Target Monitoring Hub
                </CardTitle>
                <CardDescription className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">
                    Live Status Streaming for {monitoredUsers.length} Protected User(s)
                </CardDescription>
            </div>
            <div className="flex -space-x-3">
                 {monitoredUsers.slice(0, 3).map((u) => (
                    <Avatar key={u.id} className="border-2 border-background w-10 h-10 shadow-lg">
                        <AvatarFallback className="text-[10px] font-black bg-muted text-muted-foreground">{u.name.charAt(0)}</AvatarFallback>
                    </Avatar>
                 ))}
                 {monitoredUsers.length > 3 && (
                    <div className="w-10 h-10 rounded-full bg-muted border-2 border-background flex items-center justify-center text-[10px] font-black text-muted-foreground shadow-lg">
                        +{monitoredUsers.length - 3}
                    </div>
                 )}
            </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Accordion type="single" collapsible className="w-full">
          {monitoredUsers.map(user => (
            <MonitoredUserCard key={user.id} monitoredUser={user as MonitoredUser & { id: string }} />
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
};
