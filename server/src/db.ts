import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { MIGRATIONS } from "./schema.js";

export type Row = Record<string, unknown>;
type Param = string | number | boolean | Buffer | null | undefined;

type Result = { rows: Row[]; changes: number };
type Query = (sql: string, params?: unknown[]) => Promise<Result>;
type Exec = (sql: string) => Promise<void>;
type Driver = {
  query: Query;
  /** Runs a multi-statement script. */
  exec: Exec;
  transaction: <T>(fn: (query: Query, exec: Exec) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const INT8 = 20;
const NUMERIC = 1700;

/**
 * Parses a postgres:// string, percent-encoding the password when it was pasted with
 * characters such as ? # & / that would otherwise break the address. Error messages never
 * include the input, because it contains the database password.
 */
export function parseDatabaseUrl(connectionString: string): URL {
  const match = /^(postgres(?:ql)?:\/\/)([^:@\/]+):(.*)@([^@]+)$/.exec(connectionString.trim());
  let candidate = connectionString.trim();
  if (match) {
    const [, scheme, user, password, rest] = match;
    const alreadySafe = /^(?:[A-Za-z0-9\-._~!$'()*+,;=]|%[0-9A-Fa-f]{2})*$/.test(password);
    candidate = `${scheme}${user}:${alreadySafe ? password : encodeURIComponent(password)}@${rest}`;
  }
  try {
    return new URL(candidate);
  } catch {
    throw new Error("DATABASE_URL isn't a valid Postgres connection string. Copy it again from Supabase (Connect > Session pooler).");
  }
}

function postgresDriver(connectionString: string): Driver {
  pg.types.setTypeParser(INT8, Number);
  pg.types.setTypeParser(NUMERIC, Number);
  const url = parseDatabaseUrl(connectionString);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  // Supabase requires TLS. Its pooler certificate isn't in Node's trust store, so the
  // connection is encrypted but the chain is only verified when DATABASE_CA is provided.
  url.searchParams.delete("sslmode");
  const ca = process.env.DATABASE_CA;
  const pool = new pg.Pool({
    connectionString: url.toString(),
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
    max: Number(process.env.DATABASE_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000
  });
  pool.on("error", (err) => console.warn("[db] idle connection error:", err.message));
  const wrap =
    (client: pg.Pool | pg.PoolClient): Query =>
    async (sql, params) => {
      const r = await client.query(sql, params);
      return { rows: r.rows as Row[], changes: r.rowCount ?? 0 };
    };
  return {
    query: wrap(pool),
    exec: async (sql) => void (await pool.query(sql)),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(wrap(client), async (sql) => void (await client.query(sql)));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end()
  };
}

/** Embedded Postgres for local development and tests: no database server to install. */
function embeddedDriver(location: string): Driver {
  const memory = location === ":memory:";
  if (!memory) fs.mkdirSync(location, { recursive: true });
  const options = { parsers: { [INT8]: Number, [NUMERIC]: Number } };
  const lite = memory ? new PGlite(options) : new PGlite(location, options);
  return {
    query: async (sql, params) => {
      const r = await lite.query<Row>(sql, params);
      return { rows: r.rows, changes: r.affectedRows ?? 0 };
    },
    exec: async (sql) => void (await lite.exec(sql)),
    transaction<T>(fn: (query: Query, exec: Exec) => Promise<T>) {
      return lite.transaction((tx) =>
        fn(
          async (sql, params) => {
            const r = await tx.query<Row>(sql, params);
            return { rows: r.rows, changes: r.affectedRows ?? 0 };
          },
          async (sql) => void (await tx.exec(sql))
        )
      ) as Promise<T>;
    },
    close: () => lite.close()
  };
}

/** Rewrites `?` placeholders to Postgres `$n` and normalises values. */
function prepare(sql: string, params: Param[]): [string, unknown[]] {
  let n = 0;
  const text = sql.replace(/\?/g, () => `$${++n}`);
  const values = params.map((v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v));
  return [text, values];
}

export class Db {
  private driver: Driver;
  private current = new AsyncLocalStorage<Query>();
  /** Resolves once the schema is migrated. Every query waits for it. */
  readonly ready: Promise<void>;

  /** A postgres:// URL, a directory for the embedded database, or ":memory:". */
  constructor(location: string) {
    this.driver = /^postgres(ql)?:\/\//.test(location) ? postgresDriver(location) : embeddedDriver(location);
    this.ready = this.migrate();
    this.ready.catch(() => undefined); // surfaced by the first query
  }

  private async migrate() {
    await this.driver.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)");
    for (let v = 1; v <= MIGRATIONS.length; v++) {
      await this.driver.transaction(async (query, exec) => {
        await query("SELECT pg_advisory_xact_lock(727274)"); // one instance migrates at a time
        const done = await query("SELECT 1 FROM schema_migrations WHERE version = $1", [v]);
        if (done.rows.length) return;
        await exec(MIGRATIONS[v - 1]);
        await query("INSERT INTO schema_migrations (version) VALUES ($1)", [v]);
      });
    }
  }

  private async query(sql: string, params: Param[]): Promise<Result> {
    await this.ready;
    const [text, values] = prepare(sql, params);
    return (this.current.getStore() ?? this.driver.query)(text, values);
  }

  async one<T = Row>(sql: string, ...params: Param[]): Promise<T | undefined> {
    return (await this.query(sql, params)).rows[0] as T | undefined;
  }

  async all<T = Row>(sql: string, ...params: Param[]): Promise<T[]> {
    return (await this.query(sql, params)).rows as T[];
  }

  async run(sql: string, ...params: Param[]): Promise<{ changes: number }> {
    return { changes: (await this.query(sql, params)).changes };
  }

  /** Every db call made inside `fn` runs on the same transaction. */
  async tx<T>(fn: () => Promise<T>): Promise<T> {
    await this.ready;
    return this.driver.transaction((query) => this.current.run(query, fn));
  }

  /** A random secret created once and shared by every server instance. */
  async secret(name: string): Promise<string> {
    await this.run(
      "INSERT INTO app_secrets (name, value) VALUES (?, ?) ON CONFLICT (name) DO NOTHING",
      name,
      crypto.randomBytes(48).toString("hex")
    );
    return (await this.one<{ value: string }>("SELECT value FROM app_secrets WHERE name = ?", name))!.value;
  }

  async close() {
    await this.ready.catch(() => undefined);
    await this.driver.close();
  }
}
