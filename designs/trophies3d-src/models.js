/* The eight trophies, shaped after the photos. Each function returns a group standing on y = 0; build() centres and sizes it. */
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const gold = (o = {}) => new T.MeshStandardMaterial({ color: "#a87f62", metalness: 1, roughness: .32, ...o });
const mesh = (g, m, y = 0) => { const x = new T.Mesh(g, m); x.position.y = y; return x; };
const lathe = (pts, m) => new T.Mesh(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 96), m);

/** Leaves and scrolls pressed into the bowl. */
function engraving() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d");
  x.fillStyle = "#555"; x.fillRect(0, 0, 1024, 256); x.lineCap = "round"; x.filter = "blur(3px)";
  for (let i = 0; i < 8; i++) {
    const m = i * 128 + 64;
    for (const [w, s] of [[20, "#999"], [9, "#fff"]]) {
      x.lineWidth = w; x.strokeStyle = s;
      for (const d of [-1, 1]) { x.beginPath(); x.moveTo(m, 226); x.bezierCurveTo(m + d * 74, 190, m + d * 52, 74, m + d * 12, 104); x.stroke(); x.beginPath(); x.moveTo(m + d * 34, 176); x.quadraticCurveTo(m + d * 62, 120, m + d * 48, 52); x.stroke(); }
      x.beginPath(); x.moveTo(m, 220); x.lineTo(m, 60); x.stroke();
    }
  }
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
}

function winnerHandle() {
  const g = new T.Group(), m = gold({ roughness: .3 }), v = (x, y) => new T.Vector3(x, y, 0);
  const rod = (pts, r) => { const t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, r, 12), m); t.scale.z = 1.5; g.add(t); };
  const leaf = (x, y, len, w, a) => { const e = new T.Mesh(new T.SphereGeometry(1, 20, 14), m); e.scale.set(len / 2, w / 2, .09); e.position.set(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, 0); e.rotation.z = a; g.add(e); };
  rod([v(1.2, 6.75), v(1.5, 7.15), v(1.72, 7.75), v(2.15, 8.2), v(2.6, 8.3)], .085);
  rod([v(1.3, 7.2), v(1.75, 7.1), v(2.15, 7.45), v(2.5, 8.05)], .07);
  rod([v(1.05, 6.45), v(1.6, 6.5), v(1.95, 6.35), v(1.85, 6.0), v(1.35, 5.95)], .075);
  rod([v(1.2, 5.9), v(1.8, 5.85), v(2.1, 5.45), v(1.85, 4.95), v(1.35, 4.9), v(.9, 5.15)], .075);
  for (let i = 0; i < 9; i++) leaf(2.42, 8.12, .95 - Math.abs(i - 4) * .045, .2, -.75 + i * .27); // the shell at the top
  for (const [x, y, a] of [[1.62, 6.5, .12], [1.72, 6.22, -.25], [1.6, 5.86, .1], [1.78, 5.62, -.5], [1.7, 5.25, -1]]) leaf(x, y, .72, .2, a);
  for (const [x, y] of [[1.5, 5.45], [1.62, 7.42]]) { const r = new T.Mesh(new T.TorusGeometry(.17, .055, 10, 28), m); r.position.set(x, y, 0); g.add(r); }
  return g;
}

