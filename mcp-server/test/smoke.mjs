// The package, run as it ships: the `kaps-mcp` command over stdio, the hosted server on
// a port, and the one-file handler. Each is asked to initialize and list its tools, and to make one call against a
// stand-in for the Kaps API on this computer. Everything it starts, it stops.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const API_PORT = 5741;
const MCP_PORT = 5742;
const KEY = 'ksk_live_test0123456789abcdefghijklmnopqrstuv';
const NAMES = ['list_themes', 'list_looks', 'get_credits', 'list_videos', 'add_video', 'get_video', 'read_video', 'edit_video', 'undo_edit', 'export_video', 'get_export'];
const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } };

// A stand-in for the Kaps API: remembers who asked, answers the credits.
const asked = [];
const api = createServer((req, res) => {
  asked.push({ url: req.url, auth: req.headers.authorization ?? null });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ credits_available: 3, plan: null, subscription_active: false }));
});
await new Promise((resolve) => api.listen(API_PORT, '127.0.0.1', resolve));
const apiUrl = `http://127.0.0.1:${API_PORT}/functions/v1/api-v2`;

const children = [];
function run(file, env) {
  const child = spawn(process.execPath, [`${dist}${file}`], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(child);
  return child;
}

try {
  // ── stdio ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    const child = run('stdio.js', { KAPS_API_KEY: KEY, KAPS_API_URL: apiUrl });
    let buffer = '';
    const waiting = new Map();
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      let at;
      while ((at = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, at).trim();
        buffer = buffer.slice(at + 1);
        if (!line) continue;
        const message = JSON.parse(line); // anything on stdout that isn't the protocol fails here
        waiting.get(message.id)?.(message);
      }
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk));
    const ask = (message) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`stdio: no answer to ${message.method}. stderr: ${stderr}`)), 10_000);
        waiting.set(message.id, (answer) => (clearTimeout(timer), resolve(answer)));
        child.stdin.write(`${JSON.stringify(message)}\n`);
      });

    const hello = await ask(initialize);
    assert.equal(hello.result.serverInfo.name, 'kaps');
    assert.deepEqual(Object.keys(hello.result.capabilities), ['tools']);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    const listed = await ask({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.deepEqual(listed.result.tools.map((t) => t.name), NAMES);
    for (const t of listed.result.tools) {
      assert.equal(t.inputSchema.type, 'object', t.name);
      assert.equal(t.securitySchemes, undefined, t.name);
    }
    const called = await ask({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_credits', arguments: {} } });
    assert.deepEqual(called.result.structuredContent, { credits_available: 3, plan: null, subscription_active: false });
    assert.deepEqual(asked.pop(), { url: '/functions/v1/api-v2/credits', auth: `Bearer ${KEY}` });
    child.kill();
    console.log(`stdio: initialize, tools/list (${listed.result.tools.length} tools) and a call with the key: ok`);

    // with no key it says so on stderr and stops
    const keyless = run('stdio.js', { KAPS_API_KEY: '' });
    let said = '';
    keyless.stderr.on('data', (chunk) => (said += chunk));
    const code = await new Promise((resolve) => keyless.on('exit', resolve));
    assert.equal(code, 1);
    assert.match(said, /KAPS_API_KEY is not set/);
    console.log('stdio: refuses to start without a key: ok');
  }

  // ── the hosted server on a port ────────────────────────────────────────────────────────────────────────────────────
  {
    const child = run('node.js', { PORT: String(MCP_PORT), KAPS_API_URL: apiUrl, KAPS_MCP_RESOURCE: `http://localhost:${MCP_PORT}/mcp`, KAPS_AUTH_SERVERS: 'https://auth.kaps.test/auth/v1' });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('node.js did not start')), 10_000);
      child.stderr.on('data', (chunk) => String(chunk).includes('Kaps MCP server on') && (clearTimeout(timer), resolve()));
    });
    const mcp = `http://127.0.0.1:${MCP_PORT}/mcp`;
    const post = (body, headers = {}) => fetch(mcp, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });

    const hello = await (await post(initialize)).json();
    assert.equal(hello.result.serverInfo.name, 'kaps');
    const listed = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
    assert.deepEqual(listed.result.tools.map((t) => t.name), NAMES);
    assert.deepEqual(listed.result.tools[0].securitySchemes, [{ type: 'noauth' }]);
    assert.deepEqual(listed.result.tools[2]._meta.securitySchemes, [{ type: 'oauth2', scopes: [] }]);

    const call = { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_credits', arguments: {} } };
    const refused = await post(call);
    assert.equal(refused.status, 401);
    assert.equal(refused.headers.get('www-authenticate'), `Bearer resource_metadata="http://localhost:${MCP_PORT}/.well-known/oauth-protected-resource"`);
    const metadata = await (await fetch(`http://127.0.0.1:${MCP_PORT}/.well-known/oauth-protected-resource`)).json();
    assert.deepEqual(metadata.authorization_servers, ['https://auth.kaps.test/auth/v1']);
    assert.equal(metadata.resource, `http://localhost:${MCP_PORT}/mcp`);

    const called = await (await post(call, { Authorization: 'Bearer a.session.token' })).json();
    assert.deepEqual(called.result.structuredContent, { credits_available: 3, plan: null, subscription_active: false });
    assert.deepEqual(asked.pop(), { url: '/functions/v1/api-v2/credits', auth: 'Bearer a.session.token' });
    assert.equal((await fetch(mcp, { headers: { Accept: 'text/event-stream' } })).status, 405);
    child.kill();
    console.log('node: initialize, tools/list, 401 with the challenge, the sign-in document, a call with the token, GET 405: ok');
  }

  // ── the one-file handler (what an edge function or a worker imports) ───────────────────────────────────────────────
  {
    const { handle } = await import(new URL('../dist/http.js', import.meta.url).href);
    const env = { apiUrl, resource: 'https://mcp.kaps.test/mcp', authorizationServers: ['https://auth.kaps.test/auth/v1'] };
    const post = (body) => handle(new Request('https://mcp.kaps.test/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify(body) }), env);
    const hello = await (await post(initialize)).json();
    assert.equal(hello.result.serverInfo.name, 'kaps');
    const listed = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
    assert.deepEqual(listed.result.tools.map((t) => t.name), NAMES);
    console.log('http.js: initialize and tools/list from the one file: ok');
  }
} finally {
  for (const child of children) child.kill();
  await new Promise((resolve) => api.close(resolve));
}
