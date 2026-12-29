# Boots & Brotherhood Cup: production spec

**An initiative of MB22 Batch, RKMV.**

**Status, 28 Dec 2026:** this describes the Season 1 redesign the user asked for on 28 Dec. It went live on 28 Dec. What is left is in `TASK.md` Stage 7. Mockups are in `designs/`; open `designs/index.html`.

## 1. Rules

- 6 teams, 2 groups of 3, 9 group-stage matches in the order below, one at a time (in an emergency any group match may be started at any time). One combined table.
- Win 4, draw 2, loss 0, plus gamble points. Totals may go negative.
- Group match: 13 + 2 break + 13 minutes. Qualifier 1, Eliminator and Qualifier 2: **15 to 17 minutes a half**. Final: **17 to 20**. An admin sets the length before kickoff, by the time left; it starts at the shortest. All have a 2-minute break and referee stoppage in each half.
- Exactly 6 on the pitch at kickoff, unlimited rolling subs, no squad size limit. A red card is **10 minutes of playing time off**, with the team a player short. Then that player or another may come on.
- Knockouts: Q1 (1st v 2nd), Eliminator (3rd v 4th), Q2 (Q1 loser v Eliminator winner), Final (Q1 winner v Q2 winner). Level at full time: a 2-minute **Golden Period**. Still level: 3 penalties each, then one each until a team misses.
- These follow the organizers' official playing rules, which the Teams page shows in full above the rules of the cup.
- Walkover: 3-0. Gambles on a walkover are void (0), and the captain may gamble again, once, if they have a match left.

**Tie-breaks on equal points**
1. Exactly two teams tied: head-to-head, if they met and it was not a draw
2. Goal difference, then goals for (goals against is shown but cannot separate teams at this point)
3. Fewest card points (yellow 1, red 3)
4. Coin toss, recorded by an admin

With three or more tied, skip step 1 for the whole group of tied teams.

## 2. Schedule

Venue: Bright Arena Football and Cricket Turf, 817 Fartabad Road, Garia, Rajpur Sonarpur, Kolkata 700084. Shown on Home before the first match, on Matches and in the footer, with a link to the map.

| Time | Match |
|---|---|
| 9:30 | 1. Inter Mommy v Gooners FC |
| 10:05 | 2. Khela Hobe Syndicate v Revengers FC |
| 10:40 | 3. Inter Mommy v Comeback 11 |
| 11:15 | 4. NP Oh Yeah FC v Revengers FC |
| 11:50 | 5. Comeback 11 v Gooners FC |
| 12:25 | 6. NP Oh Yeah FC v Inter Mommy |
| 1:00 | 7. Khela Hobe Syndicate v Gooners FC |
| 1:35 | Lunch |
| 2:20 | 8. Revengers FC v Comeback 11 |
| 2:55 | 9. NP Oh Yeah FC v Khela Hobe Syndicate |
| 3:30 | Break |
| 3:50 | Qualifier 1 |
| 4:29 | Eliminator |
| 5:18 | Qualifier 2 |
| 6:07 | Final (ends about 6:45, plus a Golden Period and penalties) |

This is the planned order; times are estimates. In an emergency an admin may start any group match first, and the matches left keep their order after it. Later start times are recalculated from actual kickoffs and finishes plus an admin "Delay +5" button. A group match fills a 35-minute slot and a knockout 39, or 43 for the Final (play, 2 break, 2 stoppage, 5 changeover). **It is dark from about 5:30 pm, so the ground needs lights for Qualifier 2 and the Final.** Lunch and breaks can be shortened. All times are IST.

## 3. Gamble

One compulsory gamble per captain, win or loss, on one of their three group matches: +1 right, -1 wrong, -1 if the match is drawn. Betting on your own loss is allowed.

| Stage | What happens |
|---|---|
| Place | The captain chooses a match and win or loss. The server encrypts the pick before saving it. There is no code to keep. |
| Change | Allowed until the tournament's first match kicks off, by replacing the sealed gamble. |
| Lock | All six at once, when the server records Start Match for the tournament's first match. Never at a clock time. After that nobody can place or change one, even for a later match. The only exception is a gamble cancelled by a walkover: that captain may place a new one, once. |
| Open | An admin holds **Open gambles** at half time. Any left sealed open by themselves once the second half starts, so nobody loses a point for it. Captains have no button. Opened gambles stay open if half time is undone. **Only admins see the pick then, and announce it on the ground.** Everyone else sees "Opened" until full time, when the site shows the pick and the result. |
| Never placed | -1, after the team's third match. The console names every captain without a gamble before the first kickoff. |

