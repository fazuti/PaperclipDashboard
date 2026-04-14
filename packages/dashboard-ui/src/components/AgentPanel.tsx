export function AgentPanel() {
  return (
    <div className="rounded-lg border bg-white p-4">
      <h2 className="mb-3 text-lg font-semibold text-gray-900">Agents</h2>
      <div className="flex flex-col items-center justify-center py-8 text-center text-gray-400">
        <span className="mb-2 text-3xl">🤖</span>
        <p className="text-sm">Agent status cards will appear here</p>
        <p className="mt-1 text-xs text-gray-300">Paperclip agent integration</p>
      </div>
    </div>
  );
}
