/* Shows a trophy that turns with a finger, a mouse or the arrow keys. Source of ../trophies3d.js; README.txt says how to rebuild it.
   mountTrophy(box, kind, name) returns false if the device can't show 3D. */
import * as T from "three";
import { build } from "./models.js";

/** What the metal reflects: a dark violet room, with foggy warm light behind the trophy. That gives dark bronze with glowing edges. */
function reflections(renderer) {
  const s = new T.Scene(); s.background = new T.Color("#120d1c");
  const lamp = (w, h, x, y, z, c, k) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p); };
  lamp(7, 11, -9, 0, -7, "#ffdcb4", 6); lamp(7, 11, 9, 0, -7, "#ffdcb4", 6); lamp(9, 5, 0, -3, -10, "#ffe2bd", 8); // behind
  lamp(2, 9, -9, 3, 5, "#d9a27c", 2.2); lamp(1.6, 8, 9, 3, 6, "#b592c4", 1.8); lamp(8, 2, 0, 10, 3, "#8c7fa8", 1.6); lamp(12, 4, 0, -9, 5, "#5c3c36", 1.2); // faint, in front
  const pm = new T.PMREMGenerator(renderer), t = pm.fromScene(s, .03).texture; pm.dispose(); return t;
}

window.mountTrophy = (box, kind, name) => {
  let renderer; try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch { return false; }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, el = renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = T.ACESFilmicToneMapping; 
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 1, 100), { model, start, exposure } = build(kind); renderer.toneMappingExposure = exposure; scene.environment = reflections(renderer); model.traverse((o) => { if (o.material && !o.material.metalness) o.material.envMap = scene.environment; }); scene.add(model); // only then does the base's own intensity count
  const key = new T.DirectionalLight("#ffe0c0", 2); key.position.set(4, 3, -9); scene.add(key); // from behind
  el.tabIndex = 0; el.setAttribute("role", "img"); el.setAttribute("aria-label", `${name} trophy in 3D. Drag it, or use the arrow keys, to turn it. Home puts it back.`); box.append(el);

  const START = start, UP = 1.15; // it tips this far, in radians, before it stops
  let rx = START.x, ry = START.y, vx = 0, vy = 0, touched = false, held = null, back = false, seen = false, frame = 0, last = 0, slow = 0, count = 0, tired = false;
  const paint = () => { model.rotation.set(rx, 0, 0); model.children[0].rotation.y = ry; renderer.render(scene, cam); };
  const step = (now) => {
    frame = 0; const dt = Math.min((now - last) / 16.7, 3); last = now;
    slow += dt; if (++count === 20) { if (slow / 20 > 2) { if (renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); size(); } else tired = true; } slow = count = 0; } // weak devices: fewer pixels, then no turning by itself
    if (back) { rx += (START.x - rx) * .12 * dt; ry += (START.y - ry) * .12 * dt; if (Math.abs(rx - START.x) + Math.abs(ry - START.y) < .002) back = false; }
    else if (!held) { ry += vy * dt; rx += vx * dt; vy *= .95 ** dt; vx *= .9 ** dt; if (!touched && !calm && !tired) ry += .006 * dt; }
    if (Math.abs(rx) > UP) { rx = Math.sign(rx) * UP; vx = 0; }
    paint(); if (seen && (held || back || Math.abs(vx) + Math.abs(vy) > .0004 || (!touched && !calm && !tired))) wake();
  };
  const wake = () => { if (!frame && seen) { if (performance.now() - last > 100) last = performance.now() - 16; frame = requestAnimationFrame(step); } };

  // A finger on the trophy turns it. A finger beside it still scrolls the page.
  const ray = new T.Raycaster(), onCup = (x, y) => { const r = el.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), cam); return ray.intersectObject(model, true).length > 0; };
  const near = (x, y) => [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].some(([a, b]) => onCup(x + a, y + b));
  el.addEventListener("touchstart", (e) => { if (e.touches.length === 1 && near(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
  el.addEventListener("pointerdown", (e) => { if (e.button || !near(e.clientX, e.clientY)) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY }; vx = vy = 0; touched = true; back = false; el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing"; box.dispatchEvent(new Event("cuptouched")); });
  el.addEventListener("pointermove", (e) => {
    if (!held) { if (e.pointerType === "mouse") el.style.cursor = near(e.clientX, e.clientY) ? "grab" : ""; return; }
    if (e.pointerId !== held.id) return; vy = (e.clientX - held.x) * .009; vx = (e.clientY - held.y) * .007; ry += vy; rx += vx; held.x = e.clientX; held.y = e.clientY; held.t = performance.now(); wake();
  });
  const drop = (e) => { if (held?.id !== e.pointerId) return; if (performance.now() - (held.t ?? 0) > 90) vx = vy = 0; held = null; el.style.cursor = ""; if (calm) vx = vy = 0; wake(); };
  el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
  el.addEventListener("dblclick", () => { back = true; wake(); });
  el.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [0, -.2], ArrowRight: [0, .2], ArrowUp: [-.15, 0], ArrowDown: [.15, 0], Home: [0, 0] }[e.key]; if (!k) return; e.preventDefault(); touched = true; vx = vy = 0;
    if (e.key === "Home") back = true; else { back = false; rx += k[0]; ry += k[1]; } box.dispatchEvent(new Event("cuptouched")); wake(); if (!seen) paint();
  });

  const size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.position.set(0, 0, 27 * Math.max(1, .66 / cam.aspect)); cam.updateProjectionMatrix(); paint(); };
  new ResizeObserver(size).observe(box); size();
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(box); // it costs nothing while out of view
  el.addEventListener("webglcontextlost", () => { box.dispatchEvent(new Event("cupfailed")); el.remove(); });
  window.cupAngles = () => ({ rx, ry }); // for tests
  return true;
};
