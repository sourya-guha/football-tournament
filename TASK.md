# Boots & Brotherhood Cup: tasks

Work list for `SPEC.md` (what) and `DESIGN.md` (how). Build started 27 Dec 2026.

**How to use this file**
- `[ ]` to do, `[x]` done and checked. Tick a task only when its "Done when" is true.
- Work top to bottom unless a task lists something it needs.
- `GANTT.md` groups these tasks into parallel tracks, branches and worktrees. Its order replaces top-to-bottom order during the build.
- The user will do their own tasks after the local build. Anything needing accounts waits; test it locally until then.
- Every stage ends at a **gate**. Do not move on while a gate is failing.
- **Core** tasks are required for match day. **Extra** tasks can be cut if time runs short.

| Stage | Finish by | Result |
|---|---|---|
| 0. Setup | 27 Dec | Accounts and tools ready |
| 1. Foundation | 27 Dec | Rules proven by tests, database secured |
| 2. Match day core | 28 Dec | A match can be run and watched live |
| 3. Captains | 29 Dec | Squads and secret gambles work |
| 4. Experience | 30 Dec | Public site, intro and knockouts finished |
| 5. Prove it | 31 Dec | Mock match passed, features frozen |
| 6. Match day | 1 Jan | Tournament runs |
| **7. Season 1 redesign** | 31 Dec | New look, awards, gallery, instant scores. **Comes before the rest of stage 5** |

---

## Your tasks

### Needed first (27 Dec)
- [ ] **U1** Install the 8 plugins in `SPEC.md` section 8 and restart Claude Code
- [ ] **U2** Create free Supabase, Vercel and Sentry accounts, then sign in through `/mcp`
- [ ] **U3** Ask captains to collect squads: name, photo, jersey number, position, batch year, and permission to show the photo
- [x] **U4** Start Docker Desktop (runs a private test database on this computer)

### By 28 Dec
- [ ] **U5** Provide the domain
- [ ] **U6** Create the Google login client (I will guide you)
- [ ] **U7** Choose the main admin, who should not be a captain, and give their email

### By 29 Dec
- [ ] **U8** Make a Gmail mailbox for the cup and its App Password, and put them in `.env.local` and Vercel (`DEPLOY.md`, step 4)
- [ ] **U9** Give the login emails of the 6 captains and everyone who will run matches (they become admins)
- [x] **U10** Give each team's shirt or bib colour

### By 30 Dec
- [ ] **U11** Check that all squads are entered
- [ ] **U12** Optional: larger or transparent logo, and old reunion photos

### By 31 Dec
- [ ] **U13** Bring people, two laptops, phones and venue internet for the mock match
- [ ] **U14** Pack chargers, a hotspot on another network and paper score sheets

**Already received:** intro video, logo (640x640), teams, captains and fixtures.

Never paste passwords or secret keys into the chat. They go in `.env.local` and in Vercel's settings.

---

## Stage 1: Foundation (27 Dec)

- [x] **1.1 Core: Project setup.** Git with a `.gitignore` covering secrets; Next.js, TypeScript, Tailwind, Vitest, Playwright, lint.
  *Done when:* dev server, build, typecheck, lint and an example test all pass.
- [x] **1.2 Core: Standings.** Points, gamble points, every tie-break, walkovers.
  *Done when:* tests cover two-way and three-way ties, unplayed or drawn head-to-heads, cards, coin toss and negative totals.
- [x] **1.3 Core: Clock and schedule.** Halves, stoppage, delays, breaks.
  *Done when:* tests cover refresh mid-half, time past 13:00, undo, and one late match moving all later ones.
- [x] **1.4 Core: Stats and bracket.** Team and player totals from events, playing time, own goals, red cards, Q1/Eliminator/Q2/Final.
  *Done when:* tests cover voided events, shootout kicks not counting as goals, and every knockout path.
- [x] **1.5 Core: Database.** All tables in `DESIGN.md` section 11, constraints, security rules.
  *Done when:* it rebuilds from empty with one command. *Needs:* U4
