// The person's own export (MU.5a, docs/handoffs/mu-contracts.md section 3.14): `GET /api/me/export` is a zip built in memory.
// The cap is on the bytes of photos and thumbnails (the text of a journal is small); over it the route answers 413
// `EXPORT_TOO_LARGE` and the operator exports the account to a directory with `seshatctl users export`.
export const ME_EXPORT_MAX_BYTES = 512 * 1024 * 1024;
