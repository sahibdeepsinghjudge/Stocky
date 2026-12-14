// End-to-end: a real MCP client talks to the handler over HTTP, backed by an in-memory store.
// Run: deno test --allow-net supabase/functions/stocky-mcp/mcp.test.ts
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { Client } from 'npm:@modelcontextprotocol/sdk@1.32.2/client/index.js';
import { StreamableHTTPClientTransport } from 'npm:@modelcontextprotocol/sdk@1.32.2/client/streamableHttp.js';

import { makeHandler, tokenFrom } from './server.ts';
import type { CatalogItem, Home, PantryItem } from './stock.ts';
import type { Store } from './store.ts';

const TOKEN = 'stk_' + 'a'.repeat(64);
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

const catalog: CatalogItem[] = [
  { id: 'milk', name: 'Milk', emoji: '🥛', unit: 'ml', count_noun: null, daily_use: 200, aliases: ['doodh'] },
  { id: 'rice', name: 'Rice', emoji: '🍚', unit: 'g', count_noun: null, daily_use: 75, aliases: ['chawal', 'basmati'] },
  { id: 'eggs', name: 'Eggs', emoji: '🥚', unit: 'pcs', count_noun: 'egg', daily_use: 0.8, aliases: ['anda'] },
  { id: 'toor-dal', name: 'Toor dal', emoji: '🫘', unit: 'g', count_noun: null, daily_use: 30, aliases: ['dal'] },
  { id: 'moong-dal', name: 'Moong dal', emoji: '🫘', unit: 'g', count_noun: null, daily_use: 15, aliases: ['dal'] },
];

function item(p: Partial<PantryItem> & Pick<PantryItem, 'id' | 'name' | 'unit' | 'quantity' | 'daily_use'>): PantryItem {
  return {
    household_id: 'home-1',
    catalog_id: null,
    emoji: null,
    count_noun: null,
    stocked_at: ago(0),
    users_count: 2,
    auto_learn: true,
    learned_count: 0,
    capacity: p.quantity,
    updated_at: ago(0),
    ...p,
  };
}

class MemoryStore implements Store {
  userId = 'user-1';
  events: unknown[] = [];
  items: PantryItem[];
  constructor(
    readonly home: Home,
    items: PantryItem[],
    private shopping = new Set<string>(),
  ) {
    this.items = structuredClone(items);
  }
  listItems = () => Promise.resolve(structuredClone(this.items));
  listCatalog = () => Promise.resolve(catalog);
  onShoppingList = () => Promise.resolve(this.shopping);
  insertItem(row: Parameters<Store['insertItem']>[0]) {
    if (this.items.length >= 15) return Promise.reject(new Error('FREE_LIMIT'));
    const full: PantryItem = { ...row, id: crypto.randomUUID(), household_id: this.home.id, auto_learn: true, learned_count: 0, updated_at: new Date().toISOString() };
    this.items.push(full);
    return Promise.resolve(structuredClone(full));
  }
  updateItem(id: string, patch: Partial<PantryItem>) {
    const i = this.items.findIndex((x) => x.id === id);
    this.items[i] = { ...this.items[i], ...patch };
    return Promise.resolve(structuredClone(this.items[i]));
  }
  logEvent(e: unknown) {
    this.events.push(e);
    return Promise.resolve();
  }
}

const HOME: Home = { id: 'home-1', name: 'Sharma home', people_count: 3, low_alert_days: 2, paused_at: null };

function seed() {
  return [
    // 2 people × 200 ml/day; 1000 ml bought 4 days ago → 0 left.
    item({ id: 'i-milk', name: 'Milk', catalog_id: 'milk', unit: 'ml', quantity: 1000, daily_use: 200, stocked_at: ago(4) }),
    // 2 × 75 g/day; 5000 g bought 1 day ago → ~4850 g, 32 days.
    item({ id: 'i-rice', name: 'Rice', catalog_id: 'rice', unit: 'g', quantity: 5000, daily_use: 75, stocked_at: ago(1) }),
    // 2 × 0.8/day; 6 eggs bought 2 days ago → 2.8 left, 1 day.
    item({ id: 'i-eggs', name: 'Eggs', catalog_id: 'eggs', unit: 'pcs', count_noun: 'egg', quantity: 6, daily_use: 0.8, stocked_at: ago(2) }),
  ];
}

async function withServer(store: Store, run: (client: Client, url: string) => Promise<void>) {
  const handler = makeHandler((token) => Promise.resolve(token === TOKEN ? store : null));
  const server = Deno.serve({ port: 0, onListen: () => {} }, handler);
  const url = `http://localhost:${server.addr.port}/functions/v1/stocky-mcp/${TOKEN}`;
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  try {
    await run(client, url);
  } finally {
    await client.close();
    await server.shutdown();
  }
}

