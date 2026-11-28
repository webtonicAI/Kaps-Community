# Kaps MCP server

[Kaps](https://kaps.ai) edits talking-head videos on its own: captions, animated text for the lines that matter, emojis
and sound, in a theme. The Kaps API does everything the app does, and this MCP server lets Claude, Cursor or any other
MCP client use it for you: add a video, read what Kaps made of it, change the edit, export it.

This repository is the home of the npm package **[`@kaps_ai/mcp-server`](https://www.npmjs.com/package/@kaps_ai/mcp-server)**.
The package is in [`mcp-server/`](./mcp-server/).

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

- **[MCP Setup](https://kaps.ai/#/info/mcp)**: connecting Claude Desktop, Claude Code or Cursor, and the tools.
- **[API](https://kaps.ai/#/info/api)**: every call of the Kaps API, for your own code.
- **[Make an API key](https://kaps.ai/#/api)** in your Kaps account.
- [Privacy Policy](https://kaps.ai/#/info/privacy) · [Terms of Service](https://kaps.ai/#/info/terms)

Questions and bugs: [Issues](https://github.com/webtonicAI/Kaps-Community/issues), or
[support@kaps.ai](mailto:support@kaps.ai).
