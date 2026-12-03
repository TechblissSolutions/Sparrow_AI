# Sparrow AI

Next.js + Postgres app that replaces the n8n "TechBliss Company Content Agent" for planning, writing, designing, approving and scheduling content.

## Deploy (GitHub + Vercel, automatic)
Every push to `main` runs the checks, updates the database tables and deploys to Vercel production. Pull requests only run the checks.

**One-time setup**
1. **Database.** Create a Postgres database (Supabase: use the **transaction pooler** string). Locally, copy `.env.example` to `.env`, fill it in, then run `npm install && npm run db:setup` once. This also creates the first admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. **Vercel project.** In Vercel choose Add New, Project, and import this repository as a new project. Do not reuse the domain of the marketing site. In Settings, Environment Variables, add everything from `.env.example` for **Production** (`ADMIN_*` are not needed). Set `APP_URL` to the public address, for example `https://app.yourdomain.com`.
3. **Link the pipeline.** Run `npx vercel link` once on your computer in this folder and pick the project. Open `.vercel/project.json` to read `orgId` and `projectId`. Create a token at vercel.com/account/tokens.
4. **GitHub secrets.** Repository, Settings, Secrets and variables, Actions, New repository secret. Add:
   - `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (step 3)
   - `DATABASE_URL` (same value as in Vercel; used to update tables before each deploy)
   - `APP_URL` and `CRON_SECRET` (same values as in Vercel; used by the publish queue)
5. Push to `main`. Watch the run under the Actions tab. Later changes: edit, push, done.

`vercel.json` switches off Vercel's own Git deploys (`git.deploymentEnabled: false`) so that nothing goes live before the tests pass. If you prefer Vercel's built-in deploys, remove that line and delete `.github/workflows/deploy.yml`.

**What runs**
- `ci.yml`: type check, build, then the end-to-end tests against stand-in services and a throwaway database. It never calls Groq, Gemini, GoHighLevel, Razorpay or WordPress.
- `deploy.yml`: runs `ci.yml`, then `node scripts/setup.mjs` (safe to repeat, keeps data), then `vercel build` and `vercel deploy --prod`.
- `publish-due.yml`: every 5 minutes calls `/api/publish-due`, which publishes direct LinkedIn and Facebook/Instagram posts that are due. Vercel's free plan only allows cron once a day, which is why this runs on GitHub. GitHub may delay a run by a few minutes, and pauses schedules in a repository with no activity for 60 days, so push or run it by hand if posts stop going out.
- The daily autopilot (`/api/cron`) stays in `vercel.json`. Vercel sends `CRON_SECRET` to it automatically.

Blog writing can take a couple of minutes. The API route allows 300 seconds, which is the maximum on Vercel's free plan with Fluid compute (on by default for new projects). Requests larger than about 4.5 MB (very large uploaded photos) are rejected by Vercel.

## Set up each client (admin)
1. Add the client, then **Settings**: timezone, strategy, brand colours.
2. In the client's GHL sub-account, create a Private Integration token with scopes:
   `socialplanner/account.readonly`, `socialplanner/post.write`, and `calendars/events.write` (only for calendar markers).
3. Save the location ID, token and the GHL user ID that should author posts.
4. Optional calendar markers: create a **separate calendar used only for content** and save its ID. A marker is a block slot, so on a booking calendar it would block appointments.
5. "Social connect link": the page where this client connects social accounts in your white-labelled CRM. The client sees only "Connect an account".
6. Blogs: WordPress address, user and an application password.
7. Create the client login.

## Weekly flow
Analyse business → connect and refresh accounts → set each account's owner and add past posts → Plan a week → Write pending with images → client approves one version per post → Schedule.

## Home, Studio, Chat, Brand DNA, Autopilot
- **Brand DNA** is built when you analyse the business. Re-analyse existing clients once. Anyone in the workspace can tune it in plain words.
- **Studio** makes ad, social and email designs, optionally around a product photo. Clients can only create if you switch it on. Check product details in generated images.
- **Chat** answers from the workspace data. It cannot see results or publish.
- **Autopilot** (per client) drafts next week (Mon, Wed, Fri at 10:00) and never approves or publishes. Set `CRON_SECRET` on Vercel; `vercel.json` runs it daily at 06:00 IST. One run has a time limit, so many clients take several days; plan ahead manually if needed.
- Client logins are capped at about 40 AI actions a day (best effort).
- Not included: video or UGC clips, ad budget management, comment replies, engagement analytics, credits or billing.

## Upgrading from the first version
Keep your `.env`, replace the other files, then run `npm install` and `node --env-file=.env scripts/setup.mjs` once. Existing data is kept.

## Limits to know
- **Past posts are imported, not fetched.** LinkedIn is not accepting requests for the permission to read a member's posts. Paste them or upload `Shares.csv` from LinkedIn's data export. Instagram import is also paste-only here.
- **Owner detection** uses the account type and the job title entered; it can be overridden.
- **Trending input** is current news headlines (Serper), not trending social posts. There are no search-volume figures.
- **Scheduled is not confirmed published.** The app does not read back delivery status; check the CRM planner for failures.
- A scheduled post cannot be changed or cancelled here; do it in the CRM planner (and the calendar / WordPress).
- If scheduling fails with a timeout, check the planner before retrying to avoid a duplicate.
- WordPress SEO plugin fields (AIOSEO) are not set; only title, excerpt, slug, content and featured image.
- Instagram and others publish one image per post. No carousels, stories, reels or video generation.
- Anyone who has an image link can view that image (the networks need to fetch it).

## Not carried over from the n8n workflow
Higgsfield image/video generation, Sparrow free-trial webhooks, per-session API key settings, Word/HTML/JSON exports, email swipe tool, blog uniqueness score. Keep the n8n workflow running if anything still depends on these.

## Brand
Uses 6OAM brand tokens v1.0 (draft). Official logo files are not in the brand kit, so the header is a text lockup; replace it in `components/Header.tsx`.

## Testing
`scripts/e2e.mjs` runs against stand-in services (`scripts/mock-services.mjs`, port 4010), never real ones.
Against a throwaway database, start the app with:
`GEMINI_BASE_URL=http://localhost:4010 GHL_BASE_URL=http://localhost:4010 SERPER_BASE_URL=http://localhost:4010/news GEMINI_API_KEY=test SERPER_API_KEY=test INSECURE_COOKIES=1 ALLOW_LOCAL_WP=1`
then run `npm run test:e2e`. Never set `INSECURE_COOKIES` or `ALLOW_LOCAL_WP` in production.

