document.documentElement.classList.add("js");
const T = {
  NP: { name: "NP Oh Yeah FC", s: "NP Oh Yeah", cap: "Debu", c: "#15171c", i: "#fff", img: "np-oh-yeah", g: "A" },
  KH: { name: "Khela Hobe Syndicate", s: "Khela Hobe", cap: "Hridish", c: "#d81f2a", i: "#fff", img: "khela-hobe", g: "A" },
  RE: { name: "Revengers FC", s: "Revengers", cap: "Tridip", c: "#ffd21f", i: "#06163a", img: "revengers", g: "A" },
  IM: { name: "Inter Mommy", s: "Inter Mommy", cap: "Dipto", c: "#ffffff", i: "#06163a", img: "inter-mommy", g: "B", w: 1 },
  GO: { name: "Gooners FC", s: "Gooners", cap: "Mehraj", c: "#1f3fb8", i: "#fff", img: "gooners", g: "B" },
  CB: { name: "Comeback 11", s: "Comeback 11", cap: "Soham", c: "#5bc4f5", i: "#06163a", img: "comeback-11", g: "B" },
};
const AWARDS = [["winner", "Winner"], ["runner-up", "Runner-up"], ["mvp", "MVP"], ["golden-boot", "Golden Boot"], ["golden-glove", "Golden Glove"], ["playmaker", "Best Playmaker"], ["defender", "Best Defender"], ["motm", "Man of the Match"]];
/** The day: [time, home, away], or [time, what happens]. */
const DAY = [
  ["9:30", "IM", "GO"],
  ["10:05", "KH", "RE"],
  ["10:40", "IM", "CB"],
  ["11:15", "NP", "RE"],
  ["11:50", "CB", "GO"],
  ["12:25", "NP", "IM"],
  ["1:00", "KH", "GO"],
  ["1:35", "Lunch"],
  ["2:20", "RE", "CB"],
  ["2:55", "NP", "KH"],
  ["3:30", "Break"],
  ["3:50", "Qualifier 1"],
  ["4:39", "Eliminator"],
  ["5:38", "Qualifier 2"],
  ["6:37", "Final"]];
