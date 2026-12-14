import { McpServer } from 'npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js';
import { z } from 'npm:zod@4.6.7';

import type { Store } from './store.ts';
import {
  type CatalogItem,
  CUSTOM_DAYS_DEFAULT,
  DAY_MS,
  formatAmount,
  INPUT_UNITS,
  isRunningLow,
  learnDailyUse,
  normalize,
  observedDailyUse,
  type PantryItem,
  pantryNow,
  stockOf,
  toBase,
  type Unit,
} from './stock.ts';

const INSTRUCTIONS = `Stocky tracks a family's pantry. Each item burns down at a daily rate per person, so the amount "left" is an estimate that drops every day.
Amounts are stored in g, ml or pcs; tools accept kg and l too and convert. Items keep one unit forever (you can't give rice in pcs).
To record groceries that were bought, use add_pantry_item: it tops up an item already in the pantry, or adds a new one.
When someone says how much is really left ("milk is finished", "about half the rice left"), use update_pantry_item with finished, left_fraction or left_amount: that is how Stocky learns the home's real usage.
Use get_low_stock for "what's running out" / "what should I buy".`;

type ItemView = {
  id: string;
  name: string;
  emoji: string | null;
  left: string;
  left_amount: number;
  unit: Unit;
  full_fraction: number;
  days_left: number | null;
  runs_out_on: string | null;
  status: 'out' | 'low' | 'soon' | 'plenty';
  people: number;
  use_per_person_per_day: string;
  learning: boolean;
  on_shopping_list?: boolean;
};

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

function view(store: Store, item: PantryItem, now: number, onList?: Set<string>): ItemView {
  const s = stockOf(item, store.home.low_alert_days, now);
  const perDay = item.daily_use * item.users_count;
  const exactDays = s.remaining > 0 && perDay > 0 ? s.remaining / perDay : 0;
  // While usage is paused the pantry clock is frozen, so there is no real run-out date.
  const runsOut = store.home.paused_at ? null : new Date(Date.now() + exactDays * DAY_MS).toISOString().slice(0, 10);
  return {
    id: item.id,
    name: item.name,
    emoji: item.emoji,
    left: s.remaining > 0 ? formatAmount(s.remaining, item.unit, item.count_noun) : 'none',
    left_amount: round(s.remaining),
    unit: item.unit,
    full_fraction: round(s.fraction, 2),
    days_left: Number.isFinite(s.daysLeft) ? s.daysLeft : null,
    runs_out_on: runsOut,
    status: s.tone,
    people: item.users_count,
    use_per_person_per_day: formatAmount(item.daily_use, item.unit, item.count_noun),
    learning: item.auto_learn,
    ...(onList ? { on_shopping_list: onList.has(item.id) } : {}),
  };
}

const ok = (summary: string, data: unknown) => ({ content: [{ type: 'text' as const, text: `${summary}\n${JSON.stringify(data)}` }] });
const fail = (message: string) => ({ isError: true, content: [{ type: 'text' as const, text: message }] });

/** Plural-tolerant keys: "eggs" finds "Egg", "tomato" finds "Tomatoes". */
function keys(s: string): string[] {
  const n = normalize(s);
  return [...new Set([n, n.replace(/(es|s)$/, ''), `${n}s`, `${n}es`])];
}

/** Catalog items a name could mean: one exact name match, else every alias match. */
function catalogCandidates(catalog: CatalogItem[], name: string): CatalogItem[] {
  const want = keys(name);
  const byName = catalog.find((c) => keys(c.name).some((k) => want.includes(k)));
  if (byName) return [byName];
  return catalog.filter((c) => c.aliases.some((a) => want.includes(normalize(a))));
}

// Aliases like "dal" or "oil" belong to several items: only use one if it's unambiguous.
function matchCatalog(catalog: CatalogItem[], name: string): CatalogItem | null {
  const found = catalogCandidates(catalog, name);
  return found.length === 1 ? found[0] : null;
}

type Found = { item: PantryItem } | { error: string };

/**
 * An item already in this home's pantry, by id or name.
 * `loose` also accepts a unique partial name match (fine for updates, not for restocks).
 */
