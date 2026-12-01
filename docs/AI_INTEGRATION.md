# AI integration

The **AI demo** panel asks Claude to write pseudocode in this tool's syntax from a plain-English description, validates it with the parser, repairs it once if it fails, then draws it.

## Default: visitor brings a key

`src/ai.js` calls `https://api.anthropic.com/v1/messages` from the visitor's browser with headers `x-api-key`, `anthropic-version` and `anthropic-dangerous-direct-browser-access: true` (needed for browser calls). The key lives only in that tab's input field. **Never put your own key in any file in this repo**, because Pages files are public.

The model is the `MODEL` constant in `src/ai.js`. Check https://docs.claude.com for current model names before launch. Not yet tested against the live API: if a call fails, check the model name and that header first.

## Public demo without keys: use the proxy

`worker/proxy.js` is an example Cloudflare Worker (untested starting point) that holds your key, accepts only `{prompt, previous?, error?}`, applies the system prompt itself, and only answers requests from your Pages origin.

1. Create a Worker and paste `worker/proxy.js`.
2. Add secret `ANTHROPIC_API_KEY` and variables `ALLOWED_ORIGIN` (`https://operationsresearchbit.github.io`) and `MODEL`.
3. Add Cloudflare rate limiting and a spend limit on the key in the Anthropic Console.
4. Set `proxyUrl` in `config.js` to the Worker URL. The key box then disappears.

AGPL note: if you modify and host the proxy, its users are entitled to its source.

## Tuning

Edit `SYSTEM` in `src/ai.js` and copy it into `worker/proxy.js`; a test fails if the two differ.
