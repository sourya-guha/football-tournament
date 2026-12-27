// Pretends to be a crowd of phones watching the live page. Only run it against your own site.
// Usage: node scripts/load-test.mjs https://your-site [viewers=150] [seconds=60]
const [base, viewers = "150", seconds = "60"] = process.argv.slice(2);
if (!base) {
  console.error("Usage: node scripts/load-test.mjs https://your-site [viewers=150] [seconds=60]");
  process.exit(1);
}
const url = new URL("/api/live", base);
const end = Date.now() + Number(seconds) * 1000;
const times = [];
const ages = [];
let failed = 0;
let bytes = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await Promise.all(
  Array.from({ length: Number(viewers) }, async () => {
    await sleep(Math.random() * 5000);
    while (Date.now() < end) {
      const start = performance.now();
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        const text = await res.text();
        if (!res.ok) throw new Error(String(res.status));
        times.push(performance.now() - start);
        bytes += text.length;
        ages.push(Date.now() - Date.parse(JSON.parse(text).serverNow));
      } catch {
        failed++;
      }
      await sleep(4500 + Math.random() * 1000);
    }
  }),
);
const at = (list, p) => Math.round(list.sort((a, b) => a - b)[Math.floor((list.length - 1) * p)] ?? 0);
console.log(`${times.length} answered, ${failed} failed, about ${Math.round(bytes / Math.max(1, times.length) / 1024)} KB each before compression`);
console.log(`Time to answer: half within ${at(times, 0.5)} ms, 95% within ${at(times, 0.95)} ms, slowest ${at(times, 1)} ms`);
console.log(`Age of scores on arrival (if both clocks agree): 95% under ${at(ages, 0.95)} ms`);
process.exit(failed > 0 ? 1 : 0);
