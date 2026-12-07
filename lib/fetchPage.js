// Téléchargement d'une page : d'abord en direct (gratuit), puis via Zyte API si la page est bloquée
// ou incomplète ET si la variable d'environnement ZYTE_API_KEY est définie sur Vercel.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function fetchDirect(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.7',
        'Cache-Control': 'no-cache',
        'Upgrade-Insecure-Requests': '1',
      },
    });
    const html = await r.text();
    return { status: r.status, html: html.slice(0, 3_000_000), finalUrl: r.url || url };
  } catch (e) {
    return { status: 0, html: '', finalUrl: url, error: e.name === 'AbortError' ? 'timeout' : e.message };
  } finally { clearTimeout(t); }
}

// Zyte API, extraction automatique de produit. Doc : https://docs.zyte.com/zyte-api/usage/extract.html
export async function fetchZyte(url, timeoutMs = 40000) {
  const key = process.env.ZYTE_API_KEY;
  if (!key) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch('https://api.zyte.com/v1/extract', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64') },
      body: JSON.stringify({ url, product: true, geolocation: 'FR' }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.product) return { error: `zyte ${r.status} ${j.title || j.detail || ''}`.trim() };
    const p = j.product;
    return {
      title: p.name || null,
      image: p.mainImage?.url || p.images?.[0]?.url || null,
      price: p.price != null ? parseFloat(String(p.price).replace(',', '.')) : null,
      currency: p.currency || null,
      brand: p.brand?.name || null,
    };
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'zyte timeout' : e.message };
  } finally { clearTimeout(t); }
}