const ENDS = { "Qualifier 1": ["1st", "2nd"], Eliminator: ["3rd", "4th"], "Qualifier 2": ["Loser, Q1", "Winner, Elim."], Final: ["Winner, Q1", "Winner, Q2"] };
const DONE = ["2–1", "1–1", "0–2"]; // made-up results; match 4 is live
/** All 13 matches as cards. `plain` gives rows that are not links. */
function fixtures(withBreaks) {
  let n = 0; return DAY.map(([t, a, b]) => {
    if (!b && !ENDS[a]) return withBreaks ? `<p class="pause">${a}<span>${t}</span></p>` : "";
    n++; const live = n === 4, end = ENDS[a], side = (k) => (end ? `<span>${k}</span>` : k === a ? `<span>${shirt(k, 30)}${T[k].name}</span>` : `<span>${T[k].name}${shirt(k, 30)}</span>`), ink = (k) => (end ? "#fff" : T[k].i), full = (k, o) => (end ? o : T[k].c), col = (k) => (end ? "#1657e0" : T[k].w ? "#cfdcf2" : T[k].c);
    return `<a class="fx${live ? " now" : ""}" href="match.html" style="--c:${col(a)};--d:${col(b)};--ch:${full(a, "#1657e0")};--ca:${full(b, "#0d2659")};--ih:${ink(a)};--ia:${ink(b)}">${side(end ? end[0] : a)}<time>${DONE[n - 1] ?? (live ? '<span class="live">Live</span>' : t)}<small>${end ? a : `Match ${n}`}</small></time>${side(end ? end[1] : b)}</a>`;
  }).join("");
}
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const vars = (k) => `--c:${T[k].c};--i:${T[k].i}`;
/** `on` is the ground behind the shirt, so that white shows on white and black on navy. */
const shirt = (k, size = 26, on = "light") => `<svg class="shirt" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M10.5 3 1.5 7.6l2.7 7.2 3.3-1.2V29h17V13.6l3.3 1.2 2.7-7.2-9-4.6a5.7 5.7 0 0 1-11 0z" fill="${T[k].c}" stroke="${on === "light" ? "#06163a" : "#fff"}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const P = { home: "M3 11 12 4l9 7v9h-6v-6H9v6H3z", table: "M4 5h16M4 10h16M4 15h16M4 20h16M9 5v15", matches: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4", teams: "M8.5 4 3 7l2 5 2-1v9h10v-9l2 1 2-5-5.5-3a3.5 3.5 0 0 1-7 0z", more: "M5 12h.01M12 12h.01M19 12h.01",
  ball: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8l3.6 2.7-1.4 4.3H9.8L8.4 10.7zM12 8V3.500M15.600 10.700l4.300-1.400M14.200 15l2.700 3.800M9.800 15l-2.700 3.800M8.400 10.700 4.100 9.300" };
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === "more" ? 3.5 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const CREDIT = "An initiative of MB22 Batch, RKMV";

function shell(page) {
  const all = [["home.html", "Home", "home"], ["home.html#table", "Table", "table"], ["match.html", "Matches", "matches"], ["teams.html", "Teams", "teams"], ["awards.html", "Awards"], ["gallery.html", "Gallery"], ["login.html", "Log in"]];
  const cur = (l) => (l === page ? ' aria-current="page"' : "");
  document.body.insertAdjacentHTML("afterbegin", `<header class="top"><div class="wrap"><a class="brand" href="home.html"><img src="img/crest.webp" alt=""><span>Boots &amp; Brotherhood Cup</span></a><nav aria-label="Main">${all.map(([h, l]) => `<a href="${h}"${cur(l)}>${l}</a>`).join("")}</nav></div></header>`);
  document.body.insertAdjacentHTML("beforeend", `<footer class="navy foot wrap"><img src="img/crest.webp" alt=""><p class="credit">${CREDIT}</p><p class="muted">Boots &amp; Brotherhood Cup, Season 1. 1 January 2027.</p></footer>
  <nav class="bar" aria-label="Main">${all.slice(0, 4).map(([h, l, i]) => `<a href="${h}"${cur(l)}>${icon(i)}${l}</a>`).join("")}<button type="button"${["Awards", "Gallery", "Log in"].includes(page) ? ' aria-current="true"' : ""}>${icon("more")}More</button></nav>
  <dialog class="sheet" aria-label="More pages"><a href="awards.html">Awards</a><a href="gallery.html">Gallery</a><a href="teams.html#rules">Rules</a><a href="login.html">Log in</a></dialog>`);
  $(".bar button").onclick = () => $(".sheet").showModal();
  $(".sheet").onclick = (e) => e.target === e.currentTarget && e.currentTarget.close();
  motion();
}
function motion() {
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); } }), { threshold: .15 });
  $$(".rise,.tro").forEach((el) => seen.observe(el));
  if (calm) return;
  $$(".tro:not(.cup)").forEach((el) => {
    let x0 = 0; el.onpointerdown = (e) => { x0 = e.clientX; el.dataset.drag = ""; }; el.ondragstart = () => false;
    el.onclick = (e) => { if (el.dataset.drag) e.preventDefault(); }; // a drag must not open the link
    el.onpointermove = (e) => { if (e.buttons && Math.abs(e.clientX - x0) > 8) el.dataset.drag = 1; const r = el.getBoundingClientRect(); el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - .5) * 16}deg`); el.style.setProperty("--rx", `${(.5 - (e.clientY - r.top) / r.height) * 12}deg`); };
    el.onpointerleave = el.onpointerup = el.onpointercancel = (e) => { if (e.type === "pointerup" && e.pointerType === "mouse") return; el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); };
  });
  parade(); meet();
  const pitch = $(".hero .pitch"); // the stadium moves slower than the page
  if (pitch) addEventListener("scroll", () => requestAnimationFrame(() => { pitch.style.transform = `translateY(${Math.min(scrollY, 900) * .3}px) scale(1.06)`; }), { passive: true });
}
/** The matches move left without stopping, one card every 7 seconds, and start again after the last.
    They wait while a mouse or the keyboard is on them, follow a finger, and stop with the Pause button. */
