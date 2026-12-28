/** SPEC.md section 1 and the gamble in section 3, in plain words. tests/unit/rules.test.ts checks the numbers against the scoring code. */
export interface RuleSection {
  id: string;
  title: string;
  /** The order matters, so the lines are numbered. */
  ordered?: true;
  /** Before the list. */
  intro?: string;
  lines: string[];
  /** After the list. */
  note?: string;
}

export const RULES: RuleSection[] = [
  {
    id: "format", title: "Format",
    lines: [
      "6 teams in 2 groups of 3, with 9 group matches. Every team plays 3.",
      "Matches are played one at a time, in a fixed order.",
      "Both groups share one points table. The top 4 go to the knockouts.",
    ],
  },
  {
    id: "length", title: "Match length",
    lines: [
      "Group matches: 13 minutes, a 2 minute break, 13 minutes.",
      "Qualifier 1, Eliminator and Qualifier 2: 15 to 17 minutes a half, with a 2 minute break. The Final: 17 to 20 minutes a half. The admin sets it before kickoff, by the time left in the day.",
      "The referee can add stoppage time at the end of each half.",
    ],
  },
  {
    id: "points", title: "Points",
    lines: ["Win: 4 points.", "Draw: 2 points.", "Loss: 0 points.", "Gamble points are added to these, so a total can go below zero."],
  },
  {
    id: "gamble", title: "The captain's gamble",
    lines: [
      "Every captain must gamble once, on one of their team's 3 group matches: that they will win it, or that they will lose it.",
      "Right: +1 point.",
      "Wrong: \u22121 point.",
      "The match is drawn: \u22121 point, whichever way they gambled.",
      "Never gambling: \u22121 point. The last chance is before the first match of the tournament kicks off.",
      "All gambles lock when the first match of the tournament kicks off. Until then they can be changed.",
      "At half time of its match the admin opens it and announces it on the ground. The site shows it at full time.",
      "Before that, everyone can see whether a captain has gambled, but not on which match or which way.",
    ],
  },
  {
    id: "players", title: "Substitutions and cards",
    lines: [
      "Each team starts with exactly 6 players, one of them in goal.",
      "Substitutions are rolling and unlimited, while the ball is out.",
      "After a red card the team plays with one player fewer for 10 minutes. Then that player, or another, may come on.",
    ],
  },
  {
    id: "level", title: "Level on points", ordered: true,
    intro: "The first of these that separates the teams decides:",
    lines: [
      "The result between them, but only when exactly 2 teams are level. It is skipped if they drew or haven't met.",
      "Goal difference.",
      "Goals scored.",
      "Fewest card points: 1 for a yellow card, 3 for a red card.",
      "A coin toss, recorded by an admin.",
    ],
    note: "When 3 or more teams are level, the results between them are skipped for all of them.",
  },
  {
    id: "knockouts", title: "Knockouts",
    lines: [
      "Qualifier 1: 1st v 2nd. The winner goes straight to the Final.",
      "Eliminator: 3rd v 4th. The loser is out.",
      "Qualifier 2: the loser of Qualifier 1 v the winner of the Eliminator.",
      "Final: the winner of Qualifier 1 v the winner of Qualifier 2.",
      "Level at full time: a 2-minute Golden Period. Still level: 3 penalties each, then one each until a team misses.",
    ],
  },
  {
    id: "walkover", title: "Walkover",
    lines: [
      "If a team can't play, the other team wins 3\u20130.",
      "Gambles on that match score 0. The captain may gamble again, once, if they have a group match left.",
    ],
  },
];
