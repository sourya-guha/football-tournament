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

/** In the order they are shown. The two cups are stills of their 3D models; the others are the real photos. */
export const CUPS = [
  info("winner", "Winner", 1200, "Won the Final 2\u20131", "winner-night", 960),
  info("runner-up", "Runner-up", 1200, "Lost the Final 1\u20132", "runner-up", 960),
];
export const TROPHIES = [
  info("mvp", "MVP", 883, "4 goals and 3 assists"),
  info("golden-boot", "Golden Boot", 940, "6 goals"),
  info("golden-glove", "Golden Glove", 1011, "21 saves"),
  info("playmaker", "Best Playmaker", 940, "4 assists"),
  info("defender", "Best Defender", 1000, "A wall in every match"),
];
export const MOTM = info("motm", "Man of the Match", 1068, "");

/** The awards two players may share. The database checks this too. */
export const canShare = (kind: AwardKind) => kind === "golden-boot" || kind === "defender";

export const awardInfo = (kind: AwardKind): AwardInfo => [...CUPS, ...TROPHIES, MOTM].find((a) => a.kind === kind)!;
