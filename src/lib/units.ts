export type Unit = 'g' | 'ml' | 'pcs';

const trim = (n: number) => String(Math.round(n * 10) / 10);

function noun(countNoun: string | null, n: number): string {
  if (!countNoun) return n === 1 ? 'pc' : 'pcs';
  const [one, many] = countNoun.split('|');
  return n === 1 ? one : (many ?? `${one}s`);
}

/** 1500 g → "1.5 kg", 2000 ml → "2 L", 6 pcs (egg) → "6 eggs" */
export function formatAmount(amount: number, unit: Unit, countNoun: string | null = null): string {
  if (unit === 'pcs') {
    const n = Math.round(amount * 10) / 10;
    return `${trim(n)} ${noun(countNoun, n)}`;
  }
  if (amount >= 1000) return `${trim(amount / 1000)} ${unit === 'g' ? 'kg' : 'L'}`;
  return `${Math.round(amount)} ${unit}`;
}
