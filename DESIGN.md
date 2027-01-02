# Boots & Brotherhood Cup: design

How the product in `SPEC.md` should look, behave and fit together. `SPEC.md` decides *what* is built and wins if the two disagree. Part A is visual and interaction design; Part B is technical design.

---

# Part A: Experience

**See it:** open `designs/index.html`. The mockups use sample scores. If a mockup and this file disagree, this file wins.

## 1. Direction

**Match night under floodlights.** The supplied stadium picture sets the scene: deep blue, white light, bright shirts. The teams bring the colour.

- **One bold thing:** the scoreboard, two slabs of team colour meeting on a slant, with the biggest numbers on the page. Everything else is calmer.
- **Team colour is information.** It marks the scoreboard, table rows, fixtures, bracket and team pages. It is never decoration.
- **Gold means won.** Trophies and winners only. **Lime means now:** live marks, current page, and the main button on blue.
- **White pages below the scoreboard,** because most people will read this outdoors.
- **Avoid:** gradients as decoration, a fade-up on every section, all-caps labels, boxes inside boxes.

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| `navy` | `#06163A` | Header, scoreboard area, footer, main text on white |
| `navy-2` | `#0D2659` | Empty bracket places |
| `royal` | `#1657E0` | Buttons and links on white, top-4 line |
| `sky` | `#4CC3FF` | Links and bracket lines on navy |
| `white` / `pale` | `#FFFFFF` / `#EEF5FF` | Page / alternate sections |
| `line` | `#CFDCF2` | Dividers |
| `muted` | `#4A5D85` | Second text on white |
| `on-navy` | `#C3D4F5` | Second text on navy |
| `lime` | `#C6FF3D` | Live, current page, main button on navy |
| `gold` | `#F5B82E` | Winners' names, empty Final places |
| `win` / `loss` | `#0A7A43` / `#C4202B` | Always with "W", "L", "+1" or "−1" |

| Team | Shirt | Hex | Text on it |
|---|---|---|---|
| NP Oh Yeah FC | Black | `#15171C` | White |
| Khela Hobe Syndicate | Red | `#D81F2A` | White |
| Revengers FC | Yellow | `#FFD21F` | Navy |
| Inter Mommy | White | `#FFFFFF` | Navy |
| Gooners FC | Deep blue | `#1F3FB8` | White |
| Comeback 11 | Sky blue | `#5BC4F5` | Navy |

All of these pairs pass 4.5:1. Every shirt has an outline, navy on light and white on dark, so white shows on white and black shows on navy. A team's name always goes with its colour.

## 3. Type

| Role | Typeface |
|---|---|
| Scores, titles, team names, table numbers | Saira Condensed, 800 and 900, figures of equal width |
| Everything else | Sofia Sans, 400 to 700 |

Replaces Grenze and Sofia Sans Condensed. Self-host through `next/font`. Score digits are 92 px on phones and up to 190 on laptops. Page titles are 40 to 72, section titles 31 to 46, text 16, and nothing is below 14. Sentence case, left-aligned text, right-aligned table numbers.

## 4. Space, shape and icons

- Spacing: 4, 8, 12, 16, 24, 40, 64, 80. Phone side margin 16; content is at most 1160 wide.
- **The slant** belongs to the competition: scoreboard, table positions and bracket places. Nothing else is slanted.
- Corners: 6 for controls, 10 for pictures and the points table, 16 for bottom sheets.
- Tap targets: at least 44 px for viewers and 56 px on the console. One simple line icon set.

## 5. The match rail

A timeline under every scoreboard. Home events sit above the line, away events below, stoppage extends each half, and half time is a gap where opened gambles appear. Its length follows the match: 13 + 13 or 20 + 20. Every event is also in a text list.

## 6. Screens

**Navigation.** Phones: Home, Table, Matches, Teams, More. "More" opens a sheet with Awards, Gallery, Rules and the account. The account, or "Log in", is also at the top right. Laptops: Home, Table, Matches, Teams, Awards, Gallery along the top, then the pages for that person's role.

### Home
```
┌───────────────────────────┐
│ [crest] Boots & Broth...  │  navy
│   Live  Second half 17:24 │  stadium, floodlights
│ ▛ NP Oh Yeah ╱ Revengers▜ │  team colours
│ ▙ 1         ╱         1 ▟ │
│ ──●──────── HT ───▸────── │
├───────────────────────────┤
│ Points table              │  white
│ 1▌Inter Mommy   2  −1   5 │
├───────────────────────────┤
│ Matches · Film · Awards · │
│ Gallery · credit line     │
└───────────────────────────┘
```

