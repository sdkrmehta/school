import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVENT_GALLERY_SECTIONS, HOME_GALLERY_PREVIEWS } from '../../src/data/eventGallery';
import { SCHOOL_CONFIG } from '../../src/config/school';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('Event Gallery & School Building Asset Integrity', () => {
  it('groups all 25 photos accurately across the 4 event folders', () => {
    expect(EVENT_GALLERY_SECTIONS.map((s) => s.slug)).toEqual([
      'independence-day',
      'mata-pita-pujan-divas',
      'saraswati-puja',
      'yoga-day',
    ]);

    const counts = Object.fromEntries(EVENT_GALLERY_SECTIONS.map((s) => [s.slug, s.photos.length]));
    expect(counts).toEqual({
      'independence-day': 5,
      'mata-pita-pujan-divas': 10,
      'saraswati-puja': 4,
      'yoga-day': 6,
    });
  });

  it('keeps each event section isolated to its own event directory with valid files on disk', () => {
    const seenImageUrls = new Set<string>();

    for (const section of EVENT_GALLERY_SECTIONS) {
      expect(section.title.length).toBeGreaterThan(3);
      expect(section.description.length).toBeGreaterThan(40);

      for (const photo of section.photos) {
        expect(photo.eventSlug).toBe(section.slug);
        expect(photo.imageUrl.startsWith(`/images/gallery/events/${section.slug}/`)).toBe(true);
        expect(photo.thumbnail.startsWith(`/images/gallery/events/${section.slug}/thumbs/`)).toBe(true);
        expect(photo.imageUrl).not.toContain('C:\\');

        expect(seenImageUrls.has(photo.imageUrl)).toBe(false);
        seenImageUrls.add(photo.imageUrl);

        expect(fs.existsSync(path.join(PUBLIC_DIR, photo.imageUrl))).toBe(true);
        expect(fs.existsSync(path.join(PUBLIC_DIR, photo.thumbnail))).toBe(true);
      }
    }
  });

  it('references existing WebP assets for homepage previews and the single school building', () => {
    for (const preview of HOME_GALLERY_PREVIEWS) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, preview.imageUrl))).toBe(true);
      expect(preview.href.startsWith('/gallery')).toBe(true);
    }

    const schoolImages = Object.values(SCHOOL_CONFIG.images.school);
    expect(schoolImages).toEqual(['/images/school/school-building.webp']);
    for (const schoolImg of schoolImages) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, schoolImg))).toBe(true);
    }
  });
});
