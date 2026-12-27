# Organizer guide

Print this. Log in on a laptop and open **/console**.

## Before 9:30

- [ ] Both laptops charged, chargers packed, site open and logged in on both
- [ ] Phone hotspot tested, on a different network from the venue internet
- [ ] Paper score sheets and a pen, in case everything fails
- [ ] Every captain has added their squad and placed, or planned, their gamble
- [ ] Every captain has their gamble code **written on paper**. Nobody can recover a lost code.
- [ ] The admin can save a full backup

**Who does what:** laptop 1 runs the clock and one team, laptop 2 records the other team. Only laptop 1 presses the gold buttons.

## Every match

1. **Line-ups.** Open the match and choose 6 players and a goalkeeper for each team.
2. **Start.** Ask both captains: "Gambles done?" Then hold **Hold to start match** at the whistle. This locks the gambles and needs internet. If a captain is on their last chance and has no gamble, you are warned first.
3. **Record.** Press the event, then the player. After a goal, choose who assisted or press **No assist**.
4. **Stoppage.** Press **+1**, **+2** or **+3** when the referee announces it.
5. **Half time.** Hold **Half time** at the whistle.
6. **Gambles.** Captains open theirs on their phones, or read you the code to type in. **An unopened gamble costs that team 1 point once the second half starts.**
7. **Start second half**, then **Full time** at the end. Check the score with the referee.
8. **Save a copy:** Knockouts and final table, then Save full backup (admin) or Save scores for Excel.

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

Left team players: **1 to 6**. Right team players: **7 8 9 0 - =**. Whole team: **Q** left, **E** right. **Ctrl+Z** undoes the last event.

A goal already counts as a shot on target, so do not record both. For an own goal, choose the player who put it in their own net.

## When something goes wrong

| Problem | Do this |
|---|---|
| Wrong event | **Undo** or **Edit** beside it. Nothing is ever lost, and you can **Restore** it. |
| Missed an event | **Add missed event**, then set the time |
| Pressed a clock button too early | **More**, then undo it |
| Internet drops | Keep recording and **keep the tab open**. It sends everything when the connection returns. Turn on the hotspot. |
| Internet drops at half time | Gambles need internet. Hold the second half until the hotspot works. |
| Laptop dies | Open the match on the other laptop. The clock is still right. Events that laptop had not sent stay on it until it is switched on again. |
| Captain lost their phone but has the code | Type the code in at half time |
| Captain lost the code | Nobody can open it, including the admin. It counts as -1. |
| Running late | **+5** on the match list. Later times move too. Lunch and breaks can be shortened. |
| Team does not turn up | **More**, then Walkover. The score is 3-0 and gambles on that match do not count. |

## Knockouts

1. After match 9, open **Knockouts and final table**.
2. If a coin toss is needed, the page says so. Toss it with the captains watching and record the result.
3. Check the top four, then **Confirm these four teams**.
4. The Qualifier 2 and Final places fill in by themselves.
5. Level at full time means penalties straight away: choose who kicks first, then **Scored** or **Missed** for each kick.

## Points

Win 4, draw 2, loss 0. Gamble right +1, wrong -1, drawn match 0. Never gambling, or not opening it, is -1.

Level on points: result between them (only if exactly two teams are level), goal difference, goals scored, fewest cards (yellow 1, red 3), coin toss.

## Clean start after the mock match (admin)

Clears all practice matches and gambles but keeps squads. **Captains must gamble again afterwards.**

1. Save a full backup from the knockouts page.
2. In the project folder, run this with the backup's file name. It explains what it will do and changes nothing yet.

   ```powershell
   node --env-file=.env.production.local scripts/restore-backup.mjs backup.json --clean-matches
   ```

3. Run it again, adding the `--replace-everything-on=...` text it prints.
4. Close every console tab opened during practice, on all laptops, then open the site again.