**Crypto:** AES-256-GCM with a random salt and IV; the key comes from `GAMBLE_KEY` by HKDF-SHA-256, bound to the match and team. `GAMBLE_KEY` is only in the hosting settings, never in the database.

**What others see before half time:** everyone, viewers included, sees each captain's gamble as not gambled, gambled but not opened, or opened. The pick and the result follow at full time. Nobody sees which match it is on or the pick, except through the unavoidable warning before the last match of a team whose gamble a walkover cancelled. Someone with raw database access could see that a gamble *exists* for a match, but not whether it is win or loss.

**Known limit:** the site can open gambles itself, so someone who controls the hosting *and* the database could open one early. The user accepted this for automatic opening (27 Dec 2026). Admins should therefore not be captains. If `GAMBLE_KEY` is lost or changed, gambles sealed before can never be opened.

## 4. Roles

| Role | Can do |
|---|---|
| Viewer (no login) | Scores, table, line-ups, stats, schedule, teams, rules, bracket, awards, gallery |
| Captain | The above, plus own squad (name, photo, jersey, position, batch year; locks at first kickoff) and own gamble |
| Admin | Run matches, record, edit and undo events, set line-ups, manage delays, open gambles at half time, edit squads, announce awards, manage the gallery, assign roles and captains |

There is no organizer role. **Everyone who runs a match gets an Admin account**, so two laptops can still record the same match. Every admin can also change roles, so choose them carefully. One account has one role: a captain who also runs matches needs a second account. The last admin cannot be removed.

Login: Google, or email and password. Anyone can make an account with an email: the site mails a link, and the account is made when the person opens it and chooses a name and password. Admins can't make accounts. New accounts are viewers until an admin assigns a role. A forgotten password is replaced the same way, by a mailed link that works once, for an hour; every other device is then logged out. An admin can still set a password for someone who can't get their mail. Accounts from before this, whose email nobody has checked, keep working; admins see which they are, and must ask the person before giving a role.

## 5. Match console (admin laptop)

- Start Match (hold to confirm), Half Time, Start Second Half, Add Stoppage (+1/+2/+3), Full Time, Penalties, Undo.
- **Team and player events:** goals (including own goals and penalties), assists, shots, shots on target, saves, fouls, yellow and red cards, corners, offsides, substitutions. Playing time comes from substitutions.
- **Possession:** a team toggle, optional, for a second person.
- Left out: pass accuracy, distance and xG, which need tracking or specialist staff.
- Keyboard shortcuts. Two laptops can record the same match, one per team; one of them controls the clock.
- Edits and undos never delete: events are voided, and an audit log records who changed what.
- **Clock:** worked out from saved server timestamps, so a refresh or closed laptop loses nothing.
- **Weak internet:** events queue in the browser (IndexedDB) with unique IDs and sync later without duplicates. Start Match needs a connection, because the server must lock the gambles, and so does opening gambles; keep a phone hotspot ready.

## 6. Pages and design

`DESIGN.md` holds the look. In short: a deep blue stadium behind the scoreboard, white pages below, and each team's own colour everywhere it appears.

**Home**
1. Scoreboard, then points table. Both are visible on a phone without scrolling during a match.
2. All 13 matches, moving sideways at a steady pace, with a Pause button.
3. The film. It plays silently when scrolled into view and pauses when it leaves. A tap turns the sound on. **No intro, and nobody is asked to skip anything.**
4. Awards, gallery, credit line.

**Teams:** a card for each team, its complete poster as supplied, its squad and results. A **Rules of the cup** section covers format, match length, points, gamble, substitutions and cards, ties, knockouts and walkovers. An admin can hide a poster.

**Awards** (everyone can see it)

