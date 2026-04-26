import { AppLayout } from "@/components/app-layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

export default function NotificationsPage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold font-headline">Disaster Notifications</h1>
          <p className="text-muted-foreground">
            Real-time notifications about disasters and accidents in your area.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>All Clear</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">There are no active disaster notifications for your area.</p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
