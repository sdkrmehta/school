/**
 * S.B. PUBLIC SCHOOL — Principal Profile & Message Content
 *
 * HOW TO UPDATE:
 * 1. Update `Gallery/School/principal.png` and run `node scripts/process_principal_image.mjs`
 *    to regenerate `public/images/school/principal.webp` (or update `photo` path below).
 * 2. Fill in `name`, `qualification`, `homepageExcerpt`, and `messageParagraphs`.
 * 3. Leave fields blank (`""` or `[]`) until official details are ready; UI components
 *    will display clear editable placeholder labels rather than fabricated details.
 */

export interface PrincipalProfile {
  name: string;
  designation: 'Principal';
  heading: string;
  schoolName: string;
  qualification: string;
  photo: string;
  photoAlt: string;
  homepageExcerpt: string;
  messageParagraphs: string[];
}

export const PRINCIPAL_DATA: PrincipalProfile = {
  // Official Principal profile details:
  name: 'Niraj Kumar Singh',
  designation: 'Principal',
  heading: 'Message from the Principal',
  schoolName: 'S.B. Public School, Sindri, Arki, Khunti',
  qualification: '',
  photo: '/images/school/principal.webp',
  photoAlt: 'Niraj Kumar Singh, Principal — S.B. Public School',
  homepageExcerpt:
    'At S.B. Public School, we believe every child has unique potential. Our mission is to provide quality education in a nurturing and disciplined environment that encourages academic excellence, creativity, confidence, and strong moral values.',
  messageParagraphs: [
    'At S.B. Public School, we believe every child has unique potential. Our mission is to provide quality education in a nurturing and disciplined environment that encourages academic excellence, creativity, confidence, and strong moral values.',
    'We are committed to helping our students become knowledgeable, responsible, and compassionate individuals who are prepared to face future challenges and contribute positively to society.',
    'With the support of our dedicated teachers and parents, we look forward to building a bright future for every child.',
  ],
};

export const PRINCIPAL_PLACEHOLDER_LABELS = {
  name: 'Enter Principal Name',
  qualification: 'Enter Principal Qualification (Optional)',
  homepageMessage:
    "Principal's message will be added here. Share the Principal's welcome note, academic vision for students, and message to parents and guardians.",
  fullPageParagraphs: [
    "[Paragraph 1 Placeholder — Add the Principal's opening welcome note for students, parents, and well-wishers of S.B. Public School.]",
    '[Paragraph 2 Placeholder — Share the school’s commitment to foundational learning, character discipline, and holistic student growth.]',
    '[Paragraph 3 Placeholder — Include the Principal’s encouragement to parents regarding partnership, attendance, and co-curricular participation.]',
  ],
} as const;
