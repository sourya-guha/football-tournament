import {
  ACESFilmicToneMapping, BackSide, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, SphereGeometry, Texture, Vector2, WebGLRenderer, type BufferAttribute, type Object3D,
} from "three";
import type { AwardKind } from "@/lib/types";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { build } from "./models";
import { Pace, Turn } from "./turn";

// The only file that brings in Three.js, with models.ts and parts.ts. Load it with import(), and only on the trophy pages.

/**
 * What the metal reflects: a photo studio. Large soft lamps in front and above give broad highlights, the dark room between
 * them gives polished metal its black streaks, and warm light behind gives glowing edges. For silver the light has no colour.
 */
function reflections(renderer: WebGLRenderer, silver: boolean) {
  const room = new Scene();
  // Walls that go from a warm floor through a dark middle to a paler ceiling, so that polished metal is never flat black.
  const walls = new SphereGeometry(40, 24, 24);
  const at = walls.attributes.position as BufferAttribute;
  const [floor, middle, ceiling] = (silver ? ["#565b66", "#1d2027", "#a9b0bc"] : ["#75604a", "#2e2319", "#b9a386"]).map((c) => new Color(c)) as [Color, Color, Color];
  const paint: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const h = at.getY(i) / 40;
    const c = middle.clone().lerp(h < 0 ? floor : ceiling, Math.abs(h) ** 0.8);
    paint.push(c.r, c.g, c.b);
  }
  walls.setAttribute("color", new Float32BufferAttribute(paint, 3));
  room.add(new Mesh(walls, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  const lamp = (w: number, h: number, x: number, y: number, z: number, colour: string, strength: number) => {
    const shade = new Color(colour);
    if (silver) shade.lerp(new Color("#dfe8f5"), 0.85);
    const light = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: shade.multiplyScalar(strength), side: DoubleSide }));
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  // Behind the trophy.
  lamp(5, 11, -10, 0, -6, "#ffdcb4", 5);
  lamp(5, 11, 10, 0, -6, "#ffdcb4", 5);
  // In front: a big one, a tall narrow one, and a thin line of light beside each.
  lamp(6, 9, -8, 4, 7, "#fff4e2", 5);
  lamp(0.6, 10, -3.2, 2, 11, "#fff8ec", 4);
  lamp(2.2, 10, 9, 2, 6, "#ffe9cc", 5);
  lamp(0.5, 9, 5.4, 1, 10, "#fff8ec", 3);
  // Above, and the floor throwing some of it back.
  lamp(9, 6, 0, 11, 2, "#fffaf0", 4);
  lamp(16, 12, 0, -10, 4, "#94806a", 0.7);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.045);
  generator.dispose();
  free(room);
  return target;
}

/** Gives back the graphics memory of everything in it. */
function free(top: Object3D) {
  top.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const material of [o.material].flat() as Material[]) {
      for (const value of Object.values(material)) if (value instanceof Texture && !value.isRenderTargetTexture) value.dispose();
      material.dispose();
    }
  });
}

/** Two taps this close in time and place are a double tap, which puts the trophy back. */
const DOUBLE_MS = 350;
const DOUBLE_PX = 30;
const TAP_PX = 8;
/** A finger this close to the trophy counts as on it. */
const NEAR = [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]] as const;

/**
 * Puts a trophy in `box` that turns with a finger, a mouse or the arrow keys. Returns how to take it away again,
 * or null if this device can't show 3D. `onLost` is called if the device takes the graphics away later.
 */
export function mountTrophy(box: HTMLElement, kind: AwardKind, name: string, onLost: () => void): (() => void) | null {
  const canvas = document.createElement("canvas");
  // Asked for here, because Three.js reports a refusal as an error.
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true, stencil: false, powerPreference: "low-power" });
  if (!context) return null;

  const listening = new AbortController();
  const { signal } = listening;
  const undo: (() => void)[] = [() => listening.abort()];
  const remove = () => {
    for (const work of undo.splice(0)) work();
    canvas.remove();
  };
  try {
    start(box, canvas, context, kind, name, signal, undo, () => {
      remove();
      onLost();
    });
  } catch {
    remove();
    return null;
  }
  return remove;
}

