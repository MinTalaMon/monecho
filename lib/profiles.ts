import { getPool } from "./db";
import type { Profile } from "./validations/profile";

export async function readProfile(userId: string): Promise<Profile> {
  const result = await getPool().query<Profile>(
    `SELECT display_name AS "displayName", coalesce(username, '') AS username, biography,
            coalesce(avatar_url, '') AS "avatarUrl", preferred_language AS "preferredLanguage"
       FROM profiles WHERE user_id = $1`, [userId]);
  if (!result.rows[0]) throw new Error("Profile unavailable.");
  return result.rows[0];
}

export async function writeProfile(userId: string, profile: Profile) {
  const { displayName, avatarUrl, username, biography, preferredLanguage } = profile;
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query('UPDATE "user" SET name = $2, image = $3, "updatedAt" = now() WHERE id = $1',
      [userId, displayName, avatarUrl || null]);
    const result = await client.query(
      `UPDATE profiles SET display_name = $2, avatar_url = $3, username = $4, biography = $5,
              preferred_language = $6, updated_at = now() WHERE user_id = $1`,
      [userId, displayName, avatarUrl || null, username || null, biography, preferredLanguage]);
    if (result.rowCount !== 1) throw new Error("Profile unavailable.");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