function findItem(items: PantryItem[], catalog: CatalogItem[], query: string, loose: boolean): Found | null {
  const q = query.trim();
  const byId = items.find((i) => i.id === q);
  if (byId) return { item: byId };
  const want = keys(q);
  const byName = items.find((i) => keys(i.name).some((k) => want.includes(k)));
  if (byName) return { item: byName };
  const cat = matchCatalog(catalog, q);
  const byCatalog = cat && items.find((i) => i.catalog_id === cat.id);
  if (byCatalog) return { item: byCatalog };
  if (!loose) return null;
  const partial = items.filter((i) => normalize(i.name).includes(normalize(q)));
  if (partial.length === 1) return { item: partial[0] };
  if (partial.length > 1) return { error: `"${query}" matches several items: ${partial.map((i) => `${i.name} (${i.id})`).join(', ')}. Say which one.` };
  return null;
}

/** An amount in the item's own unit, or an error if the units don't fit. */
function inUnit(amount: number, given: (typeof INPUT_UNITS)[number] | undefined, unit: Unit, name: string): number | string {
  if (!given) return amount;
  const base = toBase(amount, given);
  if (base.unit !== unit) {
    const options = unit === 'g' ? 'g or kg' : unit === 'ml' ? 'ml or l' : 'pcs';
    return `${name} is tracked in ${unit}. Give the amount in ${options}.`;
  }
  return base.amount;
}

function friendly(e: unknown): string {
  const message = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  if (/FREE_LIMIT/.test(message)) return 'This home is on the free plan, which tracks up to 15 items. Unlock Stocky in the app to add more.';
  return `Stocky could not save that: ${message}`;
}

// Tool inputs.
const ListArgs = z.object({
  search: z.string().optional().describe('Only items whose name contains this text'),
  status: z.enum(['out', 'low', 'soon', 'plenty']).optional().describe('Only items with this status'),
});
const LowArgs = z.object({
  within_days: z.number().int().min(0).max(60).optional().describe("Days ahead to look. Defaults to the home's alert setting."),
});
const AddArgs = z.object({
  name: z.string().min(1).max(40).describe('Item name, e.g. "Milk", "Basmati rice", "Eggs"'),
  amount: z.number().positive().describe('How much was bought'),
  unit: z.enum(INPUT_UNITS).optional().describe("Unit of amount. Optional for known items (their own unit is used); needed for new custom items."),
  people: z.number().int().min(1).max(20).optional().describe('How many people use it. Defaults to the current setting, or the household size for new items.'),
  lasts_days: z.number().positive().max(365).optional().describe('How many days the stock (including anything left) is expected to last. Sets the usage rate.'),
});
const UpdateArgs = z.object({
  item: z.string().min(1).describe('Item name or id, as listed by list_pantry_items'),
  finished: z.boolean().optional().describe('true when it has run out'),
  left_fraction: z.number().min(0).max(1).optional().describe('What is left as a fraction of a full stock-up, e.g. 0.5 for "about half"'),
  left_amount: z.number().min(0).optional().describe("Exact amount left, in left_unit (or the item's own unit)"),
  left_unit: z.enum(INPUT_UNITS).optional(),
  people: z.number().int().min(1).max(20).optional().describe('How many people use it'),
  lasts_days: z.number().positive().max(365).optional().describe("How many more days what's left should last (sets the usage rate)"),
  use_per_person_per_day: z.number().positive().optional().describe("One person's use per day, in the item's own unit"),
  learning: z.boolean().optional().describe('Whether Stocky should keep learning this item\'s usage from corrections'),
});

