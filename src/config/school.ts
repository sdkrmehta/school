/**
 * S.B. PUBLIC SCHOOL — Central Institutional Configuration
 * Single Source of Truth for verified school details, navigation, and contact info.
 */

export interface NavItem {
  label: string;
  href: string;
  badge?: string;
  children?: { label: string; href: string; description?: string }[];
}

export const SCHOOL_CONFIG = {
  // ── 1. Identity ─────────────────────────────────────────────
  name: "S.B. PUBLIC SCHOOL",
  hindiName: "एस.बी. पब्लिक स्कूल",
  tagline: "Shaping Futures, Building Character",
  motto: "Knowledge, Discipline, Excellence",
  establishedYear: 2014,
  yearsOfExcellence: new Date().getFullYear() - 2014,
  gradeSpan: "Nursery to Class VIII",
  curriculum: "CBSE Curriculum",
  affiliationStatus: "Following Central Board of Secondary Education (CBSE) Guidelines",
  schoolType: "Co-Educational Day & Residential Middle School (Nursery to Class VIII)",

  // ── 2. Official Campus Location ─────────────────────────────
  address: {
    village: "Sindri",
    block: "Arki",
    district: "Khunti",
    state: "Jharkhand",
    pincode: "835210",
    country: "India",
    formatted: "Sindri, Block Arki, Khunti District, Jharkhand — 835210",
  },

  // ── 3. Contact Channels ─────────────────────────────────────
  contact: {
    phonePrimary: "+91 62000 00000",
    phoneSecondary: "+91 62000 00001",
    whatsapp: "+916200000000",
    emailGeneral: "info@sbpublicschool.in",
    emailAdmissions: "admissions@sbpublicschool.in",
    emailPrincipal: "principal@sbpublicschool.in",
    officeHours: "Monday to Saturday: 8:00 AM – 3:00 PM",
    visitingHours: "10:00 AM – 1:00 PM (Prior Appointment Recommended)",
  },

  // ── 4. Social Links ─────────────────────────────────────────
  socials: {
    facebook: "https://facebook.com/sbpublicschool.arki",
    youtube: "https://youtube.com/@sbpublicschool",
    whatsapp: "https://wa.me/916200000000",
    instagram: "https://instagram.com/sbpublicschool_official",
  },

  // ── 5. Current Academic Session ─────────────────────────────
  academic: {
    currentSession: "2025–2026",
    admissionStatus: "Admissions Open for Session 2025–26",
    classesOffered: [
      { name: "Pre-Primary", grades: "Nursery, LKG, UKG", ageGroup: "3 to 5 Years" },
      { name: "Primary Stage", grades: "Class I to Class V", ageGroup: "6 to 10 Years" },
      { name: "Middle School Stage", grades: "Class VI to Class VIII", ageGroup: "11 to 14 Years" },
    ],
  },

  // ── 6. Verified Facilities ──────────────────────────────────
  facilitiesSummary: [
    {
      title: "Hostel Facilities",
      href: "/facilities#hostel",
      icon: "Home",
      summary: "Disciplined residential boarding for boys and girls with clean dormitories, hygienic dining, and supervised evening study.",
    },
    {
      title: "School Bus Transportation",
      href: "/facilities#transport",
      icon: "Bus",
      summary: "Extensive rural bus fleet connecting Sindri, Arki, Khunti, and surrounding routes with trained staff and verified stops.",
    },
  ],

  // ── 7. Primary Navigation Menu ──────────────────────────────
  navigation: [
    { label: "Home", href: "/" },
    {
      label: "About Us",
      href: "/about",
      children: [
        { label: "Overview & History", href: "/about#history", description: "Established in 2014 in Sindri, Arki" },
        { label: "Vision & Values", href: "/about#vision", description: "Our foundational educational philosophy" },
        { label: "Principal's Message", href: "/about#principal", description: "Leadership guidance for parents" },
        { label: "Management & Staff", href: "/about#team", description: "Dedicated educators and support team" },
      ]
    },
    {
      label: "Academics",
      href: "/academics",
      children: [
        { label: "Curriculum Overview", href: "/academics#curriculum", description: "CBSE aligned holistic learning" },
        { label: "Educational Stages", href: "/academics#stages", description: "Nursery to Class VIII" },
        { label: "Teaching Methodology", href: "/academics#methodology", description: "Concept-based learning" },
        { label: "Assessment & Exams", href: "/academics#assessment", description: "Continuous and comprehensive evaluation" },
        { label: "Academic Calendar", href: "/academics#calendar", description: "Key terms, exams, and holidays" },
      ]
    },
    {
      label: "Facilities",
      href: "/facilities",
      children: [
        { label: "Hostel Facilities", href: "/facilities#hostel", description: "Residential boarding for boys and girls" },
        { label: "School Transportation", href: "/facilities#transport", description: "Safe bus service across Arki & Khunti routes" },
      ]
    },
    { label: "Admissions", href: "/admissions" },
    { label: "Gallery", href: "/gallery" },
    { label: "Public Disclosure", href: "/mandatory-disclosure" },
    { label: "Contact Us", href: "/contact" },
  ] as NavItem[],

  // ── 8. Image Assets Registry ────────────────────────────────
  images: {
    logo: "/images/branding/logo.png",
    favicon: "/favicon.png",
    school: {
      overview: "/images/school/school-campus-overview.webp",
      facade: "/images/school/school-building-facade.webp",
      courtyard: "/images/school/school-courtyard-veranda.webp",
    },
    placeholders: {
      campus: {
        hero: "/images/school/school-campus-overview.webp",
        building: "/images/school/school-building-facade.webp",
        entrance: "/images/school/school-courtyard-veranda.webp",
        ground: "/images/school/school-campus-overview.webp",
        classroom: "/images/placeholders/campus/classroom-general-placeholder.webp",
        adminOffice: "/images/placeholders/campus/admin-office-placeholder.webp",
      },
      academics: {
        prePrimary: "/images/placeholders/academics/pre-primary-placeholder.webp",
        primary: "/images/placeholders/academics/primary-placeholder.webp",
        middleSchool: "/images/placeholders/academics/middle-school-placeholder.webp",
        scienceLab: "/images/placeholders/academics/science-lab-placeholder.webp",
        computerLab: "/images/placeholders/academics/computer-lab-placeholder.webp",
        library: "/images/placeholders/academics/library-placeholder.webp",
      },
      gallery: {
        sportsDay: "/images/placeholders/gallery/sports-day-placeholder.webp",
        culturalMeet: "/images/placeholders/gallery/cultural-meet-placeholder.webp",
        scienceExhibition: "/images/placeholders/gallery/science-exhibition-placeholder.webp",
        independenceDay: "/images/placeholders/gallery/independence-day-placeholder.webp",
        classroomLearning: "/images/placeholders/gallery/classroom-learning-placeholder.webp",
      },
    }
  }
};
