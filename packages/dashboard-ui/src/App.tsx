import { DashboardHeader } from "./components/DashboardHeader";
import { CommsTriage } from "./components/CommsTriage";
import { TaskInbox } from "./components/TaskInbox";
import { CalendarPanel } from "./components/CalendarPanel";
import { AgentPanel } from "./components/AgentPanel";

export default function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardHeader />
      <main className="mx-auto max-w-[1440px] px-4 py-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_4fr_3fr]">
          {/* Left: Comms Triage */}
          <div className="space-y-4">
            <CommsTriage />
          </div>
          {/* Center: Task Inbox */}
          <div className="space-y-4">
            <TaskInbox />
          </div>
          {/* Right: Calendar + Agents */}
          <div className="space-y-4">
            <CalendarPanel />
            <AgentPanel />
          </div>
        </div>
      </main>
    </div>
  );
}