| When | What the scoreboard shows |
|---|---|
| Before the event | Countdown and first fixture |
| Match live | Live score |
| Between matches | Last result, next match and expected time |
| Lunch or break | Restart time |
| After the final | Champion, with the winner's cup |

The table keeps its place directly below in every state.

### Other viewer screens
- **Table page:** the table stands on a photo of a floodlit small-sided turf (`Stadium scene="turf"`), shown whole and never cropped. The table is the main thing on the page: solid white, large, with a navy top row and points column (`StandingsTable board`). On a phone the photo is above it with plain navy below; on a laptop the photo is behind it.
- **Team page formation:** the whole squad on striped turf by position, with C and VC marks. It is not a line-up, and the caption says so.
- **Trophies:** polished gold (silver for the runner-up) and black lacquer, lit like a photo studio.
- **Points table:** position on the team's colour, team, P, GD and points on phones; W, D, L, form and gamble as well on laptops. Tapping a row on a phone shows the rest. A blue line marks the top 4, and a note explains any tie-break used.
- **Matches:** the day's list with lunch and breaks, as one solid white board on a photo of a rooftop pitch at night (`PhotoStage`; on phones the photo is only at the top), then **Road to the Final**: a connected bracket on laptops, and the four matches in order on phones.
- **Match:** scoreboard, Man of the Match, events, line-ups, stats.
- **Teams:** six cards with the top of each poster, on a photo of a stadium at sunset, placed the same way; the team page shows the whole poster, squad, results and form. **Rules of the cup** follows, in sections that open.
- **Awards:** the two cups large, then five trophies, then Man of the Match for every match.
  - Every card is a picture marked "Open in 3D" (just "3D" on the small cards). Six are the real photos; the Winner and the Runner-up are stills of their 3D models, in the same mood. Pictures tilt under a mouse or a sideways drag. The Awards page loads no 3D.
  - Man of the Match keeps its list, with one link to its trophy in 3D.
- **Trophies look old, not polished:** satin metal with tarnish, light from behind through drifting smoke, as in the real photos.
- **Trophy in 3D**, one page for each of the eight awards, with links to the previous and next trophy:
  - One mood for all: dark bronze lit from behind through warm fog, slightly soft. The Runner-up is the winner's cup in silver, lit in cool white.
  - The models are shaped by hand after the photos in Three.js, so they are close, not exact. The site's own models are in `src/components/trophies/`; `designs/trophies3d-src/` is only the mockup's source.
  - A trophy turns slowly until touched. Dragging turns it any way, left, right, up and down; it stops before going upside down, and a double tap puts it back. Arrow keys and Home do the same.
  - A finger on the trophy turns it; a finger beside it scrolls the page.
  - The 3D code for all eight is about 160 KB, loaded once and only on these pages. It draws only while in view. On a slow device it uses fewer pixels, then stops turning by itself. If a device can't show 3D, the picture stays.
- **Gallery:** pictures at their own shape, never cropped. Opening one shows it large, with arrows, swipe and Escape.

- **Log in:** a navy box in the middle, with rings of light moving outward behind it, from royal through sky to white. The light shows left and right of the box on laptops, and above and below it on phones. Email, password, **Log in**, then **Continue with Google** below. **Create an account** and **Forgot your password?** ask only for the email and then say where the link went, with **Send it again**. The pages the links lead to, "Finish your account" and "Choose a new password", use the same box.
- **Mails:** a navy card on pale blue, one lime button, the link written out below it, and a plain-text version. No pictures, because mail apps block them.

**Organizers.** A coach's tactics board: chalk pitch lines on navy, tilted photos in hand-drawn frames, and on laptops a dashed run of play from role to role. Each role says what it does and when to go to them. The head organizer and tech coordinator have a section each, with the name running over the photo. The patron closes the page the same way, without a "go to" list. The chalk comes from `scripts/draw-chalk.py`.

### Captain (phone)
One page answering "what do I need to do now?", with squad progress and the gamble.

1. Choose one of the three matches.
2. Choose "We win" or "We lose". The screen shows: right +1, wrong −1, draw −1.
3. Press "Seal my gamble". The envelope closes and a seal stamps it.
4. Before the tournament's first kickoff: "Change my gamble". Then "Locked". At full time: "Opened."

### Match console (laptop)
White panels on pale blue, readable in daylight. The layout does not change: home players, events in the middle, away players, with each team's heading in its colour.

