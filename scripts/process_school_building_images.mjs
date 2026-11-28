/**
 * Converts the official single school building photograph (Gallery/School/school_pic.png)
 * into a web-optimized full-scene WebP asset without cropping or distorting proportions.
 *
 * Run with: node scripts/process_school_building_images.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, 'Gallery', 'School', 'school_pic.png');
const OUT_DIR = path.join(ROOT, 'public', 'images', 'school');
const LEGACY_FILES = [
  'school-campus-overview.webp',
  'school-building-facade.webp',
  'school-courtyard-veranda.webp',
];

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Missing source building photo: ${SOURCE}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const legacyFile of LEGACY_FILES) {
    const legacyPath = path.join(OUT_DIR, legacyFile);
    if (fs.existsSync(legacyPath)) {
      fs.unlinkSync(legacyPath);
    }
  }

  const meta = await sharp(SOURCE).metadata();
  console.log(`Source school_pic.png: ${meta.width}x${meta.height}`);

  const outPath = path.join(OUT_DIR, 'school-building.webp');
  await sharp(SOURCE)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 88 })
    .toFile(outPath);

  const outMeta = await sharp(outPath).metadata();
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Generated school-building.webp: ${outMeta.width}x${outMeta.height} (${sizeKb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
