/**
 * S.B. PUBLIC SCHOOL — Safe Cloudflare D1 Idempotent Initial Seed SQL Generator
 * Produces an idempotent `INSERT OR IGNORE` script WITHOUT sample/demo records or weak defaults.
 *
 * Usage:
 *   INITIAL_ADMIN_EMAIL="admin@sbpublicschool.in" INITIAL_ADMIN_PASSWORD="YourStrongPassword#123!" node scripts/seed_d1.mjs
 *   npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_seed.sql
 *   rm prisma/d1_seed.sql  # Remove immediately after executing; never commit!
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function sqlEscape(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function isStrongPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 12 &&
    password.length <= 128 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

async function hashPbkdf2(plain) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
      key,
      256
    )
  );
  return `$pbkdf2-sha256$100000$${Buffer.from(salt).toString('base64url')}$${Buffer.from(bits).toString('base64url')}`;
}

async function main() {
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@sbpublicschool.in')
    .trim()
    .toLowerCase();
  let password = process.env.INITIAL_ADMIN_PASSWORD?.trim() || '';

  if (isProd && !isStrongPassword(password)) {
    throw new Error(
      'INITIAL_ADMIN_PASSWORD (min 12 chars with upper, lower, digit, and symbol) is required for production D1 seed generation.'
    );
  }

  let generated = false;
  if (!password) {
    password = `Dev#${crypto.randomBytes(9).toString('base64url')}9!`;
    generated = true;
  } else if (!isStrongPassword(password)) {
    throw new Error('INITIAL_ADMIN_PASSWORD does not meet strong complexity rules.');
  }

  const passwordHash = await hashPbkdf2(password);
  const adminId = crypto.randomUUID();

  const statements = [
    `-- S.B. PUBLIC SCHOOL — Idempotent Cloudflare D1 Initial Seed (Do Not Commit)`,
    `INSERT OR IGNORE INTO "SchoolSettings" ("id", "updatedAt") VALUES ('settings-singleton', CURRENT_TIMESTAMP);`,
    `INSERT OR IGNORE INTO "AdminUser" ("id", "email", "passwordHash", "fullName", "role", "isActive", "tokenVersion", "mfaEnabled", "createdAt", "updatedAt") VALUES (${sqlEscape(adminId)}, ${sqlEscape(adminEmail)}, ${sqlEscape(passwordHash)}, 'School Administrator', 'SUPER_ADMIN', 1, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
  ];

  const outPath = path.resolve(process.cwd(), 'prisma/d1_seed.sql');
  fs.writeFileSync(outPath, `${statements.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });

  console.log(`Generated D1 seed SQL at prisma/d1_seed.sql for ${adminEmail}.`);
  console.log('Execute it against D1 and delete prisma/d1_seed.sql immediately afterward.');
  if (generated) {
    console.log(`Generated one-time dev password: ${password}`);
  }
}

main().catch((err) => {
  console.error('[D1 Seed Error]', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
