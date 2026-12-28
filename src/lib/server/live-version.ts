import "server-only";
import { db } from "./db";

/** The one switch for instant updates. Set LIVE_STREAM=off and redeploy: phones then update every 5 seconds. */
export const streamingOn = () => process.env.LIVE_STREAM !== "off";

const READ_EVERY_MS = 500;
const READ_TIMEOUT_MS = 3000;
const KEEP_ALIVE_MS = 10_000;
/** Vercel's free plan cuts a response at 5 minutes, so the stream says goodbye before that. */
const LIFETIME_MS = 285_000;
/** Reads that fail in a row before phones are sent away to poll. */
const MAX_FAILURES = 10;
/** Vercel allows 1,024 open files and connections in one server. */
const MAX_PHONES = 600;
/** After this, the last version read is too old to greet a new phone with. */
const STALE_MS = 2500;

/** The number that goes up on every public change. */
export async function readVersion(signal?: AbortSignal): Promise<number> {
  const query = db().from("live_version").select("version");
  const { data, error } = await (signal ? query.abortSignal(signal) : query).single();
  if (error) throw new Error(`Could not read the live version: ${error.message}`);
  return Number(data.version);
}

/**
 * The version from a read that starts after this call, so it includes every change already saved.
 * Callers share reads, with at least `gapMs` between them, however many ask.
 */
export function createSharedRead(read: () => Promise<number>, gapMs = 200) {
  let next: Promise<number> | null = null;
  let startedAt = -Infinity;
  return (): Promise<number> => {
    next ??= new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, startedAt + gapMs - Date.now()))).then(() => {
      next = null;
      startedAt = Date.now();
      return read();
    });
    return next;
  };
}
export const currentVersion = createSharedRead(() => readVersion());

interface Phone {
  send: (text: string) => void;
  close: () => void;
}

/** Reads the version twice a second for all connected phones together, and not at all when there are none. */
export function createVersionBroadcast(read: () => Promise<number>) {
  const phones = new Map<Phone, { version: number; sentAt: number; endsAt: number }>();
  let last: { version: number; at: number } | null = null;
  let failures = 0;
  let reading = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const drop = (phone: Phone) => {
    phones.delete(phone);
    try { phone.close(); } catch { /* already gone */ }
  };
  const send = (phone: Phone, text: string) => {
    try { phone.send(text); } catch { phones.delete(phone); }
  };
  const tell = (phone: Phone, version: number, now: number) => {
    const state = phones.get(phone)!;
    if (state.version === version && now - state.sentAt < KEEP_ALIVE_MS) return;
    state.version = version;
    state.sentAt = now;
    send(phone, `data: ${version}\n\n`);
  };

  async function tick() {
    timer = null;
    reading = true;
    const startedAt = Date.now();
    try {
      last = { version: await read(), at: Date.now() };
      failures = 0;
    } catch (e) {
      if (++failures === 1) console.error(e instanceof Error ? e.message : "Could not read the live version");
    }
    reading = false;
    const now = Date.now();
    for (const [phone, { endsAt }] of [...phones]) {
      if (now >= endsAt) {
        send(phone, "event: bye\ndata: 1\n\n");
        drop(phone);
      } else if (failures >= MAX_FAILURES) drop(phone);
      else if (failures === 0 && last) tell(phone, last.version, now);
    }
    if (phones.size > 0) timer = setTimeout(tick, Math.max(0, startedAt + READ_EVERY_MS - now));
    else failures = 0;
  }

  return {
    size: () => phones.size,
    isFull: () => phones.size >= MAX_PHONES,
    /** Call the result when the phone leaves. */
    join(phone: Phone): () => void {
      const now = Date.now();
      phones.set(phone, { version: -1, sentAt: 0, endsAt: now + LIFETIME_MS });
      if (failures === 0 && last && now - last.at < STALE_MS) tell(phone, last.version, now);
      if (!reading && !timer) void tick();
      return () => {
        phones.delete(phone);
        if (phones.size === 0 && timer) {
          clearTimeout(timer);
          timer = null;
          failures = 0;
        }
      };
    },
  };
}
export const versionBroadcast = createVersionBroadcast(() => readVersion(AbortSignal.timeout(READ_TIMEOUT_MS)));
