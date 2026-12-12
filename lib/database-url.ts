export function databaseUrl(value = process.env.DATABASE_URL): string {
  const error = "Set DATABASE_URL to a PostgreSQL URL with a host and database name.";
  if (!value?.trim()) throw new Error(error);

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(error);
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    throw new Error(error);
  }
  return value;
}