function winner() {
  const g = new T.Group(), black = new T.MeshStandardMaterial({ color: "#2a181c", metalness: 0, roughness: .6, envMapIntensity: .12 });
  for (const [a, b, h, y, n] of [[1.86, 1.86, .3, .15, 8], [1.62, 1.86, .16, .38, 8], [1.6, 1.6, 1.85, 1.38, 8], [1.36, 1.6, .16, 2.38, 8], [1.24, 1.24, .95, 2.92, 72]]) {
    const o = mesh(new T.CylinderGeometry(a, b, h, n), n === 8 ? Object.assign(black.clone(), { flatShading: true }) : black, y); o.rotation.y = Math.PI / 8; g.add(o);
  }
  g.add(lathe([[0, 3.4], [1.06, 3.4], [1.1, 3.46], [1.1, 3.54], [1, 3.6], [1.02, 3.68], [.96, 3.76], [.9, 3.78], [.9, 3.86], [.74, 4.02], [.54, 4.26], [.4, 4.5], [.33, 4.6], [.47, 4.68], [.5, 4.76], [.47, 4.84], [.34, 4.92], [.42, 4.98]], gold()));
  g.add(lathe([[.42, 4.98], [.78, 5.1], [1.06, 5.32], [1.22, 5.6], [1.27, 5.9], [1.22, 6.15], [1.12, 6.34]], gold({ bumpMap: engraving(), bumpScale: 3.5, roughness: .26 })));
  g.add(lathe([[1.12, 6.34], [1.16, 6.38], [1.05, 6.46], [1.02, 6.62], [1.08, 6.8], [1.24, 6.94], [1.32, 6.96], [1.34, 7.02], [1.3, 7.06], [1.3, 7.46], [1.38, 7.48], [1.41, 7.55], [1.38, 7.62], [1.28, 7.64]], gold()));
  const lid = [[1.28, 7.64]]; for (let i = 0; i < 6; i++) { const r = 1.26 - i * .125, y = 7.66 + i * .165; lid.push([r, y], [r + .015, y + .06], [r - .02, y + .12], [r - .1, y + .15]); }
  lid.push([.5, 8.68], [.42, 8.8], [.42, 8.98], [.54, 9.02], [.56, 9.09], [.5, 9.14], [.36, 9.16], [.36, 9.42], [.4, 9.44], [.4, 9.5], [.2, 9.53], [.12, 9.62], [.12, 9.78], [.22, 10], [.31, 10.2], [.32, 10.3], [.27, 10.42], [.14, 10.5], [.1, 10.58], [.13, 10.66], [.08, 10.76], [0, 10.78]);
  g.add(lathe(lid, gold({ roughness: .26 })));
  const right = winnerHandle(), left = winnerHandle(); left.rotation.y = Math.PI; g.add(right, left);
  return g;
}

/* ---------- Shared parts ---------- */
const V = (x, y, z = 0) => new T.Vector3(x, y, z);
const darkStone = () => new T.MeshStandardMaterial({ color: "#2a181c", metalness: 0, roughness: .6, envMapIntensity: .12 });
const tube = (pts, r, m, seg = 48) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), seg, r, 10), m);
const ellipsoid = (rx, ry, rz, m) => { const e = new T.Mesh(new T.SphereGeometry(1, 20, 14), m); e.scale.set(rx, ry, rz); return e; };
const block = (w, h) => { const b = new T.Mesh(new RoundedBoxGeometry(w, h, w, 3, .09), darkStone()); b.position.y = h / 2; return b; };
const octagon = (r, h, y = 0) => { const b = new T.Mesh(new T.CylinderGeometry(r, r, h, 8), Object.assign(darkStone(), { flatShading: true })); b.position.y = y + h / 2; b.rotation.y = Math.PI / 8; return b; };
const both = (make) => { const l = make(); l.rotation.y = Math.PI; return [make(), l]; };

/** A turned shape with ridges running up it. */
function fluted(pts, n, depth, m) {
  const o = lathe(pts, m), g = new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), n * 10), p = g.attributes.position, lo = pts[0][1], hi = pts.at(-1)[1];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), fade = Math.min(1, 5 * Math.min(y - lo, hi - y) / (hi - lo)), k = 1 + depth * fade * (Math.abs(Math.cos(Math.atan2(z, x) * n / 2)) - .6); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals(); o.geometry = g; return o;
}

/** A pattern pressed into metal, drawn once and repeated around. */
function pressed(draw, repeat = 1, w = 256, h = 256) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#555"; x.fillRect(0, 0, w, h); x.lineCap = "round"; x.filter = "blur(1.5px)"; x.strokeStyle = "#fff"; x.fillStyle = "#fff"; draw(x, w, h);
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.x = repeat; t.anisotropy = 8; return t;
}

function star(R, d, m) {
  const p = [], q = (i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * .42 : R; return [Math.cos(a) * r, Math.sin(a) * r, 0]; };
  for (let i = 0; i < 10; i++) p.push(...q(i), ...q(i + 1), 0, 0, d, ...q(i + 1), ...q(i), 0, 0, -d);
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return new T.Mesh(g, m);
}

