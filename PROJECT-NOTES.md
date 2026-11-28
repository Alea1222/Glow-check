# Glow Check — project notes (handoff for new chats)

Read this first in any new conversation. It replaces the long design/build history.

## What it is
A beauty price-comparison web app: lowest price across stores, reviews from many sites (sponsored ones hidden), expert opinions, **integrated review + how-to videos (our main differentiator)**, cheaper "dupes", and a personal match % from a beauty-profile quiz. No ads, no paid rankings.

## Where things are
- **Code:** this folder (`Desktop/glowcheck-app`). Next.js 15 (App Router) + TypeScript + Tailwind 3 + Supabase.
- **GitHub repo:** https://github.com/Alea1222/Glow-check (branch `main`). Save work: `git add .` → `git commit -m "..."` → `git push`. Collaborators: `git pull`; they need their own `.env.local` (sent privately).
- **Live site:** https://glowcheck-tau.vercel.app (Vercel project `alea22-9522/glowcheck`).
- **Database:** Supabase project `glowcheck` (ref `bwmrkfmidtnxmygkiwlt`, org "Glow Check"). Keys live in `.env.local` (publishable key is public-safe; the secret/service key is only for `npm run seed`, never commit or paste it in chat).
- **Design mockups:** Claude Design canvas "Beauty Price Finder Prototype" (claude.ai artifact VsPviGb9tkeex8PMTN8YzR). The approved style is the top row "Newest — video-first style" (FHome / FProduct / FResults / FCompare / FProfile).
- **Competitor analysis doc:** claude.ai artifact 3b6GbdwTrnNjryZ1zeen3p.

