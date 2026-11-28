/**
 * Starter food database (per typical serving). Values are rounded averages from
 * public nutrition tables; good enough for quick logging and for the demo AI.
 * Swap for a full database (USDA FoodData Central, Open Food Facts) in production.
 */
export type Food = {
  id: string;
  name: string;
  aliases: string[];
  serving: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  micros: string[];
};

type Raw = [string, string, string[], string, number, number, number, number, number, number, number, number, string[]];

const RAW: Raw[] = [
  // id, name, aliases, serving, g, kcal, P, C, F, fiber, sugar, sodium, micros
  ["egg", "Boiled egg", ["egg", "eggs", "boiled egg"], "1 large", 50, 78, 6.3, 0.6, 5.3, 0, 0.6, 62, ["B12", "Choline", "Vitamin D"]],
  ["omelette", "Veggie omelette", ["omelette", "omelet"], "2 eggs", 140, 210, 14, 4, 15, 1, 2, 340, ["B12", "Vitamin A", "Choline"]],
  ["oats", "Oatmeal with milk", ["oats", "oatmeal", "porridge"], "1 bowl", 250, 290, 12, 45, 7, 6, 12, 120, ["Iron", "Magnesium", "Zinc"]],
  ["greek-yogurt", "Greek yogurt", ["greek yogurt", "yogurt", "yoghurt"], "1 cup", 200, 146, 20, 8, 4, 0, 7, 70, ["Calcium", "B12", "Probiotics"]],
  ["curd", "Curd (dahi)", ["curd", "dahi"], "1 bowl", 150, 92, 5, 7, 5, 0, 7, 70, ["Calcium", "Probiotics"]],
  ["banana", "Banana", ["banana", "bananas"], "1 medium", 118, 105, 1.3, 27, 0.4, 3.1, 14, 1, ["Potassium", "Vitamin B6", "Vitamin C"]],
  ["apple", "Apple", ["apple", "apples"], "1 medium", 182, 95, 0.5, 25, 0.3, 4.4, 19, 2, ["Vitamin C", "Fiber"]],
  ["mango", "Mango", ["mango"], "1 cup", 165, 99, 1.4, 25, 0.6, 2.6, 23, 2, ["Vitamin C", "Vitamin A", "Folate"]],
  ["berries", "Mixed berries", ["berries", "strawberries", "blueberries"], "1 cup", 150, 85, 1, 20, 0.5, 5, 13, 1, ["Vitamin C", "Antioxidants"]],
  ["orange", "Orange", ["orange", "oranges"], "1 medium", 131, 62, 1.2, 15, 0.2, 3.1, 12, 0, ["Vitamin C", "Folate"]],
  ["chicken-breast", "Grilled chicken breast", ["chicken", "chicken breast", "grilled chicken"], "150 g", 150, 248, 46, 0, 5.4, 0, 0, 110, ["B6", "Niacin", "Selenium"]],
  ["salmon", "Baked salmon", ["salmon", "fish"], "150 g", 150, 310, 34, 0, 18, 0, 0, 90, ["Omega-3", "Vitamin D", "B12"]],
  ["tuna", "Tuna (canned in water)", ["tuna"], "1 can", 120, 132, 29, 0, 1, 0, 0, 340, ["Selenium", "B12", "Niacin"]],
  ["paneer", "Paneer tikka", ["paneer", "paneer tikka", "cottage cheese"], "150 g", 150, 380, 26, 8, 27, 1, 4, 520, ["Calcium", "Phosphorus"]],
  ["tofu", "Stir-fried tofu", ["tofu"], "150 g", 150, 220, 20, 5, 13, 2, 1, 380, ["Calcium", "Iron", "Magnesium"]],
  ["rice", "Steamed white rice", ["rice", "white rice", "chawal"], "1 cup", 160, 205, 4.3, 45, 0.4, 0.6, 0, 2, ["Manganese"]],
  ["brown-rice", "Brown rice", ["brown rice"], "1 cup", 195, 216, 5, 45, 1.8, 3.5, 0.7, 10, ["Magnesium", "Manganese"]],
  ["quinoa", "Quinoa", ["quinoa"], "1 cup", 185, 222, 8, 39, 3.6, 5.2, 1.6, 13, ["Magnesium", "Iron", "Folate"]],
  ["roti", "Roti / chapati", ["roti", "chapati", "phulka"], "1 piece", 40, 120, 3.1, 18, 3.7, 2, 0.4, 120, ["Iron", "B vitamins"]],
  ["naan", "Butter naan", ["naan"], "1 piece", 90, 290, 8, 45, 9, 2, 3, 420, ["B vitamins"]],
  ["dal", "Dal tadka", ["dal", "daal", "lentils"], "1 bowl", 200, 230, 12, 30, 7, 8, 3, 480, ["Folate", "Iron", "Potassium"]],
  ["rajma", "Rajma (kidney bean curry)", ["rajma", "kidney beans"], "1 bowl", 200, 250, 12, 34, 7, 10, 4, 520, ["Folate", "Iron", "Potassium"]],
  ["chole", "Chole (chickpea curry)", ["chole", "chana", "chickpeas"], "1 bowl", 200, 280, 11, 36, 10, 10, 5, 560, ["Folate", "Iron", "Manganese"]],
  ["butter-chicken", "Butter chicken", ["butter chicken", "chicken curry"], "1 bowl", 250, 490, 32, 14, 34, 2, 8, 900, ["B6", "Vitamin A"]],
  ["biryani", "Chicken biryani", ["biryani"], "1 plate", 350, 620, 30, 75, 22, 3, 4, 1100, ["Niacin", "B6"]],
  ["dosa", "Masala dosa", ["dosa", "masala dosa"], "1 dosa", 200, 390, 8, 55, 15, 4, 3, 600, ["Potassium", "B vitamins"]],
  ["idli", "Idli with sambar", ["idli", "sambar"], "3 idli + sambar", 300, 300, 11, 58, 3, 6, 4, 650, ["Iron", "Folate"]],
  ["poha", "Poha", ["poha"], "1 plate", 200, 270, 5, 47, 7, 3, 3, 420, ["Iron", "Vitamin C"]],
  ["upma", "Upma", ["upma"], "1 plate", 200, 250, 6, 38, 8, 3, 2, 450, ["Iron"]],
  ["samosa", "Samosa", ["samosa"], "1 piece", 100, 260, 4, 30, 14, 2.5, 2, 420, ["Vitamin C"]],
  ["gulab-jamun", "Gulab jamun", ["gulab jamun"], "2 pieces", 80, 300, 4, 45, 12, 0.5, 38, 60, []],
  ["salad", "Green salad", ["salad", "green salad"], "1 bowl", 150, 60, 2, 9, 2, 3.5, 4, 120, ["Vitamin K", "Vitamin A", "Folate"]],
  ["broccoli", "Steamed broccoli", ["broccoli"], "1 cup", 156, 55, 3.7, 11, 0.6, 5.1, 2.2, 64, ["Vitamin C", "Vitamin K", "Folate"]],
  ["sweet-potato", "Roasted sweet potato", ["sweet potato"], "1 medium", 150, 135, 3, 31, 0.2, 5, 9.7, 70, ["Vitamin A", "Potassium"]],
  ["avocado-toast", "Avocado toast", ["avocado toast", "avocado"], "2 slices", 200, 380, 10, 38, 22, 11, 4, 480, ["Potassium", "Folate", "Vitamin E"]],
  ["toast", "Whole-wheat toast", ["toast", "bread", "brown bread"], "2 slices", 64, 160, 8, 27, 2.2, 4, 3, 290, ["Iron", "B vitamins"]],
  ["pb", "Peanut butter", ["peanut butter"], "2 tbsp", 32, 190, 7, 7, 16, 2, 3, 140, ["Vitamin E", "Magnesium"]],
  ["almonds", "Almonds", ["almonds", "nuts"], "a handful (28 g)", 28, 164, 6, 6, 14, 3.5, 1.2, 0, ["Vitamin E", "Magnesium"]],
  ["protein-shake", "Whey protein shake", ["protein shake", "whey", "shake"], "1 scoop + water", 35, 130, 25, 3, 2, 0, 2, 120, ["Calcium"]],
  ["milk", "Milk (2%)", ["milk"], "1 glass", 250, 125, 8, 12, 5, 0, 12, 110, ["Calcium", "Vitamin D", "B12"]],
  ["latte", "Caffe latte", ["latte", "coffee"], "1 medium", 360, 190, 12, 18, 7, 0, 17, 170, ["Calcium"]],
  ["chai", "Masala chai", ["chai", "tea"], "1 cup", 200, 110, 3, 16, 3.5, 0, 14, 50, ["Calcium"]],
  ["lassi", "Sweet lassi", ["lassi"], "1 glass", 250, 220, 7, 35, 6, 0, 32, 100, ["Calcium", "Probiotics"]],
  ["oj", "Orange juice", ["orange juice", "juice"], "1 glass", 250, 112, 1.7, 26, 0.5, 0.5, 21, 2, ["Vitamin C", "Folate"]],
  ["cola", "Cola", ["coke", "cola", "soda"], "1 can", 330, 140, 0, 39, 0, 0, 39, 45, []],
  ["pizza", "Pizza slice", ["pizza"], "1 large slice", 120, 300, 12, 36, 12, 2.5, 4, 640, ["Calcium"]],
  ["burger", "Cheeseburger", ["burger", "cheeseburger"], "1 burger", 220, 550, 28, 42, 29, 2, 9, 1050, ["B12", "Zinc", "Iron"]],
  ["fries", "French fries", ["fries", "chips"], "1 medium", 117, 365, 4, 48, 17, 4.4, 0.3, 245, ["Potassium"]],
  ["pasta", "Pasta bolognese", ["pasta", "spaghetti", "bolognese"], "1 plate", 350, 560, 28, 70, 18, 5, 9, 780, ["Iron", "B vitamins", "Lycopene"]],
  ["sushi", "Salmon sushi roll", ["sushi"], "8 pieces", 220, 350, 14, 52, 9, 2, 8, 800, ["Omega-3", "Iodine"]],
  ["burrito", "Chicken burrito", ["burrito"], "1 burrito", 300, 620, 34, 68, 22, 8, 4, 1300, ["Iron", "Folate"]],
  ["sandwich", "Turkey sandwich", ["sandwich", "sub"], "1 sandwich", 230, 420, 26, 44, 14, 5, 6, 1100, ["B vitamins"]],
  ["pancakes", "Pancakes with syrup", ["pancakes"], "3 pancakes", 230, 520, 11, 88, 13, 2, 38, 900, ["Calcium"]],
  ["cereal", "Cereal with milk", ["cereal", "cornflakes"], "1 bowl", 280, 260, 9, 46, 4, 2, 20, 320, ["Iron", "B vitamins", "Vitamin D"]],
  ["chocolate", "Milk chocolate", ["chocolate"], "1 bar (45 g)", 45, 235, 3.4, 26, 13, 1.5, 23, 35, ["Magnesium"]],
  ["cookies", "Cookies", ["cookie", "cookies", "biscuits"], "3 cookies", 45, 220, 2.5, 30, 10, 1, 15, 150, []],
  ["ice-cream", "Ice cream", ["ice cream"], "1 cup", 130, 270, 4.6, 31, 14, 0.9, 28, 105, ["Calcium"]],
  ["beer", "Beer", ["beer"], "1 pint", 473, 210, 2.2, 17, 0, 0, 0, 20, []],
  ["wine", "Red wine", ["wine"], "1 glass", 150, 125, 0.1, 3.8, 0, 0, 0.9, 6, ["Antioxidants"]],
  ["hummus", "Hummus with veggies", ["hummus"], "1 bowl", 150, 240, 8, 22, 14, 7, 3, 400, ["Folate", "Iron"]],
  ["smoothie-bowl", "Acai smoothie bowl", ["smoothie bowl", "acai", "smoothie"], "1 bowl", 350, 380, 7, 68, 10, 10, 40, 60, ["Vitamin C", "Antioxidants", "Potassium"]]
];

