import { useState } from "react";
import { DashboardHeader } from "./components/DashboardHeader";
import { CommsTriage } from "./components/CommsTriage";
import { TaskInbox } from "./components/TaskInbox";
import { CalendarPanel } from "./components/CalendarPanel";
import { AgentPanel } from "./components/AgentPanel";

const MOBILE_TABS = [
  { key: "tasks", label: "Tasks" },
  { key: "comms", label: "Comms" },
  { key: "schedule", label: "Schedule" },
] as const;

type MobileTab = (typeof MOBILE_TABS)[number]["key"];

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>("tasks");

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardHeader />

      {/* Mobile tab bar (< 768px) */}
      <nav className="flex border-b bg-white lg:hidden">
        {MOBILE_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="mx-auto max-w-[1440px] px-4 py-4">
        {/* Desktop: three-column 30/40/30 grid */}
        <div className="hidden gap-4 lg:grid lg:grid-cols-[3fr_4fr_3fr]">
          <div className="space-y-4">
            <CommsTriage />
          </div>
          <div className="space-y-4">
            <TaskInbox />
          </div>
          <div className="space-y-4">
            <CalendarPanel />
            <AgentPanel />
          </div>
        </div>

        {/* Mobile: tabbed single-column layout */}
        <div className="lg:hidden">
          {activeTab === "comms" && <CommsTriage />}
          {activeTab === "tasks" && <TaskInbox />}
          {activeTab === "schedule" && (
            <div className="space-y-4">
              <CalendarPanel />
              <AgentPanel />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
