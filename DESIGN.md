# Boots & Brotherhood Cup: design

How the product in `SPEC.md` should look, behave and fit together. `SPEC.md` decides *what* is built and wins if the two disagree. Part A is visual and interaction design; Part B is technical design.

---

# Part A: Experience

## 1. Direction

**A cup night among old friends.** The crest supplies the ceremony: maroon cloth, struck gold, a wax seal. The people supply the warmth: real names, old photos, plain language.

- **One bold thing:** the sealed gamble opening at half time. It is the only moment of its kind in the tournament, so it gets the richest animation. Everything around it stays quiet.
- **Gold means achievement.** Use it for the crest, the leader, goals, winners and the main action. Never for ordinary borders or decoration.
- **The score is the hero.** During a match, a viewer opening the site sees score and clock without scrolling.
- **Maroon, not black.** The page ground is the logo's own dark maroon.
- **Avoid:** identical rounded cards everywhere, gradient washes, metallic-effect text outside the logo, all-caps labels, and fade-up entrances on every section.

## 2. Colour

Ground colours are sampled from the logo; golds are adjusted from its highlights for legibility.

| Token | Hex | Use |
|---|---|---|
| `ground` | `#1E0305` | Page background |
| `cloth` | `#2B0808` | Panels, table |
| `cloth-raised` | `#3D0E12` | Selected rows, sheets, inputs |
| `ribbon` | `#8E1526` | Crest ribbon, wax seal, filled areas (not text) |
| `gold` | `#E3AE4F` | Main action, leader, goals |
| `gold-light` | `#F9DC8F` | Score digits, brief highlights |
| `ivory` | `#F8EEDC` | Main text |
| `dust` | `#C4A99A` | Secondary text |

| State | Hex | Always paired with |
|---|---|---|
| Live | `#FF5A4F` | The word "Live" |
| Win / correct | `#5CCB8A` | "W" or "+1" |
| Loss / wrong | `#FF8A80` | "L" or "-1" |
| Draw / void | `#B9B2C9` | "D" or "0" |

Button text on gold is `ground`; text on `ribbon` is `ivory`. Colour never carries meaning alone. The site has one theme, dark; the console uses the same tokens with less gold.

**Team colours:** each team gets one identifying colour, shown as a small shirt beside its name. Use the actual bib or jersey colours. Until known, use neutral shirts with initials.

## 3. Type

| Role | Typeface | Notes |
|---|---|---|
| Display | Grenze, 600-700 | Sharp, flared letters that sit well with the crest. Page titles, team names in the match header, champion screen. |
| Everything else | Sofia Sans, 400-700 | Clear at small sizes. |
| Score, clock, table numbers | Sofia Sans Condensed, 700 | Tabular figures, so digits do not jump. |

Both families are on Google Fonts; self-host through `next/font`. Confirm tabular figures work when scaffolding.

Scale in px: 14, 16, 20, 25, 31, 49, and 88 for the live score on phones (up to 160 on large screens). Body is 16; nothing is below 14. Use sentence case, with left-aligned text and right-aligned table numbers.

## 4. Space, shape and icons

- Spacing: 4, 8, 12, 16, 24, 40, 64. Phone side margin 16.
- Corners: 4 for controls, 0 for tables and full-width bands, 16 for bottom sheets. Shape signals purpose.
- Separate sections with space and changes of ground colour, not boxes or shadows.
- Tap targets: at least 44 px for viewers and 56 px on the console.
- One simple line icon set; every console icon also has a text label.

## 5. The match rail

A reusable timeline for every match, drawn from the 13 + 2 + 13 format. Home events sit above the line, away events below, stoppage extends each half, and half time is a gap where opened gambles appear as seals.

```
Inter Mommy     ⚽4'        🟨11'  |  ◉ +1  |      ⚽19'
             ───●──────────●──────┤   HT   ├──────●─────────▸
Gooners FC              ⚽9'       |  ◉ -1  |
```

The rail appears full size on the match page, compact on the home page, and as a thin progress line in the schedule. Every event is also available as a text list.

## 6. Screens