- [x] **1.6 Core: Match state functions.** Start, half time, second half, full time, penalties, walkover, undo, each in one transaction.
  *Done when:* two simultaneous changes cannot both succeed, and only one match can be live.
- [x] **1.7 Core: Seed data.** 6 teams, 9 fixtures, 4 knockout places, plus separate fake players for testing.
  *Done when:* the schedule matches `SPEC.md` section 2.

**Gate 1**
- [x] All unit tests pass
- [x] Anonymous, viewer, captain and organizer accounts fail every forbidden read and write, including an organizer reading gambles

## Stage 2: Match day core (28 Dec)

- [x] **2.1 Core: Design basics.** Colours, fonts, buttons, inputs, navigation from `DESIGN.md` sections 2 to 6.
  *Done when:* they work at 360 px and laptop width, with visible keyboard focus.
- [x] **2.2 Core: Login and roles.** Email and password, Google, admin page for assigning roles.
  *Done when:* new accounts are viewers and each role reaches only its own pages. *Google's button is built but untested:* it needs U6.
- [x] **2.3 Core: Console match controls.** Start, half time, second half, full time, stoppage, delay, undo, line-ups.
  *Done when:* a match runs start to finish and survives a refresh.
- [x] **2.4 Core: Console event recording.** Player then event, assists, substitutions, edit, undo, shortcuts, audit log.
  *Done when:* all events in `SPEC.md` section 5 can be recorded, corrected and undone.
- [x] **2.5 Core: Offline queue.** Saved locally, sent in order, no duplicates, clear status.
  *Done when:* disconnecting mid-match and reconnecting loses and duplicates nothing.
- [x] **2.6 Core: Live snapshot.** `/api/live`, caching, 5-second polling, connection-lost message.
  *Done when:* a goal reaches a phone within about 10 seconds and a test proves no private data is included.
- [x] **2.7 Core: Basic live page and table.**
  *Done when:* a viewer sees score, clock, events, table and next match without logging in.
- [ ] **2.8 Core: First deployment.** Vercel, hosted Supabase in Mumbai, secrets, Sentry with gamble codes removed from reports.
  *Done when:* the site works on a real phone. *Needs:* U2; U5 can follow

**Gate 2**
- [x] Locally, one browser runs a full match while a phone-sized one follows it
- [ ] Repeated on the deployed site with a real phone (after 2.8)
- [x] Two laptops record the same match without conflicts

## Stage 3: Captains (29 Dec)

- [x] **3.1 Core: Squads.** Add, edit and remove players, photo resizing and upload, lock at first kickoff.
  *Done when:* a captain can do it all on a phone and cannot edit another team.
- [x] **3.2 Core: Gamble encryption.** As in `DESIGN.md` section 13.
  *Done when:* tests cover the correct code, wrong code, tampering, copying to another match, and equal length for win and loss.
- [x] **3.3 Core: Place and change a gamble.** Choose match, choose result, seal, save code.
  *Done when:* it locks at kickoff, even if a change arrives at the same moment.
- [x] **3.4 Core: Open at half time.** By captain or by code in the console, with limited wrong attempts.
  *Done when:* opening is refused outside half time and appears publicly once opened.
- [x] **3.5 Core: Gamble scoring.** Correct, wrong, draw, unopened, never placed, walkover.
  *Done when:* every row of the scoring table in `DESIGN.md` section 13 has a passing test.
- [ ] **3.6 Core: Sign-up and password reset mails.** *Done when:* both work end to end on the live site. Built, and tested with a mail catcher on this computer. *Needs:* U8

**Gate 3**
- [x] Automated browser test: seal, start, late change refused, early opening refused, open at half time, full time, table correct
- [ ] No unopened pick appears in the database, logs, Sentry or public data
- [ ] Real captains can log in and start entering squads

## Stage 4: Experience (30 Dec)

- [x] **4.1 Core: Knockouts.** Confirm table, coin toss, fill bracket, penalties, champion.
  *Done when:* a full 13-match test tournament produces the right champion.