- Two steps for most events: player, then event. A goal then asks for an optional assist.
- A goal automatically counts as a shot and a shot on target, so it is entered once.
- Undo stays visible. `Ctrl+Z` undoes the last event recorded on that laptop.
- Start Match, Half Time, Open gambles, Second Half and Full Time need a one-second hold, or a confirmation by keyboard.
- Shortcuts are shown on the buttons and ignored while typing.
- Connection state is always written out: "Synced", "4 events waiting", or "Offline, still recording".
- After Full Time it offers "Choose Man of the Match". This can wait.
- No decorative animation.

### Admin
**People**, **Team colours** and **Change log** are pages in the top menu. People gives roles and sets passwords; it can't make accounts. Awards are chosen on the Awards page and pictures added on the Gallery page, where admins see extra controls. The account button opens "Your account" for every role.

## 7. Motion

| Moment | Behaviour | Length |
|---|---|---|
| Page opens | Floodlights flicker on | 1 s |
| Floodlights, after that | A short, soft flicker now and then: one side, then the other 3.5 s later, repeating every 9 s. Keep both on the same 9 s so they never flicker together: at most two dips in a second, for people sensitive to flashing | 0.6 s |
| Log in | Rings travel outward without stopping, each fading at the edge. Drawn by the graphics chip without a library; stops when hidden; fewer pixels, then a still picture, on slow devices; a still glow if the device can't draw it | 12 s each |
| Goal | Digit flips in, light crosses that half, the scorer appears on the rail | 1.8 s |
| **Gamble opening** | Seal cracks, card rises and turns. Both envelopes open in turn if both gambled here | 3.5 s each |
| Table change | Rows slide to their new places; teams that climbed get a lime edge | 0.8 s |
| Bracket | Lines draw themselves when seen; team names slide into place | 1.2 s |
| Award announced | Shine crosses the trophy, then the winner's name rises | 1.1 s |
| Champion | Cup, team name in its colour, confetti once | 5 s |
| Scrolling, stadium | Moves slower than the page | Follows the scroll |
| Matches on home | All 13, as large cards split in the two teams' colours, move left without stopping and start again after the last. It begins at the live match, or the next one. They wait under a mouse or the keyboard, follow a finger, and have a Pause button | One card every 7 s, always the same speed |
| Scrolling, Matches | In each row the two teams come in from opposite sides and meet at the time | Follows the scroll |
| Tap | Slight press | 0.15 s |

| Hover with a mouse | On a phone instead |
|---|---|
| Trophy photo tilts towards the pointer and shines | Tilts when dragged sideways; shines once when it scrolls into view |
| Team card lifts and its poster slides up | Slight press |
| Gallery picture grows and shows its caption | Caption always visible |
| Menu underline grows | Current page marked |

- Animate `transform` and `opacity` only. Target smooth motion on mid-range Android phones; use soft gradients, never blur filters, which stutter.
- Goal, gamble and award moments play once per event, never for old events on page load.
- Anything that keeps moving by itself needs a way to stop it, so the matches have a Pause button. Live updates must not make the row jump or restart.
- **Reduced motion:** nothing moves by itself, the matches become a plain row to swipe (a 3D trophy still turns when dragged), nothing is hidden, and the film waits for a tap.
- Never play sound without a tap.

**Film:** edge to edge with no frame, melting into the navy on every side. The source is 772x576: a phone shows all of it, wider screens crop it to 2.1 to 1 with the words on top. The crop keeps the film's own words in view. It loads only when nearly in view. On slow or data-saving connections it shows a still picture and a play button.

**Pictures:** `designs/prepare-images.py` makes every prepared copy; originals in `media/` are never changed. Trophies: backgrounds turned to navy, the "Meta AI" mark and bedsheet removed, a reflected person blurred out of the gold ball. The winner's cup had a vase in front of its left handle, so that handle is a mirror of the right one. Posters are only made smaller.

## 8. Words

Plain, warm and short. The same action keeps the same name throughout.

| Situation | Copy |
|---|---|
| Everywhere the credit appears | "An initiative of MB22 Batch, RKMV" |
| No live match | "No match right now. Next is Match 4, about 11:20." |
| Viewer loses connection | "Can't reach the server. Showing the score from 2 minutes ago." |
| Award not given yet | "To be announced" |
| Film | "Turn sound on" / "Turn sound off" |
| Gamble saved | "Sealed. You can change it until the first match kicks off." |
| Late change | "The first match has kicked off, so gambles are locked." |
| Empty squad | "No players yet. Add your first player." |

## 9. Accessibility

