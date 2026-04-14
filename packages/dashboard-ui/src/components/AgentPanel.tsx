import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AgentPanel() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Agents</CardTitle>
          <Badge variant="secondary" className="text-xs font-normal">
            Paperclip
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
          <span className="mb-2 text-3xl">🤖</span>
          <p className="text-sm">Agent status cards will appear here</p>
          <p className="mt-1 text-xs text-gray-400">
            Paperclip agent integration
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
