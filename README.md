# Carbon Common portal

The agent dashboard at **portal.carboncommon.com.au**. Next.js on Vercel, Supabase for sign-in and data.

## What's in stage 1
- **Sign-in** by emailed link, invite-only (`/signin`). "Book a meeting" goes to carboncommon.com.au/book.
- **Dashboard** at `/`: the approved prototype design, behind sign-in. Listings are still sample data (stage 2 connects Notion).
  Each person's prices are worked out on the server from their agency's zone and set prices; the zone never reaches the browser.
- **Team back end** at `/team` (Carbon Common team only):
  - *Agencies*: add agencies, pick their price list (Zone 1/2/3), set custom prices per item, invite agents and agency admins.
  - *Team*: invite Carbon Common team members.

## Set up (once)
1. **Supabase**: create a project (region: Sydney). In Vercel → this project → Integrations, add Supabase and link the project; it adds the environment variables. Check `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) is there.
2. **Database**: Supabase → SQL Editor → paste and run `supabase/migrations/0001_init.sql`.
3. **Auth settings** (Supabase → Authentication):
   - URL Configuration → Site URL `https://portal.carboncommon.com.au`; Redirect URLs add `https://portal.carboncommon.com.au/**` and your `*.vercel.app` address with `/**`.
   - Sign In / Providers → Email on; turn **off** "Allow new users to sign up" (invite-only; invites still work).
   - Emails → SMTP Settings: connect Resend (host `smtp.resend.com`, port 465, user `resend`, password = Resend API key, sender `portal@carboncommon.com.au`). Supabase's built-in email only sends a few emails an hour, so do this before inviting agents.
4. **Your own team login**: Supabase → Authentication → Users → Invite user (your email). Then in SQL Editor:
   ```sql
   insert into public.profiles (id, email, full_name, role)
   select id, email, 'Kyle Semrov', 'team' from auth.users where email = 'YOUR EMAIL';
   ```
   Open the invite email, then go to `/team` to add LJ Hooker Double Bay and invite people from there.
5. **Domain**: Vercel → Settings → Domains → add `portal.carboncommon.com.au`, then add the CNAME record it shows at Squarespace.

## Developing
- `npm run dev`. The dashboard's HTML lives in `dashboard/index.html` (its images and data in `public/app/`); `scripts/embed-dashboard.mjs` turns it into `lib/dashboard-html.ts` before dev and build.
- Prices: `lib/prices.ts` is the price list. Change it there.
- The CS Rodney demo font isn't published (web licence not bought yet). Add the licensed file as `public/app/img/cs-rodney.otf` and restore the `@font-face` rule in `dashboard/index.html`.

## Next stages
2. Real listings, synced with the Notion Project Tracker. 3. Booking against the Carbon Common Google Calendar with Google Maps travel times. 4. Delivery from Drive, approvals, emails and the shoot-morning text. 5. Meta numbers and the weekly vendor report.

## Notion tracker (15 Dec)
The portal uses **Project Tracker (Portal)** under CARBON COMMON, not the old Project Tracker (kept as the fall back).
- Page: 43630dccd43e81aa9255fe454db8efba
- Jobs data source: collection://43630dcc-d43e-815c-852d-000bd67457ed (Stage: Booked, Shot, Editing, With agent, Delivered, Sold, Cancelled. Invoice: blank, Sent, Paid)
- Deliverables data source: collection://43630dcc-d43e-81c4-98f9-000bcda5a026 (Status: To do, Editing, With agent, Fix needed, Done. Staff only move To do → Editing → With agent; the portal sets Fix needed / Done), related to Jobs
- Both have a "Portal ID" column the portal sets. Env: NOTION_TOKEN (integration connected to this page only)
