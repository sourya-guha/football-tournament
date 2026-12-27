# Going live

About an hour, mostly waiting. Do it by 30 December. **Never paste keys or passwords into a chat.** They go only in `.env.production.local` (ignored by git) and in Vercel's settings.

## 1. Supabase

1. At supabase.com, create a project. Region: **South Asia (Mumbai)**. Save the database password somewhere safe.
2. Copy from the project's API settings: the project URL, the **publishable** key and the **secret** key.
3. In the project folder, connect it and create the tables:

   ```powershell
   npm run db:login             # opens the browser
   npm run db:link              # choose the project
   npm run db:push -- --dry-run # lists 4 migrations and changes nothing
   npm run db:push              # creates tables, teams and fixtures on the linked project
   ```

4. **Authentication, URL configuration:** Site URL `https://your-domain`. Redirect URLs: `https://your-domain/**`, and the `vercel.app` address in the same form while testing.
5. **Authentication, Email:** keep "Confirm email" **on**, minimum password length 8. Someone could otherwise sign up with another person's address.

## 2. Vercel

1. Push the code to a **private** GitHub repository and import it at vercel.com. Vercel detects the settings.
2. Add these environment variables for Production:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `SUPABASE_SECRET_KEY` | Secret key. Mark it sensitive. |
   | `GAMBLE_KEY` | 32 random bytes in base64. Mark it sensitive. Set it once: after a change, gambles sealed before can't be opened. |
   | `NEXT_PUBLIC_SENTRY_DSN` | From Sentry. Optional. |
   | `NEXT_PUBLIC_GOOGLE_LOGIN` | `on`, after step 3 |

3. Deploy, then add your domain under Domains. Changing a variable needs a new deployment.

## 3. Google login

1. In Google Cloud Console, create an OAuth client of type **Web application**. The redirect address is shown on the Google page under Supabase Authentication, Providers.
2. Paste the client ID and secret into that Supabase page and switch Google on.
3. **Publish** the Google consent screen. In testing mode, only listed people can log in.
4. Set `NEXT_PUBLIC_GOOGLE_LOGIN` to `on` in Vercel and redeploy.

## 4. Emails

Supabase's own email service sends only a couple of messages an hour, and only to members of the Supabase project, so confirmations and password resets need another sender. Create an account with an email service such as Resend, verify your domain, and enter its SMTP details in Supabase under Authentication, Emails. Then raise the email limit under Rate Limits.

Until this works, ask captains and organizers to use Google.

## 5. First admin and roles

1. The main admin (not a captain) logs in once on the live site.
2. Save the live values as `.env.production.local`, using the names in `.env.example`, and run:

   ```powershell
   node --env-file=.env.production.local scripts/make-admin.mjs person@example.com
   ```

3. Captains and organizers log in once. The admin then sets their roles under **People** (`/admin`) and the shirts under **Team colours**.

## 6. Check it

- [ ] Home page opens on a phone using mobile data
- [ ] Google login, and a password reset email
- [ ] A captain can add a player with a photo
- [ ] `node scripts/load-test.mjs https://your-domain` reports 0 failed
- [ ] Vercel's usage page shows plenty of allowance left
- [ ] Mock match on 31 December, following `ORGANIZERS.md`

## After the mock match

Clear the practice matches but keep accounts and squads: see "Clean start" in `ORGANIZERS.md`. Save a full backup first.

## If something goes wrong

- **A new version broke something:** Vercel, Deployments, choose the last good one, Instant Rollback.
- **Data was damaged:** restore the latest backup. The command shows what it will do and changes nothing until you confirm the address.

  ```powershell
  node --env-file=.env.production.local scripts/restore-backup.mjs backup.json
  ```

- **The database is asleep:** free projects pause after a quiet week. Open the Supabase dashboard and press Restore. Check this on 31 December and early on 1 January.
