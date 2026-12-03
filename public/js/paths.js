// Database paths. Kept apart from firebase.js so pages can name a path
// without downloading the Firebase SDK first.
// "aricles" (sic) is the key used in the live database,
// so the spelling stays until the data is migrated.
export const PATHS = {
  articles: "aricles",
  article: (id) => `aricles/${id}`,
  patients: "db/pt",
  patient: (id) => `db/pt/${id}`,
};
