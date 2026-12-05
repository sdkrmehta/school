/**
 * S.B. PUBLIC SCHOOL — Hardened Database Seed Script
 * - Production safe: ONLY initializes SchoolSettings & initial SUPER_ADMIN account.
 * - Uses Argon2id password hashing on Node.js (or PBKDF2-100k when --pbkdf2 is passed).
 * - Requires strong password complexity in production and never overwrites existing admins.
 * - Sample routes, news, notices & placeholders are seeded ONLY in non-production when SEED_DEMO_DATA=true.
 */

import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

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

async function hashPasswordForSeed(plain, forcePbkdf2 = false) {
  if (!forcePbkdf2) {
    try {
      const argon2 = await import('argon2');
      return await argon2.hash(plain, {
        type: argon2.argon2id,
        memoryCost: 65_536,
        timeCost: 3,
        parallelism: 1,
      });
    } catch {
      // Fall back to PBKDF2 if native addon unavailable
    }
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
      keyMaterial,
      256
    )
  );
  return `$pbkdf2-sha256$100000$${Buffer.from(salt).toString('base64url')}$${Buffer.from(derived).toString('base64url')}`;
}

async function main() {
  const isProd = process.env.NODE_ENV === 'production';
  const forcePbkdf2 = process.argv.includes('--pbkdf2');
  const seedDemo = !isProd && process.env.SEED_DEMO_DATA === 'true';

  console.log('Seeding S.B. Public School Database...');

  // ── 1. School Settings Singleton ───────────────────────────
  await prisma.schoolSettings.upsert({
    where: { id: 'settings-singleton' },
    update: {},
    create: {
      id: 'settings-singleton',
      schoolName: 'S.B. PUBLIC SCHOOL',
      hindiName: 'एस.बी. पब्लिक स्कूल',
      tagLine: 'Shaping Futures, Building Character',
      establishedYear: 2016,
      affiliationStatus: 'Structured School Curriculum (Nursery to Class VIII)',
      boardName: '',
      addressLine1: 'Sindri, Arki',
      addressLine2: 'Khunti District',
      city: 'Khunti',
      district: 'Khunti',
      state: 'Jharkhand',
      pincode: '835225',
      primaryPhone: '+91 6204458202',
      secondaryPhone: '+91 7631085898',
      email: 'info@sbpublicschool.in',
      principalEmail: 'principal@sbpublicschool.in',
      admissionsEmail: 'admissions@sbpublicschool.in',
      officeHours: 'Monday – Saturday: 8:00 AM – 3:00 PM',
      academicSession: '2025-2026',
      activeGrades: 'Nursery to Class VIII',
      whatsappNumber: '+916204458202',
    },
  });
  console.log('✓ School Settings configured.');

  // ── 2. Initial Super Admin User (Non-Destructive) ──────────
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@sbpublicschool.in')
    .trim()
    .toLowerCase();
  const existingAdmin = await prisma.adminUser.findUnique({ where: { email: adminEmail } });

  if (existingAdmin) {
    console.log(`✓ Existing admin user preserved (${adminEmail}); credentials were not modified.`);
  } else {
    let initialPassword = process.env.INITIAL_ADMIN_PASSWORD?.trim() || '';
    if (isProd && !isStrongPassword(initialPassword)) {
      throw new Error(
        'INITIAL_ADMIN_PASSWORD (min 12 chars with uppercase, lowercase, digit, and symbol) is required when seeding a production administrator.'
      );
    }

    let generated = false;
    if (!initialPassword) {
      initialPassword = `Dev#${crypto.randomBytes(9).toString('base64url')}9!`;
      generated = true;
    } else if (!isStrongPassword(initialPassword)) {
      throw new Error(
        'INITIAL_ADMIN_PASSWORD does not meet minimum strength requirements (12+ chars, upper, lower, digit, symbol).'
      );
    }

    const passwordHash = await hashPasswordForSeed(initialPassword, forcePbkdf2);
    await prisma.adminUser.create({
      data: {
        email: adminEmail,
        fullName: 'School Administrator',
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
        passwordChangedAt: new Date(),
        passwordRehashedAt: new Date(),
      },
    });

    if (generated) {
      console.log(`✓ Initial development SUPER_ADMIN created: ${adminEmail}`);
      console.log(`  Generated one-time dev password: ${initialPassword}`);
    } else {
      console.log(
        `✓ Initial SUPER_ADMIN created: ${adminEmail} (enroll TOTP/Passkey MFA on first login).`
      );
    }
  }

  // ── 3. Development-Only Sample Data (Never in Production) ──
  if (!seedDemo) {
    console.log('✓ Demo/sample content skipped (set SEED_DEMO_DATA=true in non-production to populate sample content).');
    return;
  }

  const newsCount = await prisma.newsPost.count();
  if (newsCount === 0) {
    await prisma.newsPost.createMany({
      data: [
        {
          title: 'Admissions Announced for Academic Session 2025–26',
          slug: 'admissions-open-session-2025-26',
          summary:
            'S.B. Public School invites applications from Nursery to Class VIII for the upcoming academic session with day-scholar and residential hostel options.',
          content:
            'S.B. Public School, Sindri, Arki (Khunti) announces the commencement of admission enquiries for the 2025–26 academic year. Classes range from Pre-Primary (Nursery, LKG, UKG) to Middle School (Class I to Class VIII).',
          category: 'ACADEMIC',
          featuredImage: '/images/placeholders/academics/classroom-learning-placeholder.webp',
          isPublished: true,
          publishedAt: new Date('2025-01-10'),
          author: 'Admissions Office',
        },
      ],
    });
    console.log('✓ Development sample news seeded.');
  }
}

main()
  .catch((err) => {
    console.error('[Seed Error]', err instanceof Error ? err.message : 'unknown');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
