<p align="center"><img src="public/brand/crest.webp" width="200" alt="Boots &amp; Brotherhood Cup crest"></p>

<h1 align="center">Boots &amp; Brotherhood Cup</h1>

<p align="center">The website of a one-day, 6-a-side reunion football tournament on 1 January 2027.<br>
<strong><a href="https://boots-brotherhood-cup.vercel.app">boots-brotherhood-cup.vercel.app</a></strong></p>

Six teams play 13 matches in a day. Admins record each match on a laptop, and everyone else follows the score, table and stats on their phones.

**An initiative of MB22 Batch, RKMV.**

## What it does

| Who | What they can do |
|---|---|
| **Viewers** (no login) | Live score and match timeline, table, schedule, line-ups, player stats, top scorers, knockout bracket, teams and rules, awards with 3D trophies, gallery |
| **Captains** | Manage their squad and photos, and place one secret gamble |
| **Admins** | Run the clock, record goals, cards and substitutions, undo mistakes, run penalty shootouts, announce awards, add pictures, set roles and team colours, save backups |

- **Scores are never typed in.** The score, table and stats are worked out from the recorded events, so undoing a goal corrects everything.
- **It survives bad internet.** The match console keeps recording offline and sends everything once the connection returns, without doubles.
- **The gamble.** Each captain predicts a win or loss in one of their group matches: +1 point if right, −1 if wrong or if the match is drawn. Everyone can see who has gambled, but not the match or the pick. All gambles lock when the tournament's first match kicks off. At half time an admin opens it and announces it on the ground, and the site shows it at full time.

## How it works

![Diagram: phones and laptops talk to the Next.js server on Vercel, and only that server can reach the Supabase database](docs/architecture.png)

- **Browsers never reach the database.** Every read and change goes through the server, which checks the person's role first.
- **Goals show within a second or two.** An open connection tells each phone that something changed, and the phone fetches a shared, cached copy, so a crowd costs little more than one viewer. If that connection fails, phones ask every 5 seconds instead.
- **Match changes are Postgres functions**, so each one happens completely or not at all. Starting a match and saving a gamble lock the same rows, which is what stops late gambles.

**Built with** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Motion, GSAP, Three.js, Supabase and Vercel. Tested with Vitest, Playwright and axe.

## Run it on your computer

You need Node.js and Docker.

```bash
git clone https://github.com/sourya-guha/football-tournament.git
cd football-tournament
npm install
npm run db:start                 # local Supabase; prints the address and keys
cp .env.example .env.local       # then fill it in, as below
npm run db:reset                 # creates the tables, teams and fixtures
npm run dev                      # http://localhost:3000
```

| Setting in `.env.local` | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The API address that `db:start` printed |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key it printed |
| `SUPABASE_SECRET_KEY` | The secret key it printed |
| `GAMBLE_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

New accounts need a mail. To catch those mails on your computer instead of sending them, also set these, and read them at http://localhost:54324:

```
MAIL_USER=cup@test.local
MAIL_APP_PASSWORD=anything
MAIL_HOST=127.0.0.1
MAIL_PORT=54325
SITE_URL=http://localhost:3000
```

The other settings are optional. Never commit `.env.local`.

To get an admin, create an account on the site, then run:

```bash
node --env-file=.env.local scripts/make-admin.mjs you@example.com
```

## Tests

```bash
npm run typecheck
npm run lint
npm test             # unit tests, no database needed
npm run test:db      # needs the local database, and clears it
npm run test:e2e     # browser tests on laptop and phone sizes; also clears it
```

The database and browser tests refuse to run against anything but the local Supabase.

## Where things are

| Folder | What's in it |
|---|---|
| `src/app/` | Pages and routes: `(public)`, `captain`, `console`, `dashboard`, `admin` |
| `src/lib/tournament/` | Scores, standings, clock, schedule and bracket, as pure functions |
| `src/lib/server/` | Everything that touches the database |
| `src/lib/offline/` | The queue that keeps recording without internet |
| `supabase/migrations/` | Tables and match functions |
| `tests/` | Unit, database and browser tests |

## More to read

- [SPEC.md](SPEC.md): tournament rules, features and decisions
- [DESIGN.md](DESIGN.md): look, screens, data model and the gamble protocol
- [ORGANIZERS.md](ORGANIZERS.md): the printed match day guide
- [DEPLOY.md](DEPLOY.md): going live, backups and restoring
