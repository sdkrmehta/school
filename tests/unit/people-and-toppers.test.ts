import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHOOL_CONFIG } from '../../src/config/school';
import { PRINCIPAL_DATA } from '../../src/data/principal';
import { FACULTY_MEMBERS, FEATURED_FACULTY } from '../../src/data/faculty';
import {
  CLASS_TOPPERS,
  CLASS_TOPPERS_BY_CLASS,
  TOPPER_CLASSES,
  getHomeFeaturedAchievers,
} from '../../src/data/classToppers';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('Navigation, Principal, Faculty & Class Toppers Integrity', () => {
  it('maintains top-level navigation items with required dropdown children', () => {
    const topLabels = SCHOOL_CONFIG.navigation.map((n) => n.label);
    expect(topLabels).toEqual([
      'Home',
      'About Us',
      'Academics',
      'Facilities',
      'Admissions',
      'Gallery',
      'Contact Us',
    ]);

    const aboutNav = SCHOOL_CONFIG.navigation.find((n) => n.label === 'About Us');
    expect(aboutNav?.children?.map((c) => c.label)).toEqual([
      'School Overview',
      "Principal's Message",
      'Our Faculty',
    ]);
    expect(aboutNav?.children?.map((c) => c.href)).toEqual([
      '/about',
      '/about/principal-message',
      '/about/our-faculty',
    ]);

    const academicsNav = SCHOOL_CONFIG.navigation.find((n) => n.label === 'Academics');
    expect(academicsNav?.children?.map((c) => c.label)).toEqual([
      'Academic Programmes',
      'Results & Achievements',
      'Class Toppers',
    ]);
    expect(academicsNav?.children?.map((c) => c.href)).toEqual([
      '/academics',
      '/academics/results-achievements',
      '/academics/class-toppers',
    ]);
  });

  it('defines Principal profile with official name and photo without fabricated message text', () => {
    expect(PRINCIPAL_DATA.designation).toBe('Principal');
    expect(PRINCIPAL_DATA.heading).toBe('Message from the Principal');
    expect(PRINCIPAL_DATA.name).toBe('Niraj Kumar Singh');
    expect(PRINCIPAL_DATA.photo).toBe('/images/school/principal.webp');
    expect(PRINCIPAL_DATA.messageParagraphs).toEqual([]);
    expect(fs.existsSync(path.join(PUBLIC_DIR, PRINCIPAL_DATA.photo))).toBe(true);
  });

  it('maintains verified central school configuration values', () => {
    expect(SCHOOL_CONFIG.establishedYear).toBe(2016);
    expect(SCHOOL_CONFIG.udiseCode).toBe('20230509904');
    expect(SCHOOL_CONFIG.address.pincode).toBe('835225');
    expect(SCHOOL_CONFIG.contact.phonePrimary).toBe('+91 6204458202');
    expect(SCHOOL_CONFIG.contact.phoneSecondary).toBe('+91 7631085898');
    expect(SCHOOL_CONFIG.curriculum).not.toMatch(/cbse/i);
    expect(SCHOOL_CONFIG.affiliationStatus).not.toMatch(/cbse/i);
    expect(fs.existsSync(path.join(PUBLIC_DIR, SCHOOL_CONFIG.images.logo))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, SCHOOL_CONFIG.images.favicon))).toBe(true);
  });

  it('defines exactly 12 numbered faculty placeholders (Faculty 01..12) with 3-4 featured', () => {
    expect(FACULTY_MEMBERS).toHaveLength(12);
    expect(FEATURED_FACULTY.length).toBeGreaterThanOrEqual(3);
    expect(FEATURED_FACULTY.length).toBeLessThanOrEqual(4);

    const photos = new Set<string>();
    FACULTY_MEMBERS.forEach((member, idx) => {
      const code = String(idx + 1).padStart(2, '0');
      expect(member.id).toBe(`Faculty ${code}`);
      expect(member.name).toBe('');
      expect(photos.has(member.photo)).toBe(false);
      photos.add(member.photo);
      expect(fs.existsSync(path.join(PUBLIC_DIR, member.photo))).toBe(true);
    });
  });

  it('defines 10 classes x 3 positions = 30 identifiable topper placeholders without fake results', () => {
    expect(TOPPER_CLASSES.map((c) => c.name)).toEqual([
      'Pre-Nursery',
      'Nursery',
      'LKG',
      'UKG',
      'Class 1',
      'Class 2',
      'Class 3',
      'Class 4',
      'Class 5',
      'Class 6',
    ]);

    expect(CLASS_TOPPERS).toHaveLength(30);
    expect(CLASS_TOPPERS_BY_CLASS).toHaveLength(10);

    const photoPaths = new Set<string>();
    for (const group of CLASS_TOPPERS_BY_CLASS) {
      expect(group.positions.map((p) => p.position)).toEqual([1, 2, 3]);
      for (const entry of group.positions) {
        expect(entry.classSlug).toBe(group.classInfo.slug);
        expect(entry.studentName).toBe('');
        expect(entry.percentageOrMarks).toBe('');
        expect(photoPaths.has(entry.photo)).toBe(false);
        photoPaths.add(entry.photo);
        expect(fs.existsSync(path.join(PUBLIC_DIR, entry.photo))).toBe(true);
      }
    }

    expect(getHomeFeaturedAchievers()).toEqual([]);
  });
});
