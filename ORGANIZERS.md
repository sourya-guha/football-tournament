# Match day guide

For the people who run the matches. Each needs an **Admin** account, and shouldn't be a captain. Print this. Log in on a laptop and open **/console**.

## Before 9:20

- [ ] Both laptops charged, chargers packed, site open and logged in on both
- [ ] Phone hotspot tested, on a different network from the venue internet
- [ ] Paper score sheets and a pen, in case everything fails
- [ ] Every captain has added their squad and placed, or planned, their gamble
- [ ] Everyone who needs a login has made an account (**Log in**, then **Create an account** or **Continue with Google**) and has their role under **People**. Someone who forgot their password presses **Forgot your password?**. If no mail arrives, they look in spam, or use **Continue with Google** with the same email. Admins can't set passwords
- [ ] You can save a full backup
- [ ] The laptop is set never to sleep, and its screen never to turn off, while plugged in

**Who does what:** laptop 1 runs the clock and one team, laptop 2 records the other team. Only laptop 1 presses the lime buttons.

## Every match

1. **Line-ups.** Open the match and choose 6 players and a goalkeeper for each team.
2. **Start.** Hold **Hold to start match** at the whistle. This needs internet. **The day's first start locks every team's gamble**, so before Match 1 ask all six captains: "Gambles done?" You are warned first if any is missing.
3. **Record.** Press the event, then the player. After a goal, choose who assisted or press **No assist**.
4. **Stoppage.** Press **+1**, **+2** or **+3** when the referee announces it.
5. **Half time.** Hold **Half time** at the whistle.
6. **Gambles.** At half time, hold **Open gambles**, beside Start second half. If the button isn't there, there is nothing to open. Only admins see the picks: **announce them on the ground.** Everyone else sees them on the site at full time. If you forget, they open once the second half starts.
7. **Start second half**, then **Full time** at the end. Check the score with the referee.
8. **Backup:** the device that ends a match downloads a full copy by itself, into its Downloads folder. If the browser asks whether this site may download several files, allow it. The site keeps its own copy too (Knockouts and backups, "Saved by the site").
9. **Man of the Match.** Press **Choose Man of the Match**. This can wait, and can also be done on the Awards page.

## Keys

| Key | Event | Key | Event |
|---|---|---|---|
| G | Goal | F | Foul |
| W | Own goal | Y | Yellow card |
| P | Penalty scored | R | Red card |
| M | Penalty missed | O | Offside |
| T | Shot on target | C | Corner |
| S | Shot off target | X | Substitution |
| V | Save | B | Ball changes side |
| K | Change goalkeeper | | |

Left team players: **1 to 6**. Right team players: **7 8 9 0 - =**. Whole team: **Q** left, **E** right. **Ctrl+Z** undoes the last event.

A goal already counts as a shot on target, so do not record both. For an own goal, choose the player who put it in their own net.

**Goalkeeper.** Whoever comes on for the goalkeeper goes in goal by itself. If two players on the pitch swap instead, press **Change goalkeeper** above that team's bench (or **K**), then the player who goes in goal. Never record a swap as a substitution. If the sub for the goalkeeper plays outfield, record the substitution first, then **Change goalkeeper**. The goalkeeper's tile has a small goal on it.

A clean sheet means the team let in no goal in the whole match. It goes to the goalkeeper who was in goal longest.

## When something goes wrong

| Problem | Do this |
|---|---|
| Wrong event | **Undo** or **Edit** beside it. Nothing is ever lost, and you can **Restore** it. |
| Missed an event | **Add missed event**, then set the time |
| Pressed a clock button too early | **More**, then undo it |
| Internet drops | Keep recording and **keep the tab open**. It sends everything when the connection returns. Turn on the hotspot. |
| Internet drops at half time | Carry on. If you can't open the gambles, start the second half anyway: they open by themselves when the connection returns. |
| Red card | The player is off for 10 minutes of play, and the console counts down. Then press **10 minutes over: bring a player on**. |
| Laptop dies | Open the match on the other laptop. The clock is still right. Events that laptop had not sent stay on it until it is switched on again. |
| Running late | **+5** on the match list. Later times move too. Lunch and breaks can be shortened. |
| A match can't be played in its turn | Open any other group match in the list, set its line-ups and press **Start match**. The matches left follow after it. The first match started, whichever it is, locks every gamble. |
| Team does not turn up | **More**, then Walkover. The score is 3-0 and gambles on that match do not count. |

## Knockouts

1. After match 9, open **Knockouts and final table**.
2. If a coin toss is needed, the page says so. Toss it with the captains watching and record the result.
3. Check the top four, then **Confirm these four teams**.
4. The Qualifier 2 and Final places fill in by themselves.
5. Level at full time: hold **Start Golden Period** at the whistle and **End Golden Period** after 2 minutes. A goal in it counts.
6. Still level: penalties, 3 for each team. Choose who kicks first, then **Scored** or **Missed** for each kick. After 3 each, one each until a team misses.

## Match length

Group matches are 13 + 13 minutes. **Qualifier 1, Eliminator and Qualifier 2 are 15 to 17 minutes a half, and the Final 17 to 20.** Choose the length on the match's page before kickoff; it starts at the shortest. The break is 2 minutes. The clock keeps counting past the end of a half: you end it at the whistle.

## Awards and gallery

- **Awards page:** press **Choose** under a trophy. Players are ranked by the usual standard for that award, with their figures, but you decide. Nobody else sees a choice until you announce it. You can correct or withdraw it later. **Golden Boot and Best Defender can have two winners:** tick both players, then announce.
- **Gallery page:** choose pictures, add captions, then **Add to gallery**. They are public at once, so ask the people in them first.
- **A player doesn't want to be on a poster:** open the team's page and hide the poster.

## Points

Win 4, draw 2, loss 0. Gamble right +1, wrong -1, drawn match -1. Never gambling is -1.

Level on points: result between them (only if exactly two teams are level), goal difference, goals scored, fewest cards (yellow 1, red 3), coin toss.

## Clean start after the mock match

Clears all practice matches, gambles and awards but keeps squads and the gallery. **Captains must gamble again afterwards.**

1. Save a full backup from the knockouts page.
2. In the project folder, run this with the backup's file name. It explains what it will do and changes nothing yet.

   ```powershell
   node --env-file=.env.production.local scripts/restore-backup.mjs backup.json --clean-matches
   ```

3. Run it again, adding the `--replace-everything-on=...` text it prints.
4. Close every console tab opened during practice, on all laptops, then open the site again.
