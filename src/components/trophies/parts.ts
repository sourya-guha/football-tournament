import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshPhysicalMaterial,
  RepeatWrapping, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3, type BufferAttribute, type Material, type MeshPhysicalMaterialParameters,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// The pieces the trophies are made of.

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

export const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
/** `count` whole numbers from 0. */
export const upTo = (count: number) => Array.from({ length: count }, (_, i) => i);

/**
 * Old gold, handled for years: a soft sheen and no mirror. `roughness` still says which parts are smoother than others,
 * from 0 to 1, but even the smoothest is satin.
 */
export const gold = ({ roughness = 0.2, ...more }: MeshPhysicalMaterialParameters = {}) =>
  new MeshPhysicalMaterial({
    color: "#d2b266", metalness: 1, map: tarnish(), roughness: 0.42 + roughness * 0.45, roughnessMap: wear(), ...more,
  });
/** Black wood with a dull wax on it. */
export const darkStone = (more: MeshPhysicalMaterialParameters = {}) =>
  new MeshPhysicalMaterial({
    color: "#0d0b0d", metalness: 0, roughness: 0.72, roughnessMap: wear(), clearcoat: 0.12, clearcoatRoughness: 0.6, envMapIntensity: 0.5, ...more,
  });

/** Brown clouds where the gold has darkened with age. It multiplies the colour, so white leaves it alone. */
function tarnish() {
  return pattern("tarnish", (pen, chance, size) => {
    pen.fillStyle = "#e9dfd0";
    pen.fillRect(0, 0, size, size);
    pen.filter = "blur(12px)";
    for (let i = 0; i < 60; i++) {
      pen.fillStyle = chance() > 0.45 ? "#8a6a4a5c" : "#ffffff70";
      pen.beginPath();
      pen.ellipse(chance() * size, chance() * size, 10 + chance() * 34, 6 + chance() * 18, chance() * 3, 0, 7);
      pen.fill();
    }
  }, true);
}

/** Faint smudges and hairlines, so that no surface is perfectly clean. Only the green part counts: 1 leaves the roughness as it is. */
function wear() {
  return pattern("wear", (pen, chance, size) => {
    pen.fillStyle = "#c4c4c4";
    pen.fillRect(0, 0, size, size);
    pen.filter = "blur(9px)";
    for (let i = 0; i < 46; i++) {
      pen.fillStyle = chance() > 0.5 ? "#ffffff66" : "#8a8a8a66";
      pen.beginPath();
      pen.ellipse(chance() * size, chance() * size, 8 + chance() * 30, 5 + chance() * 14, chance() * 3, 0, 7);
      pen.fill();
    }
    pen.filter = "none";
    pen.lineWidth = 0.6;
    for (let i = 0; i < 90; i++) {
      const [x, y] = [chance() * size, chance() * size];
      pen.strokeStyle = "#ffffff40";
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + 14 + chance() * 50, y + chance() * 8 - 4);
      pen.stroke();
    }
  });
}

type Draw = (pen: CanvasRenderingContext2D, chance: () => number, size: number) => void;
/** Every part of a trophy uses the same two pictures, so each is drawn once. */
const drawn = new Map<string, HTMLCanvasElement>();

/** A repeating picture to lay over a surface. */
function pattern(name: string, draw: Draw, colour = false) {
  const canvas = drawn.get(name) ?? paint(draw);
  drawn.set(name, canvas);
  const texture = new CanvasTexture(canvas);
  if (colour) texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

function paint(draw: Draw) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d");
  if (pen) {
    // Looks random, but is the same on every visit.
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    draw(pen, chance, size);
  }
  return canvas;
}

const turned = (points: readonly P2[], segments: number) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), segments);
/** A shape turned on a lathe, from [radius, height] points. */
export const lathe = (points: readonly P2[], material: Material) => new Mesh(turned(points, 96), material);

export const tube = (points: Vector3[], radius: number, material: Material, segments = 48, sides = 10) =>
  new Mesh(new TubeGeometry(new CatmullRomCurve3(points), segments, radius, sides), material);

