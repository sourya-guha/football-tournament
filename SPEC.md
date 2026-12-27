# Boots & Brotherhood Cup: production spec

## 1. Rules

- 6 teams, 2 groups of 3, 9 group-stage matches in the fixed order below, one at a time. One combined table.
- Win 4, draw 2, loss 0, plus gamble points. Totals may go negative.
- Group match: 13 + 2 break + 13 minutes, plus referee stoppage in each half. Knockouts use the same length unless an organizer changes it.
- Exactly 6 on the pitch at kickoff, unlimited rolling subs, no squad size limit. A red card reduces the allowed number on the pitch.
- Knockouts: Q1 (1st v 2nd), Eliminator (3rd v 4th), Q2 (Q1 loser v Eliminator winner), Final (Q1 winner v Q2 winner). Level at full time: straight to penalties.
- Walkover: 3-0. Gambles on a walkover are void (0), and the captain may gamble again if they have a match left.

**Tie-breaks on equal points**
1. Exactly two teams tied: head-to-head, if they met and it was not a draw
2. Goal difference, then goals for (goals against is shown but cannot separate teams at this point)
3. Fewest card points (yellow 1, red 3)
4. Coin toss, recorded by an organizer

With three or more tied, skip step 1 for the whole group of tied teams.

## 2. Schedule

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
| 4:25 | Eliminator |
| 5:10 | Qualifier 2 |
| 5:55 | Final (ends about 6:25, plus any penalties) |

Order is fixed; times are estimates. Later start times are recalculated from actual kickoffs and finishes plus an organizer "Delay +5" button. Lunch and breaks can be shortened. All times are IST.

## 3. Gamble

One compulsory gamble per captain, win or loss, on one of their three group matches: +1 right, -1 wrong, -1 if the match is drawn. Betting on your own loss is allowed.

| Stage | What happens |
|---|---|
| Place | The captain chooses a match and win or loss. The server encrypts the pick before saving it. There is no code to keep. |
| Change | Allowed until kickoff by replacing the sealed gamble. |
| Lock | When the server records Start Match. Never at a clock time. |
| Open | An organizer or admin holds **Open gambles** at half time. Any left sealed open by themselves once the second half starts, so nobody loses a point for it. Captains have no button. Opened gambles stay open if half time is undone. |
| Never placed | At the captain's third match: place it before kickoff or take -1. |

**Crypto:** AES-256-GCM with a random salt and IV; the key comes from `GAMBLE_KEY` by HKDF-SHA-256, bound to the match and team. `GAMBLE_KEY` is only in the hosting settings, never in the database.

**What others see before half time:** everyone, viewers included, sees each captain's gamble as not gambled, gambled but not opened, or opened with its result. Nobody sees which match it is on or the pick, except through the unavoidable third-match warning. Someone with raw database access could see that a gamble *exists* for a match, but not whether it is win or loss.

**Known limit:** the site can open gambles itself, so someone who controls the hosting *and* the database could open one early. The user accepted this for automatic opening (27 Dec 2026). The main admin should therefore not be a captain. If `GAMBLE_KEY` is lost or changed, gambles sealed before can never be opened.

## 4. Roles

| Role | Can do |
|---|---|
| Viewer (no login) | Table, live match, line-ups, stats, schedule, team and player pages, top scorers, bracket |
| Captain | The above, plus own squad (name, photo, jersey, position, batch year; locks at first kickoff) and own gamble |
| Organizer | Run matches, record, edit and undo events, set line-ups, manage delays, open gambles at half time, edit squads |
| Admin | Organizer powers, plus assigning roles and captains. The user will choose this person. |

Login: Google, or email and password. New accounts are viewers until an admin assigns a role.

## 5. Match console (organizer laptop)

- Start Match (hold to confirm), Half Time, Start Second Half, Add Stoppage (+1/+2/+3), Full Time, Penalties, Undo.
- **Team and player events:** goals (including own goals and penalties), assists, shots, shots on target, saves, fouls, yellow and red cards, corners, offsides, substitutions. Playing time comes from substitutions.
- **Possession:** a team toggle, optional, for a second person.
- Left out: pass accuracy, distance and xG, which need tracking or specialist staff.
- Keyboard shortcuts. Two laptops can record the same match, one per team; one of them controls the clock.
- Edits and undos never delete: events are voided, and an audit log records who changed what.
- **Clock:** worked out from saved server timestamps, so a refresh or closed laptop loses nothing.
- **Weak internet:** events queue in the browser (IndexedDB) with unique IDs and sync later without duplicates. Start Match needs a connection, because the server must lock the gambles, and so does opening gambles; keep a phone hotspot ready.

