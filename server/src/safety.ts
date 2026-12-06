import type { Db } from "./db.js";

export const REPORT_REASONS = ["spam", "nudity", "harassment", "violence", "unsafe_advice", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Content reported by this many different people is hidden from everyone but its author until reviewed. */
export const HIDE_AT_REPORTS = 3;

/** SQL that is true when a snap or comment has not been reported by enough people to hide. */
export const notHidden = (table: "snaps" | "comments", kind: "snap" | "comment") =>
  `(SELECT COUNT(*) FROM reports WHERE target_type = '${kind}' AND target_id = ${table}.id) < ${HIDE_AT_REPORTS}`;

/** Everyone the user blocked, and everyone who blocked the user: neither side sees the other. */
export async function blockedWith(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.all<{ id: string }>(
    "SELECT CASE WHEN blocker_id = ? THEN blocked_id ELSE blocker_id END AS id FROM blocks WHERE blocker_id = ? OR blocked_id = ?",
    userId, userId, userId
  );
  return new Set(rows.map((r) => r.id));
}

export async function isBlockedEitherWay(db: Db, a: string, b: string): Promise<boolean> {
  return Boolean(
    await db.one("SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)", a, b, b, a)
  );
}
