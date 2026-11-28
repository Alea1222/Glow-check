# Glow Check Community: implementation plan (draft for approval)

Status: PLAN ONLY. No migrations, code, commits or pushes until approved.

## 1. Product vision
Beli for beauty: the experience centres on people's shelves, product rankings, recommendations
and discovery through friends and creators. Private by default. No messaging, comments or photo uploads
in the first version.

## 2. Prerequisite: Stage 2 verification (outstanding)
- Database access rules: PASSED (rls.sql on glow base, 0008 grants applied).
- App-level sync between two accounts: NOT YET RUN. Needs the two test accounts signed in via
  the app (email link), a product added on account A, and account B unable to see it.
- Community features rely on account-based product storage, so this must pass first.

## 3. Product principles (from the decisions)
- Private by default for shelves, reviews, collections and profile visibility.
- Following a private account requires approval.
- Products a user entered by hand stay private unless the user explicitly shares them.
- Recommendations reference the shared catalogue wherever possible (one product id, no copies).
- Creators are added by manual approval. No one is labelled a creator or "verified" by default.
- Sponsored, gifted and affiliate relationships must be disclosed on every creator recommendation.

## 4. Database design

### 4.1 Changes to existing tables
- `profiles`: add `username` (unique, lower-case, 3–24 chars), `bio` (max 160), `account_type`
  ('member' | 'creator'), `creator_status` ('none' | 'pending' | 'approved'), `shelf_visibility`
  ('private' default | 'followers' | 'public'), `age_confirmed_at` (timestamp, 16+ self-declared).
- `products`: add `visibility` ('private' default for user rows | 'shared'). Catalogue rows stay
  shared as they are now. Only the owner can change it.
- `saved_products`: no change (already one row per user + product).

### 4.2 New tables
- `follows` (follower_id, followee_id, status 'pending' | 'accepted', created_at). Primary key (follower_id, followee_id).
- `blocks` (blocker_id, blocked_id, created_at). Blocks hide both people from each other everywhere.
- `reports` (id, reporter_id, target_type 'review' | 'collection' | 'profile', target_id, reason, status, created_at).
- `reviews` (id, author_id, product_id -> products.id, rating smallint 1–5, body text max 500,
  visibility 'private' | 'followers' | 'public', disclosure 'none' | 'sponsored' | 'gifted' | 'affiliate',
  created_at, updated_at). One review per user per product (unique author_id, product_id).
- `rankings` (user_id, category, product_id, position int, updated_at). Primary key (user_id, category, product_id);
  unique (user_id, category, position) so positions never clash.
- `collections` (id, owner_id, title max 60, description max 200, visibility, kind 'member' | 'creator', created_at, updated_at).
- `collection_items` (collection_id, product_id, position, note max 200, primary key (collection_id, product_id)).
- `activity` (id, actor_id, kind 'shelf_add' | 'review' | 'collection' | 'follow', target_id, created_at, visible_to 'followers' | 'public').
  Written by the app or by triggers; the feed reads only what the viewer may see.

### 4.3 Access helpers (security definer functions, to avoid policy recursion)
- `is_accepted_follower(owner uuid, viewer uuid) returns boolean`
- `is_blocked_between(a uuid, b uuid) returns boolean`
- `can_see_shelf(owner uuid, viewer uuid) returns boolean` (owner, or public, or accepted follower when followers/public, and not blocked)

### 4.4 Row rules (summary)
- `profiles`: anyone signed in can read the username/bio of profiles that are public or where they're
  allowed to see the owner. Only the owner can write their row.
- `saved_products`: owner always; others only when `can_see_shelf` is true. Writes stay owner-only.
- `products` (user rows): owner always; others only when `visibility = 'shared'` and not blocked.
  A shared product that is later made private or deleted shows as "no longer available" on the
  shelves that saved it (same placeholder as Stage 1).
- `follows`: the follower can create and delete their own row; the followee can accept or reject
  pending requests addressed to them.
- `reviews`, `collections`, `collection_items`, `rankings`: owner full control; others read only
  what their visibility and follow status allow, and never if blocked.
- `reports`: reporter inserts; only moderators (a `role` column on a new `moderators` table) read.
- Catalogue tables (`prices`, `reviews` from the seed, `expert_notes`, `videos`) keep their current rules.
  Note the name clash: the seed's expert reviews vs. user reviews. Plan: rename the user table to
  `user_reviews`, or keep `reviews` for the seed and use `member_reviews`. Decision needed.

### 4.5 Creator accounts
- `creator_status` is set only by a moderator (manual approval). Users can request it, nothing more.
- Creator collections use `kind = 'creator'`. Every creator recommendation must carry a disclosure value.
- A creator cannot change their own `creator_status`, and the UI never shows a creator badge unless the
  status is 'approved'.

