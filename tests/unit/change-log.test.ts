import { describe, expect, test } from "vitest";
import { logSentence, type Names } from "@/app/admin/log/sentence";
import type { Match, Player, Team } from "@/lib/types";

const names = {
  teams: [{ id: 4, name: "Inter Mommy" }, { id: 5, name: "Gooners FC" }] as Team[],
  matches: [{ id: 1, stage: "group" }, { id: 13, stage: "final" }] as Match[],
  players: [{ id: "p1", name: "Arjun Sen", jerseyNo: 9 }, { id: "p2", name: "Neel Roy", jerseyNo: 4 }] as Player[],
  people: new Map([["u1", "Dipto"]]),
} satisfies Names;
const say = (action: string, target: string, before: unknown = null, after: unknown = null) => logSentence({ action, target, before, after }, names);

describe("the change log in plain words", () => {
  test("awards are named, with their winner", () => {
    const boot = "award:golden-boot";
    expect(say("choose_award", boot, null, { player_id: "p1" })).toBe("Chose Arjun Sen for the Golden Boot award, not announced yet");
    expect(say("announce_award", "award:winner", null, { team_id: 4 })).toBe("Announced the Winner award: Inter Mommy");
    expect(say("correct_award", boot, { player_id: "p1" }, { player_id: "p2" })).toBe("Corrected the Golden Boot award from Arjun Sen to Neel Roy");
    expect(say("correct_award", boot, { player_id: "p1", note: "5" }, { player_id: "p1", note: "6" })).toBe("Corrected the line under Arjun Sen for the Golden Boot award");
    expect(say("withdraw_award", boot, { player_id: "p1" }, { player_id: "p1" })).toBe('Withdrew the Golden Boot award from Arjun Sen. It is "To be announced" again');
    expect(say("announce_award", boot, null, { player_id: "p1", player2_id: "p2" })).toBe("Announced the Golden Boot award: Arjun Sen and Neel Roy");
    expect(say("announce_award", "match:13", null, { player_id: "p2" })).toBe("Announced Man of the Match in the Final: Neel Roy");
  });

  test("pictures, posters and restores never show an id", () => {
    const target = "picture:7d9a4b7e-0000-4000-8000-000000000000";
    const all = [
      say("add_picture", target, null, { caption: "The cup" }),
      say("add_picture", target, null, { caption: null }),
      say("edit_caption", target, { caption: null }, { caption: "The cup" }),
      say("edit_caption", target, { caption: "The cup" }, { caption: null }),
      say("delete_picture", target, { caption: "The cup" }, { caption: "The cup" }),
      say("hide_poster", "team:4"), say("show_poster", "team:4"),
      say("restore_backup", "tournament"), say("restore_backup", "tournament", null, { missing_pictures: [{}] }),
    ];
    expect(all).toEqual([
      'Added a picture to the gallery, "The cup"', "Added a picture to the gallery, without a caption",
      'Changed a picture\'s caption from nothing to "The cup"', 'Removed a picture\'s caption, "The cup"',
      'Deleted a picture from the gallery, "The cup"', "Hid the poster of Inter Mommy", "Showed the poster of Inter Mommy again",
      "Restored the whole site from a backup", "Restored the whole site from a backup. 1 picture could not be brought back",
    ]);
  });

  test("matches, events, squads and accounts", () => {
    const goal = { match_id: 1, team_id: 4, type: "goal", player_id: "p1", related_player_id: "p2" };
    expect(say("record_event", "event:x", null, goal)).toBe("Recorded in Match 1: goal, #9 Arjun Sen, assist #4 Neel Roy, Inter Mommy");
    expect(say("void_event", "event:x", goal, goal)).toMatch(/^Undid in Match 1: goal/);
    expect(say("start_match", "match:13")).toBe("Started the Final");
    expect(say("set_stoppage", "match:1", { h1_stoppage_s: 0, h2_stoppage_s: 0 }, { h1_stoppage_s: 0, h2_stoppage_s: 120 })).toBe("Set stoppage in the second half of Match 1 to 2 min");
    expect(say("open_gamble", "match:1", null, { team_id: 4, pick: "win" })).toBe("Opened the gamble of Inter Mommy on Match 1: a win");
    expect(say("save_player", "player:p1", null, { name: "Arjun Sen", jersey_no: 9, team_id: 4 })).toBe("Added #9 Arjun Sen to Inter Mommy");
    expect(say("set_role", "profile:u1", null, { role: "captain", team_id: 4 })).toBe("Made Dipto captain of Inter Mommy");
    expect(say("create_login", "profile:u1")).toBe("Made a login for Dipto"); // no longer possible, but old lines stay
    expect(say("reset_password", "profile:u1")).toBe("Dipto chose a new password with a mailed link");
    expect(say("something_new", "thing:1")).toBe("Something new");
  });
});
