import type { Context } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";

export const SESSION_COOKIE = "ledger_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function setSessionCookie(c: Context, token: string, isProduction: boolean): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "Strict",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(c: Context, isProduction: boolean): void {
  deleteCookie(c, SESSION_COOKIE, {
    path: "/",
    secure: isProduction,
    sameSite: "Strict",
  });
}
