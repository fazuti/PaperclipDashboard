import { useCallback, useState } from "react";
import { DashboardHeader } from "./components/DashboardHeader";
import { CommsTriage } from "./components/CommsTriage";
import { TaskInbox } from "./components/TaskInbox";
import { CalendarPanel } from "./components/CalendarPanel";
import { AgentPanel } from "./components/AgentPanel";
import { ErrorBoundary } from "./components/ErrorBoundary";
import {
  useKeyboardShortcuts,
  KeyboardHelpOverlay,
} from "./components/KeyboardShortcuts";

const MOBILE_TABS = [
  { key: "tasks", label: "Tasks" },
  { key: "comms", label: "Comms" },
  { key: "schedule", label: "Schedule" },
] as const;

type MobileTab = (typeof MOBILE_TABS)[number]["key"];

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>("tasks");

  const handleSwitchTab = useCallback((tab: MobileTab) => {
    setActiveTab(tab);
  }, []);

  const handleSync = useCallback(() => {
    // Trigger a re-fetch by dispatching a custom event that panels can listen to
    window.dispatchEvent(new CustomEvent("dashboard:sync"));
  }, []);

  const { helpOpen, setHelpOpen } = useKeyboardShortcuts({
    onSwitchTab: handleSwitchTab,
    onSync: handleSync,
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <ErrorBoundary fallbackTitle="Header failed to load">
        <DashboardHeader />
      </ErrorBoundary>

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
            <ErrorBoundary fallbackTitle="Comms panel error">
              <CommsTriage />
            </ErrorBoundary>
          </div>
          <div className="space-y-4">
            <ErrorBoundary fallbackTitle="Task inbox error">
              <TaskInbox />
            </ErrorBoundary>
          </div>
          <div className="space-y-4">
            <ErrorBoundary fallbackTitle="Calendar error">
              <CalendarPanel />
            </ErrorBoundary>
            <ErrorBoundary fallbackTitle="Agent panel error">
              <AgentPanel />
            </ErrorBoundary>
          </div>
        </div>

        {/* Mobile: tabbed single-column layout */}
        <div className="lg:hidden">
          {activeTab === "comms" && (
            <ErrorBoundary fallbackTitle="Comms panel error">
              <CommsTriage />
            </ErrorBoundary>
          )}
          {activeTab === "tasks" && (
            <ErrorBoundary fallbackTitle="Task inbox error">
              <TaskInbox />
            </ErrorBoundary>
          )}
          {activeTab === "schedule" && (
            <div className="space-y-4">
              <ErrorBoundary fallbackTitle="Calendar error">
                <CalendarPanel />
              </ErrorBoundary>
              <ErrorBoundary fallbackTitle="Agent panel error">
                <AgentPanel />
              </ErrorBoundary>
            </div>
          )}
        </div>
      </main>

      {/* Keyboard shortcut hint */}
      <div className="fixed bottom-3 right-3 hidden lg:block">
        <button
          onClick={() => setHelpOpen(true)}
          className="rounded-full bg-gray-900/80 px-2.5 py-1 text-xs text-white/70 transition-colors hover:bg-gray-900 hover:text-white"
          title="Keyboard shortcuts"
        >
          <kbd>?</kbd> shortcuts
        </button>
      </div>

      <KeyboardHelpOverlay open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
