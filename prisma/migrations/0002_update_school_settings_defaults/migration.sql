-- AlterTable
ALTER TABLE "SchoolSettings"
  ALTER COLUMN "establishedYear" SET DEFAULT 2016,
  ALTER COLUMN "pincode" SET DEFAULT '835225',
  ALTER COLUMN "primaryPhone" SET DEFAULT '+91 6204458202',
  ALTER COLUMN "secondaryPhone" SET DEFAULT '+91 7631085898',
  ALTER COLUMN "whatsappNumber" SET DEFAULT '+916204458202';

-- Update existing singleton settings row if present
UPDATE "SchoolSettings"
SET
  "establishedYear" = 2016,
  "pincode" = '835225',
  "primaryPhone" = '+91 6204458202',
  "secondaryPhone" = '+91 7631085898',
  "whatsappNumber" = '+916204458202',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'settings-singleton';
