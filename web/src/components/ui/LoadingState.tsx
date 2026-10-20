interface LoadingStateProps {
  label?: string;
  compact?: boolean;
}

export function LoadingState({
  label = "Loading…",
  compact = false,
}: LoadingStateProps) {
  return (
    <div
      className={`ux-state ux-state--loading ${compact ? "ux-state--compact" : ""}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="loading-lines" aria-hidden="true">
        <span className="skeleton" />
        <span className="skeleton" />
        <span className="skeleton" />
      </div>
      <p>{label}</p>
    </div>
  );
}
