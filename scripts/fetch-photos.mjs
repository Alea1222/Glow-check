// Demo only: downloads each product's official photo from the brand's own product page
// (the page's main share image) into public/products/, and points imageUrl at it in data/seed.json.
// The photos belong to the brands. The site shows a "© brand, demo only" credit and asks
// search engines not to list it. Swap these for licensed images before a public launch.
//
//   npm run photos                      → download photos for products that don't have one
//   npm run photos -- --redo            → download again, replacing existing photos
//   npm run photos -- --only tatcha-the-water-cream
//
// If a brand site blocks the download: save the photo yourself (right-click → Save image as…)
// into public/products/ named after the product id, e.g. public/products/tatcha-the-water-cream.jpg,
// then run `npm run photos` again. It links any photo it finds there.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

// sharp comes with Next.js. It trims the empty white space around the product, so it stands
// on the shelf at full size, and saves every photo the same way. Without it, photos are saved as they are.
let sharp = null;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.log('(sharp not found: photos will be saved untrimmed)');
}

/**
 * True when the photo is a product shot on a plain white (or see-through) background:
 * all four corners are near-white. Styled ad photos with grey or colored backgrounds fail.
 */
async function isPlainBackground(buf) {
  if (!sharp) return true;
  const { data, info } = await sharp(buf).flatten({ background: '#ffffff' }).resize(64, 64, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const i = (y * info.width + x) * info.channels;
    return Math.min(data[i], data[i + 1], data[i + 2]);
  };
  const corners = [];
  for (const [cx, cy] of [[0, 0], [56, 0], [0, 56], [56, 56]]) for (let y = cy; y < cy + 8; y++) for (let x = cx; x < cx + 8; x++) corners.push(px(x, y));
  return corners.filter((v) => v >= 240).length / corners.length > 0.9;
}

/** Trim the plain background, keep a margin, cap the size, save as WebP. Returns [buffer, extension]. */
async function finish(buf, ext) {
  if (!sharp) return [buf, ext];
  try {
    // Trim against the photo's own corner color (handles off-white backgrounds), with a threshold
    // low enough that white caps and light packaging, which have shading, are kept.
    const trimmed = await sharp(buf).flatten({ background: '#ffffff' }).trim({ threshold: 12 }).toBuffer();
    const { width = 0, height = 0 } = await sharp(trimmed).metadata();
    const m = Math.round(Math.max(width, height) * 0.08);
    const out = await sharp(trimmed)
      .extend({ top: m, bottom: m, left: m, right: m, background: '#ffffff' })
      .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    return [out, 'webp'];
  } catch {
    return [buf, ext];
  }
}

const args = process.argv.slice(2);
const redo = args.includes('--redo');
const onlyAt = args.indexOf('--only');
const only = onlyAt >= 0 ? new Set((args[onlyAt + 1] ?? '').split(',')) : null;

const SEED = 'data/seed.json';
const DIR = 'public/products';
mkdirSync(DIR, { recursive: true });
const pages = JSON.parse(readFileSync('scripts/product-pages.json', 'utf8'));
let text = readFileSync(SEED, 'utf8');
const { products } = JSON.parse(text);

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,image/avif,image/webp,image/*,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };

/**
 * Candidate product photos from the page, best first: the product's structured data
 * (usually the clean packshot), then the share image (og:image / twitter:image), which
 * some brands set to a styled ad photo.
 */
function findImages(html, base) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const items = [JSON.parse(m[1])].flat().flatMap((x) => x['@graph'] ?? [x]);
      for (const prod of items.filter((x) => String(x['@type']).includes('Product') && x.image)) {
        for (const img of [prod.image].flat()) out.push(typeof img === 'string' ? img : img?.url);
      }
    } catch {
      /* not valid JSON: skip */
    }
  }
  const share = findImage(html, base);
  if (share) out.push(share);
  return [...new Set(out.filter(Boolean).map((u) => new URL(u.replace(/&amp;/g, '&'), base).href))];
}

