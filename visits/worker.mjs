// Counts visits to Wire's two pages: site/app.js sends one line here when a page opens. This adds one to that
// day's total in the lab's visit counts, and passes on only the page, whether the visit began here, and the site
// it came from. It keeps nothing about the visitor. Its secrets say where the counts are: COUNT_URL, COUNT_KEY
// (that service's public key) and PAGE_VIEW_KEY (which makes a call count).
const SITE = 'wire.syntropex.tech';
const PAGES = ['/', '/unconfirmed'];

// Programs without a person behind them that still run a page's script.
const NOT_A_PERSON = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python|scrapy|compatible;/i;

const name = (v) => { const s = String(v ?? '').toLowerCase().trim().replace(/^www\./, ''); return /^[a-z0-9._-]{1,60}$/.test(s) ? s : null; };

/** What to count for a request, or nothing. */
export async function visit(request) {
  if (request.method !== 'POST' || request.headers.get('origin') !== `https://${SITE}`) return null;
  if (NOT_A_PERSON.test(request.headers.get('user-agent') || 'bot')) return null;
  if (!(Number(request.headers.get('content-length')) <= 1000)) return null;
  let said;
  try { said = JSON.parse((await request.text()).slice(0, 1000)); } catch { return null; }
  const page = String(said?.page ?? '').replace(/\.html$/, '').replace(/^\/index$/, '/');
  if (!PAGES.includes(page)) return null;
  const from = name(said.from), entry = from !== SITE;
  return { p_site: SITE, p_path: page, p_entry: entry, p_source: entry ? name(said.ref) ?? from ?? 'direct' : null };
}

export async function count(seen, env, send = fetch) {
  try {
    const r = await send(`${env.COUNT_URL}/rest/v1/rpc/sx_page_view_add`, {
      method: 'POST',
      headers: { apikey: env.COUNT_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_key: env.PAGE_VIEW_KEY, ...seen }),
      signal: AbortSignal.timeout(5000),
    });
    const counted = r.ok && (await r.json()) === true;
    if (!counted) console.error('not counted', r.status);
    return counted;
  } catch (e) { console.error('not counted', e.name); return false; }
}

export default {
  async fetch(request, env, ctx) {
    const seen = await visit(request);
    if (seen) ctx.waitUntil(count(seen, env));
    // The same answer whether it counted or not.
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  },
};
