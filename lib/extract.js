// Extraction titre / image / prix depuis le HTML : JSON-LD → Open Graph → microdata → <title>.

const decode = (s) => s == null ? s : String(s)
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/\s+/g, ' ').trim();

export function parsePrice(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return null;
  // "1.299,90" / "1,299.90" / "29,90" / "29.90"
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function firstImage(img) {
  if (!img) return null;
  if (typeof img === 'string') return img;
  if (Array.isArray(img)) return firstImage(img[0]);
  return img.url || img.contentUrl || img['@id'] || null;
}

function offerPrice(offers) {
  const list = [].concat(offers || []);
  for (const o of list) {
    if (!o || typeof o !== 'object') continue;
    const p = o.price ?? o.lowPrice ?? o.priceSpecification?.price ?? [].concat(o.priceSpecification || [])[0]?.price;
    const n = parsePrice(p);
    if (n != null && n > 0) return { price: n, currency: o.priceCurrency || o.priceSpecification?.priceCurrency || null };
    if (o.offers) { const r = offerPrice(o.offers); if (r) return r; }
  }
  return null;
}

function findProducts(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach((n) => findProducts(n, out)); return; }
  const types = [].concat(node['@type'] || []).map(String);
  if (types.some((t) => /^(Product|ProductGroup|IndividualProduct|ProductModel)$/i.test(t))) out.push(node);
  for (const k of ['@graph', 'mainEntity', 'itemListElement']) if (node[k]) findProducts(node[k], out);
}

export function fromJsonLd(html) {
  const products = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const txt = m[1].trim().replace(/^<!--|-->$/g, '');
    try { findProducts(JSON.parse(txt), products); }
    catch { try { findProducts(JSON.parse(txt.replace(/[\u0000-\u001f]+/g, ' ')), products); } catch { /* JSON invalide */ } }
  }
  if (!products.length) return null;
  const p = products[0];
  let title = p.name, image = firstImage(p.image), pr = offerPrice(p.offers);
  // ProductGroup / variantes : on complète avec la première variante
  const variants = [].concat(p.hasVariant || []);
  for (const v of variants) {
    if (!image) image = firstImage(v.image);
    if (!pr) pr = offerPrice(v.offers);
    if (!title) title = v.name;
  }
  // autres blocs Product de la page
  for (const q of products.slice(1)) {
    if (!image) image = firstImage(q.image);
    if (!pr) pr = offerPrice(q.offers);
  }
  return { title: decode(title), image, price: pr?.price ?? null, currency: pr?.currency ?? null, brand: decode(p.brand?.name || (typeof p.brand === 'string' ? p.brand : null)) };
}

function meta(html, key) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${key}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decode(m[1]) : null;
}

export function fromMeta(html) {
  const price = meta(html, 'product:price:amount') || meta(html, 'og:price:amount') || meta(html, 'twitter:data1');
  return {
    title: meta(html, 'og:title') || meta(html, 'twitter:title'),
    image: meta(html, 'og:image:secure_url') || meta(html, 'og:image') || meta(html, 'twitter:image'),
    price: parsePrice(price),
    currency: meta(html, 'product:price:currency') || meta(html, 'og:price:currency'),
    siteName: meta(html, 'og:site_name'),
  };
}

export function fromMicrodata(html) {
  const pm = html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/content=["']([^"']+)["'][^>]*itemprop=["']price["']/i)
    || html.match(/itemprop=["']price["'][^>]*>\s*([\d\s.,]+)/i);
  const im = html.match(/itemprop=["']image["'][^>]*(?:src|content|href)=["']([^"']+)["']/i);
  const nm = html.match(/itemprop=["']name["'][^>]*content=["']([^"']+)["']/i);
  return { price: pm ? parsePrice(pm[1]) : null, image: im ? im[1] : null, title: nm ? decode(nm[1]) : null };
}

export function fromTitle(html) {
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!t) return {};
  const title = decode(t[1]);
  const pm = title.match(/(\d+(?:[.,]\d{1,2})?)\s?€/);
  return { title, price: pm ? parsePrice(pm[1]) : null };
}

function absolutize(img, base) {
  if (!img) return null;
  try { return new URL(img.replace(/^\/\//, 'https://'), base).toString(); } catch { return null; }
}

// Prix : on choisit la source la plus fiable et on corrige les incohérences (centimes, 0).
function pickPrice(ld, og, md, tt) {
  const cands = [ld?.price, og?.price, md?.price, tt?.price].filter((n) => n != null && n > 0);
  if (!cands.length) return null;
  let p = cands[0];
  const other = cands.find((n) => n !== p);
  if (other && Math.abs(p / 100 - other) < 0.01) p = other;            // 16500 vs 165,00
  else if (!other && Number.isInteger(p) && p >= 10000 && ld?.price === p) p = p / 100; // centimes probables
  return Math.round(p * 100) / 100;
}

const BAD_TITLE = /^(just a moment|un instant|access denied|attention required|oups|404|page (introuvable|not found)|robot)/i;

export function extractProduct(html, pageUrl) {
  const ld = fromJsonLd(html);
  const og = fromMeta(html);
  const md = fromMicrodata(html);
  const tt = fromTitle(html);
  let title = ld?.title || og.title || md.title || tt.title || null;
  if (title && BAD_TITLE.test(title)) title = null;
  const image = absolutize(ld?.image || og.image || md.image, pageUrl);
  const price = pickPrice(ld, og, md, tt);
  const currency = (ld?.currency || og.currency || (price != null ? 'EUR' : null))?.toUpperCase() || null;
  const sources = [ld && 'jsonld', (og.title || og.image) && 'opengraph', md.price && 'microdata'].filter(Boolean);
  return { title, image, price, currency, brand: ld?.brand || null, siteName: og.siteName, sources };
}

export function looksBlocked(status, html) {
  if ([401, 403, 407, 429, 503].includes(status)) return true;
  if (!html || html.length < 800) return true;
  return /cf-chl|challenge-platform|captcha-delivery\.com|datadome|_Incapsula_Resource|px-captcha|perimeterx|Just a moment\.\.\.|verify you are human/i.test(html.slice(0, 20000));
}
