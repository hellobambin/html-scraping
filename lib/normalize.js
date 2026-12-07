// Nettoyage des liens collés par les utilisateurs : redirections d'affiliation, paramètres de tracking, marchand.

const REDIRECT_PARAMS = ['url', 'lp', 'redir', 'ued', 'u', 'murl', 'dest', 'destination', 'target'];
const REDIRECT_HOSTS = /(^|\.)(effiliation\.com|affilae\.com|awin1\.com|tradedoubler\.com|kwanko\.com|netaffiliation\.com|shop-orchestra\.com|clk\.|go\.|track\.)/i;

// Paramètres purement publicitaires : on les retire. Tout le reste est conservé
// (ex. Vertbaudet a besoin de ?ProductId=, Shopify de ?variant=).
const TRACKING = /^(utm_.*|gclid|gclsrc|gbraid|wbraid|gad_source|gad_campaignid|fbclid|msclkid|srsltid|_gl|_pos|_sid|_ss|mc_cid|mc_eid|cmpid|cm_mmc|esl-k|oref|gstorecode|stkn|campaign_id|ad_id|ttclid|twclid|igshid|qid|intnavid)$/i;

export const MERCHANTS = {
  'vertbaudet.fr': 'Vertbaudet', 'madeinbebe.com': 'Made in Bébé', 'aubert.com': 'Aubert',
  'shop-orchestra.com': 'Orchestra', 'kiabi.com': 'Kiabi', 'larmoiredebebe.com': "L'Armoire de Bébé",
  'berceaumagique.com': 'Berceau Magique', 'ikea.com': 'IKEA', 'bebe9.com': 'Bébé 9', 'baby-lux.com': 'Baby-lux',
  'hm.com': 'H&M', 'autourdebebe.com': 'Autour de Bébé', 'jollein.fr': 'Jollein', 'laredoute.fr': 'La Redoute',
  'beaba.com': 'Béaba', 'bambinou.com': 'Bambinou', 'natureetdecouvertes.com': 'Nature & Découvertes',
  'babymoov.com': 'Babymoov', 'mezameparis.com': 'Mezamé', 'stokke.com': 'Stokke', 'allobebe.fr': 'Allobébé',
  'lepetitsouk.fr': 'Le Petit Souk', 'momcozy.com': 'Momcozy', 'love-radius.com': 'Love Radius',
  'twistshake.com': 'Twistshake', 'elhee.com': 'Élhée', 'etsy.com': 'Etsy', 'monoprix.fr': 'Monoprix',
  'cyrillus.fr': 'Cyrillus', 'tartine-et-chocolat.com': 'Tartine et Chocolat', 'zara.com': 'Zara',
  'petit-bateau.fr': 'Petit Bateau', 'maxi-cosi.fr': 'Maxi-Cosi', 'maman-naturelle.com': "Maman Natur'elle",
  'decathlon.fr': 'Decathlon', 'cybex-online.com': 'Cybex', 'leffetcanopee.com': "L'effet canopée",
  'cultura.com': 'Cultura', 'kinderkraft.fr': 'Kinderkraft', 'gemo.fr': 'Gémo', 'taokids.com': "Tape à l'oeil",
  'smallable.com': 'Smallable', 'petiteamelie.fr': 'Petite Amélie', 'petitpicotin.com': 'Petit Picotin',
  'najell.com': 'Najell', 'neobulle.fr': 'Néobulle', 'zarahome.com': 'Zara Home', 'nanny-care.com': 'Nanny Care',
  'jukki.fr': 'Jukki', 'amazon.fr': 'Amazon', 'cdiscount.com': 'Cdiscount', 'fnac.com': 'Fnac',
  'leroymerlin.fr': 'Leroy Merlin', 'maisonsdumonde.com': 'Maisons du Monde', 'oxybul.com': 'Oxybul',
  'philips.fr': 'Philips', 'liewood.fr': 'Liewood', 'babybjorn.fr': 'BabyBjörn',
};

export function registrableDomain(host) {
  const h = host.toLowerCase().replace(/^www\d?\./, '');
  const parts = h.split('.');
  // co.uk & co
  const n = /\.(co|com)\.[a-z]{2}$/.test(h) ? 3 : 2;
  return parts.slice(-n).join('.');
}

export function merchantName(domain, siteNameHint) {
  if (MERCHANTS[domain]) return MERCHANTS[domain];
  if (siteNameHint && siteNameHint.length <= 40) return siteNameHint.trim();
  const base = domain.split('.')[0];
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function extractUrl(raw) {
  if (!raw) return null;
  const m = String(raw).trim().match(/https?:\/\/[^\s"'<>]+/i) || String(raw).trim().match(/^(www\.[^\s"'<>]+)/i);
  if (!m) return null;
  return m[0].startsWith('http') ? m[0] : 'https://' + m[0];
}

export function unwrapRedirects(input, depth = 0) {
  let u;
  try { u = new URL(input); } catch { return input; }
  if (depth > 3) return u.toString();
  // Orchestra : https://icp.shop-orchestra.com/?XXXX&redir=<url>
  const raw = u.toString();
  const redirIdx = raw.indexOf('redir=');
  if (/icp\.shop-orchestra\.com/i.test(u.hostname) && redirIdx > -1) {
    return unwrapRedirects(decodeURIComponent(raw.slice(redirIdx + 6)), depth + 1);
  }
  for (const p of REDIRECT_PARAMS) {
    const v = u.searchParams.get(p);
    if (v && /^https?:\/\//i.test(v) && (REDIRECT_HOSTS.test(u.hostname) || p !== 'u')) {
      return unwrapRedirects(v, depth + 1);
    }
  }
  return u.toString();
}

export function cleanUrl(input) {
  const u = new URL(input);
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.toString();
}

export function normalize(raw) {
  const found = extractUrl(raw);
  if (!found) return null;
  const unwrapped = unwrapRedirects(found);
  let clean;
  try { clean = cleanUrl(unwrapped); } catch { return null; }
  const host = new URL(clean).hostname;
  const domain = registrableDomain(host);
  return { originalUrl: found, url: clean, host, domain, isAmazon: /(^|\.)amazon\.|amzn\.(to|eu)|a\.co$/i.test(host) };
}
