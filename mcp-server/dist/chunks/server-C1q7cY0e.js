import "node:module";
import { z } from "zod";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
//#region ../../packages/api/src/client.ts
const KAPS_API_URL = "https://api.kaps.ai/functions/v1/api-v2";
const DEFAULT_TIMEOUT_MS = 6e4;
var KapsClient = class {
	baseUrl;
	auth;
	fetcher;
	timeoutMs;
	constructor(options) {
		this.baseUrl = options.baseUrl.replace(/\/+$/, "");
		this.auth = options.auth;
		const given = options.fetch;
		this.fetcher = given ? (input, init) => given(input, init) : (input, init) => fetch(input, init);
		this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	}
	themes() {
		return this.call("GET", "/themes");
	}
	looks(type) {
		return this.call("GET", type ? `/looks?type=${encodeURIComponent(type)}` : "/looks");
	}
	credits() {
		return this.call("GET", "/credits");
	}
	listVideos(limit) {
		return this.call("GET", limit === void 0 ? "/videos" : `/videos?limit=${encodeURIComponent(String(limit))}`);
	}
	addVideo(video) {
		return this.call("POST", "/videos", video);
	}
	getVideo(id) {
		return this.call("GET", `/videos/${encodeURIComponent(id)}`);
	}
	startVideo(id) {
		return this.call("POST", `/videos/${encodeURIComponent(id)}/start`);
	}
	transcript(id) {
		return this.call("GET", `/videos/${encodeURIComponent(id)}/transcript`);
	}
	edit(id) {
		return this.call("GET", `/videos/${encodeURIComponent(id)}/edit`);
	}
	makeEdits(id, edits) {
		return this.call("POST", `/videos/${encodeURIComponent(id)}/edits`, { edits });
	}
	undo(id) {
		return this.call("POST", `/videos/${encodeURIComponent(id)}/undo`);
	}
	exportVideo(id, settings = {}) {
		return this.call("POST", `/videos/${encodeURIComponent(id)}/exports`, settings);
	}
	getExport(id) {
		return this.call("GET", `/exports/${encodeURIComponent(id)}`);
	}
	async call(method, path, body) {
		const headers = { Accept: "application/json" };
		if (this.auth) headers.Authorization = `Bearer ${"apiKey" in this.auth ? this.auth.apiKey : this.auth.bearer}`;
		if (method === "POST") headers["Content-Type"] = "application/json";
		let res;
		let text;
		try {
			res = await this.fetcher(`${this.baseUrl}${path}`, {
				method,
				headers,
				...method === "POST" ? { body: JSON.stringify(body ?? {}) } : {},
				signal: AbortSignal.timeout(this.timeoutMs)
			});
			text = await res.text();
		} catch (error) {
			return {
				ok: false,
				status: 0,
				error: {
					code: "network",
					message: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "Kaps took too long to answer. Try again." : "Could not reach Kaps. Check the connection and try again."
				}
			};
		}
		let parsed;
		try {
			parsed = text ? JSON.parse(text) : null;
		} catch {
			parsed = void 0;
		}
		const object = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
		if (res.ok && object) return {
			ok: true,
			status: res.status,
			data: object
		};
		const error = object?.error;
		if (!res.ok && error !== null && typeof error === "object" && typeof error.code === "string" && typeof error.message === "string") return {
			ok: false,
			status: res.status,
			error
		};
		if (res.status === 401 || res.status === 403) return {
			ok: false,
			status: res.status,
			error: {
				code: "unauthorized",
				message: "Kaps did not accept this key or sign-in."
			}
		};
		return {
			ok: false,
			status: res.status,
			error: {
				code: "bad_response",
				message: `Kaps gave an answer that could not be read (HTTP ${res.status}). Check the API address and try again.`
			}
		};
	}
};
//#endregion
//#region ../../packages/api/src/edits.ts
const id = z.string().min(1).max(120);
const EditSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("swap_moment"),
		moment: id,
		look: id.nullable()
	}),
	z.object({
		type: z.literal("remove_moment"),
		moment: id
	}),
	z.object({
		type: z.literal("restore_moment"),
		moment: id
	}),
	z.object({
		type: z.literal("edit_moment_text"),
		moment: id,
		text: z.string().trim().min(1).max(200)
	}),
	z.object({
		type: z.literal("fix_word"),
		word: id,
		text: z.string().trim().min(1).max(60)
	}),
	z.object({
		type: z.literal("hide_word"),
		word: id,
		hidden: z.boolean().default(true)
	}),
	z.object({
		type: z.literal("set_theme"),
		theme: id
	}),
	z.object({
		type: z.literal("set_switches"),
		captions: z.boolean().optional(),
		moments: z.boolean().optional(),
		emojis: z.boolean().optional(),
		sound_effects: z.boolean().optional(),
		text_size: z.number().min(0).max(1).optional()
	}),
	z.object({
		type: z.literal("set_silence"),
		silence: id,
		removed: z.boolean()
	})
]);
//#endregion
//#region ../../packages/api/src/requests.ts
const WhereSchema = z.enum(["device", "cloud"]);
const httpsUrl = z.string().max(2e3).refine((u) => {
	try {
		return new URL(u).protocol === "https:";
	} catch {
		return false;
	}
}, "must be an https:// address");
z.object({
	name: z.string().trim().min(1).max(200).optional(),
	video_url: httpsUrl.optional(),
	upload: z.object({
		size: z.number().int().positive(),
		content_type: z.string().min(3).max(100)
	}).optional(),
	theme: z.string().min(1).max(120).optional(),
	remove_silences: z.boolean().default(true),
	prepare: WhereSchema.default("cloud")
});
z.object({ edits: z.array(EditSchema).min(1).max(100) });
const ResolutionSchema = z.enum([
	"720p",
	"1080p",
	"4k"
]);
z.object({
	render: WhereSchema.default("device"),
	resolution: ResolutionSchema.default("1080p"),
	fps: z.union([
		z.literal(24),
		z.literal(25),
		z.literal(30),
		z.literal(50),
		z.literal(60)
	]).optional()
});
function problem(error) {
	const issue = error.issues[0];
	if (!issue) return "The request could not be read.";
	return `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`;
}
const UUID = "([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";
new RegExp(`^/videos/${UUID}$`), new RegExp(`^/videos/${UUID}/start$`), new RegExp(`^/videos/${UUID}/transcript$`), new RegExp(`^/videos/${UUID}/edit$`), new RegExp(`^/videos/${UUID}/edits$`), new RegExp(`^/videos/${UUID}/undo$`), new RegExp(`^/videos/${UUID}/exports$`), new RegExp(`^/exports/${UUID}$`);
//#endregion
//#region ../../packages/api/src/tools.ts
function tool(def) {
	return {
		signIn: true,
		...def
	};
}
const READ = {
	readOnlyHint: true,
	destructiveHint: false,
	openWorldHint: false
};
const LOOK_TYPES = [
	"keyword",
	"statement",
	"list",
	"stat",
	"label"
];
const video = z.guid().describe("The id of the video, from add_video or list_videos.");
const none = z.object({});
const percent = (progress) => typeof progress === "number" ? ` (${Math.round(progress * 100)}%)` : "";
function videoNext(v) {
	switch (v.status) {
		case "waiting_for_video": return v.open_url ? `Give the person this link to add their video: ${v.open_url} . It is prepared on their computer, so the page must stay open until it says it is done. Then call get_video about every 10 seconds until the status is ready.` : "Kaps is waiting for the video file.";
		case "preparing": return v.open_url ? `The video is being prepared on the person's computer at ${v.open_url}${percent(v.progress)}; that page must stay open. Call get_video again in about 10 seconds.` : `Kaps is preparing the video${percent(v.progress)}. Call get_video again in about 10 seconds.`;
		case "editing": return `Kaps is editing the video${v.step ? `: ${v.step}` : ""}${percent(v.progress)}. Call get_video again in about 10 seconds.`;
		case "ready": return `The video is ready. Call read_video to see what was said and the edit Kaps made.${v.editor_url ? ` The person can open it in Kaps at ${v.editor_url} .` : ""}`;
		case "needs_credits": return "The account does not have enough credits to edit this video. Tell the person to add credits in Kaps.";
		case "failed": return `This video failed${v.error ? `: ${v.error}` : "."}`;
		default: return "";
	}
}
function exportNext(e) {
	if (e.status === "complete") return e.output_url ? `The export is done. The file, for a week: ${e.output_url}` : "The export is done.";
	if (e.status === "failed") return `This export failed${e.error ? `: ${e.error}` : "."} A failed export costs nothing.`;
	if (e.open_url) return `Give the person this link: ${e.open_url} . The export runs on their computer for free, so the page must stay open until it says it is done. Then call get_export about every 10 seconds until the status is complete.`;
	return `Kaps is exporting the video${percent(e.progress)}. Call get_export again in about 10 seconds.`;
}
const WHERE_TO_EXPORT = "Prefer the person's device (the default): it is free and exports in their own browser. Use the cloud only when nobody is there to open a link (an automation that runs unattended on a server), or when the person's computer has no graphics card or their browser can't export; never choose it just to save the person a click.";
const KAPS_TOOLS = [
	tool({
		name: "list_themes",
		title: "List Themes",
		description: "Lists Kaps' themes (the overall style of a video's captions and on-screen text), the default first. Use it before add_video or a set_theme edit when the person wants to pick a style, or to turn a theme's name into its id. Needs no sign-in.",
		input: none,
		annotations: READ,
		signIn: false,
		run: (client) => client.themes()
	}),
	tool({
		name: "list_looks",
		title: "List Looks",
		description: "Lists the looks Kaps offers for a moment (a piece of animated on-screen text: a key word, a line, a list, a number or a name card), each with its id, the type it draws and a short description. Use it before a swap_moment edit: a moment can only take a look of its own type, so pass the type you read from read_video.",
		input: z.strictObject({ type: z.enum(LOOK_TYPES).optional().describe("Only the looks that draw this type. Left out: every look.") }),
		annotations: READ,
		run: (client, input) => client.looks(input.type)
	}),
	tool({
		name: "get_credits",
		title: "Get Credits",
		description: "Says how many credits the person's Kaps account can spend, and its plan. Use it before add_video (editing a video costs 1 credit for each started minute) or a cloud export, or when a call was refused for lack of credits.",
		input: none,
		annotations: READ,
		run: (client) => client.credits()
	}),
	tool({
		name: "list_videos",
		title: "List Videos",
		description: "Lists the videos in the person's Kaps account, newest first, each with its id, name, status and a link to open it in Kaps. Use it to find a video the person mentions by name, or to carry on with one added earlier.",
		input: z.strictObject({ limit: z.number().int().min(1).max(100).optional().describe("How many to list (default 25).") }),
		annotations: READ,
		run: (client, input) => client.listVideos(input.limit)
	}),
	tool({
		name: "add_video",
		title: "Add Video",
		description: "Adds a talking-head video to Kaps, which then transcribes it and edits it (captions, animated text for the lines that matter, emojis, sound) on its own. Costs 1 credit for each started minute of video. Two ways: with video_url (a direct https link to the video file), Kaps fetches the file itself; with no video_url, the answer has an open_url: give that link to the person so they can add the file from their own computer (the way to use when they have the file and no link; never ask them to paste a video into the chat). Either way, then call get_video about every 10 seconds until its status is ready, and read_video after that.",
		input: z.strictObject({
			video_url: z.string().max(2e3).regex(/^https:\/\/\S+$/, "must be an https:// address").optional().describe("A direct https link to the video file. Leave it out to let the person add the file themselves through open_url."),
			name: z.string().trim().min(1).max(200).optional().describe("A name for the video, shown in Kaps."),
			theme: z.string().min(1).max(120).optional().describe("A theme id from list_themes. Left out: Kaps' default theme."),
			remove_silences: z.boolean().optional().describe("Cut the pauses out (on unless set to false). Each pause can be put back later with edit_video.")
		}),
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			openWorldHint: true,
			idempotentHint: false
		},
		run: (client, input) => client.addVideo({
			...input,
			prepare: input.video_url ? "cloud" : "device"
		}),
		say: videoNext
	}),
	tool({
		name: "get_video",
		title: "Get Video Status",
		description: "Says where a video stands: waiting_for_video, preparing, editing, ready, failed or needs_credits, with the step and progress, a link to open it in Kaps (editor_url) and, while the person still has to add or prepare it on their computer, the open_url to give them. Use it to wait after add_video: call it about every 10 seconds until the status is ready. For the words and the edit, use read_video.",
		input: z.strictObject({ video }),
		annotations: READ,
		run: (client, input) => client.getVideo(input.video),
		say: videoNext
	}),
	tool({
		name: "read_video",
		title: "Read Video",
		description: "Reads a whole video in one call: its status, what was said (the transcript as text) and the edit as it stands: the theme, the switches (captions, on-screen text, emojis, sound effects, text size), every moment (a piece of animated on-screen text, with its id, type, text, look and whether it is shown) and every pause that was cut. Use it before edit_video, and to answer questions about the video. Set words to true when you need each word's id and time, which fix_word and hide_word edits take. If the video is not ready yet, it says so and what to do.",
		input: z.strictObject({
			video,
			words: z.boolean().optional().describe("Also list every word with its id, start and end in seconds. Off by default: it is long. Needed for fix_word and hide_word.")
		}),
		annotations: READ,
		run: async (client, input) => {
			const status = await client.getVideo(input.video);
			if (!status.ok) return status;
			if (status.data.status !== "ready") return {
				ok: true,
				status: 200,
				data: {
					ready: false,
					video: status.data
				}
			};
			const [transcript, edit] = await Promise.all([client.transcript(input.video), client.edit(input.video)]);
			if (!transcript.ok) return transcript;
			if (!edit.ok) return edit;
			const { video: _t, words, ...said } = transcript.data;
			const { video: _e, ...theEdit } = edit.data;
			return {
				ok: true,
				status: 200,
				data: {
					ready: true,
					video: status.data,
					transcript: input.words ? {
						...said,
						words
					} : said,
					edit: theEdit
				}
			};
		},
		say: (data) => data.ready ? void 0 : videoNext(data.video)
	}),
	tool({
		name: "edit_video",
		title: "Edit Video",
		description: "Changes a video's edit. Send one or more edits: they are made together as one change, all or nothing, and the answer is the edit as it now stands. Call read_video first: the ids of a moment (a piece of animated on-screen text) and of a pause come from its edit, word ids from its transcript with words set to true. The edits: swap_moment {moment, look} gives a moment another look of the same type (ids from list_looks; look null lets Kaps pick again); remove_moment {moment} turns it back into plain captions showing the same words and restore_moment {moment} brings it back; edit_moment_text {moment, text} rewrites the line of a moment whose editable_text is true (the video's title is one); fix_word {word, text} corrects a word that was heard wrongly, everywhere it shows; hide_word {word, hidden} takes a word off the screen or puts it back; set_theme {theme} (ids from list_themes); set_switches turns captions, the animated on-screen text, emojis or sound effects on or off and sets text_size from 0 to 1 (0.5 is the theme's own size), changing only the fields you send; set_silence {silence, removed} puts a cut pause back (removed false) or cuts it again. Nothing is lost: undo_edit takes the latest change back. If it is refused because the video changed meanwhile, read the video again and retry.",
		input: z.strictObject({
			video,
			edits: z.array(EditSchema).min(1).max(100).describe("The edits to make, in order, as one change.")
		}),
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			openWorldHint: false,
			idempotentHint: true
		},
		run: (client, input) => client.makeEdits(input.video, input.edits),
		say: (data) => data.change ? `Saved: ${data.label}. This is the edit as it now stands.` : "Nothing changed: the video already was this way."
	}),
	tool({
		name: "undo_edit",
		title: "Undo Edit",
		description: "Takes back the latest change made to a video with edit_video and answers with the edit as it now stands. Call it again to go one change further back. Use it when the person does not like a change. It does not undo changes they made themselves in Kaps.",
		input: z.strictObject({ video }),
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			openWorldHint: false,
			idempotentHint: false
		},
		run: (client, input) => client.undo(input.video),
		say: (data) => `Undone: ${data.label}. This is the edit as it now stands.`
	}),
	tool({
		name: "export_video",
		title: "Export Video",
		description: `Starts exporting a ready video as an MP4 file. ${WHERE_TO_EXPORT} On the person's device the answer has an open_url: give the person that link; the export runs in their browser, on their computer's own graphics card, while the page is open. In the cloud (render cloud) nobody has to open anything, and it costs credits for each started minute: 1 below 1080p, 2 at 1080p, 8 at 4K, doubled above 30 frames a second; ask before spending credits. Either way, then call get_export about every 10 seconds until its status is complete: its output_url is the file.`,
		input: z.strictObject({
			video,
			render: WhereSchema.optional().describe("device (the default and the one to prefer: free, the person opens a link and it exports in their browser) or cloud (Kaps' servers, costs credits: only when nobody is there to open a link, or their computer has no graphics card)."),
			resolution: ResolutionSchema.optional().describe("The size of the file (default 1080p)."),
			fps: z.union([
				z.literal(24),
				z.literal(25),
				z.literal(30),
				z.literal(50),
				z.literal(60)
			]).optional().describe("Frames a second. Left out: the video's own.")
		}),
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			openWorldHint: false,
			idempotentHint: false
		},
		run: (client, { video: id, ...settings }) => client.exportVideo(id, settings),
		say: exportNext
	}),
	tool({
		name: "get_export",
		title: "Get Export Status",
		description: "Says where an export stands: waiting, running, complete or failed, with its progress, the output_url of the finished file (the link works for a week) and, while a device export waits for the person, the open_url to give them. Use it to wait after export_video: call it about every 10 seconds until the status is complete.",
		input: z.strictObject({ export: z.guid().describe("The id of the export, from export_video.") }),
		annotations: READ,
		run: (client, input) => client.getExport(input.export),
		say: exportNext
	})
];
const KAPS_SERVER = {
	name: "kaps",
	title: "Kaps",
	version: "1.0.0"
};
const KAPS_INSTRUCTIONS = "Kaps edits talking-head videos on its own: captions, animated on-screen text for the lines that matter, emojis and sound, in a theme. The usual order: add_video, then get_video until the status is ready, then read_video to see what was said and the edit, edit_video for any changes the person wants (undo_edit takes the latest one back), then export_video and get_export until the file is there. When an answer has an open_url, give that link to the person: that step runs on their own computer. Exporting: " + WHERE_TO_EXPORT;
function toolNamed(name) {
	return KAPS_TOOLS.find((t) => t.name === name);
}
const schemas = /* @__PURE__ */ new WeakMap();
function toolInputSchema(t) {
	let schema = schemas.get(t);
	if (!schema) {
		schema = z.toJSONSchema(t.input, { io: "input" });
		schemas.set(t, schema);
	}
	return schema;
}
async function runTool(client, t, input) {
	const parsed = t.input.safeParse(input ?? {});
	if (!parsed.success) return {
		ok: false,
		status: 400,
		error: {
			code: "invalid_input",
			message: problem(parsed.error)
		}
	};
	return t.run(client, parsed.data);
}
function toolResult(result, t) {
	if (!result.ok) return {
		content: [{
			type: "text",
			text: result.error.message
		}],
		structuredContent: { error: result.error },
		isError: true
	};
	const lead = t?.say?.(result.data);
	const json = JSON.stringify(result.data);
	return {
		content: [{
			type: "text",
			text: lead ? `${lead}\n\n${json}` : json
		}],
		structuredContent: result.data
	};
}
async function callTool(client, name, input) {
	const t = toolNamed(name);
	return t ? toolResult(await runTool(client, t, input), t) : null;
}
//#endregion
//#region ../../packages/api/src/mcpHttp.ts
function toolListings(scopes, tools = KAPS_TOOLS) {
	return tools.map((t) => {
		const listing = {
			name: t.name,
			title: t.title,
			description: t.description,
			inputSchema: toolInputSchema(t),
			annotations: t.annotations
		};
		if (!scopes) return listing;
		const securitySchemes = [t.signIn ? {
			type: "oauth2",
			scopes: [...scopes]
		} : { type: "noauth" }];
		return {
			...listing,
			securitySchemes,
			_meta: { securitySchemes }
		};
	});
}
const WELL_KNOWN = "/.well-known/oauth-protected-resource";
function metadataUrl(resource) {
	const url = new URL(resource);
	url.search = "";
	url.hash = "";
	url.pathname = `${url.pathname.replace(/\/+$/, "").replace(/\/mcp$/, "")}${WELL_KNOWN}`;
	return url.toString();
}
function resourceMetadata(env) {
	return {
		resource: env.resource,
		authorization_servers: env.authorizationServers,
		scopes_supported: env.scopes ?? [],
		bearer_methods_supported: ["header"],
		resource_name: "Kaps"
	};
}
const quoted = (value) => `"${value.replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ")}"`;
function challenge(env, problem) {
	const parts = [`resource_metadata=${quoted(metadataUrl(env.resource))}`];
	if (env.scopes?.length) parts.push(`scope=${quoted(env.scopes.join(" "))}`);
	if (problem) parts.push(`error=${quoted(problem.error)}`, `error_description=${quoted(problem.description)}`);
	return `Bearer ${parts.join(", ")}`;
}
function bearerOf(headers) {
	return /^Bearer\s+(.+)$/i.exec(headers.get("authorization")?.trim() ?? "")?.[1]?.trim() || null;
}
function mcpRoute(pathname) {
	const path = pathname.replace(/\/+$/, "");
	if (path.endsWith("/.well-known/oauth-protected-resource") || path.includes(`/.well-known/oauth-protected-resource/`)) return "metadata";
	return path.endsWith("/mcp") ? "mcp" : null;
}
function needsSignIn(body, tools = KAPS_TOOLS) {
	return (Array.isArray(body) ? body : [body]).some((m) => {
		if (m === null || typeof m !== "object") return false;
		const { method, params } = m;
		if (method !== "tools/call") return false;
		const name = params !== null && typeof params === "object" ? params.name : void 0;
		return tools.some((t) => t.name === name && t.signIn);
	});
}
const SIGN_IN = "Sign in to Kaps to continue.";
const SIGN_IN_AGAIN = "Your Kaps sign-in has ended or was not accepted. Sign in again to continue.";
async function callSignedIn(name, input, options) {
	const t = toolNamed(name);
	if (!t) return null;
	const { env, token } = options;
	if (t.signIn && !token) return {
		content: [{
			type: "text",
			text: SIGN_IN
		}],
		structuredContent: { error: {
			code: "sign_in",
			message: SIGN_IN
		} },
		isError: true,
		_meta: { "mcp/www_authenticate": [challenge(env, {
			error: "invalid_request",
			description: SIGN_IN
		})] }
	};
	const result = await runTool(new KapsClient({
		baseUrl: options.apiUrl,
		...token ? { auth: { bearer: token } } : {},
		...options.fetch ? { fetch: options.fetch } : {}
	}), t, input);
	const content = toolResult(result, t);
	if (!result.ok && result.status === 401) return {
		...content,
		content: [{
			type: "text",
			text: SIGN_IN_AGAIN
		}],
		_meta: { "mcp/www_authenticate": [challenge(env, {
			error: "invalid_token",
			description: SIGN_IN_AGAIN
		})] }
	};
	return content;
}
//#endregion
//#region src/server.ts
function kapsServer(listings, call) {
	const server = new Server({ ...KAPS_SERVER }, {
		capabilities: { tools: {} },
		instructions: KAPS_INSTRUCTIONS
	});
	server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listings }));
	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		const result = await call(request.params.name, request.params.arguments);
		if (!result) throw new McpError(ErrorCode.InvalidParams, `There is no tool named ${request.params.name}.`);
		return { ...result };
	});
	return server;
}
//#endregion
export { challenge as a, resourceMetadata as c, KAPS_API_URL as d, KapsClient as f, callSignedIn as i, toolListings as l, SIGN_IN as n, mcpRoute as o, bearerOf as r, needsSignIn as s, kapsServer as t, callTool as u };