/** The page's share image: og:image, then twitter:image, then the product's structured data. */
function findImage(html, base) {
  const meta = (key) => {
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'));
    const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i'));
    return (a ?? b)?.[1];
  };
  let url = meta('og:image:secure_url') ?? meta('og:image') ?? meta('twitter:image');
  if (!url) {
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const items = [JSON.parse(m[1])].flat().flatMap((x) => x['@graph'] ?? [x]);
        const prod = items.find((x) => String(x['@type']).includes('Product') && x.image);
        if (prod) {
          const img = [prod.image].flat()[0];
          url = typeof img === 'string' ? img : img?.url;
          break;
        }
      } catch {
        /* not valid JSON: skip */
      }
    }
  }
  if (!url) return null;
  return new URL(url.replace(/&amp;/g, '&'), base).href;
}

function setImageUrl(id, value) {
  const at = text.indexOf(`"id": "${id}"`);
  if (at < 0) return;
  const m = /"imageUrl": (null|"[^"]*")/.exec(text.slice(at));
  if (!m) return;
  const start = at + m.index;
  text = text.slice(0, start) + `"imageUrl": ${JSON.stringify(value)}` + text.slice(start + m[0].length);
}

const files = readdirSync(DIR);
let saved = 0;
for (const p of products) {
  if (only && !only.has(p.id)) continue;
  const done = files.find((f) => f === `${p.id}.webp`);
  const byHand = files.find((f) => f.startsWith(`${p.id}.`) && f !== `${p.id}.webp`);
  if (byHand && !done) {
    // A photo saved by hand: trim it and save it like the others.
    const [buf, ext] = await finish(readFileSync(`${DIR}/${byHand}`), byHand.split('.').pop());
    const file = `${p.id}.${ext}`;
    writeFileSync(`${DIR}/${file}`, buf);
    setImageUrl(p.id, `/products/${file}`);
    console.log(`✓ ${p.brand} ${p.name}: using your photo ${DIR}/${byHand}${file !== byHand ? ` (saved as ${file})` : ''}`);
    saved++;
    continue;
  }
  if ((done || byHand) && !redo) {
    const file = done ?? byHand;
    setImageUrl(p.id, `/products/${file}`);
    console.log(`✓ ${p.brand} ${p.name}: using ${DIR}/${file}`);
    saved++;
    continue;
  }
  const page = pages[p.id];
  if (!page) {
    console.log(`– ${p.brand} ${p.name}: no brand page listed in scripts/product-pages.json`);
    continue;
  }
  try {
    const res = await fetch(page, { headers: HEADERS, redirect: 'follow' });
    if (!res.ok) throw new Error(`the brand site answered ${res.status}`);
    const candidates = findImages(await res.text(), res.url);
    if (candidates.length === 0) throw new Error('no product photo found on the page');
    let img = null;
    let raw = null;
    let type = '';
    for (const url of candidates.slice(0, 6)) {
      const pic = await fetch(url, { headers: { ...HEADERS, Referer: page } });
      const t = (pic.headers.get('content-type') ?? '').split(';')[0];
      if (!pic.ok || !EXT[t]) continue;
      const b = Buffer.from(await pic.arrayBuffer());
      if (!(await isPlainBackground(b))) continue; // an ad or lifestyle photo, not the product on white
      [img, raw, type] = [url, b, t];
      break;
    }
    if (!raw) throw new Error(`no plain product photo on the page (found ${candidates.length}, all styled photos or failed downloads)`);
    const [buf, ext] = await finish(raw, EXT[type]);
    const file = `${p.id}.${ext}`;
    writeFileSync(`${DIR}/${file}`, buf);
    setImageUrl(p.id, `/products/${file}`);
    console.log(`✓ ${p.brand} ${p.name}: saved ${DIR}/${file}\n    from ${img}`);
    saved++;
  } catch (e) {
    console.log(`! ${p.brand} ${p.name}: ${e.message}\n    Save it by hand from ${page} as ${DIR}/${p.id}.jpg, then run this again.`);
  }
  await new Promise((r) => setTimeout(r, 800));
}

JSON.parse(text); // never save broken JSON
writeFileSync(SEED, text);
console.log(`\n${saved} products have a photo. Look at them in ${DIR}/ and on the site (npm run dev).`);
console.log('To put them in the database and on the live site: npm run seed, then commit public/products and deploy.');