/** A football: a ball with the seams of 12 pentagons and 20 hexagons. */
function football(R, m, seam = .018) {
  const g = new T.Group(), f = (1 + Math.sqrt(5)) / 2, v = []; g.add(new T.Mesh(new T.SphereGeometry(R, 72, 48), m));
  for (const a of [-1, 1]) for (const b of [-f, f]) v.push(V(0, a, b), V(a, b, 0), V(b, 0, a));
  const near = (i) => v.map((_, j) => j).filter((j) => j !== i && v[i].distanceTo(v[j]) < 2.1), cut = (i, j) => v[i].clone().lerp(v[j], 1 / 3), line = gold({ roughness: .45, color: "#5b3a26" });
  const arc = (a, b) => g.add(tube([0, .25, .5, .75, 1].map((t) => a.clone().lerp(b, t).setLength(R * 1.002)), R * seam, line, 10));
  v.forEach((_, i) => { const n = near(i); n.forEach((j) => { if (i < j) arc(cut(i, j), cut(j, i)); n.forEach((k) => { if (j < k && v[j].distanceTo(v[k]) < 2.1) arc(cut(i, j), cut(i, k)); }); }); });
  return g;
}

/** Turns a formula (below 0 inside, above 0 outside) into a smooth surface. Used for the glove and the boot. */
function sculpt(f, lo, hi, step, m) {
  const n = lo.map((l, a) => Math.ceil((hi[a] - l) / step) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), val = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(val.length).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) val[at(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, c >> 1 & 1, c >> 2 & 1]), edges = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const d = corner.map(([x, y, z]) => val[at(i + x, j + y, k + z)]), s = [0, 0, 0]; let c = 0;
    for (const [a, b] of edges) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); for (let q = 0; q < 3; q++) s[q] += corner[a][q] + t * (corner[b][q] - corner[a][q]); c++; }
    if (!c) continue; const x = lo[0] + (i + s[0] / c) * step, y = lo[1] + (j + s[1] / c) * step, z = lo[2] + (k + s[2] / c) * step, e = step * .6;
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); const g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); nor.push(g.x, g.y, g.z);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let a = 0; a < 3; a++) {
    const p = [i, j, k], r = [i, j, k]; r[a]++; const v0 = val[at(...p)] < 0, v1 = val[at(...r)] < 0; if (v0 === v1) continue;
    const u = (a + 1) % 3, w = (a + 2) % 3, q = [[-1, -1], [0, -1], [0, 0], [-1, 0]].map(([x, y]) => { const c = [i, j, k]; c[u] += x; c[w] += y; return id[at(...c)]; }); if (!v0) q.reverse(); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return new T.Mesh(g, m);
}
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const capsule = (x, y, z, a, b, r0, r1) => { const d = b.map((v, i) => v - a[i]), t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - r0 - (r1 - r0) * t; };
/** A smooth curve through [x, y] points. */
const profile = (pts) => (x) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const p = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))], [x1, y1] = p(i), [x2, y2] = p(i + 1), h = x2 - x1, t = Math.max(0, Math.min(1, (x - x1) / h)), s = (j) => { const a = p(j - 1), b = p(j + 1); return b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]) * h; }; return (2 * t ** 3 - 3 * t * t + 1) * y1 + (t ** 3 - 2 * t * t + t) * s(i) + (3 * t * t - 2 * t ** 3) * y2 + (t ** 3 - t * t) * s(i + 1); };

