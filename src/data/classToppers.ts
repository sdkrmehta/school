/**
 * S.B. PUBLIC SCHOOL — Class Toppers / Academic Achievers Data
 *
 * STRUCTURE:
 * - 10 Classes: Pre-Nursery, Nursery, LKG, UKG, Class 1, Class 2, Class 3, Class 4, Class 5, Class 6
 * - 3 Topper Positions per class: 1st Position, 2nd Position, 3rd Position
 * - Total: 30 individually identifiable student topper placeholders
 *
 * HOW TO UPDATE A TOPPER RECORD:
 * 1. Replace the matching photo file under `public/images/placeholders/toppers/`
 *    (e.g., `class-5-1st.webp`) OR update `photo` with a new `/images/...` path.
 * 2. Fill in `studentName`, `percentageOrMarks`, and `academicYear` (e.g., "2025–2026").
 * 3. Optional: Set `featuredOnHome: true` on selected achievers once populated so they
 *    automatically appear in the Homepage "Our Academic Achievers" section.
 *
 * Empty strings keep the slot safely rendered as a clear placeholder template
 * (never shown as published results).
 */

export interface TopperClassInfo {
  slug: TopperClassSlug;
  name: string;
}

export type TopperClassSlug =
  | 'pre-nursery'
  | 'nursery'
  | 'lkg'
  | 'ukg'
  | 'class-1'
  | 'class-2'
  | 'class-3'
  | 'class-4'
  | 'class-5'
  | 'class-6';

export type TopperPosition = 1 | 2 | 3;

export interface TopperEntry {
  /** Global slot number 1..30 */
  slotNumber: number;
  /** Unique identifier: e.g. 'pre-nursery-1st' */
  id: string;
  classSlug: TopperClassSlug;
  className: string;
  position: TopperPosition;
  positionLabel: '1st Position' | '2nd Position' | '3rd Position';
  studentName: string;
  percentageOrMarks: string;
  academicYear: string;
  photo: string;
  photoAlt: string;
  featuredOnHome: boolean;
}

export const TOPPER_CLASSES: readonly TopperClassInfo[] = [
  { slug: 'pre-nursery', name: 'Pre-Nursery' },
  { slug: 'nursery', name: 'Nursery' },
  { slug: 'lkg', name: 'LKG' },
  { slug: 'ukg', name: 'UKG' },
  { slug: 'class-1', name: 'Class 1' },
  { slug: 'class-2', name: 'Class 2' },
  { slug: 'class-3', name: 'Class 3' },
  { slug: 'class-4', name: 'Class 4' },
  { slug: 'class-5', name: 'Class 5' },
  { slug: 'class-6', name: 'Class 6' },
] as const;

export const AVAILABLE_ACADEMIC_YEARS: readonly string[] = [
  '2025–2026',
  '2024–2025',
] as const;

export const TOPPER_PLACEHOLDER_LABELS = {
  photoLabel: 'Add Student Photograph',
  studentName: 'Enter Student Name',
  percentageOrMarks: 'Enter Percentage',
  academicYear: 'Academic Year Placeholder',
  pageIntro:
    'Recognizing academic dedication from Pre-Nursery to Class 6. Student topper photographs, names, percentages, and academic year details will be updated upon official examination result publication.',
  homepageEmptyMessage: 'Achievements will be updated soon.',
} as const;

