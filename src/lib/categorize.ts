import type { CatalogItem } from '@/lib/catalog';
import type { Unit } from '@/lib/units';

// Sorts the shopping list into aisles. Catalog items carry their own category; anything typed
// by hand is matched on keywords (English + common Hindi names). Runs on the phone, no AI.

/** Aisle order: produce first (it's at the door), household stuff last. */
/** One emoji per aisle: shopping-list headers and pantry shelves. */
export const AISLE_EMOJI: Record<string, string> = {
  veggies: '🥬',
  fruits: '🍎',
  dairy: '🥛',
  staples: '🌾',
  spices: '🌶️',
  snacks: '🍪',
  drinks: '🧃',
  cleaning: '🧽',
  personal: '🧴',
  other: '🛒',
};

export const AISLE_ORDER = ['veggies', 'fruits', 'dairy', 'staples', 'spices', 'snacks', 'drinks', 'cleaning', 'personal', 'other'] as const;

const KEYWORDS: Record<string, string[]> = {
  veggies: [
    'onion', 'tomato', 'potato', 'aloo', 'pyaz', 'garlic', 'ginger', 'chilli', 'chili', 'mirch', 'coriander', 'dhania', 'mint', 'pudina',
    'lemon', 'cucumber', 'carrot', 'spinach', 'palak', 'methi', 'capsicum', 'cauliflower', 'gobi', 'cabbage', 'brinjal', 'baingan',
    'okra', 'bhindi', 'peas', 'matar', 'beans', 'lauki', 'gourd', 'karela', 'pumpkin', 'radish', 'mooli', 'beetroot', 'mushroom',
    'corn', 'broccoli', 'lettuce', 'sabzi', 'vegetable', 'veggie', 'curry leaves', 'drumstick', 'tinda', 'arbi', 'shakarkandi',
  ],
  fruits: [
    'apple', 'banana', 'kela', 'mango', 'aam', 'orange', 'santra', 'grape', 'papaya', 'pineapple', 'watermelon', 'melon', 'guava',
    'amrood', 'pomegranate', 'anar', 'kiwi', 'pear', 'chikoo', 'litchi', 'strawberr', 'berr', 'fruit', 'coconut', 'nariyal', 'dates', 'khajur',
  ],
  dairy: ['milk', 'doodh', 'curd', 'dahi', 'yogurt', 'yoghurt', 'paneer', 'butter', 'ghee', 'cheese', 'cream', 'malai', 'egg', 'anda', 'bread', 'pav', 'bun', 'lassi', 'buttermilk', 'chaas', 'tofu'],
  staples: [
    'atta', 'flour', 'rice', 'chawal', 'dal', 'daal', 'lentil', 'rajma', 'chole', 'chana', 'poha', 'suji', 'rava', 'besan', 'maida',
    'sugar', 'cheeni', 'jaggery', 'gur', 'salt', 'namak', 'oil', 'mustard oil', 'sunflower oil', 'olive oil', 'tel', 'oats', 'pasta', 'noodle', 'maggi', 'vermicelli', 'sevai',
    'daliya', 'millet', 'bajra', 'jowar', 'ragi', 'sooji', 'soya', 'cornflakes', 'muesli', 'honey', 'jam', 'ketchup', 'sauce', 'vinegar', 'pickle', 'achar',
  ],
  spices: [
    'masala', 'haldi', 'turmeric', 'jeera', 'cumin', 'mustard', 'rai', 'pepper', 'kali mirch', 'cardamom', 'elaichi', 'clove', 'laung',
    'cinnamon', 'dalchini', 'hing', 'asafoetida', 'ajwain', 'saunf', 'fennel', 'kasuri', 'bay leaf', 'tej patta', 'spice', 'red chilli powder',
  ],
  snacks: ['biscuit', 'cookie', 'chips', 'namkeen', 'bhujia', 'chocolate', 'chocolates', 'snack', 'cake', 'rusk', 'toast', 'popcorn', 'peanut', 'nuts', 'almond', 'badam', 'cashew', 'kaju', 'raisin', 'kishmish', 'dry fruit', 'makhana', 'candy', 'ice cream', 'papad', 'kurkure', 'lays', 'mathri', 'khakhra'],
  drinks: ['tea', 'chai', 'coffee', 'juice', 'cola', 'coke', 'pepsi', 'soda', 'water', 'drink', 'horlicks', 'bournvita', 'boost', 'sharbat', 'squash', 'rooh afza', 'green tea'],
  cleaning: [
    'detergent', 'surf', 'soap powder', 'dishwash', 'vim', 'pril', 'cleaner', 'harpic', 'lizol', 'colin', 'phenyl', 'bleach', 'scrub',
    'sponge', 'garbage bag', 'trash bag', 'bin bag', 'foil', 'cling', 'tissue', 'napkin', 'mop', 'broom', 'jhadu', 'freshener', 'mosquito', 'good knight', 'all out', 'agarbatti', 'matchbox', 'candle',
  ],
  personal: [
    'soap', 'shampoo', 'conditioner', 'toothpaste', 'toothbrush', 'brush', 'paste', 'face wash', 'facewash', 'lotion', 'face cream', 'deo',
    'deodorant', 'perfume', 'razor', 'shaving', 'sanitary', 'pad', 'diaper', 'wipes', 'cotton', 'handwash', 'hand wash', 'body wash',
    'hair oil', 'comb', 'sunscreen', 'vaseline', 'moisturiser', 'moisturizer', 'medicine', 'tablet', 'bandage', 'dettol', 'savlon',
  ],
};

