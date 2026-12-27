"use client";

import { Component, createRef, type ReactNode } from "react";
import type { StandingRow } from "@/lib/types";
import { cx } from "../ui/cx";
import { prefersReducedMotion } from "./reduced-motion";

const TIMING = { duration: 800, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
/** The lime edge around a team that climbed: it travels with the row, then fades. */
const EDGE_MS = 1600;

type Before = Map<string, { top: number; points: number }>;

const toNumber = (text: string | null) => Number((text ?? "").trim().replace("\u2212", "-"));
const toText = (n: number) => (n < 0 ? `\u2212${-n}` : String(n));

/**
 * Wrap `StandingsTable` in this. When the table changes, rows slide from their old places,
 * teams that climbed get a lime edge, and points count up or down.
 * It only moves the cells the table has already drawn, so the markup and what screen readers hear stay the same.
 * A class, because only a class can look at the old positions just before React changes them.
 */
export class AnimatedStandings extends Component<{ rows: StandingRow[]; children: ReactNode; className?: string }, unknown, Before | null> {
  private box = createRef<HTMLDivElement>();
  private line = createRef<HTMLDivElement>();
  private slides: Animation[] = [];
  private edges: HTMLElement[] = [];
  private frame = 0;
  private finals: { node: Text; text: string }[] = [];

  private rows() {
    return [...(this.box.current?.querySelectorAll<HTMLTableRowElement>("tr[data-team-id]") ?? [])];
  }

  /** Cells carry the movement: not every browser will transform a table row. */
  private top(row: HTMLTableRowElement) {
    const table = row.closest("table");
    return (row.cells[0]?.getBoundingClientRect().top ?? 0) - (table?.getBoundingClientRect().top ?? 0);
  }

  private stop() {
    cancelAnimationFrame(this.frame);
    for (const slide of this.slides) slide.cancel();
    for (const edge of this.edges) edge.remove();
    this.edges = [];
    this.hideLine();
    for (const { node, text } of this.finals) node.nodeValue = text;
    this.slides = [];
    this.finals = [];
  }

  /** Moving cells make the browser drop the table's own top-4 line, so a copy stands in until they stop. */
  private showLine() {
    const { current: box } = this.box;
    const { current: line } = this.line;
    const row = this.rows().find((r) => r.dataset.cut);
    if (!box || !line || !row) return;
    const at = row.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    Object.assign(line.style, { display: "block", top: `${at.top - frame.top - 2}px`, left: `${at.left - frame.left}px`, width: `${at.width}px` });
  }

  private hideLine() {
    if (this.line.current) this.line.current.style.display = "none";
  }

  private edge(row: HTMLTableRowElement, shift: number) {
    const { current: box } = this.box;
    if (!box || typeof box.animate !== "function") return;
    const at = row.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    const edge = document.createElement("div");
    edge.ariaHidden = "true";
    edge.dataset.climbed = row.dataset.teamId;
    edge.className = "pointer-events-none absolute z-5 border-4 border-lime opacity-0";
    Object.assign(edge.style, { top: `${at.top - frame.top}px`, left: `${at.left - frame.left}px`, width: `${at.width}px`, height: `${at.height}px` });
    box.append(edge);
    this.edges.push(edge);
    const slide = edge.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], TIMING);
    const fade = edge.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], EDGE_MS);
    void Promise.allSettled([slide.finished, fade.finished]).then(() => edge.remove());
  }

  getSnapshotBeforeUpdate(prev: { rows: StandingRow[] }): Before | null {
    if (prev.rows === this.props.rows) return null;
    const before: Before = new Map();
    // Taken mid-slide if one is running, so a second change carries on smoothly.
    for (const row of this.rows()) before.set(row.dataset.teamId!, { top: this.top(row), points: toNumber(row.lastElementChild!.textContent) });
    this.stop();
    return before;
  }

  componentDidUpdate(_props: unknown, _state: unknown, before: Before | null) {
    if (!before || prefersReducedMotion()) return;
    const counts: { node: Text; from: number; to: number }[] = [];
    for (const row of this.rows()) {
      const old = before.get(row.dataset.teamId!);
      if (!old) continue;
      const shift = old.top - this.top(row);
      if (Math.abs(shift) > 1) {
        const climbing = shift > 0;
        if (climbing) this.edge(row, shift);
        for (const cell of row.cells) {
          if (typeof cell.animate !== "function" || !cell.offsetParent) continue;
          this.slides.push(
            cell.animate(
              [
                // Climbers pass in front. The white behind them keeps the two rows from running together.
                { transform: `translateY(${shift}px)`, position: "relative", zIndex: climbing ? 3 : 2, backgroundColor: climbing ? "var(--color-page)" : "transparent" },
                { transform: "none", position: "relative", zIndex: climbing ? 3 : 2, backgroundColor: climbing ? "var(--color-page)" : "transparent" },
              ],
              TIMING,
            ),
          );
        }
      }
      const node = row.lastElementChild?.firstChild;
      const to = toNumber(node?.nodeValue ?? null);
      if (node instanceof Text && Number.isFinite(to) && Number.isFinite(old.points) && to !== old.points) counts.push({ node, from: old.points, to });
    }
    if (this.slides.length) {
      const { slides } = this;
      this.showLine();
      void Promise.allSettled(slides.map((s) => s.finished)).then(() => {
        if (this.slides === slides) this.hideLine();
      });
    }
    if (counts.length) this.count(counts);
  }

  private count(counts: { node: Text; from: number; to: number }[]) {
    this.finals = counts.map(({ node, to }) => ({ node, text: toText(to) }));
    const start = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - start) / TIMING.duration);
      if (p === 1) {
        for (const { node, text } of this.finals) node.nodeValue = text;
        this.finals = [];
        return;
      }
      for (const { node, from, to } of counts) node.nodeValue = toText(Math.round(from + (to - from) * p));
      this.frame = requestAnimationFrame(step);
    };
    step();
  }

  componentWillUnmount() {
    this.stop();
  }

  render() {
    return (
      <div ref={this.box} className={cx("relative", this.props.className)}>
        {this.props.children}
        <div ref={this.line} aria-hidden className="pointer-events-none absolute z-4 hidden h-1 bg-royal" />
      </div>
    );
  }
}