/** One ball for every leaf and bead. */
const ball = new SphereGeometry(1, 20, 14);
export function ellipsoid(rx: number, ry: number, rz: number, material: Material) {
  const mesh = new Mesh(ball, material);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

/** A square stone base. */
export function block(width: number, height: number) {
  const mesh = new Mesh(new RoundedBoxGeometry(width, height, width, 3, 0.09), darkStone());
  mesh.position.y = height / 2;
  return mesh;
}
/** An eight-sided stone base standing on `y`. The top may be narrower. */
export function octagon(radius: number, height: number, y = 0, top = radius) {
  const mesh = new Mesh(new CylinderGeometry(top, radius, height, 8), darkStone({ flatShading: true }));
  mesh.position.y = y + height / 2;
  mesh.rotation.y = Math.PI / 8;
  return mesh;
}

/** The same thing on the right and on the left. */
export function both(make: () => Group): [Group, Group] {
  const left = make();
  left.rotation.y = Math.PI;
  return [make(), left];
}

/** A turned shape with ridges running up it. */
export function fluted(points: readonly P2[], ridges: number, depth: number, material: Material) {
  const geometry = turned(points, ridges * 10);
  const at = geometry.attributes.position as BufferAttribute;
  const low = points[0]![1];
  const high = points.at(-1)![1];
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const fade = Math.min(1, (5 * Math.min(y - low, high - y)) / (high - low));
    const k = 1 + depth * fade * (Math.abs(Math.cos((Math.atan2(z, x) * ridges) / 2)) - 0.6);
    at.setX(i, x * k);
    at.setZ(i, z * k);
  }
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}

