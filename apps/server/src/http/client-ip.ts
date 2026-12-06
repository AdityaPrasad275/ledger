/**
 * The client address used to key rate limits.
 *
 * Fly Proxy stamps `Fly-Client-IP` with the address it actually saw on the
 * connection. `X-Forwarded-For` is not usable for this: Fly appends to
 * whatever the client sent, so its first entry is attacker-controlled and a
 * fresh fake value per request would give every attempt its own limit bucket.
 *
 * Local development has no proxy, so all requests share the "local" bucket.
 */
export function clientIp(headers: Headers): string {
  return headers.get("fly-client-ip")?.trim() || "local";
}