- [x] **4.2 Core: Public pages.** Matches, match detail, teams, players, leaders, bracket.
  *Done when:* every page works on a phone, including when empty.
- [x] **4.3 Core: Match rail.** *Done when:* it shows live, finished and crowded matches clearly.
- [ ] **4.4 Core: Gamble opening animation.** The signature moment.
  *Done when:* it plays once per opening and runs smoothly on a mid-range Android phone.
  *Built and tested in desktop browsers. Left:* try it on a real phone.
- [ ] **4.5 Core: Intro.** Compressed video, poster, skip, sound button, move into the live page.
  *Done when:* it plays on iPhone and Android, shows once, and never blocks the score.
  *Built and tested in desktop browsers. Left:* try it on a real iPhone and Android phone.
- [x] **4.6 Core: Goal and table animations.** *Done when:* old goals do not replay on refresh.
- [x] **4.7 Core: Accessibility pass.** Reduced motion, keyboard, screen reader, 200% zoom. *Checked automatically on every page; not yet listened to with a real screen reader.*
- [x] **4.8 Core: Data export.** One-click full backup and readable scores file, with a tested restore.
- [x] **4.9 Extra: Champion screen with confetti**
- [x] **4.10 Extra: Stats comparison charts**
- [x] **4.11 Extra: Possession toggle**
- [x] **4.12 Extra: Countdown page**
- [ ] **4.13 Extra: Memories page** (can be finished after the event)

If time runs short, cut from 4.13 upward.

**Gate 4**
- [x] Full browser test suite passes at phone and laptop sizes
- [x] No sideways scrolling at 360 px

## Stage 5: Prove it (31 Dec)

- [x] **5.1 Core: Code review and security review.** *Done when:* every serious finding is fixed and retested.
- [ ] **5.2 Core: Load test.** 150 simulated viewers for about one minute, after checking Vercel's current free limits. *Passed on this computer with no failures. Left:* repeat on the deployed site.
  *Done when:* no requests fail and scores arrive within about 10 seconds.
- [ ] **5.3 Core: Mock match.** Real people at the venue if possible, including a gamble, an undo, an internet cut and a penalty shootout. *Needs:* U13
- [ ] **5.4 Core: Fix problems found, then repeat the failed part.**
- [x] **5.5 Core: Organizer guide.** One printable page: running a match, undo, offline, gamble opening, who to call.
- [ ] **5.6 Core: Clean start.** Export, then clear only test matches, events and gambles. Keep real accounts, teams and squads. **Ask the user before clearing anything.**
- [ ] **5.7 Core: Freeze.** Mark the final version, confirm rollback works, no new features.

**Gate 5: ready for match day**
- [ ] Squads, accounts and roles are correct
- [ ] Fresh backup saved in two places
- [ ] Database awake and live site opens on mobile data

## Stage 6: Match day (1 Jan)

**Before 9:30**
- [ ] Site and database working; both laptops logged in; hotspot tested
- [ ] All 6 captains can log in and know the rule: a draw is -1, and so is never gambling
- [ ] First line-ups entered

**Each match**
- [ ] Line-ups set, any missing-gamble warning handled, then Start Match
- [ ] Half time: hold **Open gambles**
- [ ] Full time: check score and scorers with the referee, then export

**After match 9**
- [ ] Check the table, record any coin toss, confirm the bracket

**After the final**
- [ ] Final export, then announce the awards

---

## Stage 7: Season 1 redesign (28 to 31 Dec)

Asked for on 28 Dec. **Started 28 Dec.** `GANTT.md` splits it between 3 agents, and its order replaces the one below. Look: `designs/index.html` and `DESIGN.md` Part A. Every step ends with the unit, database and browser tests passing, and goes live only when the user approves.

