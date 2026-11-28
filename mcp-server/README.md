# Kaps MCP server

[Kaps](https://kaps.ai) edits talking-head videos on its own: captions, animated text for the lines that matter, emojis
and sound, in a theme. This server lets Claude, Cursor or any other MCP client do it for you: add a video, read what
Kaps made of it, change it, export it.

Full guide: **[kaps.ai → Info → MCP Setup](https://kaps.ai/#/info/mcp)**. The calls underneath:
**[kaps.ai → Info → API](https://kaps.ai/#/info/api)**.

## Use it with your key

You need a Kaps API key (it starts with `ksk_live_`; [make one in your account](https://kaps.ai/#/api)) and Node 20 or
later.

**Claude Desktop, Cursor** (in `claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "kaps": {
      "command": "npx",
      "args": ["-y", "@kaps_ai/mcp-server"],
      "env": { "KAPS_API_KEY": "ksk_live_..." }
    }
  }
}
```

**Claude Code:**

```sh
claude mcp add kaps --env KAPS_API_KEY=ksk_live_... -- npx -y @kaps_ai/mcp-server
```

Then ask for what you want: "Add this video to Kaps and make the title shorter", "Export my last video in 1080p".

| Setting | |
|---|---|
| `KAPS_API_KEY` | Your Kaps API key. Required. |
| `KAPS_API_URL` | The Kaps API's address. Only needed when it isn't Kaps' own (`https://api.kaps.ai/functions/v1/api-v2`). |

## The tools

| Tool | What it does | Changes anything? |
|---|---|---|
| `list_themes` | The themes a video can have. | No |
| `list_looks` | The looks a piece of on-screen text can be swapped to. | No |
| `get_credits` | The credits your account can spend, and your plan. | No |
| `list_videos` | Your videos, newest first. | No |
| `add_video` | Adds a video, from a link or from your computer through a page you open. Kaps then edits it. 1 credit a minute. | Yes |
| `get_video` | Where a video stands: preparing, editing, ready. | No |
| `read_video` | What was said and the whole edit, in one answer. | No |
| `edit_video` | Swap a look, turn on-screen text back into captions, rewrite a line, fix or hide a word, change the theme, the switches or a cut pause. | Yes |
| `undo_edit` | Takes the latest change back. | Yes |
| `export_video` | Exports the MP4: on your computer for free, or in the cloud for credits. | Yes |
| `get_export` | Where an export stands, and the link to the file once it is done. | No |

Nothing is ever deleted: every change can be undone, in the chat or in Kaps.

Some steps run on your own computer, for free: adding a video without a link, and exporting on your device. The
answer then has a link; open it and keep the page open until it says it is done.

## Hosted, with sign-in

The same tools are served over Streamable HTTP for clients that sign in instead of taking a key. `dist/http.js` is that
server as one function, `handle(request, env)`, for an edge function, a Cloudflare Worker or Node; `dist/node.js` runs
it on a port:

```sh
KAPS_AUTH_SERVERS=https://your-sign-in.example node dist/node.js   # http://127.0.0.1:5731/mcp
```

## Links

[MCP Setup](https://kaps.ai/#/info/mcp) · [API](https://kaps.ai/#/info/api) ·
[Privacy Policy](https://kaps.ai/#/info/privacy) · [Terms of Service](https://kaps.ai/#/info/terms) ·
[Issues](https://github.com/webtonicAI/Kaps-Community/issues) · [support@kaps.ai](mailto:support@kaps.ai)
