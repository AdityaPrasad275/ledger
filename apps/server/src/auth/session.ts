import { SignJWT, jwtVerify } from "jose";

const ALG = "HS256";
const ISSUER = "ledger";
const AUDIENCE = "ledger";
const TTL = "30d";

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export type VerifiedSession = {
  /** The user id. Tokens issued before multi-user carried the username here. */
  subject: string;
  username?: string;
};

export async function signSession(
  user: { id: string; username: string },
  secret: string,
): Promise<string> {
  return new SignJWT({ username: user.username })
    .setProtectedHeader({ alg: ALG })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(secretKey(secret));
}

export async function verifySession(
  token: string,
  secret: string,
): Promise<VerifiedSession | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    if (typeof payload.sub !== "string") return null;

    return {
      subject: payload.sub,
      username: typeof payload.username === "string" ? payload.username : undefined,
    };
  } catch {
    return null;
  }
}
