// Import nocturne des catalogues Effinity → Supabase (lancé par GitHub Actions, voir .github/workflows).
// Lit la table `partenaires` (url_catalogue), télécharge chaque CSV, et met à jour `catalogue_produits`.
import { sbSelect, sbUpsert, sbDelete, sbUpdate } from '../lib/supabase.js';
import { cleProduit } from '../lib/cle.js';
import { parsePrice } from '../lib/extract.js';

// Parseur CSV tolérant (guillemets, séparateur , ou ;).
export function parseCsv(text) {
  const firstLine = text.slice(0, text.indexOf('\n'));
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

// Format Effinity : title, price, image, product url, product url tracké.
// Si un titre contient une virgule non protégée, la ligne a trop de colonnes : on la recolle
// à partir des 3 dernières colonnes (qui commencent toutes par http).
export function ligneVersProduit(cols) {
  const c = cols.map((x) => x.trim());
  if (c.length < 5) return null;
  const n = c.length;
  const [image, url, tracke] = [c[n - 3], c[n - 2], c[n - 1]];
  if (!/^https?:/.test(url)) return null;
  const prix = parsePrice(c[n - 4]);
  const titre = cols.slice(0, n - 4).join(',').replace(/\s+/g, ' ').trim();
  return { titre, prix, image: /^https?:/.test(image) ? image : null, url, url_affiliee: /^https?:/.test(tracke) ? tracke : null };
}

async function importer(p) {
  const debut = new Date().toISOString();
  const r = await fetch(p.url_catalogue);
  if (!r.ok) throw new Error(`catalogue ${p.marchand} HTTP ${r.status}`);
  const rows = parseCsv(await r.text());
  const vus = new Map();
  for (const cols of rows.slice(1)) {
    const prod = ligneVersProduit(cols);
    if (!prod) continue;
    const cle = cleProduit(p.marchand, prod.url);
    if (cle && !vus.has(cle)) vus.set(cle, { marchand: p.marchand, cle, ...prod, devise: 'EUR', mis_a_jour: debut });
  }
  const lot = [...vus.values()];
  for (let i = 0; i < lot.length; i += 1000) await sbUpsert('catalogue_produits', lot.slice(i, i + 1000), 'marchand,cle');
  // numéro de suivi Effinity (id_compteur) déduit des liens trackés du catalogue
  const ex = lot.find((x) => x.url_affiliee && /id_compteur=\d+/.test(x.url_affiliee));
  // (seulement si aucun numéro n'a été renseigné à la main dans la table partenaires)
  if (ex) await sbUpdate('partenaires', `marchand=eq.${encodeURIComponent(p.marchand)}&id_compteur=is.null`, { id_compteur: ex.url_affiliee.match(/id_compteur=(\d+)/)[1] });
  // produits disparus du catalogue
  await sbDelete('catalogue_produits', `marchand=eq.${encodeURIComponent(p.marchand)}&mis_a_jour=lt.${encodeURIComponent(debut)}`);
  console.log(`${p.marchand} : ${rows.length - 1} lignes lues, ${lot.length} produits importés`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const liste = await sbSelect('partenaires', 'select=marchand,url_catalogue&actif=eq.true&url_catalogue=not.is.null');
  let erreurs = 0;
  for (const p of liste) { try { await importer(p); } catch (e) { erreurs++; console.error(e.message); } }
  process.exit(erreurs ? 1 : 0);
}
