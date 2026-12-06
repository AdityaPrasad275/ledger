/**
 * A node's path segment: lowercase, ASCII, hyphenated, at most 60 chars.
 *
 * The server stores this and the web previews it, so both call the one copy.
 * A name that reduces to nothing ("···", "  ") is not a valid node name; call
 * sites must treat an empty result as an error.
 */
export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
