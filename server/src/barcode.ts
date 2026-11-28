import type { Db } from "./db.js";
import { HttpError, nowIso, round1 } from "./util.js";

/** Nutrients for a fixed amount of product (per 100 g or per serving). */
export type Nutrients = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
};

export type Product = {
  code: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  quantity: string | null;
  servingLabel: string | null;
  servingGrams: number | null;
  per100g: Nutrients;
  perServing: Nutrients | null;
  nutriScore: "a" | "b" | "c" | "d" | "e" | null;
  novaGroup: 1 | 2 | 3 | 4 | null;
  source: "openfoodfacts";
};

/** Returns the raw Open Food Facts product object, or null when the barcode is unknown. */
export type ProductFetcher = (code: string) => Promise<Record<string, unknown> | null>;

const FIELDS = [
  "code",
  "product_name",
  "product_name_en",
  "generic_name",
  "brands",
  "image_front_small_url",
  "image_front_url",
  "quantity",
  "serving_size",
  "serving_quantity",
  "nutriments",
  "nutriscore_grade",
  "nova_group"
].join(",");

/**
 * Open Food Facts (openfoodfacts.org): free, open database of ~4M packaged foods.
 * They ask apps to send a descriptive User-Agent; set OFF_USER_AGENT to "YourApp/1.0 (contact)".
 */
export function openFoodFactsFetcher(opts: { baseUrl?: string; userAgent?: string; fetchImpl?: typeof fetch } = {}): ProductFetcher {
  const base = (opts.baseUrl || "https://world.openfoodfacts.org").replace(/\/$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  return async (code) => {
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v2/product/${code}?fields=${FIELDS}`, {
        headers: { "user-agent": opts.userAgent || "FoodLookup/1.0 (self-hosted app)", accept: "application/json" },
        signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw new HttpError(503, "The barcode database isn't reachable right now. Try again in a moment.");
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new HttpError(503, `The barcode database returned an error (${res.status}).`);
    const body = (await res.json()) as { status?: number; product?: Record<string, unknown> };
    return body.status === 1 && body.product ? body.product : null;
  };
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

function nutrientsFrom(n: Record<string, unknown>, suffix: "_100g" | "_serving"): Nutrients | null {
  let kcal = num(n[`energy-kcal${suffix}`]);
  if (kcal == null) {
    const kj = num(n[`energy-kj${suffix}`]) ?? num(n[`energy${suffix}`]);
    if (kj != null) kcal = kj / 4.184;
  }
  if (kcal == null) return null;
  // OFF stores sodium and salt in grams; salt = sodium x 2.5
  const sodiumG = num(n[`sodium${suffix}`]) ?? ((num(n[`salt${suffix}`]) ?? 0) / 2.5);
  return {
    calories: Math.round(kcal),
    protein: round1(num(n[`proteins${suffix}`]) ?? 0),
    carbs: round1(num(n[`carbohydrates${suffix}`]) ?? 0),
    fat: round1(num(n[`fat${suffix}`]) ?? 0),
    fiber: round1(num(n[`fiber${suffix}`]) ?? 0),
    sugar: round1(num(n[`sugars${suffix}`]) ?? 0),
    sodiumMg: Math.round(sodiumG * 1000)
  };
}

export function scale(n: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  return {
    calories: Math.round(n.calories * f),
    protein: round1(n.protein * f),
    carbs: round1(n.carbs * f),
    fat: round1(n.fat * f),
    fiber: round1(n.fiber * f),
    sugar: round1(n.sugar * f),
    sodiumMg: Math.round(n.sodiumMg * f)
  };
}

export function parseOffProduct(code: string, p: Record<string, unknown>): Product | null {
  const nutriments = (p.nutriments ?? {}) as Record<string, unknown>;
  const per100g = nutrientsFrom(nutriments, "_100g");
  if (!per100g) return null; // no usable nutrition facts
  const name = String(p.product_name || p.product_name_en || p.generic_name || "").trim() || "Unnamed product";
  const brand = typeof p.brands === "string" && p.brands.trim() ? p.brands.split(",")[0].trim() : null;
  const servingGrams = num(p.serving_quantity);
  const validServing = servingGrams != null && servingGrams > 0 && servingGrams < 2000 ? servingGrams : null;
  const perServing = nutrientsFrom(nutriments, "_serving") ?? (validServing ? scale(per100g, validServing) : null);
  const grade = typeof p.nutriscore_grade === "string" ? p.nutriscore_grade.toLowerCase() : "";
  const nova = num(p.nova_group);
  return {
    code,
    name: name.slice(0, 120),
    brand: brand?.slice(0, 60) ?? null,
    imageUrl: typeof p.image_front_small_url === "string" ? p.image_front_small_url : typeof p.image_front_url === "string" ? p.image_front_url : null,
    quantity: typeof p.quantity === "string" ? p.quantity.slice(0, 40) : null,
    servingLabel: typeof p.serving_size === "string" && p.serving_size.trim() ? p.serving_size.slice(0, 40) : null,
    servingGrams: validServing,
    per100g,
    perServing,
    nutriScore: (["a", "b", "c", "d", "e"].includes(grade) ? grade : null) as Product["nutriScore"],
    novaGroup: (nova && nova >= 1 && nova <= 4 ? nova : null) as Product["novaGroup"],
    source: "openfoodfacts"
  };
}

export function isBarcode(code: string) {
  return /^\d{8,14}$/.test(code);
}

const FOUND_TTL_MS = 30 * 86_400_000;
const MISSING_TTL_MS = 86_400_000;

/** Cached lookup: hits are kept 30 days, misses 1 day (products get added to OFF all the time). */
export async function lookupBarcode(db: Db, fetcher: ProductFetcher, code: string): Promise<Product | null> {
  if (!isBarcode(code)) throw new HttpError(400, "Barcodes are 8 to 14 digits.");
  const cached = (await db.one<{ found: number; product_json: string | null; fetched_at: string }>(
    "SELECT found, product_json, fetched_at FROM barcode_cache WHERE code = ?", code
  ));
  if (cached) {
    const age = Date.now() - Date.parse(cached.fetched_at);
    if (age < (cached.found ? FOUND_TTL_MS : MISSING_TTL_MS)) {
      return cached.found && cached.product_json ? (JSON.parse(cached.product_json) as Product) : null;
    }
  }
  const raw = await fetcher(code);
  const product = raw ? parseOffProduct(code, raw) : null;
  (await db.run(
    `INSERT INTO barcode_cache (code, found, product_json, fetched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (code) DO UPDATE SET found = excluded.found, product_json = excluded.product_json, fetched_at = excluded.fetched_at`,
    code, product ? 1 : 0, product ? JSON.stringify(product) : null, nowIso()
  ));
  return product;
}
