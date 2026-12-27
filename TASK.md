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
- [ ] **U8** Create an email service account for password resets
- [ ] **U9** Give the login emails of the 6 captains and all organizers
- [ ] **U10** Give each team's shirt or bib colour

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
- [ ] **3.6 Core: Password reset emails.** *Done when:* a reset works end to end. *Needs:* U5, U8

**Gate 3**
- [x] Automated browser test: seal, start, late change refused, early opening refused, open at half time, full time, table correct
- [ ] No gamble code or unopened pick appears in the database, logs, Sentry or public data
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
- [ ] All 6 captains can log in and know the rule: unopened by the second half is -1
- [ ] First line-ups entered

**Each match**
- [ ] Line-ups set, any third-match gamble warning handled, then Start Match
- [ ] Half time: open gambles **before** starting the second half
- [ ] Full time: check score and scorers with the referee, then export

**After match 9**
- [ ] Check the table, record any coin toss, confirm the bracket

**After the final**
- [ ] Final export, then publish the memories page

---

## Watch list

| Risk | Plan |
|---|---|
| Late start | Extras are cut first; core tasks are not |
| Domain arrives late | Launch on the `vercel.app` address |
| Google login not ready | Admin creates email and password accounts |
| Squads arrive late | Organizers enter names and jersey numbers first, photos later |
| Venue internet fails | Offline queue, then hotspot, then paper sheets |
| Captain loses the code | It cannot be recovered; remind captains to write it down |

## Change log

| Date | Change |
|---|---|
| 27 Dec 2026 | First version |
| 27 Dec 2026 | Added parallel plan; account-dependent work moved after the local build |
| 27 Dec 2026 | Site built and tested locally. Everything left needs accounts, real phones or people. |
