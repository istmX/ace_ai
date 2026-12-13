export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[70vh] w-full items-center justify-center p-6 sm:p-10"
    >
      <div className="w-full max-w-4xl space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="h-6 w-48 animate-pulse rounded-lg bg-neutral-200" />
          <p className="font-mono text-xs text-neutral-500">Loading your dashboard…</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-28 animate-pulse rounded-3xl border border-neutral-200 bg-white/80"
            />
          ))}
        </div>

        <div className="h-56 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
      </div>
    </div>
  )
}