/* ---------- The other seven ---------- */
function runnerUp() {
  const g = new T.Group(), m = gold(), leafy = gold({ roughness: .36 }); g.add(octagon(1.45, .25), octagon(1.32, 1.85, .25));
  g.add(lathe([[0, 2.1], [1, 2.1], [1.04, 2.2], [.98, 2.3], [1, 2.38], [.9, 2.46]], m), fluted([[.88, 2.46], [.8, 2.75], [.6, 3.05]], 24, .1, m), lathe([[.6, 3.05], [.42, 3.4], [.31, 3.8], [.29, 4], [.42, 4.05], [.44, 4.13], [.3, 4.2]], m));
  const net = pressed((x, w, h) => { x.lineWidth = 16; for (const d of [-1, 1]) for (let i = -2; i < 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128 + d * 128, h); x.stroke(); } }, 9), weave = pressed((x, w, h) => { x.lineWidth = 26; for (const o of [0, 128, 256]) { x.beginPath(); x.moveTo(o - 128, 200); x.quadraticCurveTo(o - 40, 20, o + 90, 60); x.stroke(); x.beginPath(); x.moveTo(o - 128, 50); x.quadraticCurveTo(o, 220, o + 100, 200); x.stroke(); } }, 8);
  g.add(lathe([[.3, 4.2], [.62, 4.42], [.98, 4.85], [1.16, 5.3], [1.22, 5.6]], gold({ bumpMap: net, bumpScale: 4 })), lathe([[1.22, 5.6], [1.27, 5.64], [1.22, 5.7], [1.24, 6.1], [1.29, 6.14], [1.25, 6.2]], gold({ bumpMap: weave, bumpScale: 4 })), fluted([[1.25, 6.2], [1.36, 6.26], [1.36, 6.82], [1.25, 6.88]], 44, .06, m));
  g.add(lathe([[1.25, 6.88], [1.27, 7.3], [1.4, 7.34], [1.42, 7.42], [1.36, 7.48], [1.22, 7.52], [1.2, 7.6], [1.02, 7.68], [1, 7.78], [.8, 7.88], [.72, 7.98], [.46, 8.02], [.44, 8.4], [.36, 8.46], [.34, 8.7], [.42, 8.74], [.2, 8.8], [0, 8.8]], m));
  // the wreath and its round badge
  const cy = 10.05; const badge = lathe([[0, .1], [.62, .1], [.66, .15], [.7, .1]], gold({ roughness: .5 })); for (const s of [1, -1]) { const b = badge.clone(); b.rotation.x = s * Math.PI / 2; b.position.y = cy; g.add(b); }
  for (let i = 0; i < 40; i++) { const a = i * Math.PI / 20, r = ellipsoid(.13, .028, .09, m); r.position.set(Math.cos(a) * .82, cy + Math.sin(a) * .82, 0); r.rotation.z = a; g.add(r); }
  for (const s of [-1, 1]) { const at = (t) => { const a = -Math.PI / 2 + s * t; return [Math.cos(a) * 1.12, cy + Math.sin(a) * 1.12, a + s * Math.PI / 2]; }; g.add(tube([.05, .6, 1.2, 1.8, 2.4].map((t) => V(...at(t).slice(0, 2))), .05, m)); for (let i = 0; i < 9; i++) for (const o of [-1, 1]) { const [x, y, a] = at(.3 + i * .27), l = ellipsoid(.27, .1, .07, leafy), b = a + o * s * .55; l.position.set(x + Math.cos(b) * .2, y + Math.sin(b) * .2, o * .04); l.rotation.z = b; g.add(l); } }
  // the wings
  g.add(...both(() => { const w = new T.Group(), o = new T.Shape(); o.moveTo(2.85, 8.05); o.quadraticCurveTo(2.75, 6.7, 2.15, 5.7); o.quadraticCurveTo(1.85, 5.1, 1.75, 4.3); o.lineTo(1.4, 4.55); o.quadraticCurveTo(1.6, 5.4, 1.8, 6.2); o.quadraticCurveTo(1.9, 7, 1.95, 7.5); o.closePath();
    const panel = new T.Mesh(new T.ExtrudeGeometry(o, { depth: .1, bevelThickness: .03, bevelSize: .03, bevelSegments: 2 }), leafy); panel.position.z = -.05; w.add(panel); for (let i = 0; i < 10; i++) { const t = i / 9, f = new T.Mesh(new RoundedBoxGeometry(1.05 - t * .55, .14, .24, 2, .05), leafy); f.position.set(2.47 - t * .92 + .1 * Math.sin(t * 3), 7.62 - t * 2.9, 0); f.rotation.z = .5 - t * .2; w.add(f); }
    w.add(tube([V(2.85, 8.05), V(2.65, 7.1), V(2.15, 6), V(1.75, 5.1), V(1.62, 4.35)], .085, m), tube([V(2.2, 7.6), V(1.95, 6.95), V(1.75, 6.2), V(1.55, 5.4), V(1.4, 4.6)], .085, m)); const r = new T.Mesh(new T.TorusGeometry(.2, .065, 10, 28), m); r.position.set(1.52, 6.65, 0); w.add(r); return w; }));
  return g;
}