**Navigation.** Phones have a bottom bar: Live, Table, Matches, Teams. Laptops use the same items along the top. "Log in" sits quietly in the header.

### Home / Live (phone)

```
┌───────────────────────────┐
│ [crest]            Log in │
│                           │
│ Live, second half   21:34 │
│ Inter Mommy    Gooners FC │
│       2     –     1       │
│ [match rail]              │
│ Line-ups  Stats  Events   │
├───────────────────────────┤
│ Next: Khela Hobe v        │
│ Revengers, about 10:12    │
├───────────────────────────┤
│ Table (top 4 marked)      │
└───────────────────────────┘
```

| When | What leads the page |
|---|---|
| Before the event | Countdown, crest, first fixture |
| Match live | Live score |
| Between matches | Last result, then next match and expected time |
| Lunch or break | Table and restart time |
| After the final | Champion screen, then memories |

### Other viewer screens
- **Table:** position, team, P, W, D, L, GF, GA, GD, gamble, points. Phones show position, team, P, GD, gamble and points; tapping a row shows the rest. A gold line separates the top 4. A note explains any tie-break used, such as "Ahead on goal difference".
- **Matches:** one list for the day, including lunch and breaks. Shifted times read "About 11:25, was 11:15". The bracket follows, with "1st place" style placeholders until teams are known.
- **Match:** score, rail, line-ups on a 6-a-side pitch, team comparison bars, player stats, events.
- **Team:** squad photos, results, form. **Player:** photo, batch year, jersey, tournament stats.
- **Leaders:** goals, assists, saves and cards.

### Captain (phone)
One page answering "what do I need to do now?", with squad progress and the gamble.

1. Choose one of the three matches.
2. Choose "We win" or "We lose". The screen shows: right +1, wrong -1, draw 0.
3. Press "Seal my gamble". The envelope closes and a wax seal stamps it.
4. The code appears as `K7QM-4XPT` with "Copy code" and: "Write this down. Nobody can recover it."
5. Before kickoff: "Change my gamble". After kickoff: "Locked". From half time: "Open my gamble".

Codes avoid look-alike characters (I, L, O, U) and ignore case and the dash when typed.

### Match console (laptop)

```
┌──────────────────────────────────────────────────────────────┐
│ Match 3  First half  09:41   [+1 min] [Half time]   ● Synced  │
├──────────────────┬────────────────────────┬──────────────────┤
│ Inter Mommy   1  │ Goal    Shot   On tgt  │ Comeback 11   0  │
│ 7  Player name   │ Save    Foul   Corner  │ 4  Player name   │
│ 9  Player name   │ Offside Yellow Red     │ 10 Player name   │
│ …6 on pitch      │ Sub     Own goal  Pen  │ …6 on pitch      │
│ Bench            │                        │ Bench            │
├──────────────────┴────────────────────────┴──────────────────┤
│ 09:12 Goal, #9 Player name            [Edit] [Undo]          │
└──────────────────────────────────────────────────────────────┘
```

- Two steps for most events: player, then event. A goal then asks for an optional assist.
- A goal automatically counts as a shot and a shot on target, so it is entered once.
- Undo stays visible. `Ctrl+Z` undoes the last event recorded on that laptop.
- Start Match, Half Time, Second Half and Full Time need a one-second hold, or a confirmation by keyboard.
- Event shortcuts are shown on the buttons and are ignored while typing in a field.
- Connection state is always written out: "Synced", "4 events waiting", or "Offline, still recording".
- At half time, each captain's gamble shows as "Not opened" with a code field, "Opened", or "None on this match".
- No decorative animation.

### Admin
A people list (search, set role, set team), coin tosses, data export, and the audit log.

## 7. Motion

| Moment | Behaviour | Length |
|---|---|---|
| Intro (first visit) | Video, then the crest settles into the header as the score appears. Skip is visible at once. | Video 27 s, handover 1.2 s |
| Goal | The digit rolls over, a gold band crosses the score, the scorer's name appears | 1.8 s |
| **Gamble opening** | Seal cracks, flap lifts, card rises and turns to show the pick. Both captains' envelopes open one after the other if both gambled here. | 3.5 s each |
| Table change | Rows slide to their new positions, points count | 0.6 s |
| Qualification | Team name travels into its bracket place | 0.8 s |
| Champion | Crest, team name, squad photos, confetti once | 5 s |
| Tap feedback | Slight press | 0.12 s |

