// Starts Wire's update on GitHub every hour. GitHub's own schedule is not dependable: it never fired in this
// repository's first hours. This does nothing else, has no address, and holds one key, GITHUB_KEY, which can
// only run this repository's actions. A failure is thrown so that Cloudflare counts it and shows it in the log.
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
      if (r.ok) return r.status;
      said = `GitHub answered ${r.status}`;
      // A refusal will not change in five seconds; trouble at GitHub might.
      if (r.status < 500) last = true;
    } catch (e) { said = `GitHub could not be reached (${e.name})`; }
    if (last) throw new Error(said);
    await new Promise((done) => setTimeout(done, wait));
  }
}

export default {
  async scheduled(_event, env) {
    console.log(JSON.stringify({ message: 'update started', status: await start(env.GITHUB_KEY) }));
  },
};
