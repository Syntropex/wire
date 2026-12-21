// Fetching politely: a plain name, a time limit, two retries with a pause, and a size limit.
const AGENT = 'wire-feed (+https://wire.syntropex.tech)';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url, { json = true, limit = 30e6, tries = 3, ...init } = {}) {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), ...init, headers: { 'user-agent': AGENT, ...init.headers } });
      if (!res.ok) throw Object.assign(new Error(`${res.status} from ${new URL(url).host}`), { final: res.status < 500 && res.status !== 429 });
      const text = await res.text();
      if (text.length > limit) throw Object.assign(new Error(`too large: ${new URL(url).host}`), { final: true });
      return json ? JSON.parse(text) : text;
    } catch (error) {
      if (error.final || n >= tries) throw error;
      await pause(1000 * 2 ** n);
    }
  }
}

/** Runs `work` over a list, a few at a time, keeping the order. */
export async function each(list, at, work) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(at, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await work(list[i], i); }
  }));
  return out;
}
