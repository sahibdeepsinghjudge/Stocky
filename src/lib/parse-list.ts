import type { CatalogItem } from '@/lib/catalog';

export type ParsedLine = {
  raw: string;
  /** Matched catalog item, or null for something we'll add as a custom item. */
  item: CatalogItem | null;
  name: string;
  /** In the item's unit (custom items: pieces). */
  amount: number;
};

const QTY = /(\d+(?:\.\d+)?)\s*(kgs?|kilos?|g|gms?|grams?|l|ltrs?|litres?|liters?|ml|pcs?|pieces?|dozen|doz|packs?|pkts?|packets?|x)?(?![a-z])/i;

const singular = (s: string) => s.replace(/(es|s)$/, '');
const defaultPack = (c: CatalogItem) => c.sizes[Math.min(1, c.sizes.length - 1)];

function match(name: string, catalog: CatalogItem[]): CatalogItem | null {
  const n = name.toLowerCase();
  const ns = singular(n);
  const names = (c: CatalogItem) => [c.name.toLowerCase(), c.id.replace(/-/g, ' '), ...c.aliases];
  // Exact name or alias first, then partial matches.
  return (
    catalog.find((c) => names(c).some((x) => x === n || singular(x) === ns)) ??
    catalog.find((c) => names(c).some((x) => x.length > 2 && (n.includes(x) || x.includes(ns)))) ??
    null
  );
}

function toItemUnit(qty: number, unit: string, item: CatalogItem): number {
  const u = unit.toLowerCase();
  if (/^(kg|kilo)/.test(u)) return item.unit === 'pcs' ? qty : qty * 1000;
  if (/^(l$|ltr|litre|liter)/.test(u)) return item.unit === 'pcs' ? qty : qty * 1000;
  if (/^(g|gm|gram|ml)/.test(u)) return qty;
  if (/^(dozen|doz)/.test(u)) return qty * 12;
  if (/^(pack|pkt|packet|x)/.test(u)) return qty * defaultPack(item);
  // A bare number: pieces for countable things, otherwise that many usual packs ("milk 2" = 2 × 1 L).
  return item.unit === 'pcs' ? qty : qty * defaultPack(item);
}

/** "milk 2L, eggs 1 dozen\natta 5kg" → items with amounts. Runs on the phone, no AI or network. */
export function parseList(text: string, catalog: CatalogItem[]): ParsedLine[] {
  return text
    .split(/[\n,;]+/)
    .map((raw) => raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((raw) => raw.length > 1)
    .map((raw) => {
      const q = raw.match(QTY);
      const name = (q ? raw.replace(q[0], ' ') : raw)
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\bx\b/gi, ' ') // "maggi x2"
        .replace(/\s+/g, ' ')
        .trim();
      const item = name ? match(name, catalog) : null;
      const qty = q ? parseFloat(q[1]) : null;
      if (item) {
        const amount = qty === null ? defaultPack(item) : toItemUnit(qty, q?.[2] ?? '', item);
        return { raw, item, name: item.name, amount };
      }
      const label = name || raw;
      return { raw, item: null, name: label.charAt(0).toUpperCase() + label.slice(1), amount: qty ?? 1 };
    });
}
