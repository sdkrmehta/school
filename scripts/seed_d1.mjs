/**
 * Generates an idempotent SQL seed file for Cloudflare D1 (`prisma/d1_seed.sql`).
 * Usage:
 *   INITIAL_ADMIN_PASSWORD="YourStrongPassword123!" node scripts/seed_d1.mjs
 *   npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_seed.sql
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function sqlEscape(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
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
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@sbpublicschool.in')
    .trim()
    .toLowerCase();
  let password = process.env.INITIAL_ADMIN_PASSWORD?.trim() || '';
  let generated = false;
  if (!password) {
    password = crypto.randomBytes(12).toString('base64url');
    generated = true;
  }

  const passwordHash = await hashPbkdf2(password);
  const adminId = crypto.randomUUID();

  const statements = [
    `-- S.B. PUBLIC SCHOOL — Idempotent Cloudflare D1 Initial Seed`,
    `INSERT OR IGNORE INTO "SchoolSettings" ("id", "updatedAt") VALUES ('settings-singleton', CURRENT_TIMESTAMP);`,
    `INSERT OR IGNORE INTO "AdminUser" ("id", "email", "passwordHash", "fullName", "role", "isActive", "tokenVersion", "createdAt", "updatedAt") VALUES (${sqlEscape(adminId)}, ${sqlEscape(adminEmail)}, ${sqlEscape(passwordHash)}, 'School Administrator', 'SUPER_ADMIN', 1, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
  ];

  const outPath = path.resolve(process.cwd(), 'prisma/d1_seed.sql');
  fs.writeFileSync(outPath, `${statements.join('\n')}\n`, 'utf8');

  console.log(`Generated D1 seed SQL at prisma/d1_seed.sql for ${adminEmail}`);
  if (generated) {
    console.log(`Generated one-time initial password: ${password}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