## 6. Design

- Maroon, deep red and gold from the logo, on near-black. Phone first for viewers, laptop first for the console.
- First visit: the video plays muted with "Sound on" and "Skip", then transitions into the crest and live scoreboard. Later visits skip it. Compress the video with the installed ffmpeg and add a poster image.
- Key moments: goal celebration, half-time gamble reveal as a sealed envelope opening, animated table position changes, bracket progression, champion screen with confetti.
- Motion for interface animation, GSAP for the intro only. Respect reduced-motion settings; keep the console free of decorative animation.
- After the event: a memories page with champion, top scorer and final stats.

## 7. Architecture

| Need | Choice |
|---|---|
| App and hosting | Next.js 16 (App Router), TypeScript, Vercel; functions near Mumbai |
| Database, login, photos | Supabase Free, Mumbai region |
| Styling and motion | Tailwind CSS 4, Motion, GSAP |
| Validation and offline queue | Zod, idb |
| Tests | Vitest, Playwright |
| Errors | Sentry |
| Password and confirmation emails | Custom SMTP (such as Resend) on the user's domain |

**Live scores use cached polling, not Supabase Realtime.** Free Realtime allows 100 messages per second, and one update to 150 phones uses about 150, so a goal could disconnect viewers. Instead, phones request one public snapshot (`/api/live`) about every 5 seconds while the page is visible. Vercel's cache serves it for about 2 seconds, so the database load stays almost the same however many people watch.

**Data:** `profiles`, `teams`, `players`, `matches`, `lineups`, `match_events`, `gambles`, `tiebreak_tosses`, `audit_log`. Scores, stats and rankings are calculated from events, never typed in.

**Security**
- Row-level security on every table. No client can read `gambles`; the server returns a gamble only to its captain, or publicly once opened.
- All writes go through server code that verifies the session with `getClaims()`, then checks the role in the database.
- The Supabase secret key stays on the server. Reveal attempts and logins are rate limited. Photo uploads are limited by type and size.

**Critical files (to be created)**
- `src/lib/tournament/`: `standings.ts`, `schedule.ts`, `clock.ts`, `bracket.ts`, `stats.ts` (pure functions, tested first)
- `src/lib/gamble/crypto.ts`
- `src/lib/offline/queue.ts`
- `src/app/api/live/route.ts`
- `src/app/(public)/`, `src/app/captain/`, `src/app/console/`, `src/app/admin/`, `src/app/dashboard/` (admin only: visits, captain checks, site health)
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

If time runs short, cut in this order: memories page, possession, stats charts, extra animations. Never cut the clock, undo, gamble secrecy or rankings.

**Needed from the user**
- By 27 Dec: Supabase and Vercel accounts, plugins installed
- By 28 Dec: domain, Google Cloud OAuth client (guided), main admin's email
- By 29 Dec: email service account; captains' and organizers' emails
- By 30 Dec: squads and photos from captains; any old reunion photos

If the domain is late, launch on the `vercel.app` address with Google login first.

## 10. Verification

- **Unit (Vitest):** points, every tie-break including three-way ties, gamble outcomes, delays, clock across stoppage and refresh, bracket, red cards; gamble encryption round trip, wrong key and tampering.
- **Database:** anonymous, viewer, captain and organizer accounts each attempt forbidden reads and writes. An organizer reading `gambles` must fail.
- **End to end (Playwright, phone and laptop sizes):** captain places gamble; organizer starts match; late change rejected; nothing revealed early; an organizer opens the gambles at half time, and forgotten ones open at the second half; full time; table updates on a viewer's phone. Also undo, going offline mid-match, a knockout to penalties, and a full 13-match tournament.
- **Load:** 150 simulated viewers for about one minute against the deployed site, with no failed requests and scores visible within about 10 seconds. Confirm current Vercel Hobby request limits first.
- **Reviews:** `/code-review` and `/security-review` before the mock match.
- **Mock match, 31 Dec:** real people, laptops, phones and venue internet.

## 11. Match-day safety

- The free database has no automatic backups: export on 31 Dec, then after every match on the day.
- Free projects can pause after a week of low activity: confirm it is awake on 31 Dec and the morning of 1 Jan.
- Bring a second laptop, chargers, a hotspot on a different network, and paper score sheets.
- Keep the last good deployment ready for instant rollback. On 1 Jan, deploy only for serious faults.
