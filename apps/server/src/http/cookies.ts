import type { Context } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";

export const SESSION_COOKIE = "ledger_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** The environment-dependent part of cookie policy. */
export type SessionCookieOptions = {
  secure: boolean;
};

export function setSessionCookie(
  c: Context,
  token: string,
  options: SessionCookieOptions,
): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: options.secure,
    sameSite: "Strict",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(c: Context, options: SessionCookieOptions): void {
  deleteCookie(c, SESSION_COOKIE, {
    path: "/",
    secure: options.secure,
    sameSite: "Strict",
  });
}
