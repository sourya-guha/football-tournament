"use client";

import { Component, createRef, type ReactNode } from "react";
import type { StandingRow } from "@/lib/types";
import { cx } from "../ui/cx";
import { prefersReducedMotion } from "./reduced-motion";

const TIMING = { duration: 600, easing: "cubic-bezier(0.3, 0, 0.1, 1)" };

type Before = Map<string, { top: number; points: number }>;

const toNumber = (text: string | null) => Number((text ?? "").trim().replace("\u2212", "-"));
const toText = (n: number) => (n < 0 ? `\u2212${-n}` : String(n));

/**
 * Wrap `StandingsTable` in this. When the table changes, rows slide from their old places and points count up or down.
 * It only moves the cells the table has already drawn, so the markup and what screen readers hear stay the same.
 * A class, because only a class can look at the old positions just before React changes them.
 */
export class AnimatedStandings extends Component<{ rows: StandingRow[]; children: ReactNode; className?: string }, unknown, Before | null> {
  private box = createRef<HTMLDivElement>();
  private line = createRef<HTMLDivElement>();
  private slides: Animation[] = [];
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
    this.hideLine();
    for (const { node, text } of this.finals) node.nodeValue = text;
    this.slides = [];
    this.finals = [];
  }

  /** Moving cells make the browser drop the table's own top-4 line, so a copy stands in until they stop. */
  private showLine() {
    const { current: box } = this.box;
    const { current: line } = this.line;
    const row = this.rows().find((r) => r.classList.contains("border-gold"));
    if (!box || !line || !row) return;
    const at = row.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    Object.assign(line.style, { display: "block", top: `${at.top - frame.top - 1}px`, left: `${at.left - frame.left}px`, width: `${at.width}px` });
  }

  private hideLine() {
    if (this.line.current) this.line.current.style.display = "none";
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
        for (const cell of row.cells) {
          if (typeof cell.animate !== "function" || !cell.offsetParent) continue;
          this.slides.push(
            cell.animate(
              [
                // Climbers pass in front. The cloth behind them keeps the two rows from running together.
                { transform: `translateY(${shift}px)`, position: "relative", zIndex: climbing ? 3 : 2, backgroundColor: climbing ? "var(--color-cloth)" : "transparent" },
                { transform: "none", position: "relative", zIndex: climbing ? 3 : 2, backgroundColor: climbing ? "var(--color-cloth)" : "transparent" },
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
        <div ref={this.line} aria-hidden className="pointer-events-none absolute z-4 hidden h-0.5 bg-gold" />
      </div>
    );
  }
}
