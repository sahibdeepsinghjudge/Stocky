// Unit test for the paste-a-list parser, using the real catalog from LOCAL Supabase.
// Usage: node --env-file=.env.local scripts/test-parse-list.mjs
import assert from 'node:assert/strict';

import { parseList } from '../src/lib/parse-list.ts';
import { signUp, step } from './lib.mjs';

// The catalog is readable by signed-in users only.
const { sb } = await signUp('Parser');
const { data: catalog, error } = await sb.from('catalog_items').select('*');
assert.ifError(error);
assert.ok(catalog.length > 0);

const cases = [
  ['milk 2L', 'Milk', 2000],
  ['Eggs 1 dozen', 'Eggs', 12],
  ['atta 5kg', 'Atta', 5000],
  ['2 kg onions', 'Onions', 2000],
  ['- Doodh 500ml', 'Milk', 500],
  ['dahi', 'Curd', 1000],
  ['tomatoes 1.5 kg', 'Tomatoes', 1500],
  ['bread 2', 'Bread', 2],
  ['milk 2', 'Milk', 2000],
  ['3. surf 1kg', 'Detergent', 1000],
  ['maggi x2', 'Instant noodles', 2],
  ['eggs 2 packs', 'Eggs', 24],
  ['Kurkure 3', 'Kurkure', 3],
];

for (const [input, name, amount] of cases) {
  const [line] = parseList(input, catalog);
  assert.equal(line.name, name, `"${input}" → name`);
  assert.equal(line.amount, amount, `"${input}" → amount`);
}
step(`${cases.length} single lines parse to the right item and amount (units, Hindi names, packs, custom)`);

const whatsapp = 'Need:\nmilk 2L, eggs 12\n• atta 5kg\n\npyaz 2kg; tamatar 1kg';
const lines = parseList(whatsapp, catalog).filter((l) => l.item);
assert.deepEqual(lines.map((l) => l.name), ['Milk', 'Eggs', 'Atta', 'Onions', 'Tomatoes']);
step('A messy WhatsApp-style list splits on new lines, commas, bullets and semicolons');

console.log('\nAll parser checks passed.');
process.exit(0);