## 5. Interface changes
- New **Community** tab (between Shelf and Routine on phones; top nav on desktop). Explore, Shelf,
  Routine and Profile keep their current behaviour.
- **Community home:** activity feed from people and creators you follow; "Find people" search
  (username only, no contact-list scanning); "Creators" list filtered by skin type and concerns.
- **Profile page (other people):** bio, shared shelf (if allowed), collections, rankings, reviews,
  Follow / Requested / Unfollow, Block, Report.
- **Shelf page:** a visibility control (private / followers / public) and per-collection visibility.
- **Rankings:** within each category (e.g. Moisturizer), a list you can reorder; insert a new product by
  comparing it with two existing ones (pairwise, like Beli). Results save per category.
- **Save from someone's shelf:** a "Save to my shelf" button on items they've shared. It adds the same
  product id to your shelf, with no copy.
- **Reviews:** star rating, short text, visibility, and a required disclosure choice
  (none / sponsored / gifted / affiliate). Creators see the same choice on every recommendation.
- **Settings:** username, bio, default visibility, blocked accounts, age confirmation, "Request creator access".

## 6. Implementation stages
- **Stage C1, foundation (about 1–2 weeks of work):** usernames, profile settings, follow requests
  (private approval), blocks, reports (stored only), privacy helper functions and their row rules.
  Tests: two-account and three-account access tests added to rls.sql.
- **Stage C2, shelves and sharing:** shelf visibility, viewing a friend's shelf, "Save to my shelf",
  sharing user-added products, the "no longer available" placeholder for removed shared products.
- **Stage C3, reviews and rankings:** member reviews, per-category rankings with pairwise insertion,
  displaying ratings on product pages (user ratings shown separately from the Glow Score).
- **Stage C4, collections:** member and creator collections, with item notes and visibility.
- **Stage C5, activity feed and creators:** feed, creator directory, creator requests, manual approval
  tool (a simple moderator page), disclosures shown everywhere.
- **Stage C6, safety and launch checks:** report handling, takedown process, age confirmation flow,
  privacy and terms pages, final test pass.

## 7. Launch priority
- **Needed for a friends-only launch:** profiles and usernames, private-by-default visibility, follow
  requests, shared shelves, saving from a friend's shelf, reviews with ratings, per-category rankings,
  blocking and reporting, and a simple feed.
- **Can wait:** creator directory and creator collections (they need disclosure rules and moderation
  first), activity feed beyond a simple list, photos (not planned), messaging and comments (not planned).

## 8. Testing plan
- **Access tests (SQL, extending rls.sql):** private shelf invisible to a stranger; visible to an
  accepted follower only; invisible to a blocked user; pending follow grants nothing; a shared product
  is visible to others, a private one is not; only moderators can read reports; creator status cannot be
  set by the owner.
- **App tests (two or three accounts):** follow request, accept, reject; save from friend's shelf; shared
  product removed by its owner shows the placeholder; ranking reorder persists; review disclosure saved
  and shown.
- **Regression:** Explore, Shelf, Routine, Profile and the catalogue still work for signed-out and
  signed-in users.
- **Automated:** `npm test`, typecheck, production build after each stage.

## 9. Legal and privacy flags (review before launch)
- **Age (16+):** a self-declared age check is not strong verification. Check the rules that apply
  where you live. In the UK, the Age Appropriate Design Code can apply to services likely to be used by
  under-18s. In the EU, the age at which children can consent to data processing varies by country
  (13–16). The US child-privacy law (COPPA) covers under-13s, so a 16+ rule avoids it, but the app must
  still block under-16s and must not collect a child's data by mistake.
- **Sponsored and gifted products:** in the US, the FTC's endorsement guides require clear disclosure of
  material connections. In the UK, the ASA and CMA rules apply. Disclosure must be shown next to every
  recommendation, and the app must not hide it.
- **Fake or incentivised reviews:** the FTC bans fake reviews and paid reviews that don't disclose the
  payment. Reviews must not be bought or rewritten by the app.
- **User content:** reviews can be defamatory or harmful. Reporting, takedown and a contact route are
  needed. In the EU, the Digital Services Act adds duties for online platforms.
- **Data:** store only what the features need. Let people delete their account and their content.
  A privacy notice and terms are needed before anyone outside the test group uses the app.
- **Creators:** nobody is shown as a creator, endorsed or verified unless you have approved them and they
  have agreed. Creators must consent to their name and recommendations being shown.

These flags are not legal advice. Please check them with someone qualified before launch.

## 10. Decisions still needed
1. Table name for user reviews (`user_reviews` recommended, to avoid clashing with the seed's `reviews`).
2. Minimum age: 16 as planned, or 18 to simplify the legal questions.
3. Whether a shared user-added product should remain visible to others if its owner deletes it
   (recommended: no, with the "no longer available" placeholder).
4. Whether rankings stay within the catalogue only (recommended for the first version).