## v3: two parts, one app

- **Done for you** (admin > Done for you): your agency clients, as before. GoHighLevel is optional per client.
- **DIY** (`/signup`): self-serve workspaces. They never use GoHighLevel.

### Upgrade
`npm install`, then `npm run db:setup`. Existing clients stay under "Done for you".

### Before DIY sign-ups
1. Admin > Plans & credits: save pricing (sign-ups are closed until then).
2. Razorpay: add the three keys, enable Subscriptions, add a webhook to `APP_URL/api/razorpay` with events subscription.charged, cancelled, halted, completed, paused. Then create plans in the admin panel.
3. Credits are added only by the signed webhook, once per payment. Unused credits carry over.

### Direct social connections
- LinkedIn: add the products "Sign In with LinkedIn using OpenID Connect" and "Share on LinkedIn". Personal profiles only; company pages need LinkedIn's Community Management API approval and are not built. Connections expire (about 60 days) and must be renewed.
- Meta: Facebook Login with pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic, instagram_content_publish. Other people's accounts work only after Meta App Review and business verification. Meta also asks for privacy policy and data deletion pages, which are not included.
- Images must be reachable on a public APP_URL for Facebook and Instagram.

### Publishing queue
Direct posts are published by calling `GET /api/publish-due` with `Authorization: Bearer CRON_SECRET`. In production the GitHub workflow `publish-due.yml` does this every 5 minutes. Locally, run `npm run publisher` in a second terminal.

### Limits
No email verification or password reset yet. The sign-up throttle is in memory. Review free sign-up credits with this in mind. Add terms, privacy and refund pages before charging.