**Your tasks**
- [x] **U15** Look through `designs/index.html` and say what to change
- [ ] **U16** Confirm the ground has lights after 5:30 pm, because the Final now ends about 7:21
- [ ] **U17** Say who runs the matches. They get Admin accounts; a captain needs a second account for this
- [ ] **U18** Check that the players agree to the posters being public
- [ ] **U19** Confirm poster spellings and shirt numbers (`DESIGN.md` section 17)
- [ ] **U20** Optional: a clear photo of the winner's cup

**A. Rules and roles (28 Dec)**
- [x] **7.1 Core: Release what is waiting.** Draw is -1, Open gambles button, admin menu. *Done when:* live and checked, after a backup.
- [x] **7.2 Core: 20-minute knockouts.** Migration for matches 10 to 13 (`half_length_s` 1200, new times). Rail, clock, schedule and wording follow each match's own length.
  *Done when:* tests cover the four new times, a late day, and a clock passing 20:00.
- [x] **7.3 Core: Remove the organizer role.** Types, server checks, database functions, menus, words, tests. Existing organizers become viewers, and the change log says so.
  *Done when:* no organizer can be created, admins can do everything organizers could, and two admins can record one match.
- [x] **7.4 Core: Shirt colours.** Set all six; outline every shirt.

**B. Look (29 Dec)**
- [x] **7.5 Core: Colours, type and frame.** New tokens in `src/app/globals.css`, Saira Condensed, header, phone bar with More, footer, credit line, icons and shared-link picture.
- [x] **7.6 Core: Scoreboard and points table.** *Done when:* both show on a 390x844 phone without scrolling, and goals and table changes animate once.
- [ ] **7.7 Core: Home and film.** Remove the intro, its cover and its skip button.
  *Done when:* the score is the first thing seen, the film plays silently in view, and a tap adds sound on a real iPhone and Android phone.

**C. New pages (29 Dec)**
- [x] **7.8 Core: Teams and rules.** Full posters, a switch to hide one, rules section. *Done when:* the rules match `SPEC.md` section 1.
- [x] **7.9 Core: Awards.** Table, database function, public page, admin choice with numbers beside it, Man of the Match after full time.
  *Done when:* only admins can announce, correct or withdraw; nothing unannounced reaches the public; every change is logged.
- [ ] **7.10 Core: Gallery.** Table, storage, two sizes, upload from a phone, caption, delete, full-screen view.
  *Done when:* a phone photo uploads on mobile data, and wrong file types and non-admins are refused.
- [x] **7.11 Core: Backup and restore** include awards and the gallery list. *Done when:* a restore test brings both back.

**D. Instant scores (30 Dec)**
- [x] **7.12 Core: Version number and stream.** Triggers, `/api/live/stream`, reconnecting. *Done when:* a goal reaches another device within 3 seconds.
- [x] **7.13 Core: Fallback.** *Done when:* blocking the stream still updates scores every 5 seconds, and nobody sees an error.

**E. Finish (30 Dec)**
- [x] **7.14 Core: Remaining pages.** Matches, bracket, match, player, captain, login, dashboard, people, console.
  *Done when:* no maroon is left, and the console works exactly as before.
- [ ] **7.14b Extra: Login rings** from `designs/rings.js`. *Done when:* they are smooth on a mid-range Android phone and never delay logging in.
- [ ] **7.15 Extra: Hover and scroll effects** from `DESIGN.md` section 7, including the matches that keep moving sideways.
  *Done when:* the matches move smoothly on a real Android phone and an iPhone, can be swiped and paused, and a live update doesn't make them jump. If cut, the row stays and is swiped by hand.
- [ ] **7.15b Extra: 3D trophies.** A page for each of the eight awards, `/awards/<award>`, from `designs/trophies3d-src/`. Needs 7.9.
  *Done when:* all eight turn smoothly on a real mid-range Android phone and an iPhone, the page still scrolls beside them, the picture shows if 3D fails, and no other page downloads the 3D code.
- [x] **7.16 Core: Accessibility pass** at 360, 390 and 1366 px, by keyboard and with reduced motion.
- [x] **7.17 Core: Update** `CLAUDE.md`, `ORGANIZERS.md` (now for admins), `DEPLOY.md` and `README.md`.

