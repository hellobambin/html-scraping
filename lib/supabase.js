// Accès minimal à Supabase (API REST), sans dépendance. Variables Vercel / GitHub : SUPABASE_URL, SUPABASE_SERVICE_KEY.
const base = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '') + '/rest/v1/';
// Accepte l'ancienne clé service_role (JWT « eyJ… ») comme la nouvelle clé secrète (« sb_secret_… »).
const headers = (extra = {}) => {
  const key = (process.env.SUPABASE_SERVICE_KEY || '').trim();
  const h = { apikey: key, 'Content-Type': 'application/json', ...extra };
  if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key;
  return h;
};
export const supabaseActif = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);

export async function sbSelect(table, query) {
  const r = await fetch(base() + table + '?' + query, { headers: headers() });
  if (!r.ok) throw new Error(`supabase ${table} ${r.status} ${await r.text()}`);
  return r.json();
}
export async function sbUpsert(table, rows, onConflict) {
  const r = await fetch(base() + table + '?on_conflict=' + onConflict, {
    method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(rows),
  });
  if (!r.ok) throw new Error(`supabase upsert ${r.status} ${await r.text()}`);
}
export async function sbDelete(table, query) {
  const r = await fetch(base() + table + '?' + query, { method: 'DELETE', headers: headers({ Prefer: 'return=minimal' }) });
  if (!r.ok) throw new Error(`supabase delete ${r.status} ${await r.text()}`);
}
export async function sbUpdate(table, query, values) {
  const r = await fetch(base() + table + '?' + query, { method: 'PATCH', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify(values) });
  if (!r.ok) throw new Error(`supabase update ${r.status} ${await r.text()}`);
}
