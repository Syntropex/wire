import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beside, codexServers, inspect, requirements, serverPackage, modelsIn } from '../plugin/skills/check/project.mjs';

const none = path.join(os.tmpdir(), 'wire-no-home');
function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-'));
  for (const [name, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), typeof body === 'string' ? body : JSON.stringify(body)); }
  return root;
}
const seen = (files) => inspect(project(files), { home: none }).packages.map((p) => `${p.eco}:${p.name}@${p.version}`).sort();

test('npm lock files, new and old, nested copies included', () => {
  assert.deepEqual(seen({ 'package-lock.json': { lockfileVersion: 3, packages: { '': { name: 'x', version: '1.0.0' }, 'node_modules/ai': { version: '5.0.1' }, 'node_modules/a/node_modules/@x/b': { version: '2.0.0' }, 'packages/own': { version: '1.0.0' } } } }), ['npm:@x/b@2.0.0', 'npm:ai@5.0.1']);
  assert.deepEqual(seen({ 'package-lock.json': { lockfileVersion: 1, dependencies: { a: { version: '1.0.0', dependencies: { b: { version: '2.0.0' } } } } } }), ['npm:a@1.0.0', 'npm:b@2.0.0']);
});

test('pnpm, yarn (both kinds) and bun', () => {
  assert.deepEqual(seen({ 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\npackages:\n\n  '@anthropic-ai/sdk@0.60.0':\n    resolution: {}\n\n  openai@5.1.0(zod@3.25.0):\n    resolution: {}\n\nsnapshots:\n\n  openai@5.1.0(zod@3.25.0): {}\n" }), ['npm:@anthropic-ai/sdk@0.60.0', 'npm:openai@5.1.0']);
  assert.deepEqual(seen({ 'yarn.lock': '# yarn lockfile v1\n\n\n"@scope/a@^1.0.0", "@scope/a@^1.1.0":\n  version "1.2.0"\n  resolved "x"\n\nopenai@^5:\n  version "5.1.0"\n' }), ['npm:@scope/a@1.2.0', 'npm:openai@5.1.0']);
  assert.deepEqual(seen({ 'yarn.lock': '__metadata:\n  version: 8\n\n"openai@npm:^5":\n  version: 5.1.0\n  resolution: "openai@npm:5.1.0"\n' }), ['npm:openai@5.1.0']);
  assert.deepEqual(seen({ 'bun.lock': '{ "packages": {\n "openai": ["openai@5.1.0", "", {}, "sha"],\n "@x/b": ["@x/b@1.0.0", "", {}, "sha"],\n } }' }), ['npm:@x/b@1.0.0', 'npm:openai@5.1.0']);
});

test('Python: uv, poetry, requirements, pyproject', () => {
  assert.deepEqual(seen({ 'uv.lock': 'version = 1\n\n[[package]]\nname = "litellm"\nversion = "1.82.8"\nsource = {}\n' }), ['PyPI:litellm@1.82.8']);
  assert.deepEqual(requirements('# note\nlitellm[proxy]==1.82.8 ; python_version > "3.9"\nopenai>=1.0\nmcp\n-r other.txt\ngit+https://x\nray==2.9.*\nvllm==0.6.0 \\\n  --hash=sha256:abc\n'), [['PyPI', 'litellm', '1.82.8'], ['PyPI', 'openai', null], ['PyPI', 'mcp', null], ['PyPI', 'ray', null], ['PyPI', 'vllm', '0.6.0']]);
  assert.deepEqual(seen({ 'pyproject.toml': '[project]\nname = "x"\nkeywords = ["ai"]\ndependencies = [\n  "langchain[openai]>=0.3",\n  "mcp==1.2.0",\n]\n[project.optional-dependencies]\ndev = ["ray"]\n' }), ['PyPI:langchain@null', 'PyPI:mcp@1.2.0', 'PyPI:ray@null']);
});

test('package.json counts only where no lock file covers it, and prefers what is installed', () => {
  assert.deepEqual(seen({ 'package.json': { dependencies: { openai: '^5.0.0', ai: '5.0.1' } }, 'node_modules/openai/package.json': { version: '5.9.0' } }), ['npm:ai@5.0.1', 'npm:openai@5.9.0']);
  assert.deepEqual(seen({ 'package-lock.json': { packages: { 'node_modules/openai': { version: '5.1.0' } } }, 'package.json': { dependencies: { openai: '^5' } }, 'apps/a/package.json': { dependencies: { openai: '^5' } } }), ['npm:openai@5.1.0']);
  assert.deepEqual(seen({ 'web/package-lock.json': { packages: { 'node_modules/openai': { version: '5.1.0' } } }, 'api/requirements.txt': 'mcp==1.2.0' }), ['PyPI:mcp@1.2.0', 'npm:openai@5.1.0']);
});

test('the package an MCP server runs', () => {
  const run = (command, ...args) => serverPackage({ command, args });
  assert.deepEqual(run('npx', '-y', '@postman/postman-mcp-server@2.4.11', '--key', 'secret'), ['npm', '@postman/postman-mcp-server', '2.4.11']);
  assert.deepEqual(run('npx', '-y', 'mcp-remote@latest', 'https://x'), ['npm', 'mcp-remote', null]);
  assert.deepEqual(run('cmd', '/c', 'npx', '-y', 'chrome-devtools-mcp'), ['npm', 'chrome-devtools-mcp', null]);
  assert.deepEqual(run('C:\\nodejs\\npx.cmd', '--package=foo@1.0.0', 'bar'), ['npm', 'foo', '1.0.0']);
  assert.deepEqual(run('uvx', '--python', '3.12', 'zotero-mcp-server==0.18.1'), ['PyPI', 'zotero-mcp-server', '0.18.1']);
  assert.deepEqual(run('uvx', '--from', 'mcp-server-git@2025.1.1', 'mcp-server-git'), ['PyPI', 'mcp-server-git', '2025.1.1']);
  assert.equal(run('node', './server.js'), null);
  assert.equal(run('npx', '-y', './local'), null);
  assert.equal(serverPackage({ url: 'https://x' }), null);
});

test('MCP settings with comments are read', () => {
  const p = inspect(project({ '.vscode/mcp.json': '{\n // mine\n "servers": { "a": { "command": "npx", "args": ["foo-mcp@1.0.0", "https://x"], }, } }' }), { home: none });
  assert.deepEqual(p.servers.map((s) => [s.name, s.version, s.where]), [['foo-mcp', '1.0.0', path.join('.vscode', 'mcp.json')]]);
});

test('models match only as a whole name', () => {
  const known = new Set(['gpt-4o', 'o3', 'claude-3-haiku-20240307']);
  const ids = (s) => modelsIn(s, known).map((m) => `${m.id}:${m.line}`);
  assert.deepEqual(ids('const a = "gpt-4o"\nmodel: openai/gpt-4o # x\n'), ['gpt-4o:1', 'gpt-4o:2']);
  assert.deepEqual(ids('"gpt-4o-mini" "my-gpt-4o" gpt-4o'), []);
  assert.deepEqual(ids('const zone = "o3"\nmodel = "o3"'), ['o3:2']);
  assert.deepEqual(ids('"anthropic/claude-3-haiku-20240307"'), ['claude-3-haiku-20240307:1']);
});

test('.env files and installed code are never opened', () => {
  const root = project({ '.env': 'MODEL="gpt-4o"', '.env.local.json': '"gpt-4o"', 'node_modules/x/a.js': '"gpt-4o"', 'README.md': '"gpt-4o"', 'src/a.py': 'm = "gpt-4o"' });
  assert.deepEqual(inspect(root, { home: none, models: new Set(['gpt-4o']) }).models.map((m) => m.where), [path.join('src', 'a.py')]);
});

test('a broken lock file is said, not skipped', () => {
  assert.deepEqual(inspect(project({ 'package-lock.json': '{ broken' }), { home: none }).unread, ['package-lock.json']);
});

test('packages imported by address in the code, as Deno and web pages do', () => {
  assert.deepEqual(seen({ 'supabase/functions/a/index.ts': 'import A from "npm:@anthropic-ai/sdk@1.8.0";\nimport { z } from \'npm:zod@4.6.7/v4\';\nconst x = await import("https://esm.sh/v135/openai@5.1.0?target=deno");\n' }), ['npm:@anthropic-ai/sdk@1.8.0', 'npm:openai@5.1.0', 'npm:zod@4.6.7']);
  assert.deepEqual(seen({ 'deno.json': '{ // tasks\n "imports": { "ai": "npm:/ai@5.0.1", "ai/": "npm:/ai@5.0.1/" } }' }), ['npm:ai@5.0.1']);
  assert.deepEqual(seen({ 'index.html': '<script src="https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/t.js"></script>\n<script type="module">import a from "https://unpkg.com/marked@12.0.0"</script>' }), ['npm:@xenova/transformers@2.17.2', 'npm:marked@12.0.0']);
});

test('an address in a comment, or for something that is not an npm package, is not a use', () => {
  assert.deepEqual(seen({ 'a.ts': '// import x from "npm:openai@5.1.0"\n * "npm:openai@5.1.0"\nimport "jsr:@std/assert@1";\nimport "https://esm.sh/gh/user/repo@1.0.0";\nimport "https://esm.sh/jsr/@std/fs@1.0.0";\nconst u = "https://unpkg.com/";\n' }), []);
});

test('deno.lock says which version an import without one gets', () => {
  assert.deepEqual(seen({ 'deno.lock': { version: '5', npm: { '@anthropic-ai/sdk@1.8.0_zod@4.6.7': {}, 'zod@4.6.7': {} } }, 'fn/a.ts': 'import A from "npm:@anthropic-ai/sdk@^1";' }), ['npm:@anthropic-ai/sdk@1.8.0', 'npm:zod@4.6.7']);
  assert.deepEqual(seen({ 'deno.lock': { version: '3', packages: { npm: { 'openai@5.1.0': {} } } } }), ['npm:openai@5.1.0']);
  // The lock file of the functions says nothing about the app beside them.
  assert.deepEqual(seen({ 'deno.lock': { version: '5', npm: {} }, 'package.json': { dependencies: { ai: '5.0.1' } }, 'pyproject.toml': '[project]\ndependencies = ["mcp==1.2.0"]\n' }), ['PyPI:mcp@1.2.0', 'npm:ai@5.0.1']);
});

test('install commands in Dockerfiles', () => {
  assert.deepEqual(seen({ Dockerfile: 'FROM python:3.12\n# RUN pip install old==1.0\nRUN apt-get install -y python3-pip npm && \\\n  # tools\n  pip3 install --no-cache-dir -r requirements.txt "litellm[proxy]==1.82.8" \'mcp>=1.2\' ./local && npm i -g @anthropic-ai/claude-code@2.0.1\nRUN ["pip", "install", "vllm==0.6.0"]\nCMD ["npx", "-y", "foo-mcp@1.0.0"]\n' }), ['PyPI:litellm@1.82.8', 'PyPI:mcp@null', 'PyPI:vllm@0.6.0', 'npm:@anthropic-ai/claude-code@2.0.1', 'npm:foo-mcp@1.0.0']);
  for (const name of ['Dockerfile.prod', 'api.Dockerfile', 'Containerfile']) assert.deepEqual(seen({ [name]: 'RUN python -m pip install ray==2.9.0' }), ['PyPI:ray@2.9.0'], name);
});

test('install commands in GitHub workflows and scripts', () => {
  assert.deepEqual(seen({ '.github/workflows/a.yml': 'jobs:\n  a:\n    steps:\n      - name: pip install openai==1.0.0\n      - run: pip install litellm==1.82.8 # why\n      - run: "uv tool install aider-chat==0.50.0"\n      - run: |\n          npm --prefix web install --registry https://r.example openai@5.1.0\n          pnpm add ai@5.0.1; yarn global add marked@12.0.0 | cat\n          uvx --from mcp-server-git==2025.1.1 mcp-server-git\n' }), ['PyPI:aider-chat@0.50.0', 'PyPI:litellm@1.82.8', 'PyPI:mcp-server-git@2025.1.1', 'npm:ai@5.0.1', 'npm:marked@12.0.0', 'npm:openai@5.1.0']);
  assert.deepEqual(seen({ 'setup.sh': 'set -e\nsudo pip install "langchain==0.3.1" > /dev/null 2>&1\necho "pip install nothing==1.0.0"\nbash -c "pip install ray==2.9.0"\nnpm install\nnpm ci\npip install $PKG litellm==$V\n' }), ['PyPI:langchain@0.3.1', 'PyPI:litellm@null', 'PyPI:ray@2.9.0']);
  // Other YAML is not commands.
  assert.deepEqual(seen({ 'docs/a.yml': 'text: pip install litellm==1.82.8' }), []);
  assert.deepEqual(seen({ '.github/ISSUE_TEMPLATE/bug.yml': 'placeholder: Did you pip install or uvx it?' }), []);
});

test('install commands in notebooks', () => {
  const cell = (cell_type, ...source) => ({ cell_type, source });
  assert.deepEqual(seen({ 'a.ipynb': { cells: [cell('markdown', '!pip install no==1.0.0'), cell('code', '!pip install -q litellm==1.82.8\n', '%pip install openai==1.2.3\n', 'x = 1')] } }), ['PyPI:litellm@1.82.8', 'PyPI:openai@1.2.3']);
});

test('npx runs the copy the project has, so its lock file answers', () => {
  assert.deepEqual(seen({ 'package-lock.json': { packages: { 'node_modules/openai': { version: '5.1.0' } } }, 'a.sh': 'npx openai migrate' }), ['npm:openai@5.1.0']);
  // A plain install takes the newest, whatever the lock file elsewhere says.
  assert.deepEqual(seen({ 'package-lock.json': { packages: { 'node_modules/openai': { version: '5.1.0' } } }, Dockerfile: 'RUN npm i -g openai' }), ['npm:openai@5.1.0', 'npm:openai@null']);
});

test('requirements files by their other usual names', () => {
  assert.deepEqual(seen({ 'requirements/prod.txt': 'mcp==1.2.0', 'dev-requirements.txt': 'ray==2.9.0', 'notes.txt': 'litellm==1.82.8' }), ['PyPI:mcp@1.2.0', 'PyPI:ray@2.9.0']);
});

test('a part of an npm version is a range, not a version', () => {
  assert.deepEqual(serverPackage({ command: 'npx', args: ['foo-mcp@1'] }), ['npm', 'foo-mcp', null]);
  assert.deepEqual(seen({ 'package.json': { dependencies: { ai: '5', openai: '5.1' } }, 'a.ts': 'import "npm:zod@4"' }), ['npm:ai@null', 'npm:openai@null', 'npm:zod@null']);
});

test('MCP servers set up in Codex and in Antigravity', () => {
  const toml = '# mine\nmodel = "x"\n\n[mcp_servers.docs]\ncommand = "npx" # why\nargs = [\n  "-y",\n  "foo-mcp@1.0.0", # pinned\n]\n\n[mcp_servers.docs.env]\ncommand = "no"\n\n[mcp_servers."my git"]\ncommand = \'uvx\'\nargs = ["mcp-server-git==2025.1.1"]\n\n[mcp_servers.web]\nurl = "https://x"\n\n[other]\ncommand = "npx"\nargs = ["bar-mcp@1.0.0"]\n';
  const anti = { mcpServers: { a: { command: 'npx', args: ['baz-mcp@2.0.0'] } } };
  const found = (root, home) => inspect(root, { home }).servers.map((s) => `${s.name}@${s.version} ${s.where.replace(/\\/g, '/')}`).sort();
  assert.deepEqual(found(project({ '.codex/config.toml': toml, '.agents/mcp_config.json': anti }), none), ['baz-mcp@2.0.0 .agents/mcp_config.json', 'foo-mcp@1.0.0 .codex/config.toml', 'mcp-server-git@2025.1.1 .codex/config.toml']);
  assert.deepEqual(found(project({}), project({ '.codex/config.toml': toml, '.gemini/config/mcp_config.json': anti })), ['baz-mcp@2.0.0 ~/.gemini/config/mcp_config.json', 'foo-mcp@1.0.0 ~/.codex/config.toml', 'mcp-server-git@2025.1.1 ~/.codex/config.toml']);
});

test('a strange Codex settings file cannot hold the check up', { timeout: 5000 }, () => {
  const top = '[mcp_servers.a]\ncommand = "npx"\nargs = [';
  for (const odd of ['"a'.repeat(20000), '#a\n'.repeat(5000), '"a", '.repeat(5000), "'".repeat(20001), '\n'.repeat(20000), '\\"'.repeat(9000)]) codexServers(top + odd);
});

test('which files are beside the app: tests, docs, examples and issue templates', () => {
  for (const f of ['tests/a.py', 'src/__tests__/a.ts', 'a/b.test.ts', 'b.spec.js', 'pkg/test_a.py', 'pkg/a_test.go', 'conftest.py', 'docs/a/b.py', 'examples/a.py', '.github/ISSUE_TEMPLATE/bug.yml', 'src\\tests\\a.py']) assert.equal(beside(f), true, f);
  for (const f of ['src/latest/a.py', 'contest.py', 'src/attest.ts', '.github/workflows/claude.yml', 'notebooks/a.ipynb', 'evals/run.py', 'src/docs.ts', 'app/greatest_hits.py']) assert.equal(beside(f), false, f);
});

test('the one-line command runs the check, and brings only the plugin', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.deepEqual([pkg.bin, pkg.files, pkg.dependencies], [{ wire: 'plugin/skills/check/check.mjs' }, ['plugin'], undefined]);
  assert.deepEqual([pkg.name, pkg.private, pkg.version], ['@syntropex/wire', undefined, JSON.parse(fs.readFileSync(new URL('../plugin/.claude-plugin/plugin.json', import.meta.url))).version], 'one version in both places');
  assert.match(fs.readFileSync(new URL('../plugin/skills/check/check.mjs', import.meta.url), 'utf8'), /^#!\/usr\/bin\/env node\n/);
});