- Text contrast at least 4.5:1; large text and controls at least 3:1, including on every team colour and over the brightest part of the stadium picture.
- Full keyboard use with a visible focus ring: royal on white, lime on navy.
- Goals and match phases are announced to screen readers; the ticking clock is not.
- Real table markup, labelled inputs, and usable at 200% zoom and 360 px width.

---

# Part B: Technical design

## 10. Data flow

```
Console ─ queue (IndexedDB) ─▸ server ─▸ Postgres ─▸ /api/live ─▸ Vercel cache ─▸ viewers
                                            └▸ version ─▸ /api/live/stream ─ "changed" ─▸ viewers
Captain ─▸ server encrypts ─▸ gambles (no client can read)
```

Browsers never write to the database directly. Shared pure functions in `src/lib/tournament/` compute scores, stats and standings on the server and give the console instant local results.

## 11. Data model

| Table | Main fields |
|---|---|
| `profiles` | `user_id`, `display_name`, `role`, `team_id` |
| `teams` | `name`, `short_name`, `group`, `colour`, `poster_hidden` |
| `players` | `team_id`, `name`, `photo_path`, `jersey_no` (unique per team), `position`, `squad_role` (captain or vice, only shown), `batch_year` |
| `matches` | `number`, `stage`, `home_team_id`, `away_team_id`, `status`, `planned_at`, `delay_min`, `half_length_s`, `h1_started_at`, `h1_ended_at`, `h2_started_at`, `h2_ended_at`, `h1_stoppage_s`, `h2_stoppage_s`, `walkover_winner_id`, `version` |
| `lineups` | `match_id`, `team_id`, `player_id`, `is_starter`, `is_keeper` |
| `match_events` | `id` (made by the console), `match_id`, `team_id`, `type`, `player_id`, `related_player_id`, `half`, `clock_ms`, `occurred_at`, `created_by`, `voided_at` |
| `gambles` | `match_id`, `team_id`, `ciphertext`, `salt`, `iv`, `placed_by`, `locked_at`, `opened_at`, `opened_pick`, `voided_at` |
| `tiebreak_tosses` | `team_ids`, `winning_order`, `recorded_by` |
| `awards` | `kind`, `match_id` (Man of the Match only), `player_id` or `team_id`, `player2_id` (the second winner of a shared Golden Boot or Best Defender), `note`, `announced_at`. One per kind, and one Man of the Match per match |
| `gallery_photos` | `small_path`, `large_path`, `width`, `height`, `caption`, `position`, `added_by`, `removed_at` |
| `live_version` | One row, `version`. Raised by triggers on every public change |
| `audit_log` | `actor`, `action`, `target`, `before`, `after`, `at` |

- One active gamble per team, enforced by the database.
- `related_player_id` is the assister on a goal, or the player coming on in a substitution.
- A `keeper` event says `player_id` goes in goal, for a swap between players already on the pitch. Without one, the sub for a goalkeeper takes their place.
- Own goals are stored against the player's own team and scored for the opponent.
- Shootout kicks are `match_events` and never count towards goals or top scorer.
- Knockout teams are filled in when an admin confirms the final table, so later corrections cannot silently change the bracket.
- The audit log never records, before opening, that a gamble was placed: its time could hint at the match.
- `mail_links` has one row for each mail asked for in the last day: `kind`, `asked_at`, scrambled address and network for the limits, and, only while a link is open, `email` and the hash of its token.
- `site_visitors` and `page_counts` hold visit counts for the admin page. A visitor is a random number from their browser, never a name, account or address.

## 12. Match states

```
scheduled ─▸ first_half ─▸ half_time ─▸ second_half ─▸ finished
    │                                        └─▸ Golden Period ─▸ finished
    │                                                  └─▸ penalties ─▸ finished
    └─▸ walkover
```

| Change | Server does, in one transaction |
|---|---|
| Start Match | Checks no other match is live, 6 starters per side and missing gambles; the first one of the day locks every gamble; stamps the time |
| Half Time | Stamps the time. **Open gambles** then appears beside **Start second half** if there are any |
| Second Half | Stamps the time |
| Full Time | Finishes. A level knockout keeps the status `second_half` and waits for its Golden Period (`h2_ended_at` set). |
| Start and End Golden Period | Stamp `golden_started_at` and `golden_ended_at`. At the end it finishes, or goes to penalties if still level. |
| Undo | Returns to the previous state, clears its stamp, keeps the audit entry. Undoing Start Match does **not** unlock a gamble on that match. Undoing the day's only kickoff lets the others be changed again. |

