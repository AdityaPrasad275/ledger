import type { Context, ErrorHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { AppError } from "../errors.js";
import type { AppEnv } from "./middleware/require-auth.js";

function errorBody(error: AppError) {
  const body: {
    error: { code: string; message: string; details?: unknown };
  } = {
    error: { code: error.code, message: error.message },
  };

  if (error.details !== undefined) {
    body.error.details = error.details;
  }

  return body;
}

export function toErrorResponse(error: unknown, c: Context<AppEnv>) {
  if (error instanceof AppError) {
    return c.json(errorBody(error), error.status as ContentfulStatusCode);
  }

  console.error(error);
  return c.json(
    { error: { code: "INTERNAL", message: "Something went wrong." } },
    500,
  );
}

export const errorHandler: ErrorHandler<AppEnv> = (error, c) => toErrorResponse(error, c);
