// Finds real product photos on Open Beauty Facts (free to use with credit, CC BY-SA)
// and adds them to data/seed.json as imageUrl.
//
//   npm run images            → shows the best match for each product without a photo. Changes nothing.
//   npm run images -- --write → saves the matches you checked (see below).
//
// Only matches where the brand is the same AND the product name is close are offered.
// Look at each printed photo link before writing. To skip a product, add its id after --skip:
//   npm run images -- --write --skip tatcha-the-water-cream,kiehls-ultra-facial-cream

import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const skipAt = args.indexOf('--skip');
const skip = new Set(skipAt >= 0 ? (args[skipAt + 1] ?? '').split(',') : []);

const FILE = 'data/seed.json';
const text = readFileSync(FILE, 'utf8');
const { products } = JSON.parse(text);

const words = (s) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1);
const similarity = (a, b) => {
  const A = new Set(words(a));
  const B = new Set(words(b));
  const both = [...A].filter((w) => B.has(w)).length;
  return both / Math.max(1, Math.min(A.size, B.size));
};

async function search(p) {
  const q = new URLSearchParams({ search_terms: `${p.brand} ${p.name}`, search_simple: '1', json: '1', page_size: '10', fields: 'code,product_name,brands,image_front_url' });
  const res = await fetch(`https://world.openbeautyfacts.org/cgi/search.pl?${q}`, { headers: { 'User-Agent': 'GlowCheck/0.1 (product photo lookup)' } });
  if (!res.ok) throw new Error(`Open Beauty Facts answered ${res.status}`);
  const { products: hits = [] } = await res.json();
  return hits
    .filter((h) => h.image_front_url && words(h.brands).some((w) => words(p.brand).includes(w)))
    .map((h) => ({ ...h, score: similarity(p.name, h.product_name) }))
    .filter((h) => h.score >= 0.6)
    .sort((a, b) => b.score - a.score)[0];
}

let out = text;
let found = 0;
for (const p of products) {
  if (p.imageUrl || skip.has(p.id)) continue;
  try {
    const hit = await search(p);
    if (!hit) {
      console.log(`– ${p.brand} ${p.name}: no close match`);
      continue;
    }
    found++;
    console.log(`✓ ${p.brand} ${p.name}\n    matched: ${hit.brands} · ${hit.product_name} (barcode ${hit.code})\n    photo:   ${hit.image_front_url}`);
    if (write) {
      const at = out.indexOf(`"id": "${p.id}"`);
      const key = out.indexOf('"imageUrl": null', at);
      if (at < 0 || key < 0) continue;
      out = out.slice(0, key) + `"imageUrl": ${JSON.stringify(hit.image_front_url)}` + out.slice(key + '"imageUrl": null'.length);
    }
  } catch (e) {
    console.log(`! ${p.brand} ${p.name}: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 700)); // be gentle with their free service
}

if (write) {
  JSON.parse(out); // never save broken JSON
  writeFileSync(FILE, out);
  console.log(`\nSaved ${found} photos to ${FILE}. Then run: npm run seed`);
} else {
  console.log(`\n${found} matches. Open the photo links to check them, then run: npm run images -- --write`);
}
