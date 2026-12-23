import { getSessionUser } from "@/lib/auth/session";
import { subscribeLive } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 20_000;
// Bağlantı arada kapanır, tarayıcı kendiliğinden yeniden bağlanır ve oturum yeniden denetlenir.
const MAX_AGE_MS = 10 * 60_000;

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId) {
    // 204: EventSource yeniden bağlanmayı bırakır
    return new Response(null, { status: 204 });
  }
  const tenantId = user.tenantId;
  const encoder = new TextEncoder();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const unsubscribe = subscribeLive(tenantId, (topics) =>
        send(`data: ${JSON.stringify(topics)}\n\n`)
      );
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      const maxAge = setTimeout(() => stop(), MAX_AGE_MS);
      let stopped = false;
      stop = () => {
        if (stopped) return;
        stopped = true;
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(maxAge);
        try {
          controller.close();
        } catch {
          // zaten kapanmış
        }
      };
      req.signal.addEventListener("abort", () => stop());
      send("retry: 2000\n\n");
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
