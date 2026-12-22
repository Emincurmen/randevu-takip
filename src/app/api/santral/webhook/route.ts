import { processEvent } from "@/lib/santral/call-jobs";
import { isValidWebhook } from "@/lib/santral/webhook";
import type { SantralEvent } from "@/lib/santral/scenario";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.SANTRAL_WEBHOOK_SECRET ?? "";

  if (!isValidWebhook(raw, req.headers.get("x-santral-signature"), secret)) {
    return new Response(null, { status: 401 });
  }

  let event: SantralEvent;
  try {
    event = JSON.parse(raw) as SantralEvent;
  } catch {
    return new Response(null, { status: 400 });
  }

  if (event.type === "webhook.test") {
    return new Response(null, { status: 200 });
  }

  await processEvent(event);
  return new Response(null, { status: 200 });
}
