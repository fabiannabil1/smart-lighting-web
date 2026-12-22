import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw) {
  console.error('Pakai: npm run hash-password -- "password-anda"');
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 12);
console.log("Untuk Vercel (Environment Variables):");
console.log(`  DASH_PASSWORD_HASH=${hash}`);
console.log("Untuk .env.local ($ di-escape):");
console.log(`  DASH_PASSWORD_HASH=${hash.replace(/\$/g, "\\$")}`);
