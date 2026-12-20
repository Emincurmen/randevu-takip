export function dispatchPendingCount(count: number | undefined): void {
  if (typeof window === "undefined") return;
  if (typeof count !== "number" || !Number.isFinite(count)) return;
  window.dispatchEvent(
    new CustomEvent<number>("rt:pending-count", { detail: Math.max(0, count) })
  );
}
