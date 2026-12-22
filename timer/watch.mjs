// Decides whether the owner should hear that something stopped. It keeps no record of what was sent. A problem
// with a known start is told at set ages, and one without at set hours, so a run every hour tells it once.
const HOUR = 3_600_000, DAY = 24;
const SITE = 'https://wire.syntropex.tech';

// True in the one run where the problem has just passed `first` hours, and every `again` hours after that.
const due = (hours, first, again) => hours >= first && Math.floor(hours - first) % again === 0;
const span = (hours) => (hours < 48 ? `${Math.floor(hours)} hours` : `${Math.floor(hours / DAY)} days`);

export async function status({ send = fetch, wait = 5000, now = Date.now() } = {}) {
  for (let last = false; ; last = true) {
    try {
      // The address changes every time, so that no cache can answer for the site.
      const r = await send(`${SITE}/v1/status.json?at=${now}`, { headers: { 'user-agent': 'wire-timer' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`it answered ${r.status}`);
      const s = await r.json();
      if (!Number.isFinite(Date.parse(s?.updated))) throw new Error('it does not say when it was updated');
      return s;
    } catch (e) { if (last) return { error: e.name === 'Error' ? e.message : `it could not be read (${e.name})` }; }
    await new Promise((done) => setTimeout(done, wait));
  }
}

// site: what status() gave. refused: why the update could not be started, if so. expires: when the key runs out, if GitHub said.
export function problems({ site, refused, expires, now }) {
  const hour = new Date(now).getUTCHours(), daily = hour === 14, out = [];
  if (site.error) { if (hour % 6 === 2) out.push(`Wire's site has a problem: ${site.error}.`); }
  else {
    const old = (now - Date.parse(site.updated)) / HOUR;
    if (due(old, 6, DAY)) out.push(`Wire has not updated for ${span(old)}. The site and the check are telling people that the news is out of date.`);
    // While nothing updates, no source does either, and one line says it.
    if (old < 6) for (const [name, s] of Object.entries(site.sources ?? {})) {
      if (s.ok) continue;
      const quiet = (now - Date.parse(s.last)) / HOUR;
      if (Number.isFinite(quiet) ? due(quiet, DAY, 7 * DAY) : daily) out.push(`${name} has not answered ${Number.isFinite(quiet) ? `for ${span(quiet)}` : 'yet'}. The rest of Wire is still updating.`);
    }
  }
  if (refused && (daily || out.length)) out.push(`The timer could not start the update: ${refused}.${/answered 40[13]/.test(refused) ? ' The key has probably run out or been removed. Make a new one on GitHub and put it in the wire-timer Worker as GITHUB_KEY.' : ''}`);
  const left = Math.floor((Date.parse(expires) - now) / HOUR / DAY);
  if (daily && [14, 7, 3, 1, 0].includes(left)) out.push(`The key that starts the updates runs out ${left ? `in ${left} day${left === 1 ? '' : 's'}` : 'today'}. Make a new one on GitHub and put it in the wire-timer Worker as GITHUB_KEY.`);
  return out;
}

export const letter = (list) => ({
  subject: list.length === 1 ? `Wire: ${list[0].split(/[.:] /)[0].replace(/^Wire has not/, 'it has not').replace(/^Wire's/, 'the').replace(/\.$/, '')}` : `Wire: ${list.length} things need a look`,
  text: `${list.join('\n\n')}

Where to look:
- The updates on GitHub: https://github.com/Syntropex/wire/actions/workflows/feed.yml
- The site: ${SITE}

Or ask your coding assistant to find out why, in the Syntropex/wire repository.

Wire's timer wrote this. Nobody reads replies.
`,
});