| Award | Trophy | Given to |
|---|---|---|
| Winner | Big gold cup | Team |
| Runner-up | The same cup in silver | Team |
| MVP | Gold ball | Player |
| Golden Boot | Boot | Player |
| Golden Glove | Glove | Player |
| Best Playmaker | Open two-handled cup | Player |
| Best Defender | Five-star globe | Player |
| Man of the Match | Gold cup with a wreath | One player in each of the 13 matches |

**Every award opens in 3D on its own page**, where dragging turns the trophy any way. The Awards page itself shows only pictures, so it stays quick.

An admin picks every winner by hand. The list is ranked by the usual standard for each award (see `src/lib/tournament/award-ranking.ts`), with the figures beside each player, as a help; the site never fills in a winner itself. Until announced, an award shows its trophy and "To be announced". An announcement can be corrected or withdrawn, and is logged.

**Gallery** (everyone can see it): admins add, caption and delete pictures. It starts with the posters, trophies and medals.

**Credit line**, always "An initiative of MB22 Batch, RKMV": under the scoreboard, in the footer, on login, awards and gallery, and in the picture shown when the link is shared.

**Title** at the top of the home page, except during a match: "RKMVNDP MB-22 Batch presents", "Boots & Brotherhood Cup", "Season 1, 2027–2028". **Log in** is at the top right of every page, on phones too.

**After the event:** the champion leads the home page.

## 7. Architecture

| Need | Choice |
|---|---|
| App and hosting | Next.js 16 (App Router), TypeScript, Vercel; functions near Mumbai |
| Database, login, photos | Supabase Free, Mumbai region |
| Styling and motion | Tailwind CSS 4, Motion, GSAP |
| Validation and offline queue | Zod, idb |
| Tests | Vitest, Playwright |
| Errors | Sentry |
| Sign-up and password mails | Nodemailer through a Gmail mailbox with an App Password (500 mails a day), EJS templates in `src/mail/` |

**Instant scores use server-sent events, with cached polling behind them.**
- `GET /api/live/stream` stays open and says only "something changed". The phone then fetches the cached `GET /api/live`. A goal should show in about 1 to 2 seconds, instead of 5 to 7.
- Database triggers raise one version number on every public change. Each server checks it about once a second, however many phones it serves.
- Vercel's free plan ends a connection after 5 minutes, so phones reconnect by themselves at staggered times. If the stream fails, polling every 5 seconds takes over.
- For 120 phones over 9 hours, that is about 13,000 connections instead of about 780,000 requests, plus one cached fetch per phone per change. The free monthly allowance is 1,000,000 requests, 4 CPU-hours and 360 GB-hours of memory.
- **Not Supabase Realtime:** its free limit is 100 messages per second, and one goal to 150 phones uses about 150.

**Data:** `awards`, `gallery_photos`, `profiles`, `teams`, `players`, `matches`, `lineups`, `match_events`, `gambles`, `tiebreak_tosses`, `audit_log`. Scores, stats and rankings are calculated from events, never typed in.

**Security**
- Row-level security on every table. No client can read `gambles`; the server returns a gamble only to its captain, or publicly once opened.
- All writes go through server code that verifies the session with `getClaims()`, then checks in the database that the session still exists and which role it has.
- Mail limits, counted in the database: 4 an hour and 8 a day to one inbox, 40 an hour from one network, and 250 sign-up and 150 password mails a day in all.
- The Supabase secret key stays on the server. Reveal attempts and logins are rate limited. Photo uploads are limited by type and size. Each gallery picture is stored small (about 40 KB, for the grid) and large (about 250 KB, loaded only when opened), because free storage and downloads are limited.

**Critical files (to be created)**
- `src/lib/tournament/`: `standings.ts`, `schedule.ts`, `clock.ts`, `bracket.ts`, `stats.ts` (pure functions, tested first)
- `src/lib/gamble/crypto.ts`
- `src/lib/offline/queue.ts`
- `src/app/api/live/route.ts`, `src/app/api/live/stream/route.ts`
- `src/app/(public)/`, `src/app/captain/`, `src/app/console/`, `src/app/admin/`, `src/app/(public)/awards/`, `src/app/(public)/gallery/`, `src/app/dashboard/` (admin only: visits, captain checks, site health)
- `supabase/migrations/`, `supabase/seed.sql` (teams, fixtures)
- `tests/e2e/`

