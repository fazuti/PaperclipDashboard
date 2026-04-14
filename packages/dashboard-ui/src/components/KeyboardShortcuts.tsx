import { useEffect, useState } from "react";

const SHORTCUTS = [
  { keys: ["1"], description: "Switch to Tasks tab" },
  { keys: ["2"], description: "Switch to Comms tab" },
  { keys: ["3"], description: "Switch to Schedule tab" },
  { keys: ["r"], description: "Refresh / sync data" },
  { keys: ["?"], description: "Toggle this help" },
  { keys: ["Esc"], description: "Close dialogs" },
];

export function useKeyboardShortcuts({
  onSwitchTab,
  onSync,
}: {
  onSwitchTab: (tab: "tasks" | "comms" | "schedule") => void;
  onSync: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      // Ignore when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      switch (e.key) {
        case "1":
          onSwitchTab("tasks");
          break;
        case "2":
          onSwitchTab("comms");
          break;
        case "3":
          onSwitchTab("schedule");
          break;
        case "r":
          onSync();
          break;
        case "?":
          setHelpOpen((prev) => !prev);
          break;
        case "Escape":
          setHelpOpen(false);
          break;
      }
    }

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onSwitchTab, onSync]);

  return { helpOpen, setHelpOpen };
}

export function KeyboardHelpOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-lg bg-white p-5 shadow-xl animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            ✕
          </button>
        </div>
        <ul className="space-y-2">
          {SHORTCUTS.map((s) => (
            <li key={s.keys.join("+")} className="flex items-center justify-between">
              <span className="text-sm text-gray-600">{s.description}</span>
              <span className="flex gap-1">
                {s.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-mono text-gray-600"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
