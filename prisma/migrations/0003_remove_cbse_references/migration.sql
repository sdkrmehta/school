-- AlterTable
ALTER TABLE "SchoolSettings"
  ALTER COLUMN "affiliationStatus" SET DEFAULT 'Structured School Curriculum (Nursery to Class VIII)',
  ALTER COLUMN "boardName" SET DEFAULT '';

-- Clear legacy CBSE references in seeded settings, events, and documents if present
UPDATE "SchoolSettings"
SET
  "affiliationStatus" = 'Structured School Curriculum (Nursery to Class VIII)',
  "boardName" = '',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'settings-singleton';

UPDATE "Event"
SET
  "description" = 'Comprehensive annual examinations for Classes Nursery through Class VIII.',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'annual-examination-2025' AND "description" LIKE '%CBSE%';

DELETE FROM "PublicDocument"
WHERE "category" = 'AFFILIATION' AND "title" LIKE '%CBSE%';
