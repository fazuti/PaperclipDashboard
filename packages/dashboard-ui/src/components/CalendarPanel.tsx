import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function CalendarPanel() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Calendar</CardTitle>
          <Badge variant="outline" className="text-xs font-normal text-gray-400">
            M365 pending
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
          <span className="mb-2 text-3xl">📅</span>
          <p className="text-sm">Today&apos;s schedule will appear here</p>
          <p className="mt-1 text-xs text-gray-400">
            Waiting for M365 authentication
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
