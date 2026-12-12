import { describe, expect, it } from "vitest";
import { databaseUrl } from "../../lib/database-url";

describe("PostgreSQL configuration", () => {
  it.each(["", " ", "invalid", "https://localhost/monecho", "postgres://localhost/"])(
    "rejects invalid input %j", (value) => {
      expect(() => databaseUrl(value)).toThrow(/^Set DATABASE_URL/);
    },
  );

  it("passes encoded credentials and connection options through unchanged", () => {
    const value = "postgresql://example:a%40b@127.0.0.1:5432/monecho?connect_timeout=3";
    expect(databaseUrl(value)).toBe(value);
  });
});
