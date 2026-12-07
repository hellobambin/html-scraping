import assert from 'node:assert/strict';
import { normalize } from '../lib/normalize.js';
import { extractProduct, looksBlocked } from '../lib/extract.js';

let n = normalize('https://track.effiliation.com/servlet/effi.redir?id_compteur=23142597&url=https%3A%2F%2Fwww.vertbaudet.fr%2Ftrio-poussette-eos-cloud-g-noir.htm%3FProductId%3D341033114%26FiltreCouleur%3D0901%26gclid%3Dabc%26gad_source%3D1');
assert.equal(n.url, 'https://www.vertbaudet.fr/trio-poussette-eos-cloud-g-noir.htm?ProductId=341033114&FiltreCouleur=0901');
assert.equal(n.domain, 'vertbaudet.fr');
n = normalize('https://icp.shop-orchestra.com/?P4F9B5585EC3111&redir=https%3A%2F%2Ffr.shop-orchestra.com%2Ffr%2Fpuericulture%2Flot-PBRIQQ.html');
assert.equal(n.url, 'https://fr.shop-orchestra.com/fr/puericulture/lot-PBRIQQ.html'); assert.equal(n.domain, 'shop-orchestra.com');
n = normalize('https://lb.affilae.com/r/?p=643e&af=353&lp=https%3A%2F%2Fwww.larmoiredebebe.com%2Ffiche%2FP202501290048.html');
assert.equal(n.url, 'https://www.larmoiredebebe.com/fiche/P202501290048.html');
n = normalize('Regarde ce lien https://fr.momcozy.com/products/x?variant=44403631194310&_pos=1&utm_source=fb merci');
assert.equal(n.url, 'https://fr.momcozy.com/products/x?variant=44403631194310');
assert.equal(normalize('www'), null); assert.equal(normalize('Vinted'), null);
assert.equal(normalize('https://amzn.to/4jiqFDG').isAmazon, true);

// Shopify classique
let p = extractProduct(`<html><head><title>X</title><meta property="og:image" content="//cdn.shopify.com/a.jpg"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Sac &amp; co","image":["https://cdn/a.jpg"],"offers":[{"@type":"Offer","price":"59.90","priceCurrency":"EUR"}]}</script></head><body>${'x'.repeat(900)}</body></html>`, 'https://babymoov.com/p');
assert.deepEqual([p.title, p.image, p.price, p.currency], ['Sac & co', 'https://cdn/a.jpg', 59.9, 'EUR']);
// Néobulle : centimes
p = extractProduct(`<meta property="og:price:amount" content="165,00"><script type="application/ld+json">{"@type":"Product","name":"P'tit Evo","image":"https://i","offers":{"price":16500}}</script>`, 'https://neobulle.fr');
assert.equal(p.price, 165);
// ProductGroup + variantes (Tartine et Chocolat)
p = extractProduct(`<script type="application/ld+json">{"@type":"ProductGroup","name":"Augustin","hasVariant":[{"@type":"Product","image":"https://img/a.jpg","offers":{"price":"39.00","priceCurrency":"EUR"}}]}</script>`, 'https://t.com');
assert.deepEqual([p.title, p.image, p.price], ["Augustin", "https://img/a.jpg", 39]);
// Petit Bateau : LD prix 0 → microdata
p = extractProduct(`<script type="application/ld+json">{"@type":"Product","name":"Gigoteuse","image":"https://i","offers":{"price":"0"}}</script><span itemprop="price" content="45.00"></span>`, 'https://pb.fr');
assert.equal(p.price, 45);
// Kiabi : LD nom seul, OG image, prix dans le title
p = extractProduct(`<title>Ensemble T-shirt + short - Bleu - Bébé fille - 6.00€ - Kiabi</title><meta property="og:image" content="https://kiabi/i.jpg"><script type="application/ld+json">{"@type":"Product","name":"Ensemble T-shirt + short"}</script>`, 'https://kiabi.com');
assert.deepEqual([p.title, p.image, p.price], ['Ensemble T-shirt + short', 'https://kiabi/i.jpg', 6]);
// @graph
p = extractProduct(`<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],"name":"Lit","image":{"url":"/img/l.jpg"},"offers":{"@type":"AggregateOffer","lowPrice":"229"}}]}</script>`, 'https://www.ikea.com/fr/p/x');
assert.deepEqual([p.title, p.image, p.price], ['Lit', 'https://www.ikea.com/img/l.jpg', 229]);
// blocages
assert.equal(looksBlocked(403, 'x'), true);
assert.equal(looksBlocked(200, '<html><title>Just a moment...</title>' + 'x'.repeat(2000)), true);
assert.equal(looksBlocked(200, '<html>' + 'x'.repeat(2000)), false);
console.log('Tous les tests passent');

// --- catalogues ---
const { cleProduit } = await import('../lib/cle.js');
const { ligneVersProduit, parseCsv } = await import('../scripts/import-catalogues.mjs');
assert.equal(cleProduit('vertbaudet', 'https://www.vertbaudet.fr/trio.htm?ProductId=341033114&FiltreCouleur=0901'), 'pid:341033114');
assert.equal(cleProduit('berceaumagique', 'https://www.berceaumagique.com/produit_x_1.html?utm=1'), 'berceaumagique.com/produit_x_1.html');
// ligne Vertbaudet cassée par la virgule de « 3,5 cm »
let prod = ligneVersProduit(['Chaussons Mules Suédine À Semelle Compensé De 3', '5 Cm', ' Confort Camel', '24.99', 'https://media/i.jpg', 'https://www.vertbaudet.fr/c.htm?ProductId=A0000INBZ', 'https://track.effiliation.com/x']);
assert.equal(prod.titre, 'Chaussons Mules Suédine À Semelle Compensé De 3,5 Cm, Confort Camel'); assert.equal(prod.prix, 24.99);
assert.equal(parseCsv('title,price\n"A, b",1.5\n')[1][0], 'A, b');
console.log('Tests catalogues OK');
