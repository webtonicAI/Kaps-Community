# Contributing

This repository publishes **`@kaps_ai/mcp-server`**. It is not accepting outside pull requests, but issues are welcome:
[open one](https://github.com/webtonicAI/Kaps-Community/issues).

How to use Kaps from an AI assistant: [MCP Setup](https://kaps.ai/#/info/mcp). The calls underneath:
[API](https://kaps.ai/#/info/api).

## How the package is made (maintainers)

The server is built inside Kaps' own repository, where its tools and its API client live beside the API they call
(`services/mcp` there). The build writes `dist/`: one file for each way of running it, with the MCP SDK and zod left as
the package's dependencies. That `dist/` is what this repository holds and what npm ships, exactly as built.

To release a version:

1. In the Kaps repository: `cd services/mcp && npm test` (the tests, the build, then the built package run for real).
2. Copy its `dist/` into `mcp-server/` here, and set the same `version` in `mcp-server/package.json`. The package's
   README is this repository's `mcp-server/README.md`.
3. Open a pull request. CI runs the built package against a stand-in for the Kaps API (`npm test`).
4. Once merged, from `mcp-server/`, as the `kaps_ai` npm account (`npm whoami`):

```bash
cd mcp-server
npm ci
npm test
npm publish --access public
```

Add `--otp=<code>` if 2FA asks for it.
