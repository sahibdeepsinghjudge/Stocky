import { WebStandardStreamableHTTPServerTransport } from 'npm:@modelcontextprotocol/sdk@1.32.2/server/webStandardStreamableHttp.js';

import type { Store } from './store.ts';
import { buildServer } from './tools.ts';

/**
 * The connector token can arrive three ways, so any MCP client works:
 *   .../stocky-mcp/stk_...          (path: what to paste into Claude's custom connector)
 *   .../stocky-mcp?key=stk_...      (query)
 *   Authorization: Bearer stk_...   (header, for clients that let you set one)
 */
export function tokenFrom(req: Request): string | null {
  const auth = req.headers.get('Authorization');
  if (auth?.startsWith('Bearer stk_')) return auth.slice('Bearer '.length).trim();
  const url = new URL(req.url);
  const query = url.searchParams.get('key');
  if (query) return query.trim();
  const last = url.pathname.split('/').filter(Boolean).pop();
  return last?.startsWith('stk_') ? last : null;
}

const unauthorized = () =>
  new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: 'Unknown or revoked Stocky connector token' }, id: null }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });

/** Stateless Streamable HTTP: a fresh MCP server per request, scoped to the token's home. */
export function makeHandler(open: (token: string) => Promise<Store | null>) {
  return async (req: Request): Promise<Response> => {
    // Stateless server: no standalone SSE stream (GET) and no sessions to end (DELETE).
    // The spec allows 405 for both; an open GET stream would also keep the function running.
    if (req.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    const token = tokenFrom(req);
    const store = token ? await open(token) : null;
    if (!store) return unauthorized();

    const server = buildServer(store);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(req);
  };
}