function parade() {
  const row = $(".glide .row"); if (!row) return; const track = $(".track", row), button = $("#pause"), PACE = 7000;
  const cards = [...track.children], copy = cards.map((c) => { const k = c.cloneNode(true); k.setAttribute("aria-hidden", "true"); k.tabIndex = -1; return k; }); track.append(...copy);
  let run, loop, stopped = false, held = false, over = false, focus = false, x0 = 0, x = 0, dragged = false;
  const total = cards.length * PACE, turn = (t) => ((t % total) + total) % total, update = () => (stopped || held || over || focus ? run.pause() : run.play());
  const fit = () => { const t = run ? run.currentTime : cards.findIndex((c) => c.matches(".now")) * PACE; run?.cancel(); loop = copy[0].offsetLeft - cards[0].offsetLeft; run = track.animate([{ transform: "none" }, { transform: `translateX(${-loop}px)` }], { duration: total, iterations: Infinity }); run.currentTime = turn(t); update(); };
  row.classList.add("on"); button.hidden = false; fit(); let w = innerWidth; addEventListener("resize", () => { if (w !== innerWidth) { w = innerWidth; fit(); } });
  button.onclick = () => { stopped = !stopped; button.textContent = stopped ? "Play" : "Pause"; update(); };
  row.onpointerenter = (e) => { if (e.pointerType === "mouse") { over = true; update(); } }; row.onpointerleave = () => { over = false; update(); };
  row.onpointerdown = (e) => { if (e.button) return; held = true; dragged = false; x0 = x = e.clientX; update(); };
  addEventListener("pointermove", (e) => { if (!held) return; if (Math.abs(e.clientX - x0) > 8) dragged = true; run.currentTime = turn(run.currentTime - (e.clientX - x) / loop * total); x = e.clientX; });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => { if (held) { held = false; update(); } });
  row.ondragstart = () => false; row.addEventListener("click", (e) => { if (dragged) e.preventDefault(); }, true); // a swipe must not open a match
  row.addEventListener("focusin", (e) => { const i = cards.indexOf(e.target); if (i < 0 || !e.target.matches(":focus-visible")) return; focus = true; row.scrollLeft = 0; run.currentTime = i * PACE; update(); });
  row.addEventListener("focusout", () => { focus = false; update(); });
}
/** In the day's list, the two teams come in from opposite sides and meet at the time. */
function meet() {
  const rows = $$(".day .fx"); if (!rows.length) return;
  const move = () => rows.forEach((r) => { const y = r.getBoundingClientRect().top / innerHeight; if (y < -.3 || y > 1.3) return; const k = Math.max(0, Math.min(1, (y - .62) / .36)); r.style.setProperty("--in", (k * k).toFixed(3)); });
  move(); addEventListener("resize", move); addEventListener("scroll", () => requestAnimationFrame(move), { passive: true });
}
const board = (h, a, s, state, events, played = [100, 34]) => `<div class="board"><p class="state">${state}</p><div class="halves">
  ${[["h", h, s[0]], ["a", a, s[1]]].map(([x, k, n]) => `<div class="half ${x}" style="${vars(k)}"><span class="mark">${shirt(k, 400, T[k].i === "#fff" ? "dark" : "light")}</span><b>${T[k].name}</b><span class="big" aria-label="${T[k].name} ${n}"><span>${n}</span></span><i class="sweep"></i></div>`).join("")}</div>
  <div class="rail" role="img" aria-label="Match timeline"><div class="t"><i style="transform:scaleX(${played[0] / 100})"></i></div><div class="t"><i style="transform:scaleX(${played[1] / 100})"></i></div><span class="ht">HT</span>${events.map(([x, at, t, who]) => `<span class="e ${x}" style="left:${at}%">${icon("ball")}${who} ${t}</span>`).join("")}</div></div>`;
/** The winner's cup is a still of its 3D model; the others are the real photos. */
const picture = (kind) => `img/${kind === "winner" ? "winner-night" : kind}.webp`;
const trophy = ([img, name], who = "To be announced", more = "") => `<a class="tro" href="awards.html"><img src="${picture(img)}" alt=""><div><h3>${name}</h3><p class="${who === "To be announced" ? "" : "who"}">${who}</p>${more}</div></a>`;
/** Rows slide to their new places instead of jumping. */
function reorder(body, draw) {
  const was = new Map($$("tr", body).map((r) => [r.dataset.k, [r.getBoundingClientRect().top, +$(".pos", r).textContent]]));
  draw();
  $$("tr", body).forEach((r) => { const [y, p] = was.get(r.dataset.k); const d = y - r.getBoundingClientRect().top;
    if (d && !calm) r.animate([{ transform: `translateY(${d}px)`, zIndex: p > +$(".pos", r).textContent ? 2 : 1 }, { transform: "none" }], { duration: 800, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (p > +$(".pos", r).textContent) r.classList.add("up"); });
}