Each change sends the match `version` it expects. If another laptop acted first, it is refused and the console refreshes.

**Clock:** elapsed time is the server time now minus the half's start stamp. Devices estimate their offset from the server's time and tick locally. The clock counts past the half's length, as `13:00 +1:24` or `15:00 +1:24`; it never ends a half by itself. The second half begins where the first was due to end. The Golden Period has its own clock, from 0:00 to 2:00.

## 13. Gamble protocol

**Seal, on the server:** the pick arrives over HTTPS at `POST /captain/gamble` and is encrypted as one letter with AES-256-GCM. The key comes from `GAMBLE_KEY`, a random salt, the match and the team (HKDF-SHA-256). The pick is never logged or stored in the clear.

**Save, on the server:** locks all group match rows, then accepts only if no match has ever kicked off, the user captains that team, and the team is playing in the chosen match. A captain whose gamble a walkover cancelled may still place one on a `scheduled` match. Because Start Match locks one of the same rows, a change cannot slip in during kickoff.

**Open, on the server:** at half time an admin's button calls `openGambles`. From the second half on, `openDueGambles` opens any that are left whenever the tournament or a console is loaded, so no timer is needed. The database refuses anything earlier.

**Who sees a pick before that:** only the account that placed it (`placed_by`), so an admin cannot make themselves captain to look. Not even that account sees it if an admin set its password, or if its password was changed by a mailed link after the pick was sealed.

**Score**

| Result | Points |
|---|---|
| Correct | +1 |
| Wrong | -1 |
| Drawn match | -1 |
| Walkover | 0 |
| None placed before the first kickoff | -1 |

Gamble points enter the table at full time, not while the match is live.

## 14. Live snapshot

`GET /api/live` returns everything viewers need for the live, table and schedule screens: server time, a version, current match and events, standings, schedule, and gambles whose match has finished.

- Cached at Vercel for 2 seconds, with stale data served while refreshing.
- `GET /api/live/stream` (server-sent events) sends the version number when it changes, and a small keep-alive. The phone then fetches `/api/live?v=<version>`, so the cache can never answer with older data.
- Each server reads the version about once a second and shares it between all its phones. The stream closes itself after about 4 minutes 45 seconds, and phones return after a random 0 to 3 seconds.
- **Fallback:** if the stream fails twice or stays silent, phones poll every 5 seconds (`src/components/live/poller.ts`) and try the stream again later. While streaming, one safety fetch a minute.
- Phones disconnect when hidden and refresh at once on return.
- After failures, wait longer between tries, up to 30 seconds, and show the age of the data.
- Says which teams have a sealed gamble, but never its match or pick. Never includes email addresses or user IDs. A test checks this.
- Squads and player pages are cached separately and refreshed when edited.

## 15. Offline console

- Every event is saved to IndexedDB before the screen confirms it, then sent in order. Event IDs make retries harmless.
- Half Time, Second Half and Full Time can also queue, carrying the time they happened. Start Match requires a connection.
- If the connection fails throughout half time, delay the second half or undo it afterwards, so captains are not penalised for the internet.
- A refused event stays visible with its reason until an admin fixes or discards it.
- Warn before closing a tab with events waiting.

## 16. Security

| Data | Public | Captain | Admin |
|---|---|---|---|
| Teams, players, matches, events | Read | Read, edit own squad until first kickoff | Read, write |
| Unopened gamble: match and pick | No | Own only | No |
| Not gambled, sealed or opened, for every team | Read | Read | Read |
| Visit counts | No | No | Read |
| Opened gamble | Read | Read | Read |
| Roles | No | No | Write |
| Audit log | No | No | Read |
| Awards, once announced; gallery | Read | Read | Read, write |
| Awards not announced yet | No | No | Read, write |

"Write" always means through a server action that checks the role. Changing a captain's account is logged, because a new captain could replace an unlocked gamble. Photos are resized in the browser, limited to 2 MB, and accepted only as JPEG, PNG or WebP. Captains should get players' permission before uploading photos.

## 17. Still needed

- Whether "2027-2028" on the combined banner is right. Until then the banner is not used, because the cup is on one day, 1 January 2027.
- Whether the poster spellings and shirt numbers should replace those on the site. Known so far: the Comeback 11 poster says "Arghya Sapui" and "Arghyakamal Chakraborty"; the site says "Arghya Sanpui" and "Arghya Kamal Chakraborty".
- The players' agreement to have their faces and names public.
- A clearer photo of the winner's cup, whole and against a plain background.
