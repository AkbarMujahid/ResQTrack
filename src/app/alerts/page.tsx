"use client";

import { AppLayout } from "@/components/app-layout";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { useFirebase, useCollection, useMemoFirebase } from "@/firebase";
import { collection, query, orderBy } from "firebase/firestore";
import type { EmergencyEvent } from "@/lib/models";
import { Badge } from "@/components/ui/badge";
import { MapPin, Clock, AlertCircle, ShieldAlert, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";

export default function AlertsPage() {
  const { firestore, user } = useFirebase();

  const alertsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, `users/${user.uid}/emergencyEvents`),
      orderBy("timestamp", "desc")
    );
  }, [firestore, user]);

  const { data: alerts, isLoading } = useCollection<EmergencyEvent>(alertsQuery);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold font-headline">My Alerts</h1>
          <p className="text-muted-foreground">
            A complete history of your emergency SOS signals.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center p-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : !alerts || alerts.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <ShieldAlert className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <CardTitle className="text-xl">No Alerts Found</CardTitle>
              <CardDescription>You haven't triggered any SOS alerts yet.</CardDescription>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {alerts.map((alert) => (
              <Card key={alert.id} className="overflow-hidden">
                <div className="flex flex-col md:flex-row">
                  <div className={`w-2 md:w-3 ${alert.status === 'active' ? 'bg-destructive animate-pulse' : 'bg-green-500'}`} />
                  <CardContent className="p-6 flex-1">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xl font-bold">
                            {alert.aiAnalysis?.emergencyType || "SOS Alert"}
                          </h3>
                          <Badge variant={alert.status === 'active' ? 'destructive' : 'secondary'}>
                            {alert.status === 'active' ? (
                              <span className="flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Active</span>
                            ) : (
                              <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Resolved</span>
                            )}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" />
                            {format(new Date(alert.timestamp), "PPP p")}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5" />
                            {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        {alert.aiAnalysis && (
                          <div className="flex flex-col items-end gap-1">
                             <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Urgency</span>
                             <Badge className={
                               alert.aiAnalysis.urgency === 'Critical' ? 'bg-red-600' :
                               alert.aiAnalysis.urgency === 'High' ? 'bg-orange-500' : 'bg-blue-500'
                             }>
                               {alert.aiAnalysis.urgency}
                             </Badge>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {alert.aiAnalysis?.advice && (
                      <div className="mt-4 p-3 bg-muted/50 rounded-lg text-sm border-l-4 border-primary">
                        <p className="italic">" {alert.aiAnalysis.advice} "</p>
                      </div>
                    )}

                    <div className="mt-4 pt-4 border-t flex justify-end">
                       <a 
                        href={`https://www.google.com/maps?q=${alert.latitude},${alert.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                       >
                         View on Google Maps <MapPin className="h-3 w-3" />
                       </a>
                    </div>
                  </CardContent>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}