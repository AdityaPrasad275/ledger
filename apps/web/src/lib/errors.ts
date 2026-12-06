/**
 * The message to show for a failed request: the server's own message when it
 * sent one, otherwise a fallback written at the call site.
 */
export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
