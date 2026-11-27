/**
 * Generates purposeful, web-optimized WebP crops from the single school building
 * photograph (Gallery/School/school_pic.png) for different campus website placements.
 *
 * Run with: node scripts/process_school_building_images.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, 'Gallery', 'School', 'school_pic.png');
const OUT_DIR = path.join(ROOT, 'public', 'images', 'school');

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Missing source building photo: ${SOURCE}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const meta = await sharp(SOURCE).metadata();
  console.log(`Source school_pic.png: ${meta.width}x${meta.height}`);

  // 1. Wide campus & full single-building panorama (trims tiny bottom-right corner mark cleanly)
  await sharp(SOURCE)
    .extract({ left: 0, top: 0, width: 2560, height: 1440 })
    .resize(1600, 900, { fit: 'cover' })
    .webp({ quality: 86 })
    .toFile(path.join(OUT_DIR, 'school-campus-overview.webp'));

  // 2. Main building elevation view focusing on the two-story wing, entrance & rooftop signage
  await sharp(SOURCE)
    .extract({ left: 160, top: 200, width: 1710, height: 1140 })
    .resize(1200, 800, { fit: 'cover' })
    .webp({ quality: 86 })
    .toFile(path.join(OUT_DIR, 'school-building-facade.webp'));

  // 3. Courtyard & ground-level classroom veranda view showing the school signboard & open compound
  await sharp(SOURCE)
    .extract({ left: 1245, top: 220, width: 1500, height: 1000 })
    .resize(1200, 800, { fit: 'cover' })
    .webp({ quality: 86 })
    .toFile(path.join(OUT_DIR, 'school-courtyard-veranda.webp'));

  for (const name of [
    'school-campus-overview.webp',
    'school-building-facade.webp',
    'school-courtyard-veranda.webp',
  ]) {
    const outPath = path.join(OUT_DIR, name);
    const outMeta = await sharp(outPath).metadata();
    const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`Generated ${name}: ${outMeta.width}x${outMeta.height} (${sizeKb} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
