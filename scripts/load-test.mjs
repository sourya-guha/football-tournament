// Pretends to be a crowd of phones watching the live page: each holds the stream open and fetches the score when
// the version changes, or asks every 5 seconds if the stream is off or fails. Only run it against your own site.
// Usage: node scripts/load-test.mjs https://your-site [viewers=150] [seconds=60] [--poll]
// Record a goal or two while it runs, to see changes arrive. --poll leaves the stream out.
const args = process.argv.slice(2);
const pollOnly = args.includes("--poll");
const [base, viewers = "150", seconds = "60"] = args.filter((a) => a !== "--poll");
if (!base) {
  console.error("Usage: node scripts/load-test.mjs https://your-site [viewers=150] [seconds=60] [--poll]");
  process.exit(1);
}
const live = new URL("/api/live", base);
const streamUrl = new URL("/api/live/stream", base);
const end = Date.now() + Number(seconds) * 1000;
const times = [];
const ages = [];
const firstHeard = new Map();
const delays = [];
const cache = {};
let failed = 0;
let bytes = 0;
let streaming = 0;
let mostStreaming = 0;
let streamFailures = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

async function fetchScore(version) {
  const url = new URL(live);
  if (version) url.searchParams.set("v", version);
  const start = performance.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    if (!res.ok) throw new Error(String(res.status));
    times.push(performance.now() - start);
    bytes += text.length;
    ages.push(Date.now() - Date.parse(JSON.parse(text).serverNow));
    const hit = res.headers.get("x-vercel-cache") ?? "no Vercel cache";
    cache[hit] = (cache[hit] ?? 0) + 1;
  } catch {
    failed++;
  }
}

/** Until the stream ends or time is up. False if it never worked. */
async function watchStream() {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), end - Date.now());
  let last = null;
  let open = false;
  try {
    const res = await fetch(streamUrl, { signal: stop.signal });
    if (!res.ok || !res.body) throw new Error(String(res.status));
    open = true;
    mostStreaming = Math.max(mostStreaming, ++streaming);
    const decoder = new TextDecoder();
    let rest = "";
    for await (const chunk of res.body) {
      const messages = (rest + decoder.decode(chunk, { stream: true })).split("\n\n");
      rest = messages.pop();
      for (const message of messages) {
        if (message.startsWith("event: off")) return false;
        const version = /^data: (\d+)$/m.exec(message)?.[1];
        if (message.startsWith("event:") || !version || version === last) continue;
        const isNews = last !== null;
        last = version;
        if (!isNews) continue;
        if (!firstHeard.has(version)) firstHeard.set(version, Date.now());
        delays.push(Date.now() - firstHeard.get(version));
        await sleep(Math.random() * 700);
        await fetchScore(version);
      }
    }
    return true;
  } catch {
    if (!stop.signal.aborted) streamFailures++;
    return open;
  } finally {
    clearTimeout(timer);
    if (open) streaming--;
  }
}

await Promise.all(
  Array.from({ length: Number(viewers) }, async () => {
    await sleep(Math.random() * 5000);
    await fetchScore();
    let useStream = !pollOnly;
    while (Date.now() < end) {
      if (useStream) {
        useStream = await watchStream();
        await sleep(Math.min(Math.random() * 3000, end - Date.now()));
      } else {
        await sleep(4500 + Math.random() * 1000);
        if (Date.now() < end) await fetchScore();
      }
    }
  }),
);
const at = (list, p) => Math.round(list.sort((a, b) => a - b)[Math.floor((list.length - 1) * p)] ?? 0);
console.log(`${times.length} answered, ${failed} failed, about ${Math.round(bytes / Math.max(1, times.length) / 1024)} KB each before compression`);
console.log(`Time to answer: half within ${at(times, 0.5)} ms, 95% within ${at(times, 0.95)} ms, slowest ${at(times, 1)} ms`);
console.log(`Age of scores on arrival (if both clocks agree): 95% under ${at(ages, 0.95)} ms`);
console.log(`Cache: ${Object.entries(cache).map(([k, n]) => `${k} ${n}`).join(", ")}`);
if (!pollOnly) {
  console.log(`Streams: up to ${mostStreaming} open at once, ${streamFailures} failed`);
  console.log(firstHeard.size ? `${firstHeard.size} changes heard. 95% of phones heard within ${at(delays, 0.95)} ms of the first one` : "No change happened while this ran, so nothing was sent");
}
process.exit(failed > 0 || (!pollOnly && streamFailures > 0) ? 1 : 0);
