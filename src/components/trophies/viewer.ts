import {
  ACESFilmicToneMapping, Color, DirectionalLight, DoubleSide, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, Texture, Vector2, WebGLRenderer, type Object3D,
} from "three";
import type { AwardKind } from "@/lib/types";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { build } from "./models";
import { Pace, Turn } from "./turn";

// The only file that brings in Three.js, with models.ts and parts.ts. Load it with import(), and only on the trophy pages.

/** What the metal reflects: a dark violet room, with foggy warm light behind the trophy. That gives dark bronze with glowing edges. For silver the light has no colour. */
function reflections(renderer: WebGLRenderer, silver: boolean) {
  const room = new Scene();
  room.background = new Color("#120d1c");
  const lamp = (w: number, h: number, x: number, y: number, z: number, colour: string, strength: number) => {
    const shade = new Color(colour);
    if (silver) shade.lerp(new Color("#dfe8f5"), 0.85);
    const light = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: shade.multiplyScalar(strength), side: DoubleSide }));
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  // Behind the trophy.
  lamp(7, 11, -9, 0, -7, "#ffdcb4", 6);
  lamp(7, 11, 9, 0, -7, "#ffdcb4", 6);
  lamp(9, 5, 0, -3, -10, "#ffe2bd", 8);
  // Faint, in front.
  lamp(2, 9, -9, 3, 5, "#d9a27c", 2.2);
  lamp(1.6, 8, 9, 3, 6, "#b592c4", 1.8);
  lamp(8, 2, 0, 10, 3, "#8c7fa8", 1.6);
  lamp(12, 4, 0, -9, 5, "#5c3c36", 1.2);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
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