function mvp() {
  const g = new T.Group(), b = football(2.5, gold({ roughness: .17 }), .013); b.position.y = 4.65; b.rotation.set(.35, .3, .1); g.add(b);
  const rock = new T.IcosahedronGeometry(1, 11).toNonIndexed(), p = rock.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.5; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), q = [v.x, v.y, v.z].map((c) => Math.round(c * 1000) / 1000), k = .9 + .2 * h(...q) + .06 * Math.sin(v.x * 9 + v.z * 7); v.multiplyScalar(k); p.setXYZ(i, v.x * 2.42, Math.max(.28, 1.35 + v.y * 1.25), v.z * 2.42); }
  rock.computeVertexNormals(); g.add(new T.Mesh(rock, gold({ color: "#c79a5e", roughness: .24 })), lathe([[0, 0], [2.3, 0], [2.36, .08], [2.36, .3], [2.28, .4], [0, .4]], gold())); return g;
}

function goldenBoot() {
  const g = new T.Group(), m = gold({ roughness: .36 }), L = 5.2; g.add(block(2.9, 2.6));
  g.add(lathe([[0, 2.6], [.95, 2.6], [.97, 2.68], [.86, 2.76], [.95, 2.86], [.95, 3], [.84, 3.08], [.93, 3.18], [.93, 3.32], [.82, 3.4], [.9, 3.5], [.9, 3.62], [.76, 3.72], [.5, 4.1], [.3, 4.4], [.26, 4.75], [0, 4.8]], gold()));
  const top = profile([[0, 2.25], [.3, 2.65], [1.05, 2.08], [1.8, 2.22], [2.5, 1.85], [3.4, 1.35], [4.3, 1.02], [4.95, .75], [5.2, .5]]), bottom = profile([[0, .5], [.35, .12], [1.5, .2], [2.4, .08], [4, 0], [4.9, .16], [5.2, .36]]), wide = profile([[0, .1], [.22, .46], [.9, .6], [1.8, .58], [3, .78], [4, .84], [4.75, .62], [5.05, .36], [5.2, .1]]), soft = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const boot = (x, y, z) => {
    if (x <= 0 || x >= L) return .1 + Math.max(-x, x - L); const b = bottom(x), t = top(x), hh = (t - b) / 2, q = (y - b) / (t - b), w = wide(x) * (1 - .38 * Math.max(0, Math.min(1.2, q)) ** 2);
    let f = ((Math.abs(z) / w) ** 2.5 + Math.abs(2 * q - 1) ** 2.5) ** .4 - 1; f *= Math.min(w, hh);
    const s = ((x - y * .55) * 3.1) % 1, band = x > 1.9 && x < 3.5 && q > .22 && q < .8 ? soft(.3, .42, s) * (1 - soft(.68, .8, s)) : 0; f -= .055 * band + .05 * (1 - soft(.1, .16, q)); // raised strips and the edge of the sole
    return Math.max(f, -(Math.hypot((x - 1.02) / .74, (y - 2.45) / 1.15, z / .37) - 1) * .37);
  };
  const shoe = new T.Group(); shoe.add(sculpt(boot, [-.15, -.15, -1.05], [5.35, 2.95, 1.05], .055, m));
  for (let i = 0; i < 6; i++) { const x = 1.95 + i * .23, y = top(x) + .015; shoe.add(tube([V(x - .02, y - .1, -.2), V(x, y - .035, -.1), V(x, y - .02, 0), V(x, y - .035, .1), V(x - .02, y - .1, .2)], .04, gold(), 14)); }
  for (const [x, z] of [[.5, -.3], [.5, .3], [1.1, -.36], [1.1, .36], [3, -.52], [3, .52], [3.8, -.55], [3.8, .55], [4.5, -.36], [4.5, .36]]) { const s = new T.Mesh(new T.CylinderGeometry(.15, .1, .34, 14), m); s.position.set(x, bottom(x) - .1, z); shoe.add(s); }
  const ball = football(.98, gold({ roughness: .24 }), .018); ball.position.set(4.95, 1.72, 0); ball.rotation.set(.4, .3, 0); shoe.add(ball);
  const tilt = -.62, c = Math.cos(tilt), s = Math.sin(tilt); shoe.rotation.z = tilt; shoe.position.set(-(2 * c - .15 * s), 4.75 - (2 * s + .15 * c), 0); g.add(shoe); return g;
}

