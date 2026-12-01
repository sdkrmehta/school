/**
 * S.B. PUBLIC SCHOOL — Database Seed Script
 * Pre-populates verified institutional data, admin account, routes, news, notices, and documents.
 */

import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding S.B. Public School Database...');

  // ── 1. School Settings Singleton ────────────────────────────
  await prisma.schoolSettings.upsert({
    where: { id: 'settings-singleton' },
    update: {},
    create: {
      id: 'settings-singleton',
      schoolName: 'S.B. PUBLIC SCHOOL',
      hindiName: 'एस.बी. पब्लिक स्कूल',
      tagLine: 'Shaping Futures, Building Character',
      establishedYear: 2014,
      affiliationStatus: 'Following CBSE Guidelines (Nursery to Class VIII)',
      boardName: 'CBSE',
      addressLine1: 'Sindri, Arki',
      addressLine2: 'Khunti District',
      city: 'Khunti',
      district: 'Khunti',
      state: 'Jharkhand',
      pincode: '835210',
      primaryPhone: '+91 62000 00000',
      secondaryPhone: '+91 62000 00001',
      email: 'info@sbpublicschool.in',
      principalEmail: 'principal@sbpublicschool.in',
      admissionsEmail: 'admissions@sbpublicschool.in',
      officeHours: 'Monday – Saturday: 8:00 AM – 3:00 PM',
      academicSession: '2025-2026',
      activeGrades: 'Nursery to Class VIII',
      whatsappNumber: '+916200000000',
    },
  });
  console.log('✓ School Settings configured.');

  // ── 2. Initial Admin User (Non-Destructive) ─────────────────
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@sbpublicschool.in').trim().toLowerCase();
  const existingAdmin = await prisma.adminUser.findUnique({ where: { email: adminEmail } });

  if (existingAdmin) {
    console.log(`✓ Existing admin user preserved (${adminEmail}); password was not modified.`);
  } else {
    let initialPassword = process.env.INITIAL_ADMIN_PASSWORD?.trim() || '';
    if (process.env.NODE_ENV === 'production' && initialPassword.length < 12) {
      throw new Error(
        'INITIAL_ADMIN_PASSWORD (minimum 12 characters) is required when seeding a new admin in production.'
      );
    }

    let generated = false;
    if (!initialPassword) {
      initialPassword = crypto.randomBytes(12).toString('base64url');
      generated = true;
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(initialPassword),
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
    const passwordHash = `$pbkdf2-sha256$100000$${Buffer.from(salt).toString('base64url')}$${Buffer.from(derived).toString('base64url')}`;
    await prisma.adminUser.create({
      data: {
        email: adminEmail,
        fullName: 'School Administrator',
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    if (generated) {
      console.log(`✓ Initial admin user created: ${adminEmail}`);
      console.log(`  Generated one-time dev password: ${initialPassword}`);
    } else {
      console.log(`✓ Initial admin user created: ${adminEmail} (password from INITIAL_ADMIN_PASSWORD).`);
    }
  }

  // ── 3. Bus Routes & Stops ───────────────────────────────────
  const routeCount = await prisma.busRoute.count();
  if (routeCount === 0) {
    await prisma.busRoute.create({
      data: {
        routeNumber: 'R-01',
        routeName: 'Arki – Sindri Main Campus',
        description: 'Covers Arki block market, primary junctions, and direct route to Sindri campus.',
        driverName: 'Verified Driver (Staff Transport)',
        driverPhone: '+91 98000 00001',
        vehicleNumber: 'JH-01-XX-0001',
        capacity: 40,
        morningStartTime: '07:15 AM',
        eveningDropTime: '03:45 PM',
        isActive: true,
        stops: {
          create: [
            { stopName: 'Arki Chowk', pickupTime: '07:15 AM', dropTime: '03:45 PM', stopOrder: 1, landmark: 'Near Block Office' },
            { stopName: 'Paharpur More', pickupTime: '07:30 AM', dropTime: '03:30 PM', stopOrder: 2, landmark: 'Bus Shelter' },
            { stopName: 'Sindri Entrance', pickupTime: '07:45 AM', dropTime: '03:15 PM', stopOrder: 3, landmark: 'Main Gate' },
          ],
        },
      },
    });

    await prisma.busRoute.create({
      data: {
        routeNumber: 'R-02',
        routeName: 'Khunti Border – Arki Sector',
        description: 'Servicing students from neighboring rural hubs and connecting link roads.',
        driverName: 'Verified Driver (Staff Transport)',
        driverPhone: '+91 98000 00002',
        vehicleNumber: 'JH-01-XX-0002',
        capacity: 35,
        morningStartTime: '07:00 AM',
        eveningDropTime: '04:00 PM',
        isActive: true,
        stops: {
          create: [
            { stopName: 'Tamar Link Junction', pickupTime: '07:05 AM', dropTime: '04:00 PM', stopOrder: 1, landmark: 'Junction Post' },
            { stopName: 'Balo More', pickupTime: '07:25 AM', dropTime: '03:40 PM', stopOrder: 2, landmark: 'Health Center' },
            { stopName: 'Sindri Campus Gate', pickupTime: '07:45 AM', dropTime: '03:15 PM', stopOrder: 3, landmark: 'Campus Porch' },
          ],
        },
      },
    });
    console.log('✓ Bus Routes & Stops seeded.');
  }

  // ── 4. News & Articles ──────────────────────────────────────
  const newsCount = await prisma.newsPost.count();
  if (newsCount === 0) {
    await prisma.newsPost.createMany({
      data: [
        {
          title: 'Admissions Announced for Academic Session 2025–26',
          slug: 'admissions-open-session-2025-26',
          summary: 'S.B. Public School invites applications from Nursery to Class VIII for the upcoming academic session with day-scholar and residential hostel options.',
          content: 'S.B. Public School, Sindri, Arki (Khunti) announces the commencement of admission enquiries for the 2025–26 academic year. Classes range from Pre-Primary (Nursery, LKG, UKG) to Middle School (Class I to Class VIII). Dedicated boarding facilities with wholesome dining and supervised evening tutorials are available for outstation learners.',
          category: 'ACADEMIC',
          featuredImage: '/images/placeholders/academics/classroom-learning-placeholder.webp',
          isPublished: true,
          publishedAt: new Date('2025-01-10'),
          author: 'Admissions Office',
        },
        {
          title: 'Annual Sports Day & Athletic Meet Celebrated with Great Enthusiasm',
          slug: 'annual-sports-day-celebration',
          summary: 'Students displayed exemplary sportsmanship across track and field events, relay races, and indigenous athletic challenges.',
          content: 'The Annual Sports Meet took place on the school campus sports ground. Students from all grades participated in sprints, high jump, volleyball matches, and cultural drills. Parents and community members gathered to applaud the young athletes.',
          category: 'SPORTS',
          featuredImage: '/images/placeholders/activities/students-sports-placeholder.webp',
          isPublished: true,
          publishedAt: new Date('2024-12-22'),
          author: 'Sports Committee',
        },
        {
          title: 'Science & Creative Arts Exhibition 2024–25',
          slug: 'science-and-arts-exhibition-2024',
          summary: 'Young scientists and artists exhibited working hydraulic models, eco-friendly irrigation prototypes, and traditional art.',
          content: 'Students from Classes IV to VIII showcased innovative projects on water conservation, solar power systems, and regional biodiversity. Faculty mentors commended the creativity and scientific temper demonstrated by all participants.',
          category: 'EVENT',
          featuredImage: '/images/placeholders/activities/science-exhibition-placeholder.webp',
          isPublished: true,
          publishedAt: new Date('2024-12-15'),
          author: 'Science Department',
        },
      ],
    });
    console.log('✓ News Posts seeded.');
  }

  // ── 5. Circulars & Official Notices ─────────────────────────
  const noticeCount = await prisma.notice.count();
  if (noticeCount === 0) {
    await prisma.notice.createMany({
      data: [
        {
          title: 'Admission Enrolment Schedule & Verification Procedure (2025–26)',
          slug: 'admission-schedule-2025-26',
          circularNumber: 'SBPS/ADM/2025/01',
          targetAudience: 'PARENTS',
          category: 'ACADEMIC',
          isImportant: true,
          isPublished: true,
          publishedAt: new Date(),
        },
        {
          title: 'Winter Vacation & Re-Opening Schedule Notice',
          slug: 'winter-vacation-schedule',
          circularNumber: 'SBPS/NOT/2024/18',
          targetAudience: 'ALL',
          category: 'HOLIDAY',
          isImportant: false,
          isPublished: true,
          publishedAt: new Date('2024-12-20'),
        },
        {
          title: 'Quarterly Parent-Teacher Meeting (PTM) for Classes Nursery to VIII',
          slug: 'parent-teacher-meeting-notice',
          circularNumber: 'SBPS/PTM/2024/04',
          targetAudience: 'PARENTS',
          category: 'ACADEMIC',
          isImportant: false,
          isPublished: true,
          publishedAt: new Date('2024-11-25'),
        },
      ],
    });
    console.log('✓ Notices seeded.');
  }

  // ── 6. Events Calendar ──────────────────────────────────────
  const eventCount = await prisma.event.count();
  if (eventCount === 0) {
    await prisma.event.createMany({
      data: [
        {
          title: 'Republic Day Celebration & Flag Hoisting',
          slug: 'republic-day-2025',
          description: 'Ceremonial flag hoisting, patriotic songs, and cultural presentations by primary and middle school students.',
          category: 'CELEBRATION',
          startDate: new Date('2025-01-26T08:30:00Z'),
          endDate: new Date('2025-01-26T11:30:00Z'),
          location: 'School Main Ground',
          image: '/images/placeholders/activities/school-event-placeholder.webp',
          isPublished: true,
        },
        {
          title: 'Annual Academic Assessment (Final Examinations)',
          slug: 'annual-examination-2025',
          description: 'Comprehensive annual examinations for Classes Nursery through Class VIII as per CBSE guidelines.',
          category: 'ACADEMIC',
          startDate: new Date('2025-03-05T08:30:00Z'),
          endDate: new Date('2025-03-20T12:30:00Z'),
          location: 'Academic Wings',
          image: '/images/placeholders/academics/classroom-learning-placeholder.webp',
          isPublished: true,
        },
      ],
    });
    console.log('✓ Events Calendar seeded.');
  }

  // ── 7. Mandatory Public Disclosure Documents ────────────────
  const docCount = await prisma.publicDocument.count();
  if (docCount === 0) {
    await prisma.publicDocument.createMany({
      data: [
        {
          title: 'CBSE Affiliation Status & Self-Certification Compliance',
          category: 'AFFILIATION',
          documentNumber: 'TODO_VERIFY',
          issuingAuthority: 'Central Board of Secondary Education',
          isVerified: false,
          isPublished: false,
        },
        {
          title: 'Society / Trust Registration Certificate',
          category: 'SOCIETY',
          documentNumber: 'TODO_VERIFY',
          issuingAuthority: 'Government of Jharkhand',
          isVerified: false,
          isPublished: false,
        },
        {
          title: 'Building Safety Certificate',
          category: 'BUILDING_SAFETY',
          documentNumber: 'TODO_VERIFY',
          issuingAuthority: 'PWD / Designated Engineer',
          isVerified: false,
          isPublished: false,
        },
        {
          title: 'Fire Safety Certificate',
          category: 'FIRE_SAFETY',
          documentNumber: 'TODO_VERIFY',
          issuingAuthority: 'Fire Services Department, Khunti',
          isVerified: false,
          isPublished: false,
        },
        {
          title: 'Water, Health & Sanitation Certificate',
          category: 'WATER_HEALTH',
          documentNumber: 'TODO_VERIFY',
          issuingAuthority: 'Public Health Engineering Department (PHED)',
          isVerified: false,
          isPublished: false,
        },
        {
          title: 'Annual Fee Structure Schedule (Session 2025–26)',
          category: 'FEE_STRUCTURE',
          documentNumber: 'SBPS/FEE/2025-26',
          issuingAuthority: 'School Managing Committee',
          isVerified: true,
          isPublished: true,
        },
        {
          title: 'Academic Calendar (Session 2025–26)',
          category: 'CALENDAR',
          documentNumber: 'SBPS/AC/2025-26',
          issuingAuthority: 'Academic Council',
          isVerified: true,
          isPublished: true,
        },
      ],
    });
    console.log('✓ Mandatory Public Disclosure Document records seeded.');
  }

  // ── 8. School Photo Gallery ─────────────────────────────────
  const galleryCount = await prisma.galleryImage.count();
  if (galleryCount === 0) {
    await prisma.galleryImage.createMany({
      data: [
        {
          title: 'Main Academic Campus View',
          caption: 'Spacious campus grounds in Sindri, Arki surrounded by peaceful natural greenery.',
          category: 'CAMPUS',
          imageUrl: '/images/placeholders/campus/school-building-placeholder.webp',
          thumbnail: '/images/placeholders/campus/school-building-placeholder.webp',
          altText: 'S.B. Public School campus building exterior',
          displayOrder: 1,
          isFeatured: true,
          isPublished: true,
        },
        {
          title: 'Interactive Classroom Teaching',
          caption: 'Engaging, student-centric classroom sessions with experienced teachers.',
          category: 'ACADEMICS',
          imageUrl: '/images/placeholders/academics/classroom-teaching-placeholder.webp',
          thumbnail: '/images/placeholders/academics/classroom-teaching-placeholder.webp',
          altText: 'Students learning in modern classroom',
          displayOrder: 2,
          isFeatured: true,
          isPublished: true,
        },
        {
          title: 'Campus Assembly Ground',
          caption: 'Open grounds for morning drills and national celebrations.',
          category: 'CAMPUS',
          imageUrl: '/images/placeholders/campus/ground-placeholder.webp',
          thumbnail: '/images/placeholders/campus/ground-placeholder.webp',
          altText: 'School campus assembly ground',
          displayOrder: 3,
          isFeatured: true,
          isPublished: true,
        },
        {
          title: 'Science Exploration Laboratory',
          caption: 'Hands-on practical demonstrations for physics, chemistry, and biology.',
          category: 'ACADEMICS',
          imageUrl: '/images/placeholders/academics/science-lab-placeholder.webp',
          thumbnail: '/images/placeholders/academics/science-lab-placeholder.webp',
          altText: 'Science laboratory with experimental charts',
          displayOrder: 4,
          isFeatured: true,
          isPublished: true,
        },
        {
          title: 'Athletic Meet & Track Events',
          caption: 'Annual sports day activities encouraging physical fitness and team spirit.',
          category: 'SPORTS',
          imageUrl: '/images/placeholders/activities/students-sports-placeholder.webp',
          thumbnail: '/images/placeholders/activities/students-sports-placeholder.webp',
          altText: 'Students competing in sports day athletics',
          displayOrder: 5,
          isFeatured: true,
          isPublished: true,
        },
        {
          title: 'Science Fair Working Models',
          caption: 'Hands-on practical models crafted by middle school science enthusiasts.',
          category: 'ACTIVITIES',
          imageUrl: '/images/placeholders/activities/science-exhibition-placeholder.webp',
          thumbnail: '/images/placeholders/activities/science-exhibition-placeholder.webp',
          altText: 'Student science exhibition demonstration',
          displayOrder: 6,
          isFeatured: true,
          isPublished: true,
        },
      ],
    });
    console.log('✓ Gallery Images seeded.');
  }

  console.log('\n✅ Database seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
