import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import type { CatalogItem, Home, PantryItem } from './stock.ts';

/**
 * Everything the tools read and write, already scoped to one home.
 * The Supabase version uses the service role, so EVERY query here must filter by household_id.
 */
export interface Store {
  readonly home: Home;
  readonly userId: string;
  listItems(): Promise<PantryItem[]>;
  listCatalog(): Promise<CatalogItem[]>;
  insertItem(row: Omit<PantryItem, 'id' | 'household_id' | 'updated_at' | 'auto_learn' | 'learned_count'>): Promise<PantryItem>;
  updateItem(id: string, patch: Partial<PantryItem>): Promise<PantryItem>;
  logEvent(event: { pantry_item_id: string; kind: 'stocked' | 'finished' | 'adjusted'; quantity: number; observed_daily_use?: number | null }): Promise<void>;
  /** Pantry item ids already on the home's shopping list. */
  onShoppingList(): Promise<Set<string>>;
}

const ITEM_COLUMNS = 'id, household_id, catalog_id, name, emoji, unit, count_noun, quantity, stocked_at, daily_use, users_count, auto_learn, learned_count, capacity, updated_at';

/** Postgres numeric comes back as a number from PostgREST, but be safe. */
const asItem = (row: Record<string, unknown>): PantryItem => ({
  ...(row as PantryItem),
  quantity: Number(row.quantity),
  daily_use: Number(row.daily_use),
  capacity: row.capacity == null ? null : Number(row.capacity),
});

export class SupabaseStore implements Store {
  constructor(
    private db: SupabaseClient,
    readonly home: Home,
    readonly userId: string,
  ) {}

  async listItems() {
    const { data, error } = await this.db.from('pantry_items').select(ITEM_COLUMNS).eq('household_id', this.home.id).order('name');
    if (error) throw error;
    return data.map(asItem);
  }

  async listCatalog() {
    const { data, error } = await this.db.from('catalog_items').select('id, name, emoji, unit, count_noun, daily_use, aliases').eq('active', true);
    if (error) throw error;
    return data.map((r) => ({ ...r, daily_use: Number(r.daily_use) })) as CatalogItem[];
  }

  async insertItem(row: Parameters<Store['insertItem']>[0]) {
    const { data, error } = await this.db
      .from('pantry_items')
      .insert({ ...row, household_id: this.home.id, created_by: this.userId })
      .select(ITEM_COLUMNS)
      .single();
    if (error) throw error;
    return asItem(data);
  }

  async updateItem(id: string, patch: Partial<PantryItem>) {
    // Never let a patch move a row to another home.
    const { household_id: _h, id: _i, ...safe } = patch;
    const { data, error } = await this.db.from('pantry_items').update(safe).eq('id', id).eq('household_id', this.home.id).select(ITEM_COLUMNS).single();
    if (error) throw error;
    return asItem(data);
  }

  async logEvent(event: Parameters<Store['logEvent']>[0]) {
    // History is best-effort, as in the app: the stock itself is already saved.
    await this.db.from('pantry_events').insert({ ...event, household_id: this.home.id, user_id: this.userId });
  }

  async onShoppingList() {
    const { data, error } = await this.db.from('shopping_items').select('pantry_item_id').eq('household_id', this.home.id).eq('done', false).not('pantry_item_id', 'is', null);
    if (error) throw error;
    return new Set(data.map((r) => r.pantry_item_id as string));
  }
}

/** sha256 hex, matching encode(sha256(...), 'hex') in the connector_tokens migration. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Token → the person and the home they're in now, or null if the token is unknown or they have no home. */
export async function openStore(db: SupabaseClient, token: string): Promise<Store | null> {
  if (!/^stk_[0-9a-f]{64}$/.test(token)) return null;
  const { data: tok } = await db.from('connector_tokens').select('id, user_id').eq('token_hash', await hashToken(token)).maybeSingle();
  if (!tok) return null;

  const { data: member } = await db.from('household_members').select('household_id').eq('user_id', tok.user_id).maybeSingle();
  if (!member) return null;
  const { data: home } = await db.from('households').select('id, name, people_count, low_alert_days, paused_at').eq('id', member.household_id).single();
  if (!home) return null;

  // Fire and forget: "last used" is a convenience, not worth delaying the reply.
  db.from('connector_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', tok.id).then(() => {});
  return new SupabaseStore(db, home as Home, tok.user_id);
}
