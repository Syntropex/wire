// Every npm and PyPI package behind a server in the official MCP registry. The first read is the
// whole registry; after that only what changed. A package stays on the list once seen, because
// people keep running servers that have been taken off it.
import { get } from '../http.mjs';

const BASE = 'https://registry.modelcontextprotocol.io/v0/servers?limit=100&version=latest';
const NAME = { npm: /^(@[a-z0-9~-][\w.~-]*\/)?[a-z0-9~-][\w.~-]*$/i, pypi: /^[a-z0-9]([\w.-]*[a-z0-9])?$/i };

export function packagesOf(entry) {
  const server = entry.server ?? entry;
  return (server.packages ?? [])
    .filter((p) => NAME[p.registryType]?.test(p.identifier ?? '') && p.identifier.length <= 120)
    .map((p) => `${p.registryType}:${p.identifier}`);
}

export async function registry(before, { pages = 3000 } = {}) {
  const found = new Set(before?.packages ?? []);
  const started = new Date().toISOString();
  // An hour of overlap, so nothing is missed between two reads.
  const since = before?.through ? `&updated_since=${encodeURIComponent(new Date(Date.parse(before.through) - 3_600_000).toISOString())}` : '';
  let cursor = '';
  for (let n = 0; n < pages; n++) {
    const page = await get(`${BASE}${since}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
    if (!Array.isArray(page.servers)) throw new Error('the MCP registry changed its format');
    for (const entry of page.servers) for (const p of packagesOf(entry)) found.add(p);
    cursor = page.metadata?.nextCursor;
    if (!cursor) return { through: started, packages: [...found].sort() };
  }
  throw new Error('the MCP registry did not end');
}