function goldenGlove() {
  const g = new T.Group(), m = gold({ roughness: .22 }); g.add(block(3.1, 2.4));
  const fingers = [[[-.95, .75, 0], [-1.62, 2.35, .08], .36, .3], [[-.5, 1, 0], [-.85, 3.35, .04], .39, .33], [[.08, 1.05, 0], [.08, 3.85, 0], .41, .35], [[.68, .95, 0], [1.02, 3.35, .04], .4, .34], [[.55, -.75, .1], [2.05, 1.55, .3], .5, .33]];
  const glove = (x, y, z) => { const a = Math.max(Math.abs(x) - (.82 + .1 * y), 0), b = Math.max(Math.abs(y + .1) - .85, 0); let f = Math.hypot(a, b, z * 1.15) - .52; for (const [p, q, r0, r1] of fingers) f = melt(f, capsule(x, y, z, p, q, r0, r1), .3); f = melt(f, Math.max(Math.hypot(x / 1.02, z / .78) * .8 - .7, Math.abs(y + 1.55) - .55), .35);
    return f + .1 * Math.exp(-((x + .1) ** 2 * 1.6 + (y - .05) ** 2 * 1.4)) * (z > 0 ? 1 : 0) - .1 * Math.exp(-((x - .75) ** 2 + (y + .5) ** 2) * 3) * (z > 0 ? 1 : 0); };
  const hand = sculpt(glove, [-2.2, -2.2, -1.1], [2.7, 4.4, 1.1], .075, m); hand.position.y = 5.35; g.add(hand);
  const cuff = lathe([[0, 2.4], [1.1, 2.4], [1.13, 2.5], [1.02, 2.6], [.96, 2.68], [1, 2.76], [.97, 3.4], [1.03, 3.46], [1.03, 3.56], [.96, 3.62], [.86, 3.72], [0, 3.72]], gold()); cuff.scale.z = .82; g.add(cuff); return g;
}

function playmaker() {
  const g = new T.Group(), m = gold(); g.add(octagon(1.62, 2.1), lathe([[0, 2.1], [1.5, 2.1], [1.5, 2.2], [0, 2.2]], darkStone()));
  g.add(lathe([[0, 2.2], [1.15, 2.2], [1.17, 2.32], [1.02, 2.42], [.98, 2.6], [.72, 2.72], [.62, 2.8], [.52, 3.3], [.46, 3.75], [.56, 3.8], [.56, 3.9], [.44, 3.96], [.46, 4.3], [.58, 4.7], [.4, 4.78], [0, 4.78]], m));
  const cy = 6.55, R = 2.3; const band = lathe([[R - .13, -.24], [R + .13, -.24], [R + .16, 0], [R + .13, .24], [R - .13, .24], [R - .1, 0], [R - .13, -.24]], m); band.rotation.x = Math.PI / 2; band.position.y = cy; g.add(band);
  const globe = new T.Group(); globe.add(new T.Mesh(new T.SphereGeometry(1.72, 64, 44), gold({ roughness: .17 }))); const line = gold({ color: "#5b3a26", roughness: .45 }); for (const [x, y] of [[Math.PI / 2, 0], [0, 0], [0, Math.PI / 2]]) { const t = new T.Mesh(new T.TorusGeometry(1.722, .028, 8, 90), line); t.rotation.set(x, y, 0); globe.add(t); } globe.position.y = cy; globe.rotation.y = .5; g.add(globe);
  for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i - 2) * .52, s = star(.52, .2, gold({ roughness: .26 })); s.position.set(Math.cos(a) * (R + .52), cy + Math.sin(a) * (R + .52), 0); s.rotation.z = a - Math.PI / 2; g.add(s); } return g;
}