function start(
  box: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext, kind: AwardKind, name: string,
  signal: AbortSignal, undo: (() => void)[], lost: () => void,
) {
  const renderer = new WebGLRenderer({ canvas, context });
  // Browsers keep only a few graphics contexts, so this one is given back at once.
  undo.push(() => {
    renderer.dispose();
    renderer.forceContextLoss();
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 100);
  const { model, inner, start: first, exposure, silver } = build(kind);
  undo.unshift(() => free(scene));
  renderer.toneMappingExposure = exposure;
  const light = reflections(renderer, silver);
  undo.unshift(() => light.dispose());
  scene.environment = light.texture;
  // Only with its own map does a base's own light level count.
  model.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && !o.material.metalness) o.material.envMap = light.texture;
  });
  scene.add(model);
  const behind = new DirectionalLight(silver ? "#e6eefa" : "#ffe0c0", 2);
  behind.position.set(4, 3, -9);
  scene.add(behind);
  const sun = new DirectionalLight(silver ? "#ffffff" : "#fff0d8", 1.4);
  sun.position.set(-5, 8, 9);
  scene.add(sun);

  canvas.tabIndex = 0;
  // An application gets the arrow keys from a screen reader; a picture would not.
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", `${name} trophy in 3D. Drag it, or use the arrow keys, to turn it. Home puts it back.`);
  box.append(canvas);

  const turn = new Turn(first, prefersReducedMotion());
  const pace = new Pace();
  let inView = false;
  let frame = 0;
  let last = 0;

  const paint = () => {
    model.rotation.x = turn.x;
    inner.rotation.y = turn.y;
    renderer.render(scene, camera);
  };
  // Browsers give no frames to a hidden tab, so nothing is drawn there either.
  const step = (now: number) => {
    frame = 0;
    const dt = Math.max(0, Math.min((now - last) / 16.7, 3));
    last = now;
    if (pace.slow(dt)) {
      if (renderer.getPixelRatio() > 1) renderer.setPixelRatio(1);
      else turn.tired = true;
    }
    turn.step(dt);
    paint();
    if (turn.moving) wake();
  };
  const wake = () => {
    if (frame || !inView) return;
    if (performance.now() - last > 100) last = performance.now() - 16;
    frame = requestAnimationFrame(step);
  };
  undo.unshift(() => cancelAnimationFrame(frame));

  const ray = new Raycaster();
  const hits = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    return ray.intersectObject(model, true).length > 0;
  };
  const near = (x: number, y: number) => NEAR.some(([a, b]) => hits(x + a, y + b));

  let hand: { id: number; x: number; y: number; fromX: number; fromY: number; movedAt: number; tap: boolean } | null = null;
  let tapped = { at: -Infinity, x: 0, y: 0 };
  let lookedAt = 0;

  // A finger on the trophy turns it. A finger beside it still scrolls the page.
  canvas.addEventListener("touchstart", (e) => {
    const [finger, second] = e.touches;
    if (finger && !second && e.cancelable && (hand || near(finger.clientX, finger.clientY))) e.preventDefault();
  }, { passive: false, signal });
  canvas.addEventListener("pointerdown", (e) => {
    if (hand || e.button || !near(e.clientX, e.clientY)) return;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, movedAt: 0, tap: true };
    turn.grab();
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  }, { signal });
  canvas.addEventListener("pointermove", (e) => {
    if (!hand) {
      if (e.pointerType !== "mouse" || e.timeStamp - lookedAt < 60) return; // looking for the trophy under the mouse takes work
      lookedAt = e.timeStamp;
      canvas.style.cursor = near(e.clientX, e.clientY) ? "grab" : "";
      return;
    }
    if (e.pointerId !== hand.id) return;
    turn.drag(e.clientX - hand.x, e.clientY - hand.y);
    hand.x = e.clientX;
    hand.y = e.clientY;
    hand.movedAt = performance.now();
    if (Math.hypot(e.clientX - hand.fromX, e.clientY - hand.fromY) > TAP_PX) hand.tap = false;
    wake();
  }, { signal });
  const drop = (e: PointerEvent) => {
    if (hand?.id !== e.pointerId) return;
    turn.release(!hand.tap && performance.now() - hand.movedAt < 90);
    // Not `dblclick`: a phone sends none when the touch is kept from scrolling.
    const tap = hand.tap && e.type === "pointerup";
    hand = null;
    canvas.style.cursor = "";
    if (tap && e.timeStamp - tapped.at < DOUBLE_MS && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < DOUBLE_PX) {
      turn.home();
      tapped.at = -Infinity;
    } else tapped = { at: tap ? e.timeStamp : -Infinity, x: e.clientX, y: e.clientY };
    wake();
  };
  canvas.addEventListener("pointerup", drop, { signal });
  canvas.addEventListener("pointercancel", drop, { signal });
  canvas.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !turn.key(e.key)) return; // Alt and an arrow is the browser's Back
    e.preventDefault();
    if (inView) wake();
    else paint();
  }, { signal });
  canvas.addEventListener("webglcontextlost", lost, { signal });

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = 27 * Math.max(1, 0.66 / camera.aspect);
    camera.updateProjectionMatrix();
    paint();
  };
  const sizes = new ResizeObserver(fit);
  const view = new IntersectionObserver((entries) => {
    inView = entries.at(-1)?.isIntersecting ?? false;
    wake();
  });
  undo.unshift(() => {
    sizes.disconnect();
    view.disconnect();
  });
  fit();
  sizes.observe(box);
  view.observe(box);
}