- Animate `transform` and `opacity` only. Target smooth motion on mid-range Android phones.
- Goal and gamble moments play once per event ID, and never for old events on page load.
- With reduced motion on, use instant changes or short fades, no confetti, and a still intro.
- Never play sound without a tap.

**Video:** 772x576 and shows people's faces, so display it at its natural shape on a maroon ground rather than cropping or stretching it to fill the screen. Deliver a compressed MP4 with a poster and no preload on slow or data-saving connections.

## 8. Words

Plain, warm and short. The same action keeps the same name throughout.

| Situation | Copy |
|---|---|
| No live match | "No match right now. Next is Match 4, about 11:20." |
| Viewer loses connection | "Can't reach the server. Showing the score from 2 minutes ago." |
| Gamble saved | "Sealed. You can change it until kickoff." |
| Late change | "This match has started, so your gamble is locked." |
| Wrong code | "That code doesn't open this gamble. Check it with the captain." |
| Unopened warning | "Gooners FC's gamble isn't open. Starting the second half costs them 1 point." |
| Empty squad | "No players yet. Add your first player." |

## 9. Accessibility

- Body text contrast at least 4.5:1; large text and controls at least 3:1.
- Full keyboard use with a visible gold focus ring.
- Goals and match phases are announced to screen readers; the ticking clock is not.
- Real table markup, labelled inputs, and usable at 200% zoom and 360 px width.

---

# Part B: Technical design

## 10. Data flow

```
Console ─ queue (IndexedDB) ─▸ server actions ─▸ Postgres ─▸ /api/live ─▸ Vercel cache ─▸ viewers
Captain ─ encrypt in browser ─▸ server actions ─▸ gambles (no client can read)
```

Browsers never write to the database directly. Shared pure functions in `src/lib/tournament/` compute scores, stats and standings on the server and give the console instant local results.

## 11. Data model

| Table | Main fields |
|---|---|
| `profiles` | `user_id`, `display_name`, `role`, `team_id` |
| `teams` | `name`, `short_name`, `group`, `colour` |
| `players` | `team_id`, `name`, `photo_path`, `jersey_no` (unique per team), `position`, `batch_year` |
| `matches` | `number`, `stage`, `home_team_id`, `away_team_id`, `status`, `planned_at`, `delay_min`, `half_length_s`, `h1_started_at`, `h1_ended_at`, `h2_started_at`, `h2_ended_at`, `h1_stoppage_s`, `h2_stoppage_s`, `walkover_winner_id`, `version` |
| `lineups` | `match_id`, `team_id`, `player_id`, `is_starter`, `is_keeper` |
| `match_events` | `id` (made by the console), `match_id`, `team_id`, `type`, `player_id`, `related_player_id`, `half`, `clock_ms`, `occurred_at`, `created_by`, `voided_at` |
| `gambles` | `match_id`, `team_id`, `ciphertext`, `salt`, `iv`, `commitment`, `locked_at`, `opened_at`, `opened_pick`, `voided_at` |
| `tiebreak_tosses` | `team_ids`, `winning_order`, `recorded_by` |
| `audit_log` | `actor`, `action`, `target`, `before`, `after`, `at` |

- One active gamble per team, enforced by the database.
- `related_player_id` is the assister on a goal, or the player coming on in a substitution.
- Own goals are stored against the player's own team and scored for the opponent.
- Shootout kicks are `match_events` and never count towards goals or top scorer.
- Knockout teams are filled in when an organizer confirms the final table, so later corrections cannot silently change the bracket.
- The audit log never records gamble codes or, before opening, that a gamble was placed: its time could hint at the match.
- `site_visitors` and `page_counts` hold visit counts for the admin page. A visitor is a random number from their browser, never a name, account or address.

## 12. Match states

```
scheduled ─▸ first_half ─▸ half_time ─▸ second_half ─▸ finished
    │                                        └─▸ penalties ─▸ finished
    └─▸ walkover
```

