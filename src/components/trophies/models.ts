import {
  Box3, CircleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh, Path, Shape, SphereGeometry, TorusGeometry,
  Vector3, type BufferAttribute,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { AwardKind } from "@/lib/types";
import {
  block, both, capsule, darkStone, ellipsoid, fluted, football, gold, lathe, melt, octagon, pressed, profile, sculpt, star, tube, upTo, v,
  type Formula, type P2, type P3,
} from "./parts";
import type { Angles } from "./turn";

// The eight trophies, shaped by hand after the photos. Each function returns a group standing on y = 0; `build` centres and sizes it.

const { PI, cos, sin, abs, max, min, hypot, exp } = Math;

/** Leaves and scrolls pressed into the bowl. */
const engraving = () =>
  pressed((pen) => {
    for (const i of upTo(8)) {
      const m = i * 128 + 64;
      for (const [width, shade] of [[20, "#999"], [9, "#fff"]] as const) {
        pen.lineWidth = width;
        pen.strokeStyle = shade;
        for (const d of [-1, 1]) {
          pen.beginPath();
          pen.moveTo(m, 226);
          pen.bezierCurveTo(m + d * 74, 190, m + d * 52, 74, m + d * 12, 104);
          pen.stroke();
          pen.beginPath();
          pen.moveTo(m + d * 34, 176);
          pen.quadraticCurveTo(m + d * 62, 120, m + d * 48, 52);
          pen.stroke();
        }
        pen.beginPath();
        pen.moveTo(m, 220);
        pen.lineTo(m, 60);
        pen.stroke();
      }
    }
  }, { width: 1024, soft: 3 });

function winnerHandle() {
  const g = new Group();
  const m = gold({ roughness: 0.3 });
  const rod = (points: Vector3[], radius: number) => {
    const t = tube(points, radius, m, 60, 12);
    t.scale.z = 1.5;
    g.add(t);
  };
  const leaf = (x: number, y: number, length: number, width: number, a: number) => {
    const e = ellipsoid(length / 2, width / 2, 0.09, m);
    e.position.set(x + (cos(a) * length) / 2, y + (sin(a) * length) / 2, 0);
    e.rotation.z = a;
    g.add(e);
  };
  rod([v(1.2, 6.75), v(1.5, 7.15), v(1.72, 7.75), v(2.15, 8.2), v(2.6, 8.3)], 0.085);
  rod([v(1.3, 7.2), v(1.75, 7.1), v(2.15, 7.45), v(2.5, 8.05)], 0.07);
  rod([v(1.05, 6.45), v(1.6, 6.5), v(1.95, 6.35), v(1.85, 6), v(1.35, 5.95)], 0.075);
  rod([v(1.2, 5.9), v(1.8, 5.85), v(2.1, 5.45), v(1.85, 4.95), v(1.35, 4.9), v(0.9, 5.15)], 0.075);
  for (const i of upTo(9)) leaf(2.42, 8.12, 0.95 - abs(i - 4) * 0.045, 0.2, -0.75 + i * 0.27); // the shell at the top
  for (const [x, y, a] of [[1.62, 6.5, 0.12], [1.72, 6.22, -0.25], [1.6, 5.86, 0.1], [1.78, 5.62, -0.5], [1.7, 5.25, -1]] as const) leaf(x, y, 0.72, 0.2, a);
  for (const [x, y] of [[1.5, 5.45], [1.62, 7.42]] as const) {
    const ring = new Mesh(new TorusGeometry(0.17, 0.055, 10, 28), m);
    ring.position.set(x, y, 0);
    g.add(ring);
  }
  return g;
}

function winner() {
  const g = new Group();
  g.add(octagon(1.86, 0.3), octagon(1.86, 0.16, 0.3, 1.62), octagon(1.6, 1.85, 0.455), octagon(1.6, 0.16, 2.3, 1.36));
  const drum = new Mesh(new CylinderGeometry(1.24, 1.24, 0.95, 72), darkStone());
  drum.position.y = 2.92;
  g.add(drum);
  g.add(lathe([
    [0, 3.4], [1.06, 3.4], [1.1, 3.46], [1.1, 3.54], [1, 3.6], [1.02, 3.68], [0.96, 3.76], [0.9, 3.78], [0.9, 3.86], [0.74, 4.02], [0.54, 4.26],
    [0.4, 4.5], [0.33, 4.6], [0.47, 4.68], [0.5, 4.76], [0.47, 4.84], [0.34, 4.92], [0.42, 4.98],
  ], gold()));
  g.add(lathe([[0.42, 4.98], [0.78, 5.1], [1.06, 5.32], [1.22, 5.6], [1.27, 5.9], [1.22, 6.15], [1.12, 6.34]],
    gold({ bumpMap: engraving(), bumpScale: 3.5, roughness: 0.26 })));
  g.add(lathe([
    [1.12, 6.34], [1.16, 6.38], [1.05, 6.46], [1.02, 6.62], [1.08, 6.8], [1.24, 6.94], [1.32, 6.96], [1.34, 7.02], [1.3, 7.06], [1.3, 7.46],
    [1.38, 7.48], [1.41, 7.55], [1.38, 7.62], [1.28, 7.64],
  ], gold()));
  const steps = upTo(6).flatMap((i): P2[] => {
    const r = 1.26 - i * 0.125;
    const y = 7.66 + i * 0.165;
    return [[r, y], [r + 0.015, y + 0.06], [r - 0.02, y + 0.12], [r - 0.1, y + 0.15]];
  });
  g.add(lathe([
    [1.28, 7.64], ...steps, [0.5, 8.68], [0.42, 8.8], [0.42, 8.98], [0.54, 9.02], [0.56, 9.09], [0.5, 9.14], [0.36, 9.16], [0.36, 9.42], [0.4, 9.44],
    [0.4, 9.5], [0.2, 9.53], [0.12, 9.62], [0.12, 9.78], [0.22, 10], [0.31, 10.2], [0.32, 10.3], [0.27, 10.42], [0.14, 10.5], [0.1, 10.58],
    [0.13, 10.66], [0.08, 10.76], [0, 10.78],
  ], gold({ roughness: 0.26 })));
  g.add(...both(winnerHandle));
  return g;
}

function runnerUp() {
  const g = new Group();
  const m = gold();
  const leafy = gold({ roughness: 0.36 });
  g.add(octagon(1.45, 0.25), octagon(1.32, 1.85, 0.25));
  g.add(
    lathe([[0, 2.1], [1, 2.1], [1.04, 2.2], [0.98, 2.3], [1, 2.38], [0.9, 2.46]], m),
    fluted([[0.88, 2.46], [0.8, 2.75], [0.6, 3.05]], 24, 0.1, m),
    lathe([[0.6, 3.05], [0.42, 3.4], [0.31, 3.8], [0.29, 4], [0.42, 4.05], [0.44, 4.13], [0.3, 4.2]], m),
  );
  const net = pressed((pen, _, h) => {
    pen.lineWidth = 16;
    for (const d of [-1, 1]) for (let i = -2; i < 4; i++) {
      pen.beginPath();
      pen.moveTo(i * 128, 0);
      pen.lineTo(i * 128 + d * 128, h);
      pen.stroke();
    }
  }, { repeat: 9 });
  const weave = pressed((pen) => {
    pen.lineWidth = 26;
    for (const o of [0, 128, 256]) {
      pen.beginPath();
      pen.moveTo(o - 128, 200);
      pen.quadraticCurveTo(o - 40, 20, o + 90, 60);
      pen.stroke();
      pen.beginPath();
      pen.moveTo(o - 128, 50);
      pen.quadraticCurveTo(o, 220, o + 100, 200);
      pen.stroke();
    }
  }, { repeat: 8 });
  g.add(
    lathe([[0.3, 4.2], [0.62, 4.42], [0.98, 4.85], [1.16, 5.3], [1.22, 5.6]], gold({ bumpMap: net, bumpScale: 4 })),
    lathe([[1.22, 5.6], [1.27, 5.64], [1.22, 5.7], [1.24, 6.1], [1.29, 6.14], [1.25, 6.2]], gold({ bumpMap: weave, bumpScale: 4 })),
    fluted([[1.25, 6.2], [1.36, 6.26], [1.36, 6.82], [1.25, 6.88]], 44, 0.06, m),
    lathe([
      [1.25, 6.88], [1.27, 7.3], [1.4, 7.34], [1.42, 7.42], [1.36, 7.48], [1.22, 7.52], [1.2, 7.6], [1.02, 7.68], [1, 7.78], [0.8, 7.88], [0.72, 7.98],
      [0.46, 8.02], [0.44, 8.4], [0.36, 8.46], [0.34, 8.7], [0.42, 8.74], [0.2, 8.8], [0, 8.8],
    ], m),
  );

  // The wreath and its round badge.
  const middle = 10.05;
  const badge = lathe([[0, 0.1], [0.62, 0.1], [0.66, 0.15], [0.7, 0.1]], gold({ roughness: 0.5 }));
  for (const side of [1, -1]) {
    const b = badge.clone();
    b.rotation.x = (side * PI) / 2;
    b.position.y = middle;
    g.add(b);
  }
  for (const i of upTo(40)) {
    const a = (i * PI) / 20;
    const ray = ellipsoid(0.13, 0.028, 0.09, m);
    ray.position.set(cos(a) * 0.82, middle + sin(a) * 0.82, 0);
    ray.rotation.z = a;
    g.add(ray);
  }
  for (const side of [-1, 1]) {
    const at = (t: number): P3 => {
      const a = -PI / 2 + side * t;
      return [cos(a) * 1.12, middle + sin(a) * 1.12, a + (side * PI) / 2];
    };
    g.add(tube([0.05, 0.6, 1.2, 1.8, 2.4].map((t) => v(at(t)[0], at(t)[1])), 0.05, m));
    for (const i of upTo(9)) for (const o of [-1, 1]) {
      const [x, y, a] = at(0.3 + i * 0.27);
      const b = a + o * side * 0.55;
      const leaf = ellipsoid(0.27, 0.1, 0.07, leafy);
      leaf.position.set(x + cos(b) * 0.2, y + sin(b) * 0.2, o * 0.04);
      leaf.rotation.z = b;
      g.add(leaf);
    }
  }

  g.add(...both(() => {
    const wing = new Group();
    const outline = new Shape();
    outline.moveTo(2.85, 8.05);
    outline.quadraticCurveTo(2.75, 6.7, 2.15, 5.7);
    outline.quadraticCurveTo(1.85, 5.1, 1.75, 4.3);
    outline.lineTo(1.4, 4.55);
    outline.quadraticCurveTo(1.6, 5.4, 1.8, 6.2);
    outline.quadraticCurveTo(1.9, 7, 1.95, 7.5);
    outline.closePath();
    const panel = new Mesh(new ExtrudeGeometry(outline, { depth: 0.1, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), leafy);
    panel.position.z = -0.05;
    wing.add(panel);
    for (const i of upTo(10)) {
      const t = i / 9;
      const feather = new Mesh(new RoundedBoxGeometry(1.05 - t * 0.55, 0.14, 0.24, 2, 0.05), leafy);
      feather.position.set(2.47 - t * 0.92 + 0.1 * sin(t * 3), 7.62 - t * 2.9, 0);
      feather.rotation.z = 0.5 - t * 0.2;
      wing.add(feather);
    }
    wing.add(
      tube([v(2.85, 8.05), v(2.65, 7.1), v(2.15, 6), v(1.75, 5.1), v(1.62, 4.35)], 0.085, m),
      tube([v(2.2, 7.6), v(1.95, 6.95), v(1.75, 6.2), v(1.55, 5.4), v(1.4, 4.6)], 0.085, m),
    );
    const ring = new Mesh(new TorusGeometry(0.2, 0.065, 10, 28), m);
    ring.position.set(1.52, 6.65, 0);
    wing.add(ring);
    return wing;
  }));
  return g;
}

function mvp() {
  const g = new Group();
  const ball = football(2.5, gold({ roughness: 0.17 }), 0.013);
  ball.position.y = 4.65;
  ball.rotation.set(0.35, 0.3, 0.1);
  g.add(ball);
  // A rough rock: every corner is moved by an amount that looks random but is always the same.
  const rock = new IcosahedronGeometry(1, 11).toNonIndexed();
  const at = rock.attributes.position as BufferAttribute;
  const chance = ([x, y, z]: P3) => {
    const s = sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.5;
    return s - Math.floor(s);
  };
  const near = (c: number) => Math.round(c * 1000) / 1000;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const k = 0.9 + 0.2 * chance([near(x), near(y), near(z)]) + 0.06 * sin(x * 9 + z * 7);
    at.setXYZ(i, x * k * 2.42, max(0.28, 1.35 + y * k * 1.25), z * k * 2.42);
  }
  rock.computeVertexNormals();
  g.add(new Mesh(rock, gold({ color: "#c79a5e", roughness: 0.24 })), lathe([[0, 0], [2.3, 0], [2.36, 0.08], [2.36, 0.3], [2.28, 0.4], [0, 0.4]], gold()));
  return g;
}

/** From 0 to 1 between `a` and `b`, without a corner. */
function ease(a: number, b: number, x: number) {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function goldenBoot() {
  const g = new Group();
  const m = gold({ roughness: 0.36 });
  g.add(block(2.9, 2.6));
  g.add(lathe([
    [0, 2.6], [0.95, 2.6], [0.97, 2.68], [0.86, 2.76], [0.95, 2.86], [0.95, 3], [0.84, 3.08], [0.93, 3.18], [0.93, 3.32], [0.82, 3.4], [0.9, 3.5],
    [0.9, 3.62], [0.76, 3.72], [0.5, 4.1], [0.3, 4.4], [0.26, 4.75], [0, 4.8],
  ], gold()));

  const length = 5.2;
  const top = profile([[0, 2.25], [0.3, 2.65], [1.05, 2.08], [1.8, 2.22], [2.5, 1.85], [3.4, 1.35], [4.3, 1.02], [4.95, 0.75], [5.2, 0.5]]);
  const bottom = profile([[0, 0.5], [0.35, 0.12], [1.5, 0.2], [2.4, 0.08], [4, 0], [4.9, 0.16], [5.2, 0.36]]);
  const wide = profile([[0, 0.1], [0.22, 0.46], [0.9, 0.6], [1.8, 0.58], [3, 0.78], [4, 0.84], [4.75, 0.62], [5.05, 0.36], [5.2, 0.1]]);
  const boot: Formula = (x, y, z) => {
    if (x <= 0 || x >= length) return 0.1 + max(-x, x - length);
    const [low, high] = [bottom(x), top(x)];
    const up = (y - low) / (high - low);
    const w = wide(x) * (1 - 0.38 * max(0, min(1.2, up)) ** 2);
    const shape = (((abs(z) / w) ** 2.5 + abs(2 * up - 1) ** 2.5) ** 0.4 - 1) * min(w, (high - low) / 2);
    const s = ((x - y * 0.55) * 3.1) % 1;
    const strips = x > 1.9 && x < 3.5 && up > 0.22 && up < 0.8 ? ease(0.3, 0.42, s) * (1 - ease(0.68, 0.8, s)) : 0;
    const sole = 1 - ease(0.1, 0.16, up);
    const opening = (hypot((x - 1.02) / 0.74, (y - 2.45) / 1.15, z / 0.37) - 1) * 0.37;
    return max(shape - 0.055 * strips - 0.05 * sole, -opening);
  };
  const shoe = new Group();
  shoe.add(sculpt(boot, [-0.15, -0.15, -1.05], [5.35, 2.95, 1.05], 0.055, m));
  for (const i of upTo(6)) {
    const x = 1.95 + i * 0.23;
    const y = top(x) + 0.015;
    shoe.add(tube([v(x - 0.02, y - 0.1, -0.2), v(x, y - 0.035, -0.1), v(x, y - 0.02, 0), v(x, y - 0.035, 0.1), v(x - 0.02, y - 0.1, 0.2)], 0.04, gold(), 14)); // laces
  }
  for (const [x, z] of [[0.5, 0.3], [1.1, 0.36], [3, 0.52], [3.8, 0.55], [4.5, 0.36]] as const) for (const side of [-1, 1]) {
    const stud = new Mesh(new CylinderGeometry(0.15, 0.1, 0.34, 14), m);
    stud.position.set(x, bottom(x) - 0.1, side * z);
    shoe.add(stud);
  }
  const ball = football(0.98, gold({ roughness: 0.24 }), 0.018);
  ball.position.set(4.95, 1.72, 0);
  ball.rotation.set(0.4, 0.3, 0);
  shoe.add(ball);
  // Toe down, standing on the column.
  const tilt = -0.62;
  shoe.rotation.z = tilt;
  shoe.position.set(-(2 * cos(tilt) - 0.15 * sin(tilt)), 4.75 - (2 * sin(tilt) + 0.15 * cos(tilt)), 0);
  g.add(shoe);
  return g;
}

function goldenGlove() {
  const g = new Group();
  g.add(block(3.1, 2.4));
  const fingers: readonly (readonly [P3, P3, number, number])[] = [
    [[-0.95, 0.75, 0], [-1.62, 2.35, 0.08], 0.36, 0.3],
    [[-0.5, 1, 0], [-0.85, 3.35, 0.04], 0.39, 0.33],
    [[0.08, 1.05, 0], [0.08, 3.85, 0], 0.41, 0.35],
    [[0.68, 0.95, 0], [1.02, 3.35, 0.04], 0.4, 0.34],
    [[0.55, -0.75, 0.1], [2.05, 1.55, 0.3], 0.5, 0.33],
  ];
  const glove: Formula = (x, y, z) => {
    let f = hypot(max(abs(x) - (0.82 + 0.1 * y), 0), max(abs(y + 0.1) - 0.85, 0), z * 1.15) - 0.52;
    for (const [from, to, r0, r1] of fingers) f = melt(f, capsule(x, y, z, from, to, r0, r1), 0.3);
    f = melt(f, max(hypot(x / 1.02, z / 0.78) * 0.8 - 0.7, abs(y + 1.55) - 0.55), 0.35);
    if (z <= 0) return f;
    // The hollow of the palm, and the pad below the thumb.
    return f + 0.1 * exp(-((x + 0.1) ** 2 * 1.6 + (y - 0.05) ** 2 * 1.4)) - 0.1 * exp(-((x - 0.75) ** 2 + (y + 0.5) ** 2) * 3);
  };
  const hand = sculpt(glove, [-2.2, -2.2, -1.1], [2.7, 4.4, 1.1], 0.075, gold({ roughness: 0.22 }));
  hand.position.y = 5.35;
  g.add(hand);
  const cuff = lathe([
    [0, 2.4], [1.1, 2.4], [1.13, 2.5], [1.02, 2.6], [0.96, 2.68], [1, 2.76], [0.97, 3.4], [1.03, 3.46], [1.03, 3.56], [0.96, 3.62], [0.86, 3.72], [0, 3.72],
  ], gold());
  cuff.scale.z = 0.82;
  g.add(cuff);
  return g;
}

function playmaker() {
  const g = new Group();
  const m = gold();
  g.add(octagon(1.62, 2.1), lathe([[0, 2.1], [1.5, 2.1], [1.5, 2.2], [0, 2.2]], darkStone()));
  g.add(lathe([
    [0, 2.2], [1.15, 2.2], [1.17, 2.32], [1.02, 2.42], [0.98, 2.6], [0.72, 2.72], [0.62, 2.8], [0.52, 3.3], [0.46, 3.75], [0.56, 3.8], [0.56, 3.9],
    [0.44, 3.96], [0.46, 4.3], [0.58, 4.7], [0.4, 4.78], [0, 4.78],
  ], m));
  const middle = 6.55;
  const r = 2.3;
  const band = lathe([[r - 0.13, -0.24], [r + 0.13, -0.24], [r + 0.16, 0], [r + 0.13, 0.24], [r - 0.13, 0.24], [r - 0.1, 0], [r - 0.13, -0.24]], m);
  band.rotation.x = PI / 2;
  band.position.y = middle;
  g.add(band);
  const globe = new Group();
  globe.add(new Mesh(new SphereGeometry(1.72, 64, 44), gold({ roughness: 0.17 })));
  const line = gold({ color: "#5b3a26", roughness: 0.45 });
  for (const [x, y] of [[PI / 2, 0], [0, 0], [0, PI / 2]] as const) {
    const circle = new Mesh(new TorusGeometry(1.722, 0.028, 8, 90), line);
    circle.rotation.set(x, y, 0);
    globe.add(circle);
  }
  globe.position.y = middle;
  globe.rotation.y = 0.5;
  g.add(globe);
  for (const i of upTo(5)) {
    const a = PI / 2 + (i - 2) * 0.52;
    const s = star(0.52, 0.2, gold({ roughness: 0.26 }));
    s.position.set(cos(a) * (r + 0.52), middle + sin(a) * (r + 0.52), 0);
    s.rotation.z = a - PI / 2;
    g.add(s);
  }
  return g;
}

function defender() {
  const g = new Group();
  const m = gold();
  const leafy = gold({ roughness: 0.34, side: DoubleSide });
  const scroll = pressed((pen) => {
    pen.lineWidth = 13;
    for (const o of [0, 128]) {
      pen.beginPath();
      pen.moveTo(o + 8, 200);
      pen.bezierCurveTo(o + 20, 40, o + 120, 40, o + 96, 130);
      pen.bezierCurveTo(o + 80, 180, o + 40, 150, o + 62, 115);
      pen.stroke();
      pen.beginPath();
      pen.moveTo(o + 70, 215);
      pen.quadraticCurveTo(o + 118, 210, o + 120, 160);
      pen.stroke();
    }
  }, { repeat: 5 });
  g.add(
    lathe([[0, 0], [1.95, 0], [2, 0.1], [1.98, 0.25], [1.85, 0.36], [1.88, 0.45], [1.75, 0.55]], m),
    lathe([[1.7, 0.55], [1.68, 1.1], [1.66, 1.7], [1.66, 2.05]], gold({ bumpMap: scroll, bumpScale: 5, roughness: 0.36 })),
    lathe([[1.66, 2.05], [1.8, 2.1], [1.82, 2.2], [1.72, 2.3], [1.5, 2.34]], m),
    fluted([[1.5, 2.34], [1.38, 2.6], [1.05, 2.8]], 26, 0.1, m),
    lathe([[1.05, 2.8], [1.08, 2.88], [0.95, 2.96], [0.6, 3.08], [0.34, 3.4], [0.27, 3.8], [0.3, 4.1], [0.52, 4.25], [0.56, 4.36], [0.45, 4.45]], m),
    fluted([[0.45, 4.45], [1.1, 4.62], [1.65, 5.05], [1.95, 5.7], [2.02, 6.4], [1.98, 6.95]], 28, 0.055, gold({ roughness: 0.36 })),
    lathe([[1.98, 6.95], [2.12, 7], [2.14, 7.08], [2.05, 7.14], [1.92, 7.1], [1.9, 6.4], [1.6, 5.2], [0.9, 4.75], [0, 4.7]], gold({ side: DoubleSide })),
  );

  // The crown of leaves.
  const outline = new Shape();
  outline.moveTo(-0.34, 0);
  for (const [x, y] of [
    [-0.52, 0.22], [-0.4, 0.36], [-0.56, 0.55], [-0.36, 0.66], [-0.42, 0.9], [-0.2, 0.95], [-0.2, 1.16], [0, 1.4],
    [0.2, 1.16], [0.2, 0.95], [0.42, 0.9], [0.36, 0.66], [0.56, 0.55], [0.4, 0.36], [0.52, 0.22], [0.34, 0],
  ] as const) outline.lineTo(x, y);
  const leaf = new ExtrudeGeometry(outline, { depth: 0.05, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 4 });
  for (const i of upTo(12)) {
    const a = (i * PI) / 6;
    const part = new Group();
    const blade = new Mesh(leaf, leafy);
    blade.rotation.x = 0.16;
    part.add(blade, tube([v(0, 0.05, 0.12), v(0, 0.7, 0.22), v(0, 1.25, 0.26)], 0.045, m, 12));
    for (const side of [-1, 1]) {
      const curl = new Mesh(new TorusGeometry(0.17, 0.055, 8, 22), m);
      curl.position.set(side * 0.3, 0.16, 0.12);
      part.add(curl);
    }
    part.position.set(sin(a) * 1.98, 7.08, cos(a) * 1.98);
    part.rotation.y = a;
    if (i % 2) part.scale.set(0.85, 0.8, 1);
    g.add(part);
  }

  g.add(...both(() => {
    const handle = new Group();
    const curl = (x: number, y: number, r: number, way: number) =>
      handle.add(tube(upTo(12).map((i) => {
        const a = way * i * 0.55;
        const q = r * (1 - i / 15);
        return v(x + cos(a) * q, y + sin(a) * q);
      }), 0.065, m));
    handle.add(tube([
      v(2, 6.95), v(2.3, 7.3), v(2.75, 7.45), v(3.2, 7.1), v(3.3, 6.45), v(3.05, 5.8), v(2.55, 5.3), v(1.9, 5.1), v(1.4, 4.85),
    ], 0.12, m));
    curl(2.32, 6.85, 0.24, 1);
    curl(2.25, 4.85, 0.24, -1);
    curl(1.72, 4.62, 0.2, -1);
    for (const [x, y, a] of [[3.28, 6.3, -1.2], [3.1, 5.85, -1], [2.8, 5.5, -0.7], [2.45, 5.25, -0.5]] as const) {
      const l = ellipsoid(0.3, 0.1, 0.13, leafy);
      l.position.set(x + 0.12, y - 0.08, 0);
      l.rotation.z = a;
      handle.add(l);
    }
    return handle;
  }));
  return g;
}

function motm() {
  const g = new Group();
  const m = gold({ color: "#cdb56c", roughness: 0.27 });
  const grain = pressed((pen, w, h) => {
    pen.filter = "none";
    for (let i = 0; i < 9000; i++) {
      pen.fillStyle = `hsl(0 0% ${30 + Math.random() * 60}%)`;
      pen.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, { width: 512, height: 512 });
  const face = () => {
    const s = new Group();
    const middle = new Mesh(new CircleGeometry(2.46, 72), gold({ color: "#c4ae6c", roughness: 0.5, bumpMap: grain, bumpScale: 3 }));
    middle.rotation.x = -PI / 2;
    middle.position.y = 0.13;
    s.add(
      lathe([[2.62, 0.16], [2.95, 0.28], [3.45, 0.32], [3.72, 0.24], [3.84, 0.1], [3.86, 0]], m),
      lathe([[2.45, 0.13], [2.52, 0.19], [2.62, 0.16]], m),
      middle,
    );
    for (const k of upTo(6)) {
      const a = (k * PI) / 3 + PI / 2;
      const point = star(0.42, 0.16, m);
      point.rotation.set(-PI / 2, 0, a - PI / 2);
      point.position.set(cos(a) * 3.15, 0.3, -sin(a) * 3.15);
      s.add(point);
      for (const i of upTo(11)) {
        const b = a + 0.24 + i * 0.056;
        const leaf = ellipsoid(0.05 + 0.2 * sin(((i + 1) / 12) * PI), 0.05, 0.035, m);
        leaf.position.set(cos(b) * 2.92, 0.28, -sin(b) * 2.92);
        leaf.rotation.y = b;
        s.add(leaf);
      }
    }
    s.rotation.x = PI / 2;
    const turned = new Group();
    turned.add(s);
    return turned;
  };
  g.add(...both(face));
  // The rope around the edge.
  for (const i of upTo(90)) {
    const a = (i * PI) / 45;
    const strand = ellipsoid(0.13, 0.08, 0.22, m);
    strand.position.set(cos(a) * 3.88, sin(a) * 3.88, 0);
    strand.rotation.set(0, 0, a + 0.5);
    g.add(strand);
  }
  // The loop for the ribbon.
  const outline = new Shape();
  outline.moveTo(-1.15, 0);
  outline.lineTo(-1.25, 1.25);
  outline.quadraticCurveTo(-1.25, 1.4, -1.1, 1.4);
  outline.lineTo(1.1, 1.4);
  outline.quadraticCurveTo(1.25, 1.4, 1.25, 1.25);
  outline.lineTo(1.15, 0);
  const slot = new Path();
  slot.moveTo(-0.98, 0.72);
  slot.lineTo(0.98, 0.72);
  slot.lineTo(0.98, 1.14);
  slot.lineTo(-0.98, 1.14);
  outline.holes.push(slot);
  const loop = new Mesh(new ExtrudeGeometry(outline, { depth: 0.14, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 }), m);
  loop.position.set(0, 3.68, -0.07);
  g.add(loop);
  return g;
}

/** `start`: how it is turned at first. `exposure`: how bright it is. */
const KINDS: Record<AwardKind, { make: () => Group; start?: Partial<Angles>; exposure?: number }> = {
  winner: { make: winner },
  "runner-up": { make: runnerUp },
  mvp: { make: mvp, start: { y: 0 } },
  "golden-boot": { make: goldenBoot, start: { y: -0.25 }, exposure: 1.25 },
  "golden-glove": { make: goldenGlove, start: { y: -0.25 }, exposure: 1.35 },
  playmaker: { make: playmaker, start: { y: -0.3 } },
  defender: { make: defender, start: { y: -0.2 } },
  motm: { make: motm, start: { x: -0.08, y: -0.45 }, exposure: 1.9 },
};

/** Tip `model` and turn `inner`, which is inside it. */
export function build(kind: AwardKind): { model: Group; inner: Group; start: Angles; exposure: number } {
  const { make, start, exposure = 0.95 } = KINDS[kind];
  const trophy = make();
  const inner = new Group();
  const model = new Group();
  inner.add(trophy);
  model.add(inner);
  const box = new Box3().setFromObject(trophy);
  const off = -(box.min.x + box.max.x) / 4; // lopsided ones turn nearer their middle
  const reach = max(box.max.x + off, -box.min.x - off);
  const k = min(10.7 / (box.max.y - box.min.y), 4.1 / reach);
  trophy.scale.setScalar(k);
  trophy.position.set(off * k, (-(box.min.y + box.max.y) / 2) * k, 0);
  return { model, inner, start: { x: 0.12, y: -0.35, ...start }, exposure };
}
