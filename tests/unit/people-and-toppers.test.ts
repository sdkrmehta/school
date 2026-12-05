import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHOOL_CONFIG } from '../../src/config/school';
import { PRINCIPAL_DATA } from '../../src/data/principal';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('Navigation, Principal & School Configuration Integrity', () => {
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
    expect(aboutNav?.href).toBe('/about');
    expect(aboutNav?.children).toBeUndefined();

    const academicsNav = SCHOOL_CONFIG.navigation.find((n) => n.label === 'Academics');
    expect(academicsNav?.children?.map((c) => c.label)).toEqual([
      'Academic Programmes',
      'Results & Achievements',
    ]);
    expect(academicsNav?.children?.map((c) => c.href)).toEqual([
      '/academics',
      '/academics/results-achievements',
    ]);
  });

  it('defines Principal profile with official name, photo, and welcome message', () => {
    expect(PRINCIPAL_DATA.designation).toBe('Principal');
    expect(PRINCIPAL_DATA.heading).toBe('Message from the Principal');
    expect(PRINCIPAL_DATA.name).toBe('Niraj Kumar Singh');
    expect(PRINCIPAL_DATA.photo).toBe('/images/school/principal.webp');
    expect(PRINCIPAL_DATA.messageParagraphs).toHaveLength(3);
    expect(PRINCIPAL_DATA.messageParagraphs[0]).toContain(
      'At S.B. Public School, we believe every child has unique potential.'
    );
    expect(PRINCIPAL_DATA.messageParagraphs[2]).toContain(
      'With the support of our dedicated teachers and parents, we look forward to building a bright future for every child.'
    );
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
});