function defender() {
  const g = new T.Group(), m = gold(), leafy = gold({ roughness: .34, side: T.DoubleSide });
  const scroll = pressed((x, w, h) => { x.lineWidth = 13; for (const o of [0, 128]) { x.beginPath(); x.moveTo(o + 8, 200); x.bezierCurveTo(o + 20, 40, o + 120, 40, o + 96, 130); x.bezierCurveTo(o + 80, 180, o + 40, 150, o + 62, 115); x.stroke(); x.beginPath(); x.moveTo(o + 70, 215); x.quadraticCurveTo(o + 118, 210, o + 120, 160); x.stroke(); } }, 5);
  g.add(lathe([[0, 0], [1.95, 0], [2, .1], [1.98, .25], [1.85, .36], [1.88, .45], [1.75, .55]], m), lathe([[1.7, .55], [1.68, 1.1], [1.66, 1.7], [1.66, 2.05]], gold({ bumpMap: scroll, bumpScale: 5, roughness: .36 })), lathe([[1.66, 2.05], [1.8, 2.1], [1.82, 2.2], [1.72, 2.3], [1.5, 2.34]], m), fluted([[1.5, 2.34], [1.38, 2.6], [1.05, 2.8]], 26, .1, m));
  g.add(lathe([[1.05, 2.8], [1.08, 2.88], [.95, 2.96], [.6, 3.08], [.34, 3.4], [.27, 3.8], [.3, 4.1], [.52, 4.25], [.56, 4.36], [.45, 4.45]], m), fluted([[.45, 4.45], [1.1, 4.62], [1.65, 5.05], [1.95, 5.7], [2.02, 6.4], [1.98, 6.95]], 28, .055, gold({ roughness: .36 })), lathe([[1.98, 6.95], [2.12, 7], [2.14, 7.08], [2.05, 7.14], [1.92, 7.1], [1.9, 6.4], [1.6, 5.2], [.9, 4.75], [0, 4.7]], gold({ side: T.DoubleSide })));
  // the crown of leaves
  const s = new T.Shape(); s.moveTo(-.34, 0); for (const [x, y] of [[-.52, .22], [-.4, .36], [-.56, .55], [-.36, .66], [-.42, .9], [-.2, .95], [-.2, 1.16], [0, 1.4], [.2, 1.16], [.2, .95], [.42, .9], [.36, .66], [.56, .55], [.4, .36], [.52, .22], [.34, 0]]) s.lineTo(x, y);
  const leaf = new T.ExtrudeGeometry(s, { depth: .05, bevelThickness: .05, bevelSize: .04, bevelSegments: 2, curveSegments: 4 });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, h = new T.Group(), l = new T.Mesh(leaf, leafy); l.rotation.x = .16; h.add(l, tube([V(0, .05, .12), V(0, .7, .22), V(0, 1.25, .26)], .045, m, 12)); for (const d of [-1, 1]) { const c = new T.Mesh(new T.TorusGeometry(.17, .055, 8, 22), m); c.position.set(d * .3, .16, .12); h.add(c); } h.position.set(Math.sin(a) * 1.98, 7.08, Math.cos(a) * 1.98); h.rotation.y = a; if (i % 2) h.scale.set(.85, .8, 1); g.add(h); }
  g.add(...both(() => { const h = new T.Group(), curl = (x, y, r, d) => h.add(tube([...Array(12)].map((_, i) => { const a = d * i * .55, q = r * (1 - i / 15); return V(x + Math.cos(a) * q, y + Math.sin(a) * q); }), .065, m)); h.add(tube([V(2, 6.95), V(2.3, 7.3), V(2.75, 7.45), V(3.2, 7.1), V(3.3, 6.45), V(3.05, 5.8), V(2.55, 5.3), V(1.9, 5.1), V(1.4, 4.85)], .12, m)); curl(2.32, 6.85, .24, 1); curl(2.25, 4.85, .24, -1); curl(1.72, 4.62, .2, -1);
    for (const [x, y, a] of [[3.28, 6.3, -1.2], [3.1, 5.85, -1], [2.8, 5.5, -.7], [2.45, 5.25, -.5]]) { const l = ellipsoid(.3, .1, .13, leafy); l.position.set(x + .12, y - .08, 0); l.rotation.z = a; h.add(l); } return h; }));
  return g;
}

