// Starts Wire's update on GitHub every hour, and writes to the owner when something stopped (watch.mjs).
// GitHub's own schedule is not dependable: it never fired in this repository's first hours. This has no address,
// and holds one key, GITHUB_KEY, which can only run this repository's actions, and the owner's address, WARN_TO.
// A failure is thrown so that Cloudflare counts it and shows it in the log.
import { letter, problems, status } from './watch.mjs';

const URL = 'https://api.github.com/repos/Syntropex/wire/actions/workflows/feed.yml/dispatches';

export async function start(key, { send = fetch, wait = 5000 } = {}) {
  if (!key) throw new Error('GITHUB_KEY is not set');
  for (let last = false; ; last = true) {
    let said;
    try {
      const r = await send(URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'x-github-api-version': '2022-11-28', 'user-agent': 'wire-timer' },
        body: JSON.stringify({ ref: 'main' }),
        signal: AbortSignal.timeout(20000),
      });
      // GitHub sends this for a key that has an end, as "2027-01-20 00:00:00 UTC".
      if (r.ok) return { status: r.status, expires: r.headers.get('github-authentication-token-expiration') };
      said = `GitHub answered ${r.status}`;
      // A refusal will not change in five seconds; trouble at GitHub might.
      if (r.status < 500) last = true;
    } catch (e) { said = `GitHub could not be reached (${e.name})`; }
    if (last) throw new Error(said);
    await new Promise((done) => setTimeout(done, wait));
  }
}

export async function hourly(now, env, how) {
  const started = await start(env.GITHUB_KEY, how).catch((error) => ({ error }));
  const site = await status({ ...how, now });
  const list = problems({ site, refused: started.error?.message, expires: started.expires, now });
  if (list.length) {
    if (!env.WARN_TO) throw new Error(`WARN_TO is not set, so nobody heard this: ${list.join(' ')}`);
    await env.EMAIL.send({ from: { email: 'wire@syntropex.tech', name: 'Wire' }, to: env.WARN_TO, ...letter(list) });
  }
  if (started.error) throw started.error;
  if (!env.WARN_TO) throw new Error('WARN_TO is not set');
  return { message: 'update started', status: started.status, keyEnds: started.expires, updated: site.updated ?? null, site: site.error, warned: list.length };
}

export default {
  async scheduled(event, env) {
    // The hour it was due, not the second it ran, so that two runs are always an hour apart.
    console.log(JSON.stringify(await hourly(event.scheduledTime, env)));
  },
};
