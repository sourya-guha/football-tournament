import type { RuleSection } from "./rules";

/**
 * The organizers' "Official Tournament Playing Rules", in their order and as they wrote them. Rules of the cup covers
 * the format, the table and the gamble. Where both speak of the same thing, tests/unit/rules.test.ts checks they agree.
 */
export const PLAYING_RULES: RuleSection[] = [
  {
    id: "timing", title: "Match timing",
    lines: [
      "The match must start within the allotted time.",
      "Group stage: each half lasts 13 minutes, with a 2-minute half-time break. There is no extra time or penalty shootout.",
    ],
  },
  {
    id: "restarts", title: "Restarts and ball movement",
    lines: [
      "When the ball goes out over the touchline, it comes back with a kick-in instead of a throw-in.",
      "There is no offside rule.",
      "Direct volleys from the goalkeeper are not allowed.",
      "No direct goals from a back kick, kick-off, corner or kick-in.",
      "Opponents must stay above the centre line during back kicks.",
      "A two-touch violation applies on restarts.",
    ],
  },
  {
    id: "goalkeeper", title: "The goalkeeper",
    lines: [
      "The keeper may handle the ball only inside the \u201cD\u201d area, and not for more than 10 seconds.",
      "You may pass the ball back to your own goalkeeper, but the keeper must not touch it with their hands. Doing so is a foul.",
      "Passing back on purpose to waste time gets a card.",
    ],
  },
  {
    id: "free-kicks", title: "Free kicks and penalties",
    lines: ["Free kicks: a wall of 1 or 2 players is allowed, 4 to 5 steps away.", "Penalties: only a one-step run-up is allowed."],
  },
  {
    id: "subs", title: "Substitutions",
    lines: [
      "Rolling substitutions are allowed only when the ball is out. The substitute enters after the player has left.",
      "All 9 players in a squad must be rotated, so that everyone plays.",
    ],
  },
  {
    id: "discipline", title: "Fouls and discipline",
    lines: [
      "The referee may show a yellow or red card for fouls, misconduct and similar offences. A yellow card is a final warning.",
      "If the situation gets beyond the referee's control, Coordinator Deepro may step in and show a yellow or red card.",
      "A red card sends the player off the ground for 10 minutes, and the team plays with one player fewer during that time.",
      "The referee's decision is final. No arguments or protests.",
      "Abusive language and bad conduct are strictly prohibited.",
    ],
  },
  {
    id: "protocol", title: "Points",
    lines: ["Group stage: win +4, draw +2, loss 0, gamble \u00b11."],
  },
  {
    id: "knockout-protocol", title: "Knockout matches",
    lines: [
      "Each half lasts 15 to 17 minutes. In the Final, each half lasts 17 to 20 minutes. The exact length depends on the time left on the day.",
      "Level at full time: a 2-minute Golden Period.",
      "Still level: penalties, 3 for each team. The one-step rule applies.",
    ],
  },
];
