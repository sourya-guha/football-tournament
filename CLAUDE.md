# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

**Build in progress** (the user said "start" on 27 Dec 2026). `TASK.md` shows what is done.

- `SPEC.md`: rules, schedule, features, architecture, verification. It wins if documents disagree.
- `DESIGN.md`: visual tokens, screens, motion, data model, match states, gamble protocol.
- `TASK.md`: ordered work list. Tick a task only when its "Done when" is true, and do not pass a failing gate.
- `GANTT.md`: parallel tracks, branches and who may edit what.
- `DEPLOY.md`: going live, rollback and restore. `ORGANIZERS.md`: the printed guide for running matches; keep its button names in step with the console.
- `README.md`: the public front page on GitHub. The GitHub copy is filtered: no original video in `media/` and no personal email. Never push there directly; use `scripts/publish-github.sh`, which cleans and pushes every branch.

## Commands

```bash
npm run dev -- -p 3101       # port 3000 belongs to another project on this computer
npm run build
npm run typecheck
npm run lint
npm test                     # fast unit tests, no database
npm test -- tests/unit/standings.test.ts        # one file
npm test -- -t "three-way tie"                  # one test by name
npm run test:db              # needs the local database; takes a lock shared by all worktrees
npm run test:e2e -- tests/e2e/live.spec.ts --project=phone
PORT=3104 npm run test:e2e   # each worktree uses its own port; reuses a server already running there
npm run db:start             # local Supabase in Docker, ports 54321 (API), 54322 (Postgres), 54324 (mail)
npm run db:reset             # rebuild from supabase/migrations and seed.sql
```

Use `npm run` rather than `npx`: worktrees in `.claude/worktrees/<name>` have no `node_modules` of their own and resolve to the main checkout's. Each worktree needs its own copy of `.env.local`. Next.js 16 differs from older versions; its docs are in `node_modules/next/dist/docs/`.

## Architecture

- **Browsers never touch the database.** RLS is on with no policies and no grants for `anon` or `authenticated`. Everything goes through server code in `src/lib/server/` using the secret key, after checking the user's role. Never import that folder from a client component.
- **Match changes are Postgres functions** in `supabase/migrations/`, so each is one transaction. Saving a gamble locks every group match row and Start Match locks one of them, which is what stops late gambles.
- **`src/lib/tournament/` is pure**: scores, stats, standings, clock, schedule and bracket are computed from events, on the server and in the console alike.
- **`src/lib/types.ts`** is the shared contract. The meaning of each event type is documented there.
- **Route handlers, not server actions, for the console queue and saving a gamble:** actions run one at a time and cannot be cancelled, and `next dev` prints their arguments.
- **Reads:** viewers get the cached `GET /api/live`, told when by a stream. **Writes:** server actions returning `ActionResult`. Console events queue in IndexedDB first, with IDs made in the browser.

## What this is

Website for the **Boots & Brotherhood Cup** (BBC Season 1, MB22), a one-day 6-a-side reunion football tournament on **1 January 2027**, with at most about 120 users. Admins run matches on laptops; everyone else uses phones. The user wants production quality and a memorable, animated UI in floodlit navy, with the teams' shirt colours (the look before 28 Dec 2026 was maroon and gold).

## Teams

| Group | Teams (captain) |
|---|---|
| A | NP Oh Yeah FC (Debu), Khela Hobe Syndicate (Hridish), Revengers FC (Tridip) |
| B | Inter Mommy (Dipto), Gooners FC (Mehraj), Comeback 11 (Soham) |

## Constraints that are easy to break

- **No organizer role:** admins run the matches. The database function that checks for this is still called `need_organizer`.
- **Unannounced awards are private:** only admin code may read an award whose `announced_at` is null.
- **Gamble secrecy:** admins must not be able to learn a pick before half time, even by reading the database. Everyone may see *whether* a team has gambled, never on which match. The server seals picks with `GAMBLE_KEY`, which must never be in the database, a log or a browser, and opens them when an admin presses Open gambles at half time, or by itself once the second half starts. All gambles lock on the tournament's first Start Match, never at a clock time; only one cancelled by a walkover may be placed again. Opened picks reach viewers only at full time (`buildSnapshot`); before that only admins see them, to announce on the ground. An account whose password an admin set, before that was removed on 30 Dec 2026 (`profiles.password_by_admin_at`), is never shown its sealed pick again, because that admin could log in as the captain. Only a used mail link (`openLink`) clears that mark, and it also empties `gambles.placed_by`, so a pick sealed before a reset stays hidden: whoever can read the sending mailbox could have done the reset.
- **Derived scores:** scores, stats and rankings are calculated from match events, never stored as typed-in values. Undo voids events rather than deleting them.
- **Live updates use our own stream, not Supabase Realtime,** whose free limit of 100 messages per second cannot fan out a goal to about 150 phones. `/api/live/stream` sends only a version number; phones then fetch the cached `/api/live?v=`, and poll every 5 seconds if the stream fails. `LIVE_STREAM=off` switches it off. A table that viewers see needs the `raise_live_version` trigger.
- **No local SQLite:** Vercel's filesystem is not persistent. The database is Supabase Free, which has no automatic backups of its own and can pause after a week of low activity.
- **Backups:** `backUpIfDue` saves a full copy to the private `backups` storage bucket after every match, once the answer has been sent. It must never throw or slow a match down.
- **"Extra time" means referee stoppage** at the end of a half. A drawn knockout has a 2-minute Golden Period, then penalties. It keeps the status `second_half`: use `stageOf(match)`, not the status, to tell them apart.
- **Accounts are proved by mail:** `/api/mail-link` mails a link, and no account exists until its button is pressed (`/api/new-password`), where the password is chosen. Opening the link must never use it up, because mail scanners do that. The token comes after the `#`, so it reaches no log, and only its hash is stored. The answer must not show whether an address has an account. Never log addresses, links or mail errors as they are. Tests use `@test.local` addresses and `tests/helpers/mail-catcher.ts`, never a real mailbox.
- **`profiles.email_unchecked`** marks accounts nobody has proved: those from before mails worked, and any made straight with the login service. They must stay viewers until an admin has asked the person. A used mail link or logging in with Google clears the mark and retires the old password.
- **A login token outlives its session by up to an hour,** so `getUser` looks the session up in the database. Check logins only through it.
- **Phones never need supabase.co:** photos go through `/files/...` and password login falls back to `/api/login`, because Indian networks have blocked that address.
- **Head-to-head applies only when exactly two teams are level on points.**
