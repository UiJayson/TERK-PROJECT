function Bone({ className = "" }: { className?: string }) {
  return <span className={`block rounded-full bg-[var(--cb-line-2)] ${className}`} />;
}

export function HomeSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading your dashboard">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="flex gap-1 rounded-full bg-[var(--cb-glass-2)] p-1 shadow-[inset_0_0_0_1px_var(--cb-line)]">
          <span className="h-6 w-12 rounded-full bg-[var(--cb-pill)]" />
          <span className="h-6 w-16 rounded-full bg-[var(--cb-line)]" />
          <span className="h-6 w-16 rounded-full bg-[var(--cb-line)]" />
        </span>
        <span className="flex gap-2">
          <Bone className="h-10 w-28" />
          <Bone className="h-10 w-24 bg-[var(--cb-pill)]" />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid gap-3 rounded-[22px] px-5 py-[18px]`}>
            <Bone className="h-3 w-24" />
            <Bone className="h-7 w-20 bg-[color-mix(in_srgb,var(--cb-text)_42%,transparent)]" />
            <Bone className="h-8 w-full" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-12 gap-4">
        <div className="cb-ocean col-span-12 grid gap-4 p-5 xl:col-span-4">
          <Bone className="h-4 w-40" />
          <Bone className="mx-auto h-28 w-48" />
        </div>
        <div className="cb-pane col-span-12 grid gap-4 p-5 xl:col-span-8">
          <Bone className="h-4 w-48" />
          <div className="flex h-40 items-end gap-2">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="flex-1 rounded-t-[8px] bg-[var(--cb-line-2)]" style={{ height: `${40 + ((i * 17) % 50)}%` }} />
            ))}
          </div>
        </div>
        <div className="cb-pane col-span-12 h-48 p-5 xl:col-span-7">
          <Bone className="mb-4 h-4 w-36" />
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 28 }, (_, i) => (
              <span key={i} className="aspect-square rounded-[6px] bg-[var(--cb-line)]" />
            ))}
          </div>
        </div>
        <div className="cb-pane col-span-12 grid place-items-center p-5 xl:col-span-5">
          <Bone className="h-4 w-24 justify-self-start" />
          <span className="mt-6 h-32 w-32 rounded-full bg-[var(--cb-line-2)]" />
        </div>
      </div>
    </div>
  );
}

export function ChatsSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading chats">
      <div className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid gap-3 rounded-[22px] px-5 py-[18px]`}>
            <Bone className="h-3 w-24" />
            <Bone className="h-7 w-16 bg-[color-mix(in_srgb,var(--cb-text)_42%,transparent)]" />
            <Bone className="h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="cb-pane overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-[var(--cb-line)] px-5 py-3 last:border-b-0">
            <span className="h-7 w-7 flex-none rounded-full bg-[var(--cb-line-2)]" />
            <span className="grid flex-1 gap-1.5">
              <Bone className="h-3 w-32" />
              <Bone className="h-2.5 w-48" />
            </span>
            <Bone className="h-3 w-16 max-sm:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}