**F. Prove it (31 Dec)**
- [ ] **7.18 Core: Load test** with 120 to 150 viewers on the live site. Compare requests, CPU-hours and memory with the free limits.
- [ ] Then the unfinished parts of stage 5: mock match, fixes, clean start, freeze.

If time runs short, cut 7.15b (the pictures stay), then 7.15, then the gallery's opening animation, then 7.12 and 7.13 (5-second updates already work). Never cut 7.1 to 7.4 or 7.11.

**Gate 7**
- [ ] The user has seen the new site on their own phone and approved it
- [ ] All tests pass; no old colours, organizer wording or intro left
- [ ] A backup is saved, and rolling back has been tried

---

## Watch list

| Risk | Plan |
|---|---|
| Late start | Extras are cut first; core tasks are not |
| Domain arrives late | Launch on the `vercel.app` address |
| Google login not ready | People make accounts with the mailed link |
| Squads arrive late | Admins enter names and jersey numbers first, photos later |
| Venue internet fails | Offline queue, then hotspot, then paper sheets |
| `GAMBLE_KEY` is lost or changed | Sealed gambles can never be opened; don't touch it in Vercel |
| Redesign breaks match day | The last good version stays one click away in Vercel; nothing new after the freeze |
| Dark by 5:30 pm | Confirm the ground has lights |

## Change log

| Date | Change |
|---|---|
| 27 Dec 2026 | First version |
| 27 Dec 2026 | Added parallel plan; account-dependent work moved after the local build |
| 27 Dec 2026 | Site built and tested locally. Everything left needs accounts, real phones or people. |
| 28 Dec 2026 | Added stage 7: the redesign, awards, gallery, 20-minute knockouts, no organizer role, instant scores |
| 28 Dec 2026 | Planned stage 7 as 9 tracks for 3 agents in `GANTT.md` |
| 28 Dec 2026 | Stage 7 built, merged and tested on this computer. 7.7, 7.10, 7.14b, 7.15 and 7.15b are built but stay open until checked on real phones. 7.1 and 7.18 need the live site. |
| 28 Dec 2026 | Organizers' suggestions: real positions, captains and vice-captains from the official squad list; trophies matched to the right awards, with a silver runner-up cup; "Log in" at the top right on phones; the cup's full title on the home page |
| 28 Dec 2026 | The redesign is live, after a backup of the live data. The film now runs edge to edge. All branches are on GitHub, without the original media or personal email. |
| 28 Dec 2026 | A saved gamble is final once the team has kicked off; opened picks go only to admins until full time; admins can add logins with an email and password; the site backs itself up after every match; turf behind the table, a formation on each team page, and polished gold trophies |
| 28 Dec 2026 | Every gamble now locks at the tournament's first kickoff, not at each team's own; the console names all captains without one before that kickoff |
| 29 Dec 2026 | The organizers' playing rules, on the Teams page and in the console: Golden Period, 3 penalties each, 10-minute red cards, knockout length chosen on the day. Sign-up without email, a backup download after each match, ranked award choices, every event as fast as a goal, the whole turf behind the table, smoky old-gold trophies, and our own page when the connection drops; a solid white table on the Table page, as the user approved in the design |
| 29 Dec 2026 | Admins can no longer make accounts. New accounts and forgotten passwords go through a mailed link (Nodemailer and EJS); a new password logs out every other device at once |
| 30 Dec 2026 | The Organizers page redrawn as a coach's tactics board, as the user approved in the design: big photos, chalk pitch lines, and for each role what it does and when to go to them |
| 31 Dec 2026 | The patron, Chandrajit Ghosh, added at the end of the Organizers page |
| 31 Dec 2026 | A "Change goalkeeper" button in the console, and the clean sheet rule the user chose: none if the team lets in any goal, otherwise the goalkeeper who was in goal longest |
| 2 Jan 2027 | Golden Boot and Best Defender can be shared by two players; the champions' own photo is now the Comeback 11 poster |
