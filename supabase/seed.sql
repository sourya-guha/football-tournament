-- Runs only on a local `npm run db:reset`, never on the hosted database. Teams and matches are in
-- migrations, and fake squads and accounts come from tests/helpers/factories.ts, so nothing is needed here.
select 1;