type Result = { isError?: boolean; content: { type: string; text: string }[] };
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as Result;
  const text = r.content[0].text;
  const nl = text.indexOf('\n');
  return { isError: !!r.isError, summary: nl < 0 ? text : text.slice(0, nl), data: nl < 0 ? null : JSON.parse(text.slice(nl + 1)), text };
}

Deno.test('token can come from the path, the query or a bearer header', () => {
  assertEquals(tokenFrom(new Request(`https://x/functions/v1/stocky-mcp/${TOKEN}`)), TOKEN);
  assertEquals(tokenFrom(new Request(`https://x/functions/v1/stocky-mcp?key=${TOKEN}`)), TOKEN);
  assertEquals(tokenFrom(new Request('https://x/functions/v1/stocky-mcp', { headers: { Authorization: `Bearer ${TOKEN}` } })), TOKEN);
  assertEquals(tokenFrom(new Request('https://x/functions/v1/stocky-mcp')), null);
});

Deno.test('an unknown token is refused', async () => {
  const handler = makeHandler(() => Promise.resolve(null));
  const res = await handler(new Request(`https://x/functions/v1/stocky-mcp/${TOKEN}`, { method: 'POST', body: '{}' }));
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('GET and DELETE are 405 (stateless, no standalone stream)', async () => {
  const handler = makeHandler(() => Promise.resolve(null));
  for (const method of ['GET', 'DELETE']) {
    const res = await handler(new Request(`https://x/functions/v1/stocky-mcp/${TOKEN}`, { method }));
    assertEquals(res.status, 405);
  }
});

Deno.test('lists the four tools', async () => {
  await withServer(new MemoryStore(HOME, seed()), async (client) => {
    const { tools } = await client.listTools();
    assertEquals(tools.map((t: { name: string }) => t.name).sort(), ['add_pantry_item', 'get_low_stock', 'list_pantry_items', 'update_pantry_item']);
    assert(client.getInstructions()?.includes('Stocky'));
  });
});

Deno.test('list_pantry_items shows estimates and filters', async () => {
  await withServer(new MemoryStore(HOME, seed(), new Set(['i-milk'])), async (client) => {
    const all = await call(client, 'list_pantry_items');
    assertEquals(all.data.items.length, 3);
    const rice = all.data.items.find((i: { name: string }) => i.name === 'Rice');
    assertMatch(rice.left, /^4\.[89] kg$/);
    assertEquals(rice.days_left, 32);
    assertEquals(rice.status, 'plenty');
    const milk = all.data.items.find((i: { name: string }) => i.name === 'Milk');
    assertEquals([milk.status, milk.left, milk.on_shopping_list], ['out', 'none', true]);

    const search = await call(client, 'list_pantry_items', { search: 'eg' });
    assertEquals(search.data.items.map((i: { name: string }) => i.name), ['Eggs']);
    const out = await call(client, 'list_pantry_items', { status: 'out' });
    assertEquals(out.data.items.map((i: { name: string }) => i.name), ['Milk']);
  });
});

Deno.test('get_low_stock: soonest first, respects within_days', async () => {
  await withServer(new MemoryStore(HOME, seed()), async (client) => {
    const low = await call(client, 'get_low_stock');
    assertEquals(low.data.within_days, 2);
    assertEquals(low.data.items.map((i: { name: string }) => i.name), ['Milk', 'Eggs']);
    const wide = await call(client, 'get_low_stock', { within_days: 40 });
    assertEquals(wide.data.items.length, 3);
  });
});

Deno.test('add_pantry_item restocks an existing item on top of what is left', async () => {
  const store = new MemoryStore(HOME, seed());
  await withServer(store, async (client) => {
    const r = await call(client, 'add_pantry_item', { name: 'eggs', amount: 12 });
    assertEquals(r.isError, false);
    assertMatch(r.summary, /Restocked Eggs: added 12 eggs/);
    const eggs = store.items.find((i) => i.id === 'i-eggs')!;
    assert(Math.abs(eggs.quantity - 14.8) < 0.01, `quantity ${eggs.quantity}`);
    assertEquals(eggs.capacity, eggs.quantity);
    assertEquals(store.events.length, 1);
  });
});

Deno.test('add_pantry_item adds catalog items with unit conversion, and custom items', async () => {
  const store = new MemoryStore(HOME, seed());
  await withServer(store, async (client) => {
    const dal = await call(client, 'add_pantry_item', { name: 'Toor dal', amount: 1, unit: 'kg' });
    assertMatch(dal.summary, /Added Toor dal \(1 kg\)/);
    const row = store.items.find((i) => i.catalog_id === 'toor-dal')!;
    assertEquals([row.quantity, row.unit, row.users_count, row.daily_use], [1000, 'g', 3, 30]);

    const wrong = await call(client, 'add_pantry_item', { name: 'Milk', amount: 2, unit: 'kg' });
    assert(wrong.isError);
    assertMatch(wrong.text, /tracked in ml/);

    const ambiguous = await call(client, 'add_pantry_item', { name: 'dal', amount: 1, unit: 'kg' });
    assert(ambiguous.isError);
    assertMatch(ambiguous.text, /could be Toor dal, Moong dal/);
    const alias = await call(client, 'add_pantry_item', { name: 'chawal', amount: 1, unit: 'kg' });
    assertMatch(alias.summary, /Restocked Rice/);

    const needsUnit = await call(client, 'add_pantry_item', { name: 'Peanut butter', amount: 1 });
    assert(needsUnit.isError);
    const custom = await call(client, 'add_pantry_item', { name: 'Peanut butter', amount: 350, unit: 'g', lasts_days: 14, people: 1 });
    assertMatch(custom.summary, /as a custom item/);
    const pb = store.items.find((i) => i.name === 'Peanut butter')!;
    assertEquals(pb.daily_use, 25);
    assert([13, 14].includes(custom.data.item.days_left)); // 14 days, maybe minus a sliver of elapsed time
  });
});

Deno.test('add_pantry_item reports the free plan limit plainly', async () => {
  const many = Array.from({ length: 15 }, (_, n) => item({ id: `x${n}`, name: `Thing ${n}`, unit: 'g', quantity: 100, daily_use: 1 }));
  await withServer(new MemoryStore(HOME, many), async (client) => {
    const r = await call(client, 'add_pantry_item', { name: 'Milk', amount: 1, unit: 'l' });
    assert(r.isError);
    assertMatch(r.text, /free plan/);
  });
});

Deno.test('update_pantry_item: a level correction learns usage and logs history', async () => {
  const store = new MemoryStore(HOME, seed());
  await withServer(store, async (client) => {
    // Rice: 5000 g a day ago, predicted ~4850 g. Really about half left → heavy use observed.
    const r = await call(client, 'update_pantry_item', { item: 'rice', left_fraction: 0.5 });
    assertEquals(r.isError, false);
    const rice = store.items.find((i) => i.id === 'i-rice')!;
    assertEquals(rice.quantity, 2500);
    assertEquals(rice.learned_count, 1);
    // Observed 1250 g/person/day, capped at 4× (300); first reading moves half way: 187.5.
    assertEquals(rice.daily_use, 187.5);
    assertMatch(r.summary, /Usage estimate updated/);
    assertEquals((store.events[0] as { kind: string }).kind, 'adjusted');

    const fin = await call(client, 'update_pantry_item', { item: 'Milk', finished: true });
    assertMatch(fin.summary, /Marked Milk as finished/);
    assertEquals((store.events[1] as { kind: string }).kind, 'finished');
  });
});

Deno.test('update_pantry_item: usage settings rebase from what is left', async () => {
  const store = new MemoryStore(HOME, seed());
  await withServer(store, async (client) => {
    const r = await call(client, 'update_pantry_item', { item: 'Rice', people: 4, lasts_days: 10 });
    assertEquals(r.isError, false);
    const rice = store.items.find((i) => i.id === 'i-rice')!;
    assertEquals(rice.users_count, 4);
    assert(Math.abs(rice.quantity - 4850) < 1);
    assert(Math.abs(rice.daily_use - rice.quantity / 40) < 1e-9);
    assertEquals(store.events.length, 0);

    const off = await call(client, 'update_pantry_item', { item: 'Rice', learning: false });
    assertMatch(off.summary, /Learning turned off/);

    const both = await call(client, 'update_pantry_item', { item: 'Rice', finished: true, left_amount: 3 });
    assert(both.isError);
    const missing = await call(client, 'update_pantry_item', { item: 'Ketchup', finished: true });
    assertMatch(missing.text, /isn't in the pantry/);
    const nothing = await call(client, 'update_pantry_item', { item: 'Rice' });
    assert(nothing.isError);
    const nothingLeft = await call(client, 'update_pantry_item', { item: 'Milk', lasts_days: 3 });
    assertMatch(nothingLeft.text, /nothing left/);
  });
});

Deno.test('paused homes freeze the clock', async () => {
  const paused = { ...HOME, paused_at: ago(3) };
  await withServer(new MemoryStore(paused, seed()), async (client) => {
    const all = await call(client, 'list_pantry_items');
    const milk = all.data.items.find((i: { name: string }) => i.name === 'Milk');
    // Milk was stocked 4 days ago but the clock stopped 3 days ago: 1 day used of 1000 ml at 400 ml/day.
    assertEquals(milk.left_amount, 600);
    assertEquals(milk.runs_out_on, null);
    assertMatch(all.summary, /paused/);
  });
});
