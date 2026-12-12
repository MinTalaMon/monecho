import { describe, expect, it } from "vitest";
import { profileSchema } from "../../lib/validations/profile";

const valid = { displayName: "မန်", username: "Mon_123", avatarUrl: "", biography: "", preferredLanguage: "mnw" };
describe("profile validation", () => {
  it("preserves Mon text and normalizes a handle", () => {
    expect(profileSchema.parse(valid)).toMatchObject({ displayName: valid.displayName, username: "mon_123" });
  });
  it.each([{ username: "x" }, { preferredLanguage: "unknown" }, { avatarUrl: "invalid" },
    { avatarUrl: "http://example.test/pic" }, { avatarUrl: "https://name:pw@example.test/pic" },
    { displayName: " " }, { biography: "x".repeat(501) }])("rejects invalid profile fields", (changes) => {
    expect(profileSchema.safeParse({ ...valid, ...changes }).success).toBe(false);
  });
});
