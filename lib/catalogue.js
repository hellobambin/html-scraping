// Recherche dans les catalogues partenaires (Supabase) + fabrication du lien affilié Effinity.
import { supabaseActif, sbSelect } from './supabase.js';
import { cleProduit } from './cle.js';

let partenairesCache = null, partenairesAt = 0;
export async function partenaires() {
  if (!supabaseActif()) return [];
  if (partenairesCache && Date.now() - partenairesAt < 10 * 60 * 1000) return partenairesCache;
  partenairesCache = await sbSelect('partenaires', 'select=marchand,nom,domaine,id_compteur&actif=eq.true');
  partenairesAt = Date.now();
  return partenairesCache;
}

export async function partenaireDe(domain) {
  return (await partenaires()).find((p) => domain === p.domaine || domain.endsWith('.' + p.domaine)) || null;
}

export function lienAffilie(p, url) {
  if (!p?.id_compteur) return null;
  return `https://track.effiliation.com/servlet/effi.redir?id_compteur=${encodeURIComponent(p.id_compteur)}&url=${encodeURIComponent(url)}`;
}

export async function chercherDansCatalogue(p, url) {
  const cle = cleProduit(p.marchand, url);
  if (!cle) return null;
  const rows = await sbSelect('catalogue_produits',
    `select=titre,prix,devise,image,url,url_affiliee&marchand=eq.${encodeURIComponent(p.marchand)}&cle=eq.${encodeURIComponent(cle)}&limit=1`);
  return rows[0] || null;
}
