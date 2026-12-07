# Hello Bambin – extraction produit (v2)

`GET /api/product?url=<lien collé par l'utilisateur>` renvoie directement :

```json
{ "ok": true, "title": "…", "image": "https://…", "price": 34.99, "currency": "EUR",
  "merchant": "Jukki", "domain": "jukki.fr", "url": "<lien nettoyé>", "source": "direct",
  "missing": [], "ms": 640 }
```

- `ok` = titre, image et prix trouvés. Sinon `missing` liste les champs à faire compléter par l'utilisateur.
- `source` : `direct` (lecture gratuite des données structurées), `zyte` / `direct+zyte` (service anti-bot), `amazon_api` (laisser Bubble passer par l'API Creators), `none` (rien trouvé).
- `url` : lien nettoyé (redirections Effiliation / Affilae / Orchestra déroulées, paramètres publicitaires retirés, paramètres utiles comme `ProductId` ou `variant` conservés).
- Cache CDN Vercel : un même lien réussi n'est retéléchargé qu'une fois par semaine.

L'ancien `/api/scrape` (HTML brut) est conservé tant que Bubble n'est pas basculé.

## Variables d'environnement (Vercel → Settings → Environment Variables)

| Variable | Rôle |
|---|---|
| `HB_TOKEN` | Optionnel mais recommandé : jeton exigé en `?token=` ou en-tête `x-hb-token`, pour que personne d'autre n'utilise l'API (et ne consomme les crédits Zyte). |
| `ZYTE_API_KEY` | Optionnel : active le secours anti-bot (Zyte API) pour les sites bloqués ou incomplets. Sans elle, seul le mode direct gratuit fonctionne. |

## Tests

`node test/unit.test.mjs && node test/handler.test.mjs`

## Catalogues partenaires (Effinity → Supabase)

- Table `partenaires` (marchand, domaine, id_compteur, url_catalogue) et table `catalogue_produits` dans Supabase.
- Import chaque nuit par GitHub Actions (`.github/workflows/import-catalogues.yml`), ou à la main via « Run workflow ».
- Secrets GitHub et variables Vercel nécessaires : `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
- Pour un lien d'un partenaire, `/api/product` cherche d'abord dans le catalogue, puis lit la page ; `affiliateUrl` contient le lien affilié Effinity.
