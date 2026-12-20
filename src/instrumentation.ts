export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const globalState = globalThis as unknown as {
    __rtAutoCompleteTimer?: ReturnType<typeof setInterval>;
    __rtAutoCompleteRunning?: boolean;
  };

  if (globalState.__rtAutoCompleteTimer) return;

  const INTERVAL_MS = 60_000;

  globalState.__rtAutoCompleteTimer = setInterval(async () => {
    if (globalState.__rtAutoCompleteRunning) return;
    globalState.__rtAutoCompleteRunning = true;
    try {
      const { runAutoCompleteAllTenants } = await import(
        "@/lib/scheduling/auto-complete"
      );
      await runAutoCompleteAllTenants();
    } catch (err) {
      console.error("[instrumentation] auto-complete error:", err);
    } finally {
      globalState.__rtAutoCompleteRunning = false;
    }
  }, INTERVAL_MS);

  // Do not prevent graceful process shutdown
  if (typeof globalState.__rtAutoCompleteTimer.unref === "function") {
    globalState.__rtAutoCompleteTimer.unref();
  }
}