## Key files
| File | What |
|---|---|
| `data/seed.json` | ALL product data (source of truth). Same shape as `lib/types.ts` → `Product`. |
| `lib/scoring.ts` | Glow Score, personal match + reasons, dupes. |
| `lib/constants.ts` | Category tree, shades, quiz questions, budgets. |
| `lib/data.ts` | Loads products from Supabase (falls back to seed.json if no keys). |
| `components/ProfileProvider.tsx` | Profile, saved, compare; syncs to Supabase when signed in. |
| `app/p/[id]/ProductView.tsx` | Video-first product page. |
| `app/home/HomeView.tsx` | Home: search, Top matches, Trending products video band, categories. |
| `supabase/migrations/0001_init.sql`, `0002_real_products.sql` | Schema (both already applied to the live DB). |
| `scripts/seed.mjs`, `scripts/seed-core.mjs` | `npm run seed` — loads `data/seed.json` into Supabase (needs service key in `.env.local`). `npm run seed -- --dry-run` only reads and prints what would change. Never deletes a product (users' `saved_products` rows would cascade away); upserts products and adds new prices/reviews/videos before removing old ones. Tested in `tests/seed.test.ts`. |
| `tests/scoring.test.ts` | `npm test` (7 tests, all pass). |

## Design decisions (approved by Alea)
- White page, black text, one purple accent `#5B3FD0`; fonts **Bricolage Grotesque** (headings) + **Inter** (body). Small corner radii (4–8px). Sections separated by thin lines + spacing — **no colored section boxes**. On phones, long pages (product page) set sections apart with a 10px neutral gap instead of a hairline (`components/Section.tsx`, `.section-block` in `app/globals.css`), and the product page has a sticky jump bar (Overview · Videos · Reviews · Ingredients · Prices, `components/JumpNav.tsx`). Colored boxes only for the 3 top numbers (match = black, rating = lilac `#ECE6FF`, price = mint `#E1F4E7`).
- Product page (Nov 20 2026): full-width photo on phones; a **What’s inside** section shows each key ingredient with what it does, fragrance / essential-oil checks, and the full ingredient list (expandable, with its source). Shelf and Routine fit currently sit above Videos.
- Product page order: header → 3 number boxes → Fit for you → **dark Videos section first** (tabs All / Reviews / How-to; YouTube embeds; "Not sponsored" purple check mark) → The steps → What people say → Experts → Cheaper picks → Prices → sticky Buy bar.
- Home order: search ("Search a product, brand or category") → Top matches for you → dark **Trending products** video band (mostly review videos, labeled Review / How-to) → Shop by category (Skincare / Makeup / Hair / Body tabs, subcategories as a list) → "No ads. No paid rankings." link.
- Avoid "AI-looking" UI: no small pill tags everywhere, no placeholder color blocks, no section numbers, minimal wording.
- Last quiz screen asks "What are you shopping for today?" — never shows a "top match" before knowing what they want.

## Data rules (honesty)
- Only real, verified data. Never invent prices, ratings, quotes, videos or expert opinions. Unknown = null.
- `expertRating` is null for all products now → score = users × 2/3 + price × 1/3, page says "expert rating pending".
- Ratings come from ONE named retailer each (`ratingSource`, `ratingUrl`); sponsored filtering not yet applied to those numbers.
- Product images (demo): official brand photos, downloaded with `npm.cmd run photos` into `public/products/` (never hotlinked), credited "Photo © brand. Demo only." The site is set to noindex. Before a public launch, replace them with licensed images (affiliate feeds, brand permission, Open Beauty Facts or our own photos). Products without a photo show a drawn product.
- Videos: found by `npm run videos` (below). `sponsored` comes from evidence only: YouTube's paid-promotion label, a disclosure in the description/caption, or the brand's own account → true; false only when the creator says it isn't sponsored; otherwise null ("Not checked"). Each video stores the reason (`sponsorReason`), shown on the page.

## Current status (Oct 2026)
- Live: 10 real **moisturizers** (Neutrogena Hydro Boost, CeraVe PM, La Roche-Posay Toleriane, Vanicream, The Ordinary NMF, First Aid Beauty, Clinique DDMG, Kiehl's Ultra Facial, Drunk Elephant Protini, Tatcha Water Cream) with prices (Oct 27, 2026), ratings, 3–5 videos each.
- Sign-in by email link works (Supabase redirect URLs set for localhost:3000 and the Vercel URL).

## Shelf, Routine and fit checks (branch `shelf-and-routine`, Nov 2026)
- **Shelf** (`app/saved/SavedView.tsx`): products stand on three wooden shelves (Using now / Owned / Wishlist). Tap to edit (`components/ShelfEditor.tsx`), drag between shelves on desktop. "How much is left" slider (Low under 20%), price watch for wishlist items. Drawn bottles (`components/Bottle.tsx`) until we have real images.
- **Routine** tab (`app/routine/`, `lib/routine.ts`): built from Using now; steps in the usual order; check-offs and streaks; cautious tips.
- **How this fits your routine** on product pages (`components/RoutineFit.tsx`, `lib/fit.ts`): where it goes, what it replaces, whether it adds much.
- **Pairing checks** (`lib/pairing.ts`): retinoid + acid, benzoyl peroxide + retinoid / vitamin C, two exfoliants, and water- vs silicone-based layering (can pill). Layering needs the full ingredient list; without it the page says it can't check yet.
- Shelf amounts, price watches and routine check-offs are stored in the browser only (not Supabase yet).
- **Full ingredient lists — TO DO:** every product in `data/seed.json` has `"ingredients": null, "ingredientsUrl": null`. Fill in the full list in label order, copied from the brand's site or the box, e.g. `"ingredients": ["Water", "Glycerin", "Dimethicone"], "ingredientsUrl": "https://..."`. Never from memory. Before the next `npm.cmd run seed`, run `supabase/migrations/0003_ingredients.sql` in the Supabase SQL Editor (the seed stops safely if you forget).

## Videos, product look and photos (Nov 2026)
- **TikTok videos**: 26 real TikTok reviews added across the 10 moisturizers (found by web search, Nov 17 2026), after the YouTube ones. They play in TikTok's official embed player. `sponsored`: true when the caption says #ad / #partner / gifted / PR or it's the brand's own account; false only when the caption says it isn't sponsored; otherwise null ("Not checked").
- **Drawn products** (`components/Bottle.tsx`): shaded jars, pumps, tubes and droppers with caps, gloss and a shadow, used everywhere a product has no photo.
- **Brand photos (demo)**: `npm.cmd run photos` downloads each product's official photo from its brand page (listed in `scripts/product-pages.json`) into `public/products/` and sets imageUrl. It only keeps a product shot on a plain white background (styled ad photos are skipped), and trims only pure-white edges. If a site blocks it or has no plain shot, save the photo by hand as `public/products/<product-id>.jpg` and run it again. Then `npm.cmd run seed`, commit `public/products`, deploy.
- **Open Beauty Facts photos** (free, licensed alternative): `npm.cmd run images` looks up each product on Open Beauty Facts and prints matches (changes nothing). Check the photo links, then `npm.cmd run images -- --write` (skip wrong ones with `--skip id1,id2`), then `npm.cmd run seed`. The product page credits "Photo: Open Beauty Facts".

## Automatic videos (Nov 20 2026)
- `npm run videos` finds videos for every product and writes the chosen ones into `data/seed.json` (`-- --dry-run` to preview, `-- --only id1,id2`, `-- --quick` for one YouTube search per product). Then `npm run seed`.
- **YouTube:** official YouTube Data API (`YOUTUBE_API_KEY` in `.env.local`). Three searches per product (review, dermatologist, how to use) ≈ 300 of the 10,000 free daily quota units; 23 products ≈ 7,000. Reads likes, comments, views, length, the paid-promotion label and each channel's own description.
- **TikTok:** TikTok has no public search API for commercial apps (the Research API is for non-profit academic research only) and its embed endpoints no longer return captions, so TikToks are found with a web search limited to tiktok.com: **Tavily** (`TAVILY_API_KEY`, free monthly credits, no card; ~2 searches per product) by default, or the paid Brave Search API (`BRAVE_SEARCH_API_KEY`) if there's no Tavily key. (Hopscotch Gateway, the class key, is an LLM router, not a search engine: models can't be trusted to produce real TikTok links, so it isn't used.) The caption comes from the search result; videos play in TikTok's official player. No like counts this way, so TikToks rank by relevance.
- **How videos are chosen** (`lib/videos/select.ts`, tests in `tests/videos.test.ts`): the title / caption must name the exact product (sister products from the same brand don't count; extra per-product checks in `data/video-rules.json`); ranked by likes, then comments, then views, with a penalty for sponsored and brand videos; varied: one per creator, at most 3 sponsored, 1 from the brand, and the best critical, expert, how-to and comparison videos get a place. "Expert" = the creator's own channel description says dermatologist / esthetician / cosmetic chemist (or their name has Dr / MD / derm). Videos already checked by hand keep their labels.
- **First real run (Nov 21 2026):** 190 videos for 23 products (YouTube with real likes/comments). TikTok search via Tavily run the same day: now 210 videos (129 YouTube, 81 TikTok; 36 new TikToks, 45 of 55 hand-checked ones kept). Hand-checked TikToks rank like a top search result, and win over the same video found again by search (whose snippet is shorter); a TikTok title starting with TikTok's "Ad" label counts as sponsored. Sponsorship: 39 sponsored, 21 not sponsored (each with the creator's own statement), 130 not checked.
- **Judging:** YouTube videos are always judged from their current description, even ones first added by hand (so an old hand label like "not sponsored" is replaced unless the creator says so); only TikToks keep hand-checked labels, since their captions can't be re-read. `source: "manual"` marks videos first added by hand. "Expert" needs the creator to describe themselves as a dermatologist / esthetician / pharmacist / cosmetic scientist (a bare "Dr" isn't enough); the brand's own videos are never "expert".
- **Cheap re-runs:** `npm run videos -- --no-search` re-applies the rules to the videos already listed (~2 quota units per product); `-- --cached` reuses the last full search (`.cache/videos`, git-ignored, max 30 days old). Use these after changing rules in `data/video-rules.json` (now also `never` words that even comparisons can't get past, and `_brands` → `brandAccounts` such as DECIEM for The Ordinary).
- **YouTube's rules:** stored numbers must be re-read within 30 days. Run `npm run videos -- --refresh` monthly (cheap: 1 unit per 50 videos; also drops videos that were removed). The page hides YouTube numbers older than 30 days.
- Before the next seed: run `supabase/migrations/0006_video_details.sql` (adds the new video columns; the seed checks first).
- UI (Nov 21 2026): `components/VideoBrowser.tsx` shows filters (All / Reviews / How-to / Experts / Critical / Comparisons / YouTube / TikTok) and a sideways-swipe row of tall 9:16 cards (thumbnail, sponsorship mark, kind, creator, likes). Tapping a card opens `components/VideoFeed.tsx`: a full-screen TikTok-style feed, swipe up / down (or ↑ ↓ buttons, arrow keys) between videos; only the video on screen loads its player (muted autoplay); the info panel under the video shows creator, likes, and the sponsorship reason; ✕, Escape or the phone's back button closes it. Players catch touches on the video itself, so swipes happen on the info panel.
- **TikTok first, better picks (Nov 21 2026):** up to 12 videos per product, at most 8 TikTok + 4 YouTube, TikToks shown first (YouTube videos are longer). TikTok is searched 4 ways per product (~92 Tavily credits for all 23), plus one search per `aliases` entry in `data/video-rules.json` (what people actually call a product, e.g. "Black Girl Sunscreen SPF 30"; naming an alias counts as naming the product, the other checks still apply). Filtered out as not useful (`notApplicable` in `lib/videos/select.ts`): store and shop accounts, non-English captions, roundups / "my routine" videos with many products (unless a YouTube chapter covers this product), TikTok shop listings, YouTube uploads with under 20 likes. TikTok search snippets are cleaned ("Title: … on TikTok", "Reply to …", "Video unavailable" → the caption is used). "~PR~" in a caption counts as sponsored; "critical" needs a real complaint ("gave me breakouts", not "no breakouts").
- **Jump to the part (Nov 21 2026):** YouTube chapters are read from the description (`chaptersOf` in `lib/videos/youtube.ts`) and stored as `chapters`; when the title doesn't name the product but a chapter does, the video starts there (`startSec`, shown as "from 1:51" on the card). In the feed, chapter chips under the video restart the player at that point. Needs `supabase/migrations/0007_video_chapters.sql` (adds `chapters`, `start_sec`; the seed checks first).
- A TikTok-only run (`env -u YOUTUBE_API_KEY npm run videos`) keeps the YouTube videos' last labels, since their descriptions can't be re-read without the key.

## Home page sections (Nov 2026)
Order (Nov 20 2026): compact top (greeting, search, one-line "No ads · No paid rankings · How we score") → Shop by category (the four groups as tiles, each opening `/c/skincare` etc. with "All" + type tabs; "Live now" links under them) → Quiz card (new users) → Start a simple routine (best match for cleanse / moisturize / sunscreen, added to the shelf in one tap; only when nothing is in use yet; `starterRoutine` in lib/home.ts) / Your routine today (shelf users) → Fill your routine (compact rows) → Recently viewed (this browser only, lib/recent.ts) → Top matches (4 on phones) → dark Trending band → Spend less → Great under $15 → Award winners → Worth reading → "No ads. No paid rankings." card. Every section uses `SectionHead` (components/home/HomeSections.tsx). Code: `components/home/HomeSections.tsx`, picks in `lib/home.ts`. Sections with nothing real to show are hidden.
- **Awards**: products have `"awards": []`. Add only checked awards with a link, e.g. `{"name": "Allure Best of Beauty", "year": 2025, "url": "https://..."}`. None added yet: Allure blocks automated search, and no award could be confirmed for our 10 products. The Award winners row and product-page badges appear automatically once awards are added. Before seeding, run `supabase/migrations/0004_awards.sql`.
- **Worth reading**: `data/articles.json`, 5 real American Academy of Dermatology articles (links only, never copy text).

## Sunscreens + cleansers (branch `shelf-and-routine`, Nov 19 2026)
- Added **7 sunscreens** (La Roche-Posay Anthelios Melt-In Milk 60 and UV Air 50, Supergoop Unseen 50, CeraVe Hydrating Mineral Sheer Tint 30, Black Girl Sunscreen SPF 30, Vacation Shake Shake 50, TULA Protect + Glow 30) and **6 cleansers** (CeraVe Hydrating and Foaming, La Roche-Posay Toleriane Hydrating, Vanicream Gentle, The Ordinary Squalane, Peach & Lily Power Calm).
- Source for each: its **Ulta** page: price, rating, review count, up to 4 real Ulta reviews (ones marked "[I received this product…]" are `flag: "free"`, hidden when "Hide sponsored" is on), directions and the full ingredient list, all copied by script, not by hand. The 3 CeraVe ingredient lists come from **cerave.com** (Ulta's copy of the Foaming list had typos). Every list was checked character for character against its source.
- **Gaps left empty on purpose:** Supergoop Unseen `ingredients: null` (Ulta's list leaves out the active filters; copy it from supergoop.com or the box). Ulta shows the same 19,260 reviews for both CeraVe cleansers, so their `ratingClean`/`ratingAll`/`reviewCount` are `null`: the site shows "rating pending", no Glow Score and no cheaper picks for them, and they have no review quotes. `love`/`complaint` are only filled where a real review or video caption said it; the page hides an empty side. Black Girl Sunscreen lists no skin types (Ulta gives none).
- **Videos:** TikTok only (YouTube couldn't be reached from the research environment). Every TikTok id was checked against TikTok's own page data (a fake id is rejected; oEmbed alone accepts fake ids). A video is listed only when its own caption names the product (brand alone isn't enough), so Black Girl Sunscreen has none yet. `sponsored` follows the rule above: brand account, #ad/#partner/#PR/gifted or TikTok's ad label → true; "#nonpaidreview" → false; otherwise null.
- **Photos:** only the 3 CeraVe products (cerave.com was the only brand site reachable). The rest show drawn products.
- Before the next `npm.cmd run seed`: run `supabase/migrations/0005_prices_checked.sql` (adds the `prices_checked` date and lets the three rating columns be null; deletes nothing; tested on Postgres 16 against the live schema). The seed stops before writing anything if it's missing.
- Code: sunscreen actives (e.g. "Zinc Oxide 10%") are skipped when working out a product's base; no skin-type reason when a product lists none; product photos now show in list rows (the old percentage padding left them 0 px wide).

## Next steps (do ONE per message, research with a cheaper model, one agent at a time)
1. ~~Sunscreen, Cleanser~~ (done, see above). Research + add **Concealer** (shadeMax on 0–9 scale), **Leave-in** (hair; skinTypes = hair types). Same JSON shape as `data/seed.json`; append to it. Also: YouTube review videos and brand photos for the new sunscreens/cleansers, the Supergoop Unseen ingredient list.
2. Code tweak needed before hair: in `matchFor` (lib/scoring.ts) skip the skin-type reason for Hair/Body categories (use hair types instead or nothing).
3. Load: Alea runs `npm.cmd run seed` (after adding the secret key to `.env.local` once), then `npx.cmd vercel --prod`.
4. Later: Open Beauty Facts images, real expert ratings, automatic price refresh, price-drop alerts.

## How Alea runs things (Windows PowerShell, in this folder)
- Run locally: `npm.cmd run dev` → http://localhost:3000 (if styles look stale: stop, `Remove-Item -Recurse -Force .next`, run again; only one window running it).
- Load data: `npm.cmd run seed`
- Publish: `npx.cmd vercel --prod`
- Use `npm.cmd` / `npx.cmd` (PowerShell blocks plain `npm`).
- Claude can't type in Alea's terminal; Claude edits files and uses the browser for Supabase.

## Token-saving workflow
- New chat per phase; start with "Read PROJECT-NOTES.md".
- One research task per message; batch design feedback; avoid screenshots unless the look matters.

## Combined with hhryou's work (Nov 28 2026)
- Merged `hhryou/Glow-check-HR_ver` branch `shelf-and-routine` (Community tab with demo profiles, your own products on Shelf / Routine with Supabase sync, Open Beauty Facts suggestions, 6 new skincare products with mostly empty data) into this branch.
- Both sides had numbered migrations 0006 / 0007, so hhryou's were renamed: **`0008_user_products.sql`** and **`0009_shelf_sync.sql`** (rollbacks in `supabase/rollback/` renamed to match). Already applied to the live DB: 0001–0007 (0006 / 0007 = video columns). **Not yet applied: 0008, 0009.** Run them in order in the Supabase SQL Editor before deploying this version, or signed-in shelf sync will fail.
- `supabase/scripts/*.sql` (adding products / images by SQL) have not been run; `npm run seed` adds the same 6 products from `data/seed.json`.
