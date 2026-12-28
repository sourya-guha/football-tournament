export interface Angles {
  /** Tipped forwards or backwards, in radians. */
  x: number;
  /** Turned left or right, in radians. */
  y: number;
}

/** It tips this far before it stops, so it never goes upside down. */
export const MOST_TIP = 1.15;
const KEYS = new Map<string, [number, number]>([["ArrowLeft", [0, -0.2]], ["ArrowRight", [0, 0.2]], ["ArrowUp", [-0.15, 0]], ["ArrowDown", [0.15, 0]]]);

/** How a trophy is turned, without any drawing. Steps are in sixtieths of a second. */
export class Turn {
  x: number;
  y: number;
  /** A finger or mouse button is holding it. */
  held = false;
  /** Set on a slow device: it no longer turns by itself. */
  tired = false;
  private vx = 0;
  private vy = 0;
  private touched = false;
  private goingBack = false;

  /** `calm` is for people who asked for reduced motion: it moves only while they move it. */
  constructor(private readonly start: Angles, private readonly calm: boolean) {
    this.x = start.x;
    this.y = start.y;
  }

  private get alone() {
    return !this.touched && !this.calm && !this.tired;
  }
  /** Whether the next step will change anything. */
  get moving() {
    return this.held || this.goingBack || this.alone || Math.abs(this.vx) + Math.abs(this.vy) > 0.0004;
  }

  private stop() {
    this.vx = this.vy = 0;
    this.touched = true;
    this.goingBack = false;
  }
  private by(x: number, y: number) {
    this.y += y;
    this.x += x;
    if (Math.abs(this.x) > MOST_TIP) {
      this.x = Math.sign(this.x) * MOST_TIP;
      this.vx = 0;
    }
  }

  grab() {
    this.stop();
    this.held = true;
  }
  /** In px on the screen. */
  drag(right: number, down: number) {
    this.vy = right * 0.009;
    this.vx = down * 0.007;
    this.by(this.vx, this.vy);
  }
  /** `flung`: it was still moving when let go, so it carries on for a moment. */
  release(flung: boolean) {
    this.held = false;
    if (!flung || this.calm) this.vx = this.vy = 0;
  }
  /** Back to how it stood at first, the short way round. */
  home() {
    this.stop();
    const turns = Math.round((this.y - this.start.y) / (2 * Math.PI));
    this.y -= turns * 2 * Math.PI;
    if (this.calm) {
      this.x = this.start.x;
      this.y = this.start.y;
    } else this.goingBack = true;
  }
  /** False if the key means nothing here. */
  key(name: string): boolean {
    if (name === "Home") {
      this.home();
      return true;
    }
    const move = KEYS.get(name);
    if (!move) return false;
    this.stop();
    this.by(...move);
    return true;
  }

  step(dt: number) {
    if (this.goingBack) {
      const part = 1 - 0.88 ** dt;
      this.x += (this.start.x - this.x) * part;
      this.y += (this.start.y - this.y) * part;
      if (Math.abs(this.x - this.start.x) + Math.abs(this.y - this.start.y) < 0.002) {
        ({ x: this.x, y: this.y } = this.start);
        this.goingBack = false;
      }
    } else if (!this.held) {
      this.by(this.vx * dt, this.vy * dt);
      this.vy *= 0.95 ** dt;
      this.vx *= 0.9 ** dt;
      if (this.alone) this.y += 0.006 * dt;
    }
  }
}

const FRAMES = 20;
/** Slower than about 27 frames a second. A phone saving power draws 30, which is fine. */
const SLOW = 2.2;

/** Watches how long frames take. */
export class Pace {
  private total = 0;
  private count = 0;

  /** True once for every 20 frames that were too slow on average. */
  slow(dt: number): boolean {
    this.total += dt;
    if (++this.count < FRAMES) return false;
    const slow = this.total / FRAMES > SLOW;
    this.total = this.count = 0;
    return slow;
  }
}
