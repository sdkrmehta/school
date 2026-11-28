/**
 * S.B. PUBLIC SCHOOL — Faculty Directory (12 Individually Identifiable Slots)
 *
 * HOW TO UPDATE A FACULTY MEMBER:
 * 1. Replace the matching image file under `public/images/placeholders/faculty/`
 *    (e.g., `faculty-01-placeholder.webp`) OR set `photo` to a new image path.
 * 2. Fill in `name`, `designation`, `subjectDepartment`, and optional `qualification` / `experience`.
 * 3. Set `featuredOnHome: true` on the 3–4 faculty members you want previewed on the homepage.
 *
 * Leave fields empty (`""`) until real details are supplied — components automatically
 * render clear placeholder labels without fabricating faculty information.
 */

export interface FacultyMember {
  /** Numbered internal identifier: Faculty 01 through Faculty 12 */
  id: string;
  slug: string;
  name: string;
  designation: string;
  subjectDepartment: string;
  qualification?: string;
  experience?: string;
  photo: string;
  photoAlt: string;
  featuredOnHome: boolean;
}

export const FACULTY_PLACEHOLDER_LABELS = {
  name: 'Enter Faculty Name',
  designation: 'Enter Designation',
  subjectDepartment: 'Enter Subject / Department',
  qualification: 'Enter Qualification (Optional)',
  experience: 'Enter Experience (Optional)',
} as const;

export const FACULTY_MEMBERS: readonly FacultyMember[] = [
  {
    id: 'Faculty 01',
    slug: 'faculty-01',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-01-placeholder.webp',
    photoAlt: 'Faculty 01 photograph placeholder',
    featuredOnHome: true,
  },
  {
    id: 'Faculty 02',
    slug: 'faculty-02',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-02-placeholder.webp',
    photoAlt: 'Faculty 02 photograph placeholder',
    featuredOnHome: true,
  },
  {
    id: 'Faculty 03',
    slug: 'faculty-03',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-03-placeholder.webp',
    photoAlt: 'Faculty 03 photograph placeholder',
    featuredOnHome: true,
  },
  {
    id: 'Faculty 04',
    slug: 'faculty-04',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-04-placeholder.webp',
    photoAlt: 'Faculty 04 photograph placeholder',
    featuredOnHome: true,
  },
  {
    id: 'Faculty 05',
    slug: 'faculty-05',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-05-placeholder.webp',
    photoAlt: 'Faculty 05 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 06',
    slug: 'faculty-06',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-06-placeholder.webp',
    photoAlt: 'Faculty 06 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 07',
    slug: 'faculty-07',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-07-placeholder.webp',
    photoAlt: 'Faculty 07 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 08',
    slug: 'faculty-08',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-08-placeholder.webp',
    photoAlt: 'Faculty 08 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 09',
    slug: 'faculty-09',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-09-placeholder.webp',
    photoAlt: 'Faculty 09 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 10',
    slug: 'faculty-10',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-10-placeholder.webp',
    photoAlt: 'Faculty 10 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 11',
    slug: 'faculty-11',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-11-placeholder.webp',
    photoAlt: 'Faculty 11 photograph placeholder',
    featuredOnHome: false,
  },
  {
    id: 'Faculty 12',
    slug: 'faculty-12',
    name: '',
    designation: '',
    subjectDepartment: '',
    qualification: '',
    experience: '',
    photo: '/images/placeholders/faculty/faculty-12-placeholder.webp',
    photoAlt: 'Faculty 12 photograph placeholder',
    featuredOnHome: false,
  },
] as const;

export const FEATURED_FACULTY: readonly FacultyMember[] = FACULTY_MEMBERS.filter(
  (member) => member.featuredOnHome
).slice(0, 4);
