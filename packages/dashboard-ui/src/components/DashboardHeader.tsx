function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function DashboardHeader() {
  return (
    <header className="border-b bg-white px-4 py-4">
      <div className="mx-auto max-w-[1440px]">
        <h1 className="text-2xl font-semibold text-gray-900">
          {getGreeting()}, Josh. {formatDate()}.
        </h1>
        <div className="mt-2 flex items-center gap-6 text-sm text-gray-600">
          <span>📧 — unread</span>
          <span>✅ — tasks</span>
          <span>📅 — meetings</span>
        </div>
      </div>
    </header>
  );
}
