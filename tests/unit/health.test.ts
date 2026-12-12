import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../../app/api/health/db/route";
import { getPool } from "../../lib/db";

vi.mock("../../lib/db", () => ({ getPool: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("runs a database query before reporting availability", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ value: 1 }] });
  vi.mocked(getPool).mockReturnValue({ query } as unknown as ReturnType<typeof getPool>);
  const response = await GET();
  expect(query).toHaveBeenCalledWith("SELECT 1");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ database: "available" });
});

it("returns a generic, uncached 503 when PostgreSQL rejects the query", async () => {
  const query = vi.fn().mockRejectedValue(new Error("sensitive connection details"));
  vi.mocked(getPool).mockReturnValue({ query } as unknown as ReturnType<typeof getPool>);
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ database: "unavailable" });
});