## 8. Claude tools

Chosen from the 316 plugins in the official marketplace catalogue on this computer.

| Plugin | Made by | Use |
|---|---|---|
| `frontend-design` | Anthropic | Distinctive visual design |
| `security-guidance` | Anthropic | Flags security problems as code is written |
| `typescript-lsp` | Anthropic | Accurate type errors and navigation |
| `supabase` | Supabase | Database, security rules, logs |
| `vercel` | Vercel | Deployments, domain, logs |
| `playwright` | Microsoft | Browser tests as each role |
| `context7` | Upstash | Current library docs |
| `sentry` | Sentry | Investigating live errors |

Install each with `claude plugin install <name>@claude-plugins-official`, then restart and sign in through `/mcp`. `typescript-lsp` may also need its language server installed. These plugins replace the separate `claude mcp add` commands suggested earlier; do not install both.

Already built in: `/code-review`, `/security-review`, and the `dataviz` skill for stats charts.

Skipped: `superpowers` and `feature-dev` (heavy multi-agent workflows that this spec already covers), `claude-security` (overlaps with `/security-review`), `chrome-devtools-mcp` (overlaps with Playwright), Figma (no Figma design exists).

## 9. Build order

Each stage ends working and tested. Dates are the latest finish.

| Stage | By | Work |
|---|---|---|
| 1. Foundation | 27 Dec | Git, app scaffold, database and security rules, seed data, tournament logic with tests |
| 2. Match day core | 28 Dec | Login and roles, console, clock, offline queue, live snapshot, first deployment |
| 3. Captains | 29 Dec | Squads, photos, gamble, half-time reveal |
| 4. Experience | 30 Dec | Public pages, intro, animations, knockouts and penalties |
| 5. Prove it | 31 Dec | Load test, reviews, full mock match, reset data, freeze features |
| 7. Season 1 redesign | 31 Dec | Everything asked for on 28 Dec: `TASK.md` Stage 7. Its last step repeats stage 5. |

If time runs short, cut in this order: scroll effects, gallery opening animation, instant scores (5-second updates already work), memories page, possession, stats charts, extra animations. Never cut the clock, undo, gamble secrecy or rankings.

**Needed from the user**
- By 27 Dec: Supabase and Vercel accounts, plugins installed
- By 28 Dec: domain, Google Cloud OAuth client (guided), main admin's email
- By 29 Dec: email service account; emails of the captains and of everyone who will run matches
- By 30 Dec: squads and photos from captains; any old reunion photos

If the domain is late, launch on the `vercel.app` address with Google login first.

## 10. Verification

- **Unit (Vitest):** points, every tie-break including three-way ties, gamble outcomes, delays, clock across stoppage and refresh, bracket, red cards; gamble encryption round trip, wrong key and tampering.
- **Database:** anonymous, viewer, captain and admin accounts each attempt forbidden reads and writes. An admin reading `gambles` must fail.
- **End to end (Playwright, phone and laptop sizes):** captain places gamble; admin starts match; late change rejected; nothing revealed early; an admin opens the gambles at half time, and forgotten ones open at the second half; full time; table updates on a viewer's phone. Also undo, going offline mid-match, a knockout to penalties, and a full 13-match tournament.
- **Redesign:** awards announced and withdrawn, gallery upload and delete, live stream dropping and reconnecting, fallback polling, 20-minute knockouts, no organizer access left anywhere.
- **Load:** 150 simulated viewers for about one minute against the deployed site, with no failed requests and scores visible within about 3 seconds (10 on the fallback). Measure requests, CPU-hours and memory GB-hours. Confirm current Vercel Hobby request limits first.
- **Reviews:** `/code-review` and `/security-review` before the mock match.
- **Mock match, 31 Dec:** real people, laptops, phones and venue internet.

## 11. Match-day safety

- The free database has no automatic backups: export on 31 Dec, then after every match on the day.
- Free projects can pause after a week of low activity: confirm it is awake on 31 Dec and the morning of 1 Jan.
- Bring a second laptop, chargers, a hotspot on a different network, and paper score sheets.
- Keep the last good deployment ready for instant rollback. On 1 Jan, deploy only for serious faults.