export const CLASS_TOPPERS: readonly TopperEntry[] = [
  // ── 01. Pre-Nursery ──────────────────────────────────────────
  {
    slotNumber: 1,
    id: 'pre-nursery-1st',
    classSlug: 'pre-nursery',
    className: 'Pre-Nursery',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/pre-nursery-1st.webp',
    photoAlt: 'Pre-Nursery 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 2,
    id: 'pre-nursery-2nd',
    classSlug: 'pre-nursery',
    className: 'Pre-Nursery',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/pre-nursery-2nd.webp',
    photoAlt: 'Pre-Nursery 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 3,
    id: 'pre-nursery-3rd',
    classSlug: 'pre-nursery',
    className: 'Pre-Nursery',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/pre-nursery-3rd.webp',
    photoAlt: 'Pre-Nursery 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 02. Nursery ──────────────────────────────────────────────
  {
    slotNumber: 4,
    id: 'nursery-1st',
    classSlug: 'nursery',
    className: 'Nursery',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/nursery-1st.webp',
    photoAlt: 'Nursery 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 5,
    id: 'nursery-2nd',
    classSlug: 'nursery',
    className: 'Nursery',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/nursery-2nd.webp',
    photoAlt: 'Nursery 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 6,
    id: 'nursery-3rd',
    classSlug: 'nursery',
    className: 'Nursery',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/nursery-3rd.webp',
    photoAlt: 'Nursery 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 03. LKG ──────────────────────────────────────────────────
  {
    slotNumber: 7,
    id: 'lkg-1st',
    classSlug: 'lkg',
    className: 'LKG',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/lkg-1st.webp',
    photoAlt: 'LKG 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 8,
    id: 'lkg-2nd',
    classSlug: 'lkg',
    className: 'LKG',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/lkg-2nd.webp',
    photoAlt: 'LKG 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 9,
    id: 'lkg-3rd',
    classSlug: 'lkg',
    className: 'LKG',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/lkg-3rd.webp',
    photoAlt: 'LKG 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 04. UKG ──────────────────────────────────────────────────
  {
    slotNumber: 10,
    id: 'ukg-1st',
    classSlug: 'ukg',
    className: 'UKG',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/ukg-1st.webp',
    photoAlt: 'UKG 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 11,
    id: 'ukg-2nd',
    classSlug: 'ukg',
    className: 'UKG',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/ukg-2nd.webp',
    photoAlt: 'UKG 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 12,
    id: 'ukg-3rd',
    classSlug: 'ukg',
    className: 'UKG',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/ukg-3rd.webp',
    photoAlt: 'UKG 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 05. Class 1 ──────────────────────────────────────────────
  {
    slotNumber: 13,
    id: 'class-1-1st',
    classSlug: 'class-1',
    className: 'Class 1',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-1-1st.webp',
    photoAlt: 'Class 1 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 14,
    id: 'class-1-2nd',
    classSlug: 'class-1',
    className: 'Class 1',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-1-2nd.webp',
    photoAlt: 'Class 1 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 15,
    id: 'class-1-3rd',
    classSlug: 'class-1',
    className: 'Class 1',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-1-3rd.webp',
    photoAlt: 'Class 1 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 06. Class 2 ──────────────────────────────────────────────
  {
    slotNumber: 16,
    id: 'class-2-1st',
    classSlug: 'class-2',
    className: 'Class 2',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-2-1st.webp',
    photoAlt: 'Class 2 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 17,
    id: 'class-2-2nd',
    classSlug: 'class-2',
    className: 'Class 2',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-2-2nd.webp',
    photoAlt: 'Class 2 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 18,
    id: 'class-2-3rd',
    classSlug: 'class-2',
    className: 'Class 2',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-2-3rd.webp',
    photoAlt: 'Class 2 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 07. Class 3 ──────────────────────────────────────────────
  {
    slotNumber: 19,
    id: 'class-3-1st',
    classSlug: 'class-3',
    className: 'Class 3',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-3-1st.webp',
    photoAlt: 'Class 3 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 20,
    id: 'class-3-2nd',
    classSlug: 'class-3',
    className: 'Class 3',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-3-2nd.webp',
    photoAlt: 'Class 3 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 21,
    id: 'class-3-3rd',
    classSlug: 'class-3',
    className: 'Class 3',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-3-3rd.webp',
    photoAlt: 'Class 3 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 08. Class 4 ──────────────────────────────────────────────
  {
    slotNumber: 22,
    id: 'class-4-1st',
    classSlug: 'class-4',
    className: 'Class 4',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-4-1st.webp',
    photoAlt: 'Class 4 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 23,
    id: 'class-4-2nd',
    classSlug: 'class-4',
    className: 'Class 4',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-4-2nd.webp',
    photoAlt: 'Class 4 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 24,
    id: 'class-4-3rd',
    classSlug: 'class-4',
    className: 'Class 4',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-4-3rd.webp',
    photoAlt: 'Class 4 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 09. Class 5 ──────────────────────────────────────────────
  {
    slotNumber: 25,
    id: 'class-5-1st',
    classSlug: 'class-5',
    className: 'Class 5',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-5-1st.webp',
    photoAlt: 'Class 5 1st Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 26,
    id: 'class-5-2nd',
    classSlug: 'class-5',
    className: 'Class 5',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-5-2nd.webp',
    photoAlt: 'Class 5 2nd Position student photograph placeholder',
    featuredOnHome: false,
  },
  {
    slotNumber: 27,
    id: 'class-5-3rd',
    classSlug: 'class-5',
    className: 'Class 5',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-5-3rd.webp',
    photoAlt: 'Class 5 3rd Position student photograph placeholder',
    featuredOnHome: false,
  },

  // ── 10. Class 6 ──────────────────────────────────────────────
  {
    slotNumber: 28,
    id: 'class-6-1st',
    classSlug: 'class-6',
    className: 'Class 6',
    position: 1,
    positionLabel: '1st Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-6-1st.webp',
    photoAlt: 'Class 6 1st Position student photograph placeholder',
    featuredOnHome: true,
  },
  {
    slotNumber: 29,
    id: 'class-6-2nd',
    classSlug: 'class-6',
    className: 'Class 6',
    position: 2,
    positionLabel: '2nd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-6-2nd.webp',
    photoAlt: 'Class 6 2nd Position student photograph placeholder',
    featuredOnHome: true,
  },
  {
    slotNumber: 30,
    id: 'class-6-3rd',
    classSlug: 'class-6',
    className: 'Class 6',
    position: 3,
    positionLabel: '3rd Position',
    studentName: '',
    percentageOrMarks: '',
    academicYear: '',
    photo: '/images/placeholders/toppers/class-6-3rd.webp',
    photoAlt: 'Class 6 3rd Position student photograph placeholder',
    featuredOnHome: true,
  },
] as const;

export interface ClassToppersGroup {
  classInfo: TopperClassInfo;
  positions: TopperEntry[];
}

export const CLASS_TOPPERS_BY_CLASS: readonly ClassToppersGroup[] = TOPPER_CLASSES.map(
  (classInfo) => ({
    classInfo,
    positions: CLASS_TOPPERS.filter((entry) => entry.classSlug === classInfo.slug).sort(
      (a, b) => a.position - b.position
    ),
  })
);

export function isPopulatedTopper(entry: TopperEntry): boolean {
  return Boolean(entry.studentName.trim() && entry.percentageOrMarks.trim());
}

/**
 * Returns selected populated achievers for homepage display (prioritizing featured entries),
 * or an empty array if no official achiever entries have been published yet.
 */
export function getHomeFeaturedAchievers(limit = 3): TopperEntry[] {
  const populated = CLASS_TOPPERS.filter(isPopulatedTopper);
  if (populated.length === 0) return [];

  const featured = populated.filter((e) => e.featuredOnHome);
  const selected = featured.length >= limit ? featured : populated;
  return selected.slice(0, limit);
}
