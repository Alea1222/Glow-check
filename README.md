# Glow Check — starter app

Every beauty review in one place: lowest price, real reviews (sponsored ones removed),
expert opinions, how-to videos, cheaper dupes and a personal match.

Built with **Next.js** (website + server), **Supabase** (database + logins) and
**Tailwind** (styling). Everything has a free tier.

> ⚠️ All products in `data/seed.json` are **sample data** (made-up brands, prices,
> reviews and creators). Replace them with real, checked data before showing the
> app as real.

---

## 1. Run it on your computer (10 minutes, no accounts needed)

1. Install **Node.js** (the "LTS" version) from https://nodejs.org
2. Open a terminal in this folder:
   - **Windows:** open the folder in File Explorer, click the address bar, type `cmd`, press Enter.
   - **Mac:** right-click the folder → *New Terminal at Folder*.
3. Run:
   ```bash
   npm install
   npm run dev
   ```
4. Open http://localhost:3000

It starts in **demo mode**: sample products, and your profile is saved in your
browser only. A grey bar at the top says so.

---

## 2. Connect the real database — Supabase (20 minutes)

1. Create a free account at https://supabase.com → **New project**. Pick a region near you and save the database password somewhere safe.
2. In the project: **SQL Editor → New query**. Paste everything from
   `supabase/migrations/0001_init.sql` and press **Run**. This creates the tables and the
   security rules (users can only see and edit their own profile).
3. **Project Settings → API**. Copy three values.
4. In this folder, copy `.env.example` to a new file called `.env.local` and fill it in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...      (the "anon public" key)
   SUPABASE_SERVICE_ROLE_KEY=eyJ...          (the "service_role" key — keep secret!)
   ```
5. Load the sample products into the database:
   ```bash
   npm run seed
   ```
6. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000`
   - Redirect URLs: add `http://localhost:3000/auth/callback`
7. Restart `npm run dev`. The demo-mode bar disappears and "Email me a sign-in link" now works.

**Optional — Google sign-in:** Authentication → Providers → Google. Supabase's page links
to a guide for creating the Google client ID. Until then, use the email link.

---

## 3. Put it online — Vercel (15 minutes)

1. Create a free GitHub account and upload this folder as a new **private** repository
   (GitHub Desktop is the easiest way). `.env.local` is ignored automatically, so your keys aren’t uploaded.
2. Go to https://vercel.com → sign in with GitHub → **Add New → Project** → pick the repository.
3. Under **Environment Variables**, add only:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

   (Do **not** add the service role key to Vercel.)
4. Press **Deploy**. You’ll get a link like `https://glowcheck.vercel.app`.
5. Back in Supabase → Authentication → URL Configuration: set the Site URL to your Vercel link
   and add `https://YOUR-LINK.vercel.app/auth/callback` to Redirect URLs.

Every time you push a change to GitHub, Vercel updates the site automatically.

---

## 4. Add real products

**Easiest:** Supabase → **Table Editor**. Add a row to `products`, then its rows in `prices`,
`reviews`, `expert_notes` and `videos` (use the same `product_id`).

**Bulk:** edit `data/seed.json` (same shape as the sample products), set `"isSample": false`, and run
`npm run seed` again.

Tips:
- `category` must match a name in `lib/constants.ts` → `CATEGORY_TREE` (e.g. `"Concealer"`).
- `rating_clean` = average rating **after** removing sponsored and free-product reviews.
- Put a real store/affiliate link in `prices.url` and the **Buy** buttons turn on.
- Put a real TikTok/YouTube link in `videos.url` and the play button opens it.
- Add `image_url` for a real photo instead of the coloured placeholder.

---

## Project map

| Where | What |
|---|---|
| `app/page.tsx` | Welcome screens |
| `app/login` | Sign up / sign in (email link, Google) |
| `app/onboarding` | 6-step beauty-profile quiz + “You’re all set” |
| `app/home` | Home: search, top matches, categories |
| `app/c/[slug]` | Results for a category, with filters, sort and compare |
| `app/p/[id]` | Product page: match reasons, score breakdown, videos, reviews, experts, **cheaper picks**, prices |
| `app/compare` | Side-by-side compare (up to 3) |
| `app/saved`, `app/profile` | Saved products, editable profile and settings |
| `app/how-we-score` | Public explanation of the formula |
| `lib/scoring.ts` | **Glow Score, personal match and dupes** — the core logic |
| `lib/constants.ts` | Categories, shades, quiz questions |
| `lib/data.ts` | Loads products from Supabase (or the sample file in demo mode) |
| `components/ProfileProvider.tsx` | Profile, saved and compare lists; syncs to Supabase when signed in |
| `supabase/migrations/0001_init.sql` | Database tables and security rules |
| `tests/scoring.test.ts` | Checks the scoring rules (`npm test`) |

Useful commands: `npm run dev` (run locally), `npm test` (check scoring), `npm run build` (check everything compiles).

---

## What’s not built yet (next steps)

1. **Real data** — the biggest job. Join affiliate programs for prices/links; collect reviews only where each site’s terms allow; get legal advice before scraping.
2. **Automatic updates** — a scheduled job (e.g. Supabase Edge Function or Vercel Cron) that refreshes prices daily and recalculates `rating_clean`.
3. **AI review summaries & sponsored-post detection** — send each product’s reviews to an AI model, store the summary, “people love / watch out for”, and a sponsored flag per review.
4. **Embedded videos** — swap the placeholder player for TikTok/YouTube embeds.
5. **Price-drop alerts** — email when a saved product gets cheaper.
6. **Admin page** — a simple screen to add/edit products without the Supabase dashboard.
