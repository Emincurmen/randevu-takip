// Next.js server boot hook for auto-complete + Santral API background tasks.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // 1. Existing appointment auto-complete loop (always runs, independent of Santral)
  const autoCompleteState = globalThis as unknown as {
    __rtAutoCompleteTimer?: ReturnType<typeof setInterval>;
    __rtAutoCompleteRunning?: boolean;
  };

  if (!autoCompleteState.__rtAutoCompleteTimer) {
    autoCompleteState.__rtAutoCompleteTimer = setInterval(async () => {
      if (autoCompleteState.__rtAutoCompleteRunning) return;
      autoCompleteState.__rtAutoCompleteRunning = true;
      try {
        const { runAutoCompleteAllTenants } = await import(
          "@/lib/scheduling/auto-complete"
        );
        await runAutoCompleteAllTenants();
      } catch (err) {
        console.error("[instrumentation] auto-complete error:", err);
      } finally {
        autoCompleteState.__rtAutoCompleteRunning = false;
      }
    }, 60_000);

    if (typeof autoCompleteState.__rtAutoCompleteTimer.unref === "function") {
      autoCompleteState.__rtAutoCompleteTimer.unref();
    }
  }

  // 2. Santral API background loops (only when configured)
  const globalForBoot = globalThis as unknown as {
    __santralBooted?: boolean;
  };
  if (globalForBoot.__santralBooted) {
    return;
  }
  globalForBoot.__santralBooted = true;

  const { isSantralConfigured, santralMe } = await import("@/lib/santral/client");
  if (!isSantralConfigured()) {
    console.info(
      "[santral] SANTRAL_API_URL / SANTRAL_API_KEY tanımlı değil; Santral arka plan işleri başlatılmadı."
    );
    return;
  }

  // Startup connection check (never logs API key)
  void santralMe()
    .then((me) => {
      console.info(`[santral] Bağlantı başarılı: app="${me.app}" mode="${me.mode}"`);
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : "bilinmeyen hata";
      console.warn(`[santral] Açılış bağlantı denemesi başarısız: ${msg}`);
    });

  const {
    cleanupOldSantralEvents,
    pullEvents,
    reconcileCalls,
    retryCancels,
    sendPendingCalls,
  } = await import("@/lib/santral/call-jobs");
  const { syncAllCallEnabledFirms } = await import("@/lib/santral/sync-firm");

  const startLoop = (
    name: string,
    intervalMs: number,
    fn: () => Promise<unknown>
  ) => {
    let running = false;
    const timer = setInterval(() => {
      if (running) return;
      running = true;
      fn()
        .catch((err: unknown) => {
          console.error(
            `[santral:${name}]`,
            err instanceof Error ? err.message : err
          );
        })
        .finally(() => {
          running = false;
        });
    }, intervalMs);
    if (
      typeof timer === "object" &&
      "unref" in timer &&
      typeof timer.unref === "function"
    ) {
      timer.unref();
    }
  };

  // Yeni iş eklenince ayrıca hemen gönderilir; bu döngü zamanı sonra gelenler ve yeniden denemeler içindir
  startLoop("pending", 5_000, sendPendingCalls);
  startLoop("cancels", 10_000, retryCancels);
  // Asıl yol webhook; bu yalnız kaçan olayı toplar
  startLoop(
    "events",
    process.env.NODE_ENV === "production" ? 15_000 : 3_000,
    pullEvents
  );
  startLoop("reconcile", 60_000, reconcileCalls);
  startLoop("daily", 24 * 60 * 60_000, async () => {
    await syncAllCallEnabledFirms();
    await cleanupOldSantralEvents();
  });

  // Initial sync after short boot delay
  const initTimer = setTimeout(() => {
    void syncAllCallEnabledFirms().catch((err: unknown) => {
      console.error(
        "[santral:init-sync]",
        err instanceof Error ? err.message : err
      );
    });
  }, 30_000);
  if (
    typeof initTimer === "object" &&
    "unref" in initTimer &&
    typeof initTimer.unref === "function"
  ) {
    initTimer.unref();
  }
}
