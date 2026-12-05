import { SignJWT, jwtVerify } from "jose";

const ALG = "HS256";
const ISSUER = "ledger";
const AUDIENCE = "ledger";
const TTL = "30d";

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(username: string, secret: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: ALG })
    .setSubject(username)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(secretKey(secret));
}

export async function verifySession(
  token: string,
  secret: string,
): Promise<{ username: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    if (typeof payload.sub !== "string") return null;
    return { username: payload.sub };
  } catch {
    return null;
  }
}
