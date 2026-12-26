# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

**Spec approved, build not started. Do not begin building until the user explicitly says "start".**

`SPEC.md` is the source of truth for rules, schedule, features, architecture, build order and verification. Read it before any work. `DESIGN.md` covers how: visual tokens, screens, motion, data model, match states, gamble protocol. `SPEC.md` wins if they disagree. `TASK.md` is the ordered work list: tick a task only when its "Done when" is true, and do not pass a failing gate. `GANTT.md` sets the parallel tracks, branch and worktree rules, and who may edit what.

The folder holds only `SPEC.md`, `DESIGN.md`, `TASK.md`, `GANTT.md`, `media/` (the intro video and 640x640 logo) and a stub `package.json`. Its scripts (`dev`, `build`, `start`, `typecheck`) do not work yet: nothing is installed and there is no source. Replace this section with real commands, including how to run a single test, once the app is scaffolded.

## What this is

Website for the **Boots & Brotherhood Cup** (BBC Season 1, MB22), a one-day 6-a-side reunion football tournament on **1 January 2027**, with at most about 120 users. Organizers use laptops; everyone else uses phones. The user wants production quality and a memorable, animated maroon and gold UI.

## Teams

| Group | Teams (captain) |
|---|---|
| A | NP Oh Yeah FC (Debu), Khela Hobe Syndicate (Hridish), Revengers FC (Tridip) |
| B | Inter Mommy (Dipto), Gooners FC (Mehraj), Comeback 11 (Soham) |

## Constraints that are easy to break

- **Gamble secrecy:** organizers must not be able to learn a pick before half time, even by reading the database. The server must never receive or log the captain's code before the reveal. Gambles lock on Start Match, never at a clock time.
- **Derived scores:** scores, stats and rankings are calculated from match events, never stored as typed-in values. Undo voids events rather than deleting them.
- **Live updates use cached polling, not Supabase Realtime.** The free Realtime limit of 100 messages per second cannot fan out a goal to about 150 phones.
- **No local SQLite:** Vercel's filesystem is not persistent. The database is Supabase Free, which has no automatic backups and can pause after a week of low activity.
- **"Extra time" means referee stoppage** at the end of a half. Drawn knockouts go straight to penalties.
- **Head-to-head applies only when exactly two teams are level on points.**
