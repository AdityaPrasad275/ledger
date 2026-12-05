import { hashPassword } from "../auth/password.js";

const password = process.argv[2];

if (!password) {
  console.error("usage: pnpm --filter @ledger/server auth:hash <password>");
  process.exit(1);
}

console.log(hashPassword(password));
