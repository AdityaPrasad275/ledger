import type { MiddlewareHandler } from "hono";
import { ForbiddenError } from "../../errors.js";

/**
 * The web app is same-origin. A mutating request from another origin is a
 * red flag, so reject it before it reaches a handler.
 */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD") {
    await next();
    return;
  }

  const origin = c.req.header("origin");
  if (!origin) {
    await next();
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ForbiddenError("Bad origin.");
  }

  if (originHost !== new URL(c.req.url).host) {
    throw new ForbiddenError("Bad origin.");
  }

  await next();
};
