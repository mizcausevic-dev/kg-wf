/**
 * kg-wf llms-worker: Cloudflare Worker template.
 *
 * Serves /llms.txt (and /.well-known/llms.txt) as text/plain from the string
 * below (or a KV entry if bound), and passes every other request through to
 * the Webflow origin. Webflow cannot serve root text files itself; a Worker
 * on your own zone is the supported way to put /llms.txt on the same host.
 *
 * Deploy steps (manual; run these yourself, nothing here deploys anything):
 *   1. Install wrangler:  npm i -g wrangler   (then: wrangler login)
 *   2. Next to this file, create wrangler.toml:
 *        name = "kg-llms-worker"
 *        main = "llms-worker.js"
 *        compatibility_date = "2026-01-01"
 *        routes = [
 *          { pattern = "www.example.com/llms.txt", zone_name = "example.com" },
 *          { pattern = "www.example.com/.well-known/llms.txt", zone_name = "example.com" }
 *        ]
 *   3. Paste your generated gen/out/llms.txt content into LLMS_TXT below
 *      (or bind a KV namespace called LLMS and put it under key "llms.txt":
 *        wrangler kv namespace create LLMS
 *        wrangler kv key put --binding LLMS "llms.txt" --path gen/out/llms.txt )
 *   4. wrangler deploy
 *   5. Verify: curl -s https://www.example.com/llms.txt | head
 *
 * Requires the domain's DNS to be on Cloudflare (orange-clouded) so the
 * route can intercept before Webflow.
 */

const LLMS_TXT = `# Example Site

> Replace with the output of: node gen/crawler-gen.mjs your-config.json
`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/llms.txt' || url.pathname === '/.well-known/llms.txt') {
      let body = LLMS_TXT;
      if (env && env.LLMS) {
        const kv = await env.LLMS.get('llms.txt');
        if (kv) body = kv;
      }
      return new Response(body, {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=3600',
        },
      });
    }
    return fetch(request); // everything else passes through to the origin
  },
};