| Change | Server does, in one transaction |
|---|---|
| Start Match | Checks no other match is live, 6 starters per side and any missing third-match gamble; locks gambles; stamps the time |
| Half Time | Stamps the time and allows gambles to be opened |
| Second Half | Stamps the time and closes gamble opening |
| Full Time | Finishes. A level knockout goes to penalties. |
| Undo | Returns to the previous state, clears its stamp, keeps the audit entry. Undoing Start Match does **not** unlock a gamble. |

Each change sends the match `version` it expects. If another laptop acted first, it is refused and the console refreshes.

**Clock:** elapsed time is the server time now minus the half's start stamp. Devices estimate their offset from the server's time and tick locally. The clock counts past 13:00 as `13:00 +1:24`; it never ends a half by itself. The second half begins at 13:00.

## 13. Gamble protocol

**Seal, in the browser**
1. Generate a 40-bit code (8 Crockford base32 characters), a 16-byte salt, a 12-byte IV and a 16-byte nonce.
2. Derive the key from the code with PBKDF2-SHA-256, 600,000 rounds.
3. Encrypt `{pick, nonce}` with AES-256-GCM, binding `match_id` and `team_id`. Pad so win and loss have equal length.
4. Send ciphertext, salt, IV and `SHA-256(match_id, team_id, pick, nonce)`. Keep the code in that browser only.

**Save, on the server:** locks the match row, then accepts only if the match is `scheduled`, the user captains that team, and the team is playing in it. Because Start Match locks the same row, a change cannot slip in during kickoff.

**Open, on the server:** requires `half_time`, then decrypts using the submitted code, checks the commitment and publishes the pick. Limit to 10 wrong attempts per gamble per 10 minutes. Codes are never logged, stored or sent to Sentry; remove them from error reports.

**Score**

| Result | Points |
|---|---|
| Opened, correct | +1 |
| Opened, wrong | -1 |
| Drawn match or walkover | 0 |
| Unopened once the second half starts | -1, whatever the result |
| None placed by the third match | -1 |

Gamble points enter the table at full time, not while the match is live.

## 14. Live snapshot

`GET /api/live` returns everything viewers need for the live, table and schedule screens: server time, a version, current match and events, standings, schedule, and opened gambles.

- Cached at Vercel for 2 seconds, with stale data served while refreshing.
- Phones poll every 5 seconds when visible, stop when hidden, and refresh at once on return. Add slight random timing so requests spread out.
- After failures, wait longer between tries, up to 30 seconds, and show the age of the data.
- Says which teams have a sealed gamble, but never its match or pick. Never includes email addresses or user IDs. A test checks this.
- Squads and player pages are cached separately and refreshed when edited.

## 15. Offline console

- Every event is saved to IndexedDB before the screen confirms it, then sent in order. Event IDs make retries harmless.
- Half Time, Second Half and Full Time can also queue, carrying the time they happened. Start Match and gamble opening require a connection.
- If the connection fails throughout half time, delay the second half or undo it afterwards, so captains are not penalised for the internet.
- A refused event stays visible with its reason until an organizer fixes or discards it.
- Warn before closing a tab with events waiting.

## 16. Security

| Data | Public | Captain | Organizer | Admin |
|---|---|---|---|---|
| Teams, players, matches, events | Read | Read, edit own squad until first kickoff | Read, write | Read, write |
| Unopened gamble: match and pick | No | Own only | No | No |
| Not gambled, sealed or opened, for every team | Read | Read | Read | Read |
| Visit counts | No | No | No | Read |
| Opened gamble | Read | Read | Read | Read |
| Roles | No | No | No | Write |
| Audit log | No | No | Read | Read |

"Write" always means through a server action that checks the role. Changing a captain's account is logged, because a new captain could replace an unlocked gamble. Photos are resized in the browser, limited to 2 MB, and accepted only as JPEG, PNG or WebP. Captains should get players' permission before uploading photos.

## 17. Still needed

- Each team's shirt or bib colour
- A high-resolution logo, ideally with a transparent background
- Old reunion photos for the countdown and memories pages