type Pen = CanvasRenderingContext2D;
/** A pattern pressed into metal, drawn once and repeated around. */
export function pressed(draw: (pen: Pen, width: number, height: number) => void, { repeat = 1, width = 256, height = 256, soft = 1.5 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = "#555";
    pen.fillRect(0, 0, width, height);
    pen.lineCap = "round";
    pen.filter = `blur(${soft}px)`;
    pen.strokeStyle = pen.fillStyle = "#fff";
    draw(pen, width, height);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.repeat.x = repeat;
  texture.anisotropy = 8;
  return texture;
}

/** A five-pointed star, thicker in the middle. */
export function star(radius: number, depth: number, material: Material) {
  const corner = (i: number): P3 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? radius * 0.42 : radius;
    return [Math.cos(a) * r, Math.sin(a) * r, 0];
  };
  const points = upTo(10).flatMap((i) => [...corner(i), ...corner(i + 1), 0, 0, depth, ...corner(i + 1), ...corner(i), 0, 0, -depth]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}

/** A football: a ball with the seams of 12 pentagons and 20 hexagons. */
export function football(radius: number, material: Material, seam: number) {
  const group = new Group();
  group.add(new Mesh(new SphereGeometry(radius, 72, 48), material));
  const f = (1 + Math.sqrt(5)) / 2;
  const corners = [-1, 1].flatMap((a) => [-f, f].flatMap((b) => [v(0, a, b), v(a, b, 0), v(b, 0, a)]));
  const besides = (a: Vector3, b: Vector3) => a !== b && a.distanceTo(b) < 2.1;
  const line = gold({ roughness: 0.4, color: "#7d4f12" });
  const seamed = (a: Vector3, b: Vector3) =>
    group.add(tube([0, 0.25, 0.5, 0.75, 1].map((t) => a.clone().lerp(b, t).setLength(radius * 1.002)), radius * seam, line, 10));
  const cut = (a: Vector3, b: Vector3) => a.clone().lerp(b, 1 / 3);
  corners.forEach((c, i) => {
    const near = corners.filter((other) => besides(c, other));
    near.forEach((a, j) => {
      if (i < corners.indexOf(a)) seamed(cut(c, a), cut(a, c)); // between two hexagons
      for (const b of near.slice(j + 1)) if (besides(a, b)) seamed(cut(c, a), cut(c, b)); // around a pentagon
    });
  });
  return group;
}

/** Below 0 inside, above 0 outside. */
export type Formula = (x: number, y: number, z: number) => number;

const CORNERS = upTo(8).map((c): P3 => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
const EDGES = upTo(8).flatMap((a) => [1, 2, 4].filter((b) => !(a & b)).map((b): P2 => [a, a | b]));

/** Turns a formula into a smooth surface (surface nets). Used for the glove and the boot. */
export function sculpt(f: Formula, low: P3, high: P3, step: number, material: Material) {
  const count = (a: 0 | 1 | 2) => Math.ceil((high[a] - low[a]) / step) + 1;
  const [nx, ny, nz] = [count(0), count(1), count(2)];
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const value = new Float32Array(nx * ny * nz);
  const vertex = new Int32Array(value.length).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const faces: number[] = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    value[at(i, j, k)] = f(low[0] + i * step, low[1] + j * step, low[2] + k * step);
  }

  // One point in every small cube that the surface passes through.
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d = CORNERS.map(([x, y, z]) => value[at(i + x, j + y, k + z)]!);
    let [sx, sy, sz, crossings] = [0, 0, 0, 0];
    for (const [a, b] of EDGES) {
      const [da, db] = [d[a]!, d[b]!];
      if (da < 0 === db < 0) continue;
      const t = da / (da - db);
      const [p, q] = [CORNERS[a]!, CORNERS[b]!];
      sx += p[0] + t * (q[0] - p[0]);
      sy += p[1] + t * (q[1] - p[1]);
      sz += p[2] + t * (q[2] - p[2]);
      crossings++;
    }
    if (!crossings) continue;
    const x = low[0] + (i + sx / crossings) * step;
    const y = low[1] + (j + sy / crossings) * step;
    const z = low[2] + (k + sz / crossings) * step;
    const e = step * 0.6;
    const normal = v(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    vertex[at(i, j, k)] = positions.length / 3;
    positions.push(x, y, z);
    normals.push(normal.x, normal.y, normal.z);
  }

  // A square across every step where the inside meets the outside.
  const stride = [1, nx, nx * ny] as const;
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (const a of [0, 1, 2] as const) {
    const here = at(i, j, k);
    const inside = value[here]! < 0;
    if (inside === value[here + stride[a]]! < 0) continue;
    const u = stride[((a + 1) % 3) as 0 | 1 | 2];
    const w = stride[((a + 2) % 3) as 0 | 1 | 2];
    const [p, q, r, s] = [vertex[here - u - w]!, vertex[here - w]!, vertex[here]!, vertex[here - u]!];
    if (inside) faces.push(p, q, r, p, r, s);
    else faces.push(s, r, q, s, q, p);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(faces);
  return new Mesh(geometry, material);
}

/** Joins two shapes with a soft edge between them. */
export function melt(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

/** A rod with round ends, from `a` to `b`. */
export function capsule(x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const along = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx ** 2 + dy ** 2 + dz ** 2);
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - ra - (rb - ra) * t;
}

/** A smooth curve through [x, y] points. */
export function profile(points: readonly P2[]) {
  const p = (j: number) => points[Math.max(0, Math.min(points.length - 1, j))]!;
  return (x: number) => {
    let i = 0;
    while (i < points.length - 2 && x > p(i + 1)[0]) i++;
    const [x1, y1] = p(i);
    const [x2, y2] = p(i + 1);
    const h = x2 - x1;
    const t = Math.max(0, Math.min(1, (x - x1) / h));
    const slope = (j: number) => {
      const [a, b] = [p(j - 1), p(j + 1)];
      return b[0] === a[0] ? 0 : ((b[1] - a[1]) / (b[0] - a[0])) * h;
    };
    const [t2, t3] = [t ** 2, t ** 3];
    return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * slope(i) + (3 * t2 - 2 * t3) * y2 + (t3 - t2) * slope(i + 1);
  };
}
