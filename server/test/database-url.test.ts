import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDatabaseUrl } from "../src/db.js";

const url = (password: string) => `postgresql://postgres.abc:${password}@pooler.example.com:5432/postgres`;

describe("database connection string", () => {
  it("accepts passwords with characters that break plain URLs", () => {
    for (const password of ["Aa1*Bb?2&&Cc", "p#ss/word", "a@b:c%d e", "plain123"]) {
      const parsed = parseDatabaseUrl(url(password));
      assert.equal(decodeURIComponent(parsed.password), password);
      assert.equal(parsed.hostname, "pooler.example.com");
      assert.equal(parsed.port, "5432");
    }
  });

  it("leaves an already encoded password alone", () => {
    assert.equal(decodeURIComponent(parseDatabaseUrl(url("a%3Fb%26c")).password), "a?b&c");
  });

  it("never puts the password in the error", () => {
    assert.throws(
      () => parseDatabaseUrl("postgresql://u:topsecret@bad host:5432/db"),
      (error: Error) => !error.message.includes("topsecret") && !JSON.stringify(error).includes("topsecret")
    );
  });
});
