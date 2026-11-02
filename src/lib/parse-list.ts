import { defaultPackFor, guessCategory } from '@/lib/categorize';
import type { CatalogItem } from '@/lib/catalog';
import type { Unit } from '@/lib/units';

export type ParsedLine = {
  raw: string;
  /** Matched catalog item, or null for something we'll add as a custom item. */
  item: CatalogItem | null;
  name: string;
  /** In `unit`. */
  amount: number;
  /** The catalog item's unit, or for custom items whatever was typed ("2kg" → g), else a guess from the name. */
  unit: Unit;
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

/** Custom items: "1.5kg" → 1500 g, "2 L" → 2000 ml, "1 dozen" → 12 pcs; null when no unit was typed. */
function customAmount(qty: number, unit: string): { unit: Unit; amount: number } | null {
  const u = unit.toLowerCase();
  if (/^(kg|kilo)/.test(u)) return { unit: 'g', amount: qty * 1000 };
  if (/^(g|gm|gram)/.test(u)) return { unit: 'g', amount: qty };
  if (/^(l$|ltr|litre|liter)/.test(u)) return { unit: 'ml', amount: qty * 1000 };
  if (u === 'ml') return { unit: 'ml', amount: qty };
  if (/^(dozen|doz)/.test(u)) return { unit: 'pcs', amount: qty * 12 };
  if (u) return { unit: 'pcs', amount: qty };
  return null;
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
        return { raw, item, name: item.name, amount, unit: item.unit };
      }
      const label = name || raw;
      const pack = defaultPackFor(guessCategory(label));
      const typed = qty === null ? null : customAmount(qty, q?.[2] ?? '');
      // A bare number on a custom item ("bhindi 2") means that many of its usual pack.
      const { unit, amount } = typed ?? (qty === null ? pack : { unit: pack.unit, amount: pack.unit === 'pcs' ? qty : qty * pack.amount });
      return { raw, item: null, name: label.charAt(0).toUpperCase() + label.slice(1), amount, unit };
    });
}

/** Catalog items whose name or alias starts with (or contains) what's being typed, best first. */
export function searchCatalog(text: string, catalog: CatalogItem[], limit = 6): CatalogItem[] {
  const q = text.trim().toLowerCase().replace(/[\d.]+\s*\w*$/, '').trim();
  if (q.length < 2) return [];
  const names = (c: CatalogItem) => [c.name.toLowerCase(), ...c.aliases];
  const score = (c: CatalogItem) => (names(c).some((x) => x.startsWith(q)) ? 0 : names(c).some((x) => x.split(' ').some((w) => w.startsWith(q))) ? 1 : 2);
  return catalog
    .filter((c) => names(c).some((x) => x.includes(q)))
    .sort((a, b) => score(a) - score(b) || a.name.length - b.name.length)
    .slice(0, limit);
}
