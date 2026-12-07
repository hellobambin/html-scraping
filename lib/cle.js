// Clé de correspondance entre un lien collé et une ligne de catalogue partenaire.
// Vertbaudet : le ProductId (le slug seul peut changer / renvoyer 404). Autres : chemin de l'URL sans paramètres.
export function cleProduit(marchand, url) {
  let u;
  try { u = new URL(String(url).trim()); } catch { return null; }
  const pid = u.searchParams.get('ProductId') || u.searchParams.get('productid');
  if (marchand === 'vertbaudet' && pid) return 'pid:' + pid.toLowerCase();
  return (u.hostname.replace(/^www\d?\./, '') + u.pathname).toLowerCase().replace(/\/+$/, '');
}