export const FOODS: Food[] = RAW.map(
  ([id, name, aliases, serving, grams, calories, protein, carbs, fat, fiber, sugar, sodiumMg, micros]) => ({
    id, name, aliases, serving, grams, calories, protein, carbs, fat, fiber, sugar, sodiumMg, micros
  })
);

export function searchFoods(query: string, limit = 20): Food[] {
  const q = query.trim().toLowerCase();
  if (!q) return FOODS.slice(0, limit);
  return FOODS.map((food) => {
    const hay = [food.name.toLowerCase(), ...food.aliases];
    let score = 0;
    for (const h of hay) {
      if (h === q) score = Math.max(score, 3);
      else if (h.startsWith(q)) score = Math.max(score, 2);
      else if (h.includes(q)) score = Math.max(score, 1);
    }
    return { food, score };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.food);
}

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, half: 0.5 };

/** Very small "2 eggs and a banana" parser used by the demo AI. */
export function matchFoodsInText(text: string): Array<{ food: Food; qty: number }> {
  const lower = ` ${text.toLowerCase()} `;
  const found: Array<{ food: Food; qty: number; start: number; end: number }> = [];
  for (const food of FOODS) {
    // Longest alias first so "butter chicken" wins over "chicken".
    const aliases = [...food.aliases].sort((a, b) => b.length - a.length);
    for (const alias of aliases) {
      const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
      const hit = re.exec(lower);
      if (!hit) continue;
      const before = lower.slice(Math.max(0, hit.index - 8), hit.index).trim().split(/\s+/).pop() ?? "";
      const qty = Number(before) || NUMBER_WORDS[before] || 1;
      found.push({ food, qty: Math.min(qty, 6), start: hit.index, end: hit.index + alias.length });
      break;
    }
  }
  // Drop matches nested inside a longer match ("chicken" inside "butter chicken").
  return found
    .filter((f) => !found.some((o) => o !== f && o.start <= f.start && o.end >= f.end && o.end - o.start > f.end - f.start))
    .map(({ food, qty }) => ({ food, qty }));
}