// Longest keywords first, so "hair oil" wins over "oil" and "face wash" over "wash".
const RULES = Object.entries(KEYWORDS)
  .flatMap(([category, words]) => words.map((word) => ({ category, word })))
  .sort((a, b) => b.word.length - a.word.length);

/** Category for something typed by hand: "Bhindi" → veggies, "Vim bar" → cleaning. */
export function guessCategory(name: string): string {
  const n = ` ${name.toLowerCase()} `;
  // Match at a word start so "pad" doesn't catch "papad" and "tea" doesn't catch "steam".
  return RULES.find(({ word }) => n.includes(` ${word}`))?.category ?? 'other';
}

/** Category of a list row: the catalog's, else a keyword guess. */
export function categoryOf(row: { catalog_id: string | null; name: string }, catalog: CatalogItem[]): string {
  const fromCatalog = row.catalog_id ? catalog.find((c) => c.id === row.catalog_id)?.category : undefined;
  return fromCatalog ?? guessCategory(row.name);
}

/** How a hand-typed item is usually bought when no quantity was given. */
export function defaultPackFor(category: string): { unit: Unit; amount: number } {
  switch (category) {
    case 'veggies':
      return { unit: 'g', amount: 500 };
    case 'staples':
      return { unit: 'g', amount: 1000 };
    case 'spices':
      return { unit: 'g', amount: 100 };
    default:
      return { unit: 'pcs', amount: 1 };
  }
}

/** The same item in a different unit: switching resets to a sensible amount. */
export const UNIT_DEFAULTS: Record<Unit, number> = { pcs: 1, g: 500, ml: 1000 };

/** One tap of − / + on the list: whole pieces, or a sensible pack step for weight and volume. */
export function stepAmount(amount: number, unit: Unit, direction: 1 | -1): number {
  if (unit === 'pcs') return Math.max(1, Math.round(amount) + direction);
  // Step by the size of the range we're moving into: 50 g under 250, 250 g under 1 kg, then 500 g.
  const base = direction > 0 ? amount : amount - 1;
  const step = base < 250 ? 50 : base < 1000 ? 250 : 500;
  const next = direction > 0 ? Math.floor(amount / step) * step + step : Math.ceil(amount / step) * step - step;
  return Math.max(50, next);
}
