/* Rings of light moving outward behind the login box, drawn by the graphics chip (WebGL, no library).
   rings(canvas, box): centres on `box`. If the device can't draw it, the still glow in login.html stays. */
function rings(canvas, box) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return false;
  const FRAG = `precision highp float;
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
  const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); };
  const prog = gl.createProgram(); add(gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }"); add(gl.FRAGMENT_SHADER, FRAG); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(["size", "mid", "time", "dpr"].map((n) => [n, gl.getUniformLocation(prog, n)])), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0, seen = true, clock = 3, last = 0, detail = 1, slow = 0, count = 0, stopped = false;
  const paint = () => { gl.uniform1f(at.time, clock); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // Weak devices: measure 20 frames at a time. If they are slow, draw fewer pixels; if still slow, stop on a still picture.
  const step = (now) => {
    const ms = now - last; clock += Math.min(ms / 1000, .05); last = now; slow += Math.min(ms, 200);
    if (++count === 20) { if (slow / 20 > 34) { if (detail > .5) { detail /= 2; fit(); } else stopped = true; } slow = count = 0; }
    paint(); if (!stopped) frame = requestAnimationFrame(step);
  };
  const run = () => { cancelAnimationFrame(frame); if (seen && !document.hidden && !still && !stopped) { slow = count = 0; last = performance.now(); frame = requestAnimationFrame(step); } };
  const fit = () => {
    const dpr = Math.min(devicePixelRatio, 1.5) * detail, c = canvas.getBoundingClientRect(), b = box.getBoundingClientRect(); if (!c.width) return;
    canvas.width = c.width * dpr; canvas.height = c.height * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height); gl.uniform2f(at.mid, (b.left + b.width / 2 - c.left) * dpr, (c.bottom - b.top - b.height / 2) * dpr); gl.uniform1f(at.dpr, dpr); paint();
  };
  const watch = new ResizeObserver(fit); watch.observe(canvas); watch.observe(box); fit();
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(canvas); document.addEventListener("visibilitychange", run); // costs nothing while hidden
  canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(frame); canvas.remove(); });
  window.ringClock = () => clock; window.ringState = () => ({ detail, stopped }); // for tests
  return true;
}
