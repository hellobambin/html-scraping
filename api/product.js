// GET /api/product?url=<lien collé>  →  { ok, title, image, price, currency, merchant, domain, url, source, missing, ms }
// Remplace /api/scrape (qui renvoyait le HTML brut) : Bubble n'a plus de regex à faire.

import { normalize, merchantName } from '../lib/normalize.js';
import { extractProduct, looksBlocked } from '../lib/extract.js';
import { fetchDirect, fetchZyte } from '../lib/fetchPage.js';
import { partenaireDe, chercherDansCatalogue, lienAffilie } from '../lib/catalogue.js';

// Diagnostic : indique seulement le TYPE de clé Supabase configurée (jamais sa valeur)
function typeCle() {
  const k = (process.env.SUPABASE_SERVICE_KEY || '').trim();
  if (!k) return 'absente';
  if (k.startsWith('sb_secret_')) return 'secrète (ok)';
  if (k.startsWith('sb_publishable_')) return 'publishable (mauvaise clé)';
  if (k.startsWith('eyJ')) { try { return 'jwt ' + JSON.parse(Buffer.from(k.split('.')[1], 'base64').toString()).role; } catch { return 'jwt illisible'; } }
  return 'format inconnu';
}

const missingOf = (p) => ['title', 'image', 'price'].filter((k) => p[k] == null || p[k] === '');

export default async function handler(req, res) {
  const t0 = Date.now();
  res.setHeader('Access-Control-Allow-Origin', '*');

  const token = process.env.HB_TOKEN;
  if (token && req.query.token !== token && req.headers['x-hb-token'] !== token) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }

  const n = normalize(req.query.url);
  if (!n) return res.status(400).json({ ok: false, error: 'invalid_url' });

  const base = { url: n.url, domain: n.domain, merchant: merchantName(n.domain) };

  // Amazon : géré par l'API Creators côté Bubble
  if (n.isAmazon) {
    return res.status(200).json({ ok: false, ...base, merchant: 'Amazon', source: 'amazon_api', missing: ['title', 'image', 'price'], ms: Date.now() - t0 });
  }

  // 0. Partenaire Effinity : catalogue d'abord (instantané, jamais bloqué) + lien affilié
  let partenaire = null;
  let catalogueErreur = null;
  try { partenaire = await partenaireDe(n.domain); } catch (e) { catalogueErreur = String(e.message).slice(0, 200); }
  const urlAffiliee = partenaire ? lienAffilie(partenaire, n.url) : null;
  if (partenaire) {
    try {
      const c = await chercherDansCatalogue(partenaire, n.url);
      if (c && c.titre && c.prix != null) {
        res.setHeader('Cache-Control', 'public, s-maxage=86400');
        return res.status(200).json({
          ok: Boolean(c.image), title: c.titre, image: c.image, price: Number(c.prix), currency: c.devise || 'EUR', brand: null,
          merchant: partenaire.nom, domain: n.domain, url: n.url, affiliateUrl: c.url_affiliee || urlAffiliee,
          source: 'catalogue', missing: c.image ? [] : ['image'], ms: Date.now() - t0,
        });
      }
    } catch (e) { catalogueErreur = String(e.message).slice(0, 200); }
  }

  // 1. Lecture directe (gratuite)
  const d = await fetchDirect(n.url);
  const blocked = looksBlocked(d.status, d.html);
  let product = blocked ? { title: null, image: null, price: null, currency: null } : extractProduct(d.html, d.finalUrl);
  let source = blocked ? null : 'direct';
  let detail = { httpStatus: d.status, blocked, parsedFrom: product.sources || [], error: d.error, catalogue: partenaire ? 'partenaire' : (catalogueErreur || (process.env.SUPABASE_URL ? 'non partenaire, clé : ' + typeCle() : 'SUPABASE_URL absente')) };

  // 2. Service anti-bot en secours, uniquement si nécessaire
  if (blocked || missingOf(product).length) {
    const z = await fetchZyte(n.url);
    if (z && !z.error) {
      for (const k of ['title', 'image', 'price', 'currency', 'brand']) if (product[k] == null && z[k] != null) product[k] = z[k];
      source = source ? 'direct+zyte' : 'zyte';
    } else if (z?.error) detail.zyteError = z.error;
  }

  const missing = missingOf(product);
  const ok = missing.length === 0;
  const body = {
    ok,
    title: product.title || null,
    image: product.image || null,
    price: product.price ?? null,
    currency: product.currency || (product.price != null ? 'EUR' : null),
    brand: product.brand || null,
    merchant: partenaire?.nom || merchantName(n.domain, product.siteName),
    domain: n.domain,
    url: n.url,
    affiliateUrl: urlAffiliee,
    source: source || 'none',
    missing,
    ms: Date.now() - t0,
    detail,
  };

  // Cache CDN Vercel : le même lien n'est retéléchargé qu'une fois par semaine (moins de requêtes = moins de blocages)
  res.setHeader('Cache-Control', ok ? 'public, s-maxage=604800, stale-while-revalidate=86400' : 'public, s-maxage=3600');
  return res.status(200).json(body);
}
