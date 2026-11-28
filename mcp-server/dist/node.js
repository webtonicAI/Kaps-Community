import { a as challenge, c as resourceMetadata, i as callSignedIn, l as toolListings, n as SIGN_IN, o as mcpRoute, r as bearerOf, s as needsSignIn, t as kapsServer } from "./chunks/server-C1q7cY0e.js";
import { createServer } from "node:http";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
//#region src/http.ts
const CORS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
	"Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id"
};
const MAX_BODY$1 = 1048576;
function json(body, status, headers = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			...CORS,
			"Content-Type": "application/json",
			...headers
		}
	});
}
function refuse(status, code, message, headers = {}, id = null) {
	return json({
		jsonrpc: "2.0",
		error: {
			code,
			message
		},
		id
	}, status, headers);
}
async function handle(req, env) {
	if (req.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers: CORS
	});
	const route = mcpRoute(new URL(req.url).pathname);
	if (route === "metadata") {
		if (req.method !== "GET" && req.method !== "HEAD") return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
		return json(resourceMetadata(env), 200, { "Cache-Control": "public, max-age=3600" });
	}
	if (route !== "mcp") return json({ error: "not_found" }, 404);
	if (req.method !== "POST") return refuse(405, -32e3, "Method not allowed.", { Allow: "POST" });
	if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY$1) return refuse(413, -32e3, "The request is too large.");
	const text = await req.text();
	if (text.length > MAX_BODY$1) return refuse(413, -32e3, "The request is too large.");
	let body;
	try {
		body = JSON.parse(text);
	} catch {
		return refuse(400, -32700, "Parse error: Invalid JSON");
	}
	const token = bearerOf(req.headers);
	if (!token && needsSignIn(body)) {
		const id = body !== null && typeof body === "object" && !Array.isArray(body) ? body.id : null;
		return refuse(401, -32001, SIGN_IN, { "WWW-Authenticate": challenge(env) }, typeof id === "string" || typeof id === "number" ? id : null);
	}
	const server = kapsServer(toolListings(env.scopes ?? []), (name, input) => callSignedIn(name, input, {
		apiUrl: env.apiUrl,
		token,
		env,
		...env.fetch ? { fetch: env.fetch } : {}
	}));
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: void 0,
		enableJsonResponse: true
	});
	try {
		await server.connect(transport);
		const headers = new Headers(req.headers);
		headers.set("accept", "application/json, text/event-stream");
		const res = await transport.handleRequest(new Request(req.url, {
			method: "POST",
			headers
		}), { parsedBody: body });
		const out = new Headers(res.headers);
		for (const [name, value] of Object.entries(CORS)) out.set(name, value);
		return new Response(res.body, {
			status: res.status,
			headers: out
		});
	} finally {
		await server.close().catch(() => {});
	}
}
//#endregion
//#region src/node.ts
const list = (value) => (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const port = Number(process.env.PORT) || 5731;
const host = process.env.HOST?.trim() || "127.0.0.1";
const env = {
	apiUrl: process.env.KAPS_API_URL?.trim() || "https://api.kaps.ai/functions/v1/api-v2",
	resource: process.env.KAPS_MCP_RESOURCE?.trim() || `http://localhost:${port}/mcp`,
	authorizationServers: list(process.env.KAPS_AUTH_SERVERS),
	scopes: list(process.env.KAPS_MCP_SCOPES)
};
const MAX_BODY = 2097152;
createServer(async (req, res) => {
	try {
		const chunks = [];
		let size = 0;
		for await (const chunk of req) {
			size += chunk.length;
			if (size > MAX_BODY) {
				res.writeHead(413).end();
				return;
			}
			chunks.push(chunk);
		}
		const headers = new Headers();
		for (const [name, value] of Object.entries(req.headers)) if (value !== void 0) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
		const method = req.method ?? "GET";
		const response = await handle(new Request(new URL(req.url ?? "/", `http://${req.headers.host ?? `localhost:${port}`}`), {
			method,
			headers,
			...method === "GET" || method === "HEAD" ? {} : { body: Buffer.concat(chunks) }
		}), env);
		res.writeHead(response.status, Object.fromEntries(response.headers));
		res.end(Buffer.from(await response.arrayBuffer()));
	} catch (error) {
		console.error("[kaps-mcp]", error);
		if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" });
		res.end(JSON.stringify({
			jsonrpc: "2.0",
			error: {
				code: -32603,
				message: "Internal error"
			},
			id: null
		}));
	}
}).listen(port, host, () => {
	console.error(`Kaps MCP server on http://${host === "0.0.0.0" ? "localhost" : host}:${port}/mcp (the Kaps API: ${env.apiUrl})`);
});
//#endregion
export {};
