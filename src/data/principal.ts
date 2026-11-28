/**
 * S.B. PUBLIC SCHOOL — Principal Profile & Message Content
 *
 * HOW TO UPDATE:
 * 1. Replace `public/images/placeholders/principal/principal-photo-placeholder.webp`
 *    with the actual Principal portrait photo (or update `photo` path below).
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
  // Replace empty strings below with actual Principal details when available:
  name: '',
  designation: 'Principal',
  heading: 'Message from the Principal',
  schoolName: 'S.B. Public School, Sindri, Arki, Khunti',
  qualification: '',
  photo: '/images/placeholders/principal/principal-photo-placeholder.webp',
  photoAlt: "Principal's photograph placeholder — S.B. Public School",
  homepageExcerpt: '',
  messageParagraphs: [],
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
