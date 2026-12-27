import type { AwardKind } from "@/lib/types";

export interface AwardInfo {
  kind: AwardKind;
  name: string;
  picture: { src: string; width: number; height: number };
  /** An example for the line under the winner's name. */
  noteHint: string;
}

const info = (kind: AwardKind, name: string, height: number, noteHint: string, file: string = kind, width = 640): AwardInfo =>
  ({ kind, name, picture: { src: `/trophies/${file}.webp`, width, height }, noteHint });

/** In the order they are shown. The winner's cup is a still of its 3D model; the others are the real photos. */
export const CUPS = [
  info("winner", "Winner", 1200, "Won the Final 2\u20131", "winner-night", 960),
  info("runner-up", "Runner-up", 1068, "Lost the Final 1\u20132"),
];
export const TROPHIES = [
  info("mvp", "MVP", 883, "4 goals and 3 assists"),
  info("golden-boot", "Golden Boot", 940, "6 goals"),
  info("golden-glove", "Golden Glove", 1011, "21 saves"),
  info("playmaker", "Best Playmaker", 1000, "4 assists"),
  info("defender", "Best Defender", 940, "A wall in every match"),
];
export const MEDAL = info("motm", "Man of the Match", 1000, "");

export const awardInfo = (kind: AwardKind): AwardInfo => [...CUPS, ...TROPHIES, MEDAL].find((a) => a.kind === kind)!;
