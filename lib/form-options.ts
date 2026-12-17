// Plain values shared by client forms and server validation. Keep schema code server-side.
export const languages = { mnw: "Mon", en: "English", my: "Burmese" };
export const maxArtwork = 5 * 1024 * 1024;
export const artworkTypes = ["image/jpeg", "image/png", "image/webp"];
export const ranges = {
  today:"Today", 7:"Last 7 days", 30:"Last 30 days", 90:"Last 90 days",
  all:"All time", custom:"Custom dates",
};
