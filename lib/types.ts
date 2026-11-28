// Shared types for the whole app. These mirror the Supabase tables in
// supabase/migrations/0001_init.sql + 0002_real_products.sql.

/** A real award, e.g. Allure Best of Beauty. Only add ones you have checked, with a link to the source. */
export type Award = { name: string; year: number; url: string };

/** What a product is mostly made of. Matters when layering products (water vs silicone can pill). */
export type ProductBase = 'water' | 'silicone' | 'oil';

export type KeyIngredient = { name: string; does: string };

export type Price = { store: string; price: number; url: string };

export type ReviewFlag = 'verified' | 'sponsored' | 'free' | null;

export type Review = {
  source: string; // e.g. "Sephora", "Reddit", "TikTok"
  rating: number; // 1–5
  body: string;
  skinType: string | null;
  flag: ReviewFlag;
};

export type ExpertNote = {
  who: string;
  source: string;
  take: string;
  verdict: 'recommends' | 'mixed' | 'pending';
  url?: string;
};

/** What else a video is, besides a review or how-to. "brand" = posted by the brand itself. */
export type VideoTag = 'expert' | 'critical' | 'comparison' | 'long-term' | 'brand';

export type Video = {
  platform: 'TikTok' | 'YouTube' | 'Instagram';
  videoId?: string; // YouTube 11-char id or TikTok numeric id
  title: string;
  creator: string;
  url: string;
  type: 'review' | 'howto';
  sponsored: boolean | null; // null = couldn't check
  // Filled in by scripts/find-videos.ts (all optional: hand-added videos may not have them).
  sponsorReason?: string; // the evidence behind `sponsored`, shown to people
  affiliate?: boolean; // the creator earns from links in the description / caption
  tags?: VideoTag[];
  thumbnail?: string;
  channelUrl?: string;
  publishedAt?: string; // YYYY-MM-DD
  durationSec?: number;
  /** YouTube chapters from the description, to jump to a part ("2:15 Texture"). */
  chapters?: { t: number; label: string }[];
  /** Start here: where this product comes up (e.g. its part of a roundup), in seconds. */
  startSec?: number;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  /** When the YouTube numbers were read. YouTube's rules: refresh them within 30 days. */
  statsCheckedAt?: string;
  source?: 'youtube-api' | 'web-search' | 'manual';
};

export type Product = {
  id: string;
  brand: string;
  name: string;
  size?: string;
  category: string; // subcategory, e.g. "Moisturizer"
  texture: string;
  fragrance: boolean;
  essentialOils?: boolean;
  skinTypes: string[];
  actives?: string[]; // canonical ingredient names, used for dupes
  // Full ingredient list (INCI), in label order, copied from the brand's site or the box.
  // null / missing = not added yet; layering checks then say they can't check this product.
  ingredients?: string[] | null;
  ingredientsUrl?: string; // where the list was copied from
  base?: ProductBase; // set only to override what lib/pairing.ts works out from the list
  awards?: Award[]; // checked awards only, each with a link to the announcement
  keyIngredients: KeyIngredient[];
  shadeMax: number | null;
  whiteCast: boolean;
  imageUrl: string | null;
  tint?: string;
  love: string;
  complaint: string;
  expertRating: number | null; // 0–10, null = no numeric expert rating yet
  expertTake: string;
  // null = no rating that is specific to this product (e.g. a store pools several products' reviews).
  ratingClean: number | null; // 0–5, sponsored/free removed (when we can)
  ratingAll: number | null; // 0–5, everything
  reviewCount: number | null;
  siteCount: number;
  ratingSource?: string; // where the rating comes from, e.g. "Amazon"
  ratingUrl?: string;
  howTo: string[];
  prices: Price[];
  pricesChecked?: string; // date the prices were last checked, YYYY-MM-DD
  reviews: Review[];
  experts: ExpertNote[];
  videos: Video[];
  isSample: boolean;
  /** 'user' = added by the user in this browser. Missing or 'catalog' = the Glow Check catalogue. */
  source?: 'catalog' | 'user';
  /** True for a saved product whose details can no longer be found (shown as a placeholder). */
  unavailable?: boolean;
};

export type Profile = {
  displayName: string;
  skin: string;
  midday: string;
  shade: number;
  undertone: string;
  scents: string[];
  avoid: string[];
  budget: string;
  hideSponsored: boolean;
  onboarded: boolean;
  // Optional answers. Missing or empty means "skipped" and changes nothing.
  concerns?: string[];
  climate?: string;
  finishes?: string[];
};
