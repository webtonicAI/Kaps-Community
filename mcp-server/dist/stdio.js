#!/usr/bin/env node
import { f as KapsClient, l as toolListings, t as kapsServer, u as callTool } from "./chunks/server-C1q7cY0e.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
//#region ../../packages/api/src/keys.ts
const KEY_PREFIX = "ksk_live_";
//#endregion
//#region src/stdio.ts
const key = process.env.KAPS_API_KEY?.trim();
if (!key || !key.startsWith("ksk_live_")) {
	console.error(key ? `KAPS_API_KEY doesn't look like a Kaps API key: it should start with ${KEY_PREFIX}` : `KAPS_API_KEY is not set. Set it to your Kaps API key (it starts with ${KEY_PREFIX}).`);
	process.exit(1);
}
const client = new KapsClient({
	baseUrl: process.env.KAPS_API_URL?.trim() || "https://api.kaps.ai/functions/v1/api-v2",
	auth: { apiKey: key }
});
await kapsServer(toolListings(), (name, input) => callTool(client, name, input)).connect(new StdioServerTransport());
//#endregion
export {};
