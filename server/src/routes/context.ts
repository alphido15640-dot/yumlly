import type { createAuth } from "../auth.js";
import type { ProductFetcher } from "../barcode.js";
import type { Db } from "../db.js";
import type { Notifier } from "../push.js";

export type Ctx = {
  db: Db;
  auth: ReturnType<typeof createAuth>;
  notifier: Notifier;
  productFetcher: ProductFetcher;
};
