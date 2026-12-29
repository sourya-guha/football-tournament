# Going live

About an hour, mostly waiting. Do it by 30 December. **Never paste keys or passwords into a chat.** They go only in `.env.production.local` (ignored by git) and in Vercel's settings.

## 1. Supabase

1. At supabase.com, create a project. Region: **South Asia (Mumbai)**. Save the database password somewhere safe.
2. Copy from the project's API settings: the project URL, the **publishable** key and the **secret** key.
3. In the project folder, connect it and create the tables:

   ```powershell
   npm run db:login             # opens the browser
   npm run db:link              # choose the project
   npm run db:push -- --dry-run # lists the migrations still to run and changes nothing
   npm run db:push              # creates tables, teams and fixtures on the linked project
   ```

4. **Authentication, URL configuration:** Site URL `https://your-domain`. Redirect URLs: `https://your-domain/**`, and the `vercel.app` address in the same form while testing.
5. **Authentication, Email:** keep "Confirm email" **on**, minimum password length 8. The site makes accounts by its own mails (step 4); this setting closes the way round it.

## 2. Vercel

1. Push the code to a **private** GitHub repository and import it at vercel.com. Vercel detects the settings.
2. Add these environment variables for Production:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `SUPABASE_SECRET_KEY` | Secret key. Mark it sensitive. |
   | `GAMBLE_KEY` | 32 random bytes in base64. Mark it sensitive. Set it once: after a change, gambles sealed before can't be opened. |
   | `LIVE_STREAM` | Optional. `off` makes scores update every 5 seconds instead of at once. See "Free limits". |
   | `NEXT_PUBLIC_SENTRY_DSN` | From Sentry. Optional. |
   | `NEXT_PUBLIC_GOOGLE_LOGIN` | `on`, after step 3 |
   | `MAIL_USER`, `MAIL_APP_PASSWORD`, `SITE_URL` | See step 4 |

3. Deploy, then add your domain under Domains. Changing a variable needs a new deployment.

## 3. Google login

1. In Google Cloud Console, create an OAuth client of type **Web application**. The redirect address is shown on the Google page under Supabase Authentication, Providers.
2. Paste the client ID and secret into that Supabase page and switch Google on.
3. **Publish** the Google consent screen. In testing mode, only listed people can log in.
4. Set `NEXT_PUBLIC_GOOGLE_LOGIN` to `on` in Vercel and redeploy.

## 4. Mails

The site sends its own mails for new accounts and forgotten passwords, from a Gmail mailbox. Until this is done, both show a message instead, and people can only get in with Google or an account they already have.

**Choose the mailbox with care.** Every reset link is kept in its Sent folder, so whoever can read it can get into any account, admins' included. Make a new one just for the cup, and let nobody else in.

1. Log in to that Google account and switch on **2-Step Verification** under Security. App Passwords need it.
2. Open **myaccount.google.com/apppasswords**, type a name such as "Cup website", and press **Create**. Google shows 16 letters, once. This is the App Password.
3. In `.env.local`, for this computer, and in Vercel under Settings, Environment Variables, for Production:

   | Name | Value |
   |---|---|
   | `MAIL_USER` | The mailbox's address |
   | `MAIL_APP_PASSWORD` | The 16 letters. The spaces don't matter. Mark it sensitive. |
   | `SITE_URL` | `https://your-domain`. The links in the mails lead there. On this computer: `http://127.0.0.1:3101` |
   | `MAIL_FROM_NAME` | Optional. The sender's name, normally "Boots & Brotherhood Cup" |
   | `MAIL_HOST`, `MAIL_PORT` | Leave out for Gmail |

   Without `SITE_URL`, links use the project's own production address on Vercel.
4. Deploy again. Then create an account with your own second address, and look in the spam folder too.

Gmail sends about 500 mails a day. The site stops at 400. To stop all mails at once, delete the App Password in the Google account.

Nothing needs setting in Supabase: its own mails are not used. Leave "Confirm email" on.

## 5. First admin and roles

1. The main admin (not a captain) logs in once on the live site.
2. Save the live values as `.env.production.local`, using the names in `.env.example`, and run:

   ```powershell
   node --env-file=.env.production.local scripts/make-admin.mjs person@example.com
   ```

3. Captains and everyone who will run matches log in once. The admin then makes them captains or admins under **People** (`/admin`) and the shirts under **Team colours**.

## 6. Check it

- [ ] Home page opens on a phone using mobile data
- [ ] Google login, a new account by mail, and a password reset by mail
- [ ] A captain can add a player with a photo
- [ ] `node scripts/load-test.mjs https://your-domain` reports 0 failed
- [ ] Vercel's usage page shows plenty of allowance left
- [ ] Mock match on 31 December, following `ORGANIZERS.md`

## Updating a site that is already live (the Season 1 redesign)

Not during a match. The database changes come first, then the site straight after.

1. Save a full backup from the live knockouts page, and copy it to a second place.
2. `npm run db:push -- --dry-run`, check the list, then `npm run db:push`. **Everyone with the old organizer role becomes a viewer**, so make those who run matches admins under **People**.
3. Deploy a **preview** first and check that it builds. `vercel.json` names the stream's file so that phones that leave are noticed; Vercel's guide doesn't show this for a `src` folder. If the build complains about it, remove the `functions` line and deploy again: the stream then only lets go of such phones after about 5 minutes.
4. Deploy to production, then go through "Check it" above.
5. Save a new full backup. Backups made now also hold awards and the gallery list. The old site can't restore them.

## Free limits

An open stream keeps a server busy, and going over a Vercel limit stops the whole site. Run the load test, then compare Vercel's usage page before and after:

- **Memory** (360 GB-hours a month): how many servers run at once, and whether it drops soon after phones leave
- **CPU** (4 hours a month)
- **Requests** (1,000,000 a month)

If a match day would use more than half of what is left, set `LIVE_STREAM` to `off` and redeploy.

## After the mock match

Clear the practice matches but keep accounts and squads: see "Clean start" in `ORGANIZERS.md`. Save a full backup first.

## If something goes wrong

- **Scores stop being instant:** phones go back to asking every 5 seconds by themselves. Nothing needs doing.
- **A new version broke something:** Vercel, Deployments, choose the last good one, Instant Rollback.
- **Data was damaged:** restore the latest backup. The site makes one after every match: download it from Knockouts and backups, or from the private `backups` bucket in Supabase Storage. The command shows what it will do and changes nothing until you confirm the address. Picture files are not in a backup, only the list of them. Pictures added after the backup leave the gallery, and the command names any it can't bring back.

  ```powershell
  node --env-file=.env.production.local scripts/restore-backup.mjs backup.json
  ```

- **The database is asleep:** free projects pause after a quiet week. Open the Supabase dashboard and press Restore. Check this on 31 December and early on 1 January.
