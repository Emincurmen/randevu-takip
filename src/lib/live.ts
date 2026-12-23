// Server-only: sunucuda olan değişikliği aynı işletmenin açık ekranlarına anında duyurur.
// Olay veri taşımaz, yalnız "yenile" der; ekran kendi yetkisiyle yeniden okur.
import { EventEmitter } from "node:events";

export type LiveTopic = "calls" | "appointments" | "notifications";

const globalForLive = globalThis as unknown as { __rtLive?: EventEmitter };
// Route'lar ayrı paketlenir; hepsinin aynı yayıncıyı görmesi için globalThis kullanılır.
const emitter = (globalForLive.__rtLive ??= new EventEmitter().setMaxListeners(0));

export function publishLive(tenantId: string, ...topics: LiveTopic[]): void {
  if (topics.length > 0) emitter.emit(tenantId, topics);
}

export function subscribeLive(
  tenantId: string,
  listener: (topics: LiveTopic[]) => void
): () => void {
  emitter.on(tenantId, listener);
  return () => emitter.off(tenantId, listener);
}