function motm() {
  const g = new T.Group(), m = gold({ color: "#cdb56c", roughness: .27 }), face = new T.Group();
  const grain = pressed((x, w, h) => { x.filter = "none"; for (let i = 0; i < 9000; i++) { x.fillStyle = `hsl(0 0% ${30 + Math.random() * 60}%)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, 1, 512, 512);
  const side = () => { const s = new T.Group(); const rim = lathe([[2.62, .16], [2.95, .28], [3.45, .32], [3.72, .24], [3.84, .1], [3.86, 0]], m), dip = lathe([[2.45, .13], [2.52, .19], [2.62, .16]], m); const mid = new T.Mesh(new T.CircleGeometry(2.46, 72), gold({ color: "#c4ae6c", roughness: .5, bumpMap: grain, bumpScale: 3 })); mid.rotation.x = -Math.PI / 2; mid.position.y = .13; s.add(rim, dip, mid);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 2, st = star(.42, .16, m); st.rotation.set(-Math.PI / 2, 0, a - Math.PI / 2); st.position.set(Math.cos(a) * 3.15, .3, -Math.sin(a) * 3.15); s.add(st); for (let i = 0; i < 11; i++) { const b = a + .24 + i * .056, r = ellipsoid(.05 + .2 * Math.sin((i + 1) / 12 * Math.PI), .05, .035, m); r.position.set(Math.cos(b) * 2.92, .28, -Math.sin(b) * 2.92); r.rotation.y = b; s.add(r); } } s.rotation.x = Math.PI / 2; return s; };
  const back = side(), front = side(); const turn = new T.Group(); turn.rotation.y = Math.PI; turn.add(back); face.add(front, turn);
  for (let i = 0; i < 90; i++) { const a = i * Math.PI / 45, b = ellipsoid(.13, .08, .22, m); b.position.set(Math.cos(a) * 3.88, Math.sin(a) * 3.88, 0); b.rotation.set(0, 0, a + .5); face.add(b); }
  const o = new T.Shape(); o.moveTo(-1.15, 0); o.lineTo(-1.25, 1.25); o.quadraticCurveTo(-1.25, 1.4, -1.1, 1.4); o.lineTo(1.1, 1.4); o.quadraticCurveTo(1.25, 1.4, 1.25, 1.25); o.lineTo(1.15, 0); const slot = new T.Path(); slot.moveTo(-.98, .72); slot.lineTo(.98, .72); slot.lineTo(.98, 1.14); slot.lineTo(-.98, 1.14); o.holes.push(slot);
  const loop = new T.Mesh(new T.ExtrudeGeometry(o, { depth: .14, bevelThickness: .06, bevelSize: .05, bevelSegments: 2 }), m); loop.position.set(0, 3.68, -.07); face.add(loop); g.add(face); return g;
}

/** kind: the name of the award's picture. start: how it is turned at first. exposure: how bright it is. */
const KINDS = { winner: [winner], "runner-up": [runnerUp], mvp: [mvp, { y: 0 }], "golden-boot": [goldenBoot, { y: -.25 }, 1.25], "golden-glove": [goldenGlove, { y: -.25 }, 1.35], playmaker: [playmaker, { y: -.3 }], defender: [defender, { y: -.2 }], motm: [motm, { x: -.08, y: -.45 }, 1.9] };
export function build(kind) {
  const [make, start, exposure = .95] = KINDS[kind] ?? KINDS.winner, g = make(), inner = new T.Group(), model = new T.Group(); inner.add(g); model.add(inner);
  const b = new T.Box3().setFromObject(g), size = b.getSize(V(0, 0)), off = -(b.min.x + b.max.x) / 4, reach = Math.max(b.max.x + off, -b.min.x - off), k = Math.min(10.7 / size.y, 4.1 / reach); g.scale.setScalar(k); g.position.x = off * k; // lopsided ones turn nearer their middle
  g.position.y = -(b.min.y + b.max.y) / 2 * k;
  return { model, start: { x: .12, y: -.35, ...start }, exposure };
}
