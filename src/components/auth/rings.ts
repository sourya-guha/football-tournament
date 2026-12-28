/*
 * Rings of light moving outward behind the login box, drawn by the graphics chip (WebGL, no library).
 * Ported from designs/rings.js. Loaded by login-door.tsx only after the form works.
 */

const FRAGMENT = `precision highp float;
uniform vec2 size, mid; uniform float time, dpr;
const vec3 ROYAL = vec3(.086,.341,.878), SKY = vec3(.298,.765,1.), WHITE = vec3(.93,.98,1.);
void main() {
  vec2 p = gl_FragCoord.xy - mid; bool tall = size.y > size.x;
  float far = max(size.x, size.y) * (tall ? .56 : .47), start = far * .3, r = length(p);
  float along = abs(tall ? p.y : p.x) / max(r, 1.);            // 1 at the sides of the box (above and below it on a phone)
  vec3 light = vec3(0.);
  for (int i = 0; i < 6; i++) {
    float t = fract(float(i) / 6. + time * .085), d = r - mix(start, far, t);
    vec3 c = t < .55 ? mix(ROYAL, SKY, t / .55) : mix(SKY, WHITE, (t - .55) / .45);
    float show = smoothstep(0., .18, t) * (1. - smoothstep(.82, 1., t));
    float arc = pow(along, mix(5., 16., t));                   // the arcs get shorter as they travel
    float line = 1. - smoothstep(.9 * dpr, 2.4 * dpr, abs(d));
    float glow = exp(-abs(d) / (far * (d < 0. ? .12 : .05))) * mix(.1, .34, t) * pow(along, mix(8., 24., t));
    light += c * show * (line * arc + glow);
  }
  light = min(light, 1.); gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
}`;
const VERTEX = "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }";

/** Frames measured at a time, and the average that counts as slow: under about 30 a second. */
const SAMPLE = 20;
const SLOW_MS = 34;
/** Where a still picture stops the clock: the rings are well spread. */
const STILL_AT_S = 3;

export type Pace = { detail: number; stopped: boolean };
/** Weak devices: first a quarter of the pixels, then a still picture. */
export const slower = ({ detail }: Pace): Pace => (detail > 0.5 ? { detail: detail / 2, stopped: false } : { detail, stopped: true });

/**
 * Draws into `host`, centred on `box`. `host` gets data-rings="moving" or "still"; without WebGL nothing is added and
 * the glow behind it stays. Returns the clean-up.
 */
export function startRings(host: HTMLElement, box: HTMLElement): () => void {
  // A fresh canvas each time: one whose graphics were given back can't be used again.
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return () => {};
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return () => {};
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  const release = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    release();
    return () => {};
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniform = { size: at("size"), mid: at("mid"), time: at("time"), dpr: at("dpr") };

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let pace: Pace = { detail: 1, stopped: false };
  let frame = 0, seen = true, clock = STILL_AT_S, last = 0, spent = 0, count = 0;

  const paint = () => {
    gl.uniform1f(uniform.time, clock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const fit = () => {
    const area = canvas.getBoundingClientRect(), middle = box.getBoundingClientRect();
    if (!area.width) return;
    const dpr = Math.min(devicePixelRatio, 1.5) * pace.detail;
    canvas.width = area.width * dpr;
    canvas.height = area.height * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform.size, canvas.width, canvas.height);
    gl.uniform2f(uniform.mid, (middle.left + middle.width / 2 - area.left) * dpr, (area.bottom - middle.top - middle.height / 2) * dpr);
    gl.uniform1f(uniform.dpr, dpr);
    paint();
  };
  const step = (now: number) => {
    const ms = now - last;
    last = now;
    clock += Math.min(ms / 1000, 0.05);
    spent += Math.min(ms, 200);
    if (++count === SAMPLE) {
      if (spent / SAMPLE > SLOW_MS) {
        pace = slower(pace);
        if (!pace.stopped) fit();
      }
      spent = count = 0;
    }
    paint();
    if (pace.stopped) host.dataset.rings = "still";
    else frame = requestAnimationFrame(step);
  };
  /** Costs nothing while the page is hidden or the rings are scrolled away. */
  const run = () => {
    cancelAnimationFrame(frame);
    const moving = seen && !document.hidden && !calm.matches && !pace.stopped;
    host.dataset.rings = moving ? "moving" : "still";
    if (!moving) return;
    spent = count = 0;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  host.append(canvas);
  const resized = new ResizeObserver(fit);
  resized.observe(canvas);
  resized.observe(box);
  const inView = new IntersectionObserver((entries) => {
    seen = entries.at(-1)?.isIntersecting ?? seen;
    run();
  });
  inView.observe(canvas);
  document.addEventListener("visibilitychange", run);
  calm.addEventListener("change", run);
  fit();

  const stop = () => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    inView.disconnect();
    document.removeEventListener("visibilitychange", run);
    calm.removeEventListener("change", run);
    canvas.remove();
    delete host.dataset.rings;
  };
  canvas.addEventListener("webglcontextlost", stop);
  return () => {
    stop();
    release();
  };
}
