// Check 6: structured data (JSON-LD). Every block parses, uses real Schema.org types, includes the fields
// Google requires for MusicGroup, MusicEvent and Product, and the band has the same @id everywhere.
import fs from 'node:fs';
import path from 'node:path';
import { htmlFiles, requireDist, result, urlOf, langs, root, dist } from './lib.mjs';

const r = result('jsonld', 'Structured data: valid JSON-LD with Google-required fields');
requireDist(r);
const types = new Set(['WebSite', 'FAQPage', 'Question', 'Answer', 'WebPage', 'AboutPage', 'ContactPage', 'CollectionPage', 'ItemPage', 'BreadcrumbList', 'ListItem', 'MusicGroup', 'Person', 'OrganizationRole',
  'ImageObject', 'Place', 'PostalAddress', 'MusicAlbum', 'MusicComposition', 'CreativeWork', 'MusicRecording', 'ItemList', 'MusicEvent', 'Offer', 'Product', 'Brand', 'OfferShippingDetails',
  'MonetaryAmount', 'DefinedRegion', 'ShippingDeliveryTime', 'QuantitativeValue', 'MerchantReturnPolicy', 'VideoObject', 'Article']);
const bandIds = new Set();
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const require = (page, node, fields) => {
  for (const f of fields) if (get(node, f) === undefined || get(node, f) === '') r.error(`${page}: ${node['@type']} "${node.name ?? node['@id'] ?? ''}" is missing "${f}"`, 'Fill in the matching field in the content file (src/content/…).');
};
let blocks = 0;
// Every official video (src/content/videos/*.json) must be described as a VideoObject on the home page, the videos page
// and its song page, in every language: that is what makes the video show up in video search and AI answers.
const videoDir = path.join(root, 'src/content/videos');
const videos = fs.readdirSync(videoDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(videoDir, f), 'utf8')));
const videoPages = new Map(videos.map((v) => [v.youtubeId, new Set()]));
for (const f of htmlFiles()) {
  const page = urlOf(f);
  const html = fs.readFileSync(f, 'utf8');
  if (/name="robots" content="noindex/.test(html)) continue; // private pages (e.g. /admin/) have no search data
  const found = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!found.length && !page.includes('404')) r.error(`${page}: no JSON-LD found`, 'Every page should render the schema graph from src/layouts/Base.astro.');
  for (const m of found) {
    blocks++;
    let data;
    try { data = JSON.parse(m[1]); } catch (e) { r.error(`${page}: JSON-LD does not parse: ${e.message}`, 'A text field probably contains a broken character; check recent content edits.'); continue; }
    if (data['@context'] !== 'https://schema.org') r.error(`${page}: @context must be https://schema.org`);
    const nodes = [];
    const walk = (n) => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { if (n['@type']) nodes.push(n); Object.values(n).forEach(walk); } };
    walk(data['@graph'] ?? data);
    for (const n of nodes) {
      for (const t of [n['@type']].flat()) if (!types.has(t)) r.error(`${page}: unknown or unexpected Schema.org type "${t}"`, 'Use a valid type from schema.org.');
      if (n['@type'] === 'MusicGroup' && n['@id']) { bandIds.add(n['@id']); require(page, n, ['name', 'url', 'logo', 'image', 'description', 'genre']); }
      if (n['@type'] === 'MusicEvent') {
        require(page, n, ['name', 'startDate', 'location.name', 'location.address.addressLocality', 'location.address.addressCountry', 'eventStatus', 'eventAttendanceMode', 'performer', 'image', 'offers.url', 'offers.availability']);
        if (n.startDate && !/T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(n.startDate)) r.error(`${page}: MusicEvent startDate "${n.startDate}" has no time zone offset`);
      }
      if (n['@type'] === 'Product') require(page, n, ['name', 'image', 'description', 'offers.price', 'offers.priceCurrency', 'offers.availability', 'offers.shippingDetails', 'offers.hasMerchantReturnPolicy']);
      if (n['@type'] === 'Article') require(page, n, ['headline', 'description', 'image', 'author.@id', 'publisher.@id', 'mainEntityOfPage.@id', 'inLanguage']);
      if (n['@type'] === 'MusicAlbum' || n['@type'] === 'MusicRecording') { if (n['@id']) require(page, n, ['name', 'datePublished', 'byArtist']); }
      if (n['@type'] === 'VideoObject') {
        require(page, n, ['name', 'description', 'thumbnailUrl', 'uploadDate', 'embedUrl', 'contentUrl', 'author']);
        if (n.uploadDate && !/T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(n.uploadDate)) r.error(`${page}: VideoObject uploadDate "${n.uploadDate}" has no time zone offset`, 'Build it with videoNode() in src/lib/schema.ts.');
        const id = /#video-([A-Za-z0-9_-]{11})$/.exec(n['@id'] ?? '')?.[1];
        if (id && videoPages.has(id)) videoPages.get(id).add(page);
      }
      if (n['@type'] === 'BreadcrumbList') require(page, n, ['itemListElement']);
      if (n['@type'] === 'WebSite' && (!Array.isArray(n.inLanguage) || n.inLanguage.length !== langs.length)) r.error(`${page}: WebSite.inLanguage must list all ${langs.length} languages`);
    }
  }
}
for (const v of videos) {
  const pages = [...videoPages.get(v.youtubeId)];
  const want = { home: langs.length, videos: langs.length, song: v.song ? langs.length : 0 };
  const songPages = pages.filter((p) => v.song && p.endsWith(`/${v.song}/`)).length;
  const homePages = pages.filter((p) => /^\/[a-z]{2}\/$/.test(p)).length;
  if (homePages < want.home) r.error(`Video "${v.title}" (${v.youtubeId}) has a VideoObject on only ${homePages} home pages (expected ${want.home})`, 'Home.astro passes videoNode() for every video to Base.');
  if (songPages < want.song) r.error(`Video "${v.title}" (${v.youtubeId}) has a VideoObject on only ${songPages} of its song pages (expected ${want.song})`, 'The song page adds videoNode() when a video names the song.');
  const listPages = pages.filter((p) => /^\/[a-z]{2}\/[^/]+\/$/.test(p)).length; // /xx/videos/ in each language's own slug
  if (listPages < want.videos) r.error(`Video "${v.title}" (${v.youtubeId}) is missing from the videos page schema in some languages`, 'Videos.astro maps every video through videoNode().');
}
const llms = path.join(dist, 'llms.txt');
if (fs.existsSync(llms)) {
  const txt = fs.readFileSync(llms, 'utf8');
  for (const v of videos) if (!txt.includes(`watch?v=${v.youtubeId}`)) r.error(`llms.txt does not list the video "${v.title}"`, 'src/pages/llms.txt.ts lists every video under "Official videos".');
} else r.error('dist/llms.txt is missing', 'src/pages/llms.txt.ts must build.');
if (bandIds.size !== 1) r.error(`The MusicGroup @id differs between pages (${[...bandIds].join(', ')})`, 'Google must see one band entity. The @id is set in src/lib/schema.ts; it must not depend on the language.');
r.note(`${blocks} JSON-LD blocks checked. For a final check, paste a page URL into https://search.google.com/test/rich-results after deploying.`);
r.finish();
