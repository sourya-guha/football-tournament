import { NO_CACHE } from "@/lib/server/cache-headers";
import { streamingOn, versionBroadcast } from "@/lib/server/live-version";

export const dynamic = "force-dynamic";
/** The most the free plan allows. The stream ends itself 15 seconds earlier. */
export const maxDuration = 300;

const HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  // no-transform: compressing would hold small messages back.
  "Cache-Control": "no-store, no-transform",
  "X-Accel-Buffering": "no",
};

/**
 * Server-sent events that say only which version the public data is at: when it changes, and every 10 seconds
 * as a sign of life. "bye" means reconnect, "off" means streaming is switched off. Never holds scores or gambles.
 */
export function GET(request: Request) {
  if (!streamingOn()) return new Response("event: off\ndata: 1\n\n", { headers: HEADERS });
  if (versionBroadcast.isFull()) return Response.json({ error: "busy" }, { status: 503, headers: NO_CACHE });

  const encoder = new TextEncoder();
  let leave = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      if (request.signal.aborted) return controller.close();
      leave = versionBroadcast.join({
        send: (text) => controller.enqueue(encoder.encode(text)),
        close: () => controller.close(),
      });
      request.signal.addEventListener("abort", () => leave(), { once: true });
    },
    cancel: () => leave(),
  });
  return new Response(body, { headers: HEADERS });
}

/** Without this, Next.js would open a stream to answer a HEAD request. */
export const HEAD = () => new Response(null, { headers: HEADERS });