export function buildServer(store: Store): McpServer {
  const server = new McpServer({ name: 'stocky', version: '1.0.0' }, { instructions: INSTRUCTIONS });
  const home = store.home;

  server.registerTool(
    'list_pantry_items',
    {
      title: 'List pantry items',
      description:
        "List what's in the home's pantry with the estimated amount left, days left, run-out date and status (out / low / soon / plenty). Optionally filter by a name search or a status.",
      inputSchema: ListArgs.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ search, status }: z.infer<typeof ListArgs>) => {
      const now = pantryNow(home);
      const [items, onList] = await Promise.all([store.listItems(), store.onShoppingList()]);
      let views = items.map((i) => view(store, i, now, onList));
      if (search) views = views.filter((v) => normalize(v.name).includes(normalize(search)));
      if (status) views = views.filter((v) => v.status === status);
      const paused = home.paused_at ? ' Usage is paused (family away), so nothing is burning down right now.' : '';
      return ok(`${views.length} of ${items.length} items in ${home.name}.${paused}`, { home: home.name, items: views });
    },
  );

  server.registerTool(
    'get_low_stock',
    {
      title: 'Check low stock',
      description:
        "Items that are finished or will run out within a number of days (default: the home's own low-stock alert setting), soonest first, with whether each is already on the shopping list.",
      inputSchema: LowArgs.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ within_days }: z.infer<typeof LowArgs>) => {
      const now = pantryNow(home);
      const days = within_days ?? home.low_alert_days;
      const [items, onList] = await Promise.all([store.listItems(), store.onShoppingList()]);
      const low = items
        .filter((i) => isRunningLow(stockOf(i, home.low_alert_days, now), days))
        .map((i) => view(store, i, now, onList))
        .sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0) || a.left_amount - b.left_amount);
      const summary = low.length
        ? `${low.length} item${low.length === 1 ? '' : 's'} finished or running out within ${days} day${days === 1 ? '' : 's'}.`
        : `Nothing runs out within ${days} day${days === 1 ? '' : 's'}.`;
      return ok(summary, { within_days: days, items: low });
    },
  );

  server.registerTool(
    'add_pantry_item',
    {
      title: 'Add or restock a pantry item',
      description:
        "Record groceries that were bought. If the item is already in the pantry it's topped up (what's left + what was bought) and its clock restarts; otherwise it's added, using Stocky's catalog for usual items (milk, atta, eggs...) so the unit and typical daily use are known.",
      inputSchema: AddArgs.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ name, amount, unit, people, lasts_days }: z.infer<typeof AddArgs>) => {
      try {
        const [items, catalog] = await Promise.all([store.listItems(), store.listCatalog()]);
        const found = findItem(items, catalog, name, false);
        const existing = found && 'item' in found ? found.item : undefined;
        const cat = existing ? catalog.find((c) => c.id === existing.catalog_id) : matchCatalog(catalog, name);
        if (!existing && !cat) {
          const options = catalogCandidates(catalog, name);
          if (options.length > 1) return fail(`"${name}" could be ${options.map((c) => c.name).join(', ')}. Say which one.`);
        }
        if (!existing && cat && items.some((i) => i.catalog_id === cat.id)) return fail(`${cat.name} is already in the pantry under another name.`);

        const itemUnit: Unit | undefined = existing?.unit ?? cat?.unit ?? (unit ? toBase(1, unit).unit : undefined);
        if (!itemUnit) return fail(`"${name}" isn't in Stocky's catalog. Say the unit (g, kg, ml, l or pcs) to add it as a custom item.`);
        const bought = inUnit(amount, unit, itemUnit, existing?.name ?? cat?.name ?? name);
        if (typeof bought === 'string') return fail(bought);

        const now = pantryNow(home);
        const users = people ?? existing?.users_count ?? home.people_count;
        const remaining = existing ? stockOf(existing, home.low_alert_days, now).remaining : 0;
        const total = remaining + bought;
        const override = lasts_days ? { daily_use: total / (lasts_days * users) } : {};
        const stocked_at = new Date().toISOString();

        let row: PantryItem;
        if (existing) {
          row = await store.updateItem(existing.id, { quantity: total, capacity: total, stocked_at, users_count: users, ...override });
        } else {
          const base = cat
            ? { catalog_id: cat.id, name: cat.name, emoji: cat.emoji, unit: cat.unit, count_noun: cat.count_noun, daily_use: cat.daily_use }
            : { catalog_id: null, name: name.trim(), emoji: null, unit: itemUnit, count_noun: null, daily_use: bought / (CUSTOM_DAYS_DEFAULT * users) };
          row = await store.insertItem({ ...base, ...override, quantity: total, capacity: total, stocked_at, users_count: users });
        }
        await store.logEvent({ pantry_item_id: row.id, kind: 'stocked', quantity: bought });

        const what = formatAmount(bought, row.unit, row.count_noun);
        const summary = existing ? `Restocked ${row.name}: added ${what}.` : `Added ${row.name} (${what}) to the pantry${cat ? '' : ' as a custom item'}.`;
        return ok(summary, { item: view(store, row, pantryNow(home)) });
      } catch (e) {
        return fail(friendly(e));
      }
    },
  );

  server.registerTool(
    'update_pantry_item',
    {
      title: 'Update a pantry item',
      description:
        "Correct an item already in the pantry. Say what's really left (finished, a fraction of a full pack, or an amount): Stocky learns the home's usage from these. Or change how many people use it, how long it should last, the per-person daily use, or turn learning off.",
      inputSchema: UpdateArgs.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args: z.infer<typeof UpdateArgs>) => {
      try {
        const levels = [args.finished === true, args.left_fraction !== undefined, args.left_amount !== undefined].filter(Boolean).length;
        if (levels > 1) return fail('Give only one of finished, left_fraction or left_amount.');
        if (args.lasts_days !== undefined && args.use_per_person_per_day !== undefined) return fail('Give lasts_days or use_per_person_per_day, not both.');

        const [items, catalog] = await Promise.all([store.listItems(), store.listCatalog()]);
        const found = findItem(items, catalog, args.item, true);
        if (!found) return fail(`"${args.item}" isn't in the pantry. Use add_pantry_item to add it.`);
        if ('error' in found) return fail(found.error);
        const item = found.item;

        const now = pantryNow(home);
        const stamp = new Date().toISOString();
        const patch: Partial<PantryItem> = {};
        const notes: string[] = [];

        // 1. What's really left: the learning signal (same as the app's setLevel).
        let level: number | undefined;
        if (args.finished) level = 0;
        else if (args.left_fraction !== undefined) level = args.left_fraction * (item.capacity ?? item.quantity);
        else if (args.left_amount !== undefined) {
          const amount = inUnit(args.left_amount, args.left_unit, item.unit, item.name);
          if (typeof amount === 'string') return fail(amount);
          level = amount;
        }
        let observed: number | null = null;
        if (level !== undefined) {
          observed = item.auto_learn ? observedDailyUse(item, level, now) : null;
          Object.assign(patch, {
            quantity: level,
            stocked_at: stamp,
            daily_use: observed !== null ? learnDailyUse(item.daily_use, observed, item.learned_count) : item.daily_use,
            learned_count: item.learned_count + (observed !== null ? 1 : 0),
          });
          notes.push(level <= 0 ? `Marked ${item.name} as finished.` : `Set ${item.name} to ${formatAmount(level, item.unit, item.count_noun)} left.`);
          if (observed !== null) notes.push(`Usage estimate updated from ${formatAmount(item.daily_use, item.unit, item.count_noun)} to ${formatAmount(patch.daily_use!, item.unit, item.count_noun)} per person per day.`);
        }

        // 2. Usage settings: restart the burn-down from what's left so only the future changes.
        if (args.people !== undefined || args.lasts_days !== undefined || args.use_per_person_per_day !== undefined) {
          const left = level ?? stockOf(item, home.low_alert_days, now).remaining;
          const users = args.people ?? item.users_count;
          if (args.lasts_days !== undefined && left <= 0) return fail(`${item.name} has nothing left, so there's nothing to last. Restock it with add_pantry_item.`);
          const daily = args.lasts_days !== undefined ? left / (args.lasts_days * users) : (args.use_per_person_per_day ?? patch.daily_use ?? item.daily_use);
          Object.assign(patch, { quantity: left, stocked_at: stamp, users_count: users, daily_use: daily });
          notes.push(`Usage set to ${formatAmount(daily, item.unit, item.count_noun)} per person per day for ${users} ${users === 1 ? 'person' : 'people'}.`);
        }

        if (args.learning !== undefined) {
          patch.auto_learn = args.learning;
          notes.push(args.learning ? 'Learning turned on.' : 'Learning turned off.');
        }

        if (!notes.length) return fail('Nothing to change. Say what is left, or the people, lasts_days, use_per_person_per_day or learning to set.');

        const row = await store.updateItem(item.id, patch);
        if (level !== undefined) {
          await store.logEvent({ pantry_item_id: item.id, kind: level <= 0 ? 'finished' : 'adjusted', quantity: level, observed_daily_use: observed });
        }
        return ok(notes.join(' '), { item: view(store, row, pantryNow(home)) });
      } catch (e) {
        return fail(friendly(e));
      }
    },
  );

  return server;
}
