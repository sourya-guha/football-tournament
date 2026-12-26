# Boots & Brotherhood Cup: parallel build plan

Splits `TASK.md` into tracks that can be built at the same time. Build started 27 Dec 2026.

**Answer: 3 subagents at a time**, plus the main session, which sets up, merges and checks.

## 1. Gantt chart

Minutes from "start". These are Claude's working-time estimates, not measurements; allow **2 to 4 hours** in total for failed tests, fixes and permission prompts.

```
Minutes     0    10   20   30   40   50   60   70   80   90   100  110  120
            |----|----|----|----|----|----|----|----|----|----|----|----|
Main        [ S0  ]          G1                   G2         [ Final     ]
Agent A            [ T1 ][T4 ] [ T5 ][  T8    ]    [ T11  ]
Agent B            [   T2    ] [   T7   ][ T10 ]   [   T13   ]
Agent C            [  T3  ]    [  T6  ][  T9   ]   [T12 ]
```

```mermaid
gantt
    title Build plan (hours:minutes from start)
    dateFormat HH:mm
    axisFormat %H:%M

    section Main session
    S0 Setup and shared contracts      :crit, s0, 00:00, 15m
    G1 Merge and check                 :crit, g1, 00:37, 3m
    G2 Merge and check                 :crit, g2, 01:16, 2m
    Final review and local load test   :crit, fin, 01:38, 27m

    section Agent A
    T1 Tournament rules                :t1, 00:15, 12m
    T4 Encryption and offline queue    :t4, 00:27, 10m
    T5 Login and admin                 :t5, 00:40, 12m
    T8 Captains and gamble             :t8, 00:54, 20m
    T11 Intro and animations           :t11, 01:18, 14m

    section Agent B
    T2 Database and security           :crit, t2, 00:15, 22m
    T7 Match console                   :crit, t7, 00:40, 22m
    T10 Knockouts and export           :crit, t10, 01:04, 12m
    T13 Browser tests                  :crit, t13, 01:18, 20m

    section Agent C
    T3 Design system and match rail    :t3, 00:15, 17m
    T6 Live data, live page and table  :t6, 00:40, 14m
    T9 Public pages                    :t9, 00:56, 16m
    T12 Extras                         :t12, 01:18, 10m
```

## 2. Why 3 agents

| Agents | Estimated time | Verdict |
|---|---|---|
| 1 | about 4 h | Slow, but the safest fallback |
| **3** | **about 2 h** | **Best fit** |
| 4 or more | about 2 h | No faster |

- **The chart never has more than 3 useful tracks at once.** The longest chain, S0 → T2 → T7 → T10 → T13 → Final, sets the finish time, and extra agents cannot shorten it.
- **This laptop has limits:** 8 cores and 15.7 GB of memory, with only 2.8 GB free when checked, and 21 GB of free disk. Three agents plus the test database need more free memory than that.
- Aim for at least 6 GB free before starting. If memory stays low, use 2 agents.

## 3. Tracks

Each track owns its folders. No other running track may edit them.

| Track | Branch | Tasks | Owns | Needs |
|---|---|---|---|---|
| S0 | `main` | 1.1 | Config, all packages, shared types, database tables, folder layout | None |
| T1 | `feat/rules` | 1.2, 1.3, 1.4, scoring part of 3.5 | `src/lib/tournament/` | S0 |
| T2 | `feat/database` | 1.5, 1.6, 1.7, server side of 3.3 and 3.4 | `supabase/`, `src/lib/server/` | S0 |
| T3 | `feat/design-system` | 2.1, 4.3 | `src/components/ui/`, `src/components/rail/`, global styles | S0 |
| T4 | `feat/crypto-queue` | 3.2, queue part of 2.5 | `src/lib/gamble/`, `src/lib/offline/` | S0 |
| T5 | `feat/auth-admin` | 2.2 | `src/app/(auth)/`, `src/app/admin/` | T2, T3 |
| T6 | `feat/live` | 2.6, 2.7 | `src/app/api/live/`, home and table pages | T1, T2, T3 |
| T7 | `feat/console` | 2.3, 2.4, rest of 2.5 | `src/app/console/` | T1, T2, T3, T4 |
| T8 | `feat/captains` | 3.1, 3.3, 3.4, rest of 3.5 | `src/app/captain/`, `src/components/gamble/` | T4, T5 |
| T9 | `feat/public-pages` | 4.2 | Matches, teams, players and leaders pages | T6 |
| T10 | `feat/knockouts` | 4.1, 4.8 | `src/app/console/knockouts/`, bracket page, export | T7 |
| T11 | `feat/motion` | 4.4, 4.5, 4.6 | `src/components/motion/`, `public/media/` | T8, T9 |
| T12 | `feat/extras` | 4.9 to 4.12 | `src/components/extras/` | T9, T10 |
| T13 | `test/e2e` | Automated checks for Gates 2, 3 and 4 | `tests/e2e/` | T8, T10 |
| Final | `main` | 4.7, 5.1, local 5.2, 5.5 | Everything | All |

**Where tracks meet:** S0 defines empty slots and shared types first. For example, T7 leaves a half-time slot in the console and T8 supplies the gamble panel for it. The main session connects the pieces during merges.

## 4. Worktrees and commits

Worktrees live in an ignored folder inside the project, so agents can work there without extra permission prompts and share one `node_modules`:

```
C:\Users\soury\projects\alumni                       main
C:\Users\soury\projects\alumni\.claude\worktrees\a     Agent A's current branch
C:\Users\soury\projects\alumni\.claude\worktrees\b     Agent B's current branch
C:\Users\soury\projects\alumni\.claude\worktrees\c     Agent C's current branch
```

Three folders are reused for all tracks, which saves disk space and reinstalling.

**Commits**
- At least one commit per task number, made only when its own tests pass: `feat(rules): add standings tie-breaks (1.2)`
- Tests are committed with the code they check.
- Agents commit only to their own branch and never merge.

**Merging**
1. The agent reports what passed, what failed and anything unfinished.
2. The main session reviews the changes and runs typecheck, lint and tests.
3. It merges with `--no-ff`, so every branch stays visible in the history.
4. It reruns the checks on `main`, ticks `TASK.md`, and starts the next track from the updated `main`.

Branches are kept after merging. Everything stays on this computer unless the user asks to push it.

## 5. Rules that prevent clashes

| Shared thing | Rule |
|---|---|
| Packages | All installed in S0. Agents ask the main session for new ones. |
| Database structure | T2 owns it. Later changes go through the main session as new migrations. |
| Test database | One shared copy, because only one match can be live at a time. A lock lets one agent run database or browser tests at a time. Only the main session resets it. |
| Ports | Agents use 3101, 3102 and 3103. Port 3000 is already used by another of the user's Docker projects, which must be left alone. |
| Docs | Only the main session edits the `.md` files. |

## 6. What waits for the user

Everything above can be built and tested on this laptop with Docker, without any accounts. These need the user's tasks first:

| Waiting | Needs |
|---|---|
| 2.8 Deployment, Sentry connection | U2 |
| Google login test | U5, U6 |
| 3.6 Password reset emails | U5, U8 |
| 5.2 Load test on the real site | U2 |
| Real accounts, squads and team colours | U3, U7, U9, U10 |
| 5.3 Mock match, then 5.4 fixes, 5.6 clean start, 5.7 freeze | U13 |
| 4.13 Memories page | Finished after the event |

**Latest safe date for accounts and domain: 29 December.** That leaves 30 December for deployment and squads, and 31 December for the mock match.
