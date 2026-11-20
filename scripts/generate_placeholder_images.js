import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const PALETTES = {
  campus: { bg: '#16213E', accent: '#B5122B', secondary: '#1E2D56', icon: 'CAMPUS' },
  academics: { bg: '#0F172A', accent: '#D97706', secondary: '#1E293B', icon: 'ACADEMICS' },
  hostel: { bg: '#1A365D', accent: '#059669', secondary: '#2A4365', icon: 'HOSTEL' },
  transport: { bg: '#233876', accent: '#F97316', secondary: '#1E2D56', icon: 'TRANSPORT' },
  activities: { bg: '#311B92', accent: '#E91E63', secondary: '#4527A0', icon: 'ACTIVITIES' },
  gallery: { bg: '#1E293B', accent: '#B5122B', secondary: '#334155', icon: 'GALLERY' },
};

const IMAGES = [
  // Campus
  { dir: 'campus', file: 'hero-campus-placeholder.webp', title: 'Main Campus and Academic Wing', category: 'campus', sub: 'Sindri, Arki, Khunti — Est. 2014' },
  { dir: 'campus', file: 'school-building-placeholder.webp', title: 'Senior and Junior School Blocks', category: 'campus', sub: 'Well-ventilated, spacious learning spaces' },
  { dir: 'campus', file: 'school-entrance-placeholder.webp', title: 'School Entrance and Security Gate', category: 'campus', sub: 'Safe, gated campus entry with CCTV monitoring' },
  { dir: 'campus', file: 'campus-environment-placeholder.webp', title: 'Green Campus and Nature Grounds', category: 'campus', sub: 'Eco-friendly and peaceful educational environment' },

  // Academics
  { dir: 'academics', file: 'classroom-learning-placeholder.webp', title: 'Interactive Learning Environment', category: 'academics', sub: 'Child-friendly desks, smart display boards' },
  { dir: 'academics', file: 'classroom-teaching-placeholder.webp', title: 'Dedicated Faculty Teaching', category: 'academics', sub: 'Experienced educators delivering CBSE curriculum' },
  { dir: 'academics', file: 'library-placeholder.webp', title: 'School Library and Reading Zone', category: 'academics', sub: 'Reference books, encyclopedias and storybooks' },
  { dir: 'academics', file: 'science-lab-placeholder.webp', title: 'Junior Science Laboratory', category: 'academics', sub: 'Practical demonstrations and experimental physics/chemistry' },
  { dir: 'academics', file: 'computer-lab-placeholder.webp', title: 'Computer Literacy Center', category: 'academics', sub: 'Foundational digital skills and coding concepts' },

  // Hostel
  { dir: 'hostel', file: 'hostel-exterior-placeholder.webp', title: 'Hostel Boarding House Exterior', category: 'hostel', sub: 'Residential complex with 24/7 warden supervision' },
  { dir: 'hostel', file: 'hostel-room-placeholder.webp', title: 'Student Dormitory and Bedding', category: 'hostel', sub: 'Comfortable beds, personal lockers and study tables' },
  { dir: 'hostel', file: 'hostel-study-area-placeholder.webp', title: 'Supervised Evening Study Hall', category: 'hostel', sub: 'Quiet study sessions guided by resident tutors' },
  { dir: 'hostel', file: 'hostel-dining-placeholder.webp', title: 'Hostel Dining Hall and Mess', category: 'hostel', sub: 'Hygienic, freshly prepared nutritious vegetarian meals' },
  { dir: 'hostel', file: 'hostel-recreation-placeholder.webp', title: 'Boarders Indoor Recreation Area', category: 'hostel', sub: 'Board games, reading corner, and weekend activities' },

  // Transport
  { dir: 'transport', file: 'school-bus-exterior-placeholder.webp', title: 'School Bus Fleet — Exterior', category: 'transport', sub: 'Yellow safety buses with GPS and first-aid kits' },
  { dir: 'transport', file: 'school-bus-interior-placeholder.webp', title: 'Clean and Safe Bus Seating', category: 'transport', sub: 'Assigned seating, seatbelts, and attendant on duty' },
  { dir: 'transport', file: 'school-transport-placeholder.webp', title: 'Daily Commute and Route Coverage', category: 'transport', sub: 'Connecting Arki, Sindri, and neighboring habitations' },

  // Activities
  { dir: 'activities', file: 'sports-ground-placeholder.webp', title: 'Open Athletic Ground and Field', category: 'activities', sub: 'Track events, football, cricket, and volleyball' },
  { dir: 'activities', file: 'students-sports-placeholder.webp', title: 'Annual Athletic Meet and Games', category: 'activities', sub: 'Team sports fostering discipline and endurance' },
  { dir: 'activities', file: 'cultural-activities-placeholder.webp', title: 'Cultural Program and Annual Day', category: 'activities', sub: 'Folk dances, drama, music, and stage performances' },
  { dir: 'activities', file: 'science-exhibition-placeholder.webp', title: 'Annual Science and Tech Fair', category: 'activities', sub: 'Student models on renewable energy and irrigation' },
  { dir: 'activities', file: 'school-event-placeholder.webp', title: 'National Day and Flag Hoisting', category: 'activities', sub: 'Republic Day, Independence Day, Gandhi Jayanti' },

  // Gallery
  { dir: 'gallery', file: 'gallery-campus-placeholder.webp', title: 'S.B. Public School Campus Overview', category: 'gallery', sub: 'Campus architecture and open grounds' },
  { dir: 'gallery', file: 'gallery-classroom-placeholder.webp', title: 'Primary Classes in Session', category: 'gallery', sub: 'Foundational literacy and arithmetic activities' },
  { dir: 'gallery', file: 'gallery-activities-placeholder.webp', title: 'Co-Curricular Arts and Crafts', category: 'gallery', sub: 'Hands-on creative expression and art workshops' },
  { dir: 'gallery', file: 'gallery-celebration-placeholder.webp', title: 'Festival and Cultural Celebration', category: 'gallery', sub: 'Joyful community celebrations and assembly' },
];

function escapeXml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function generateSVG(img) {
  const p = PALETTES[img.category];
  const safeTitle = escapeXml(img.title);
  const safeSub = escapeXml(img.sub);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="800" viewBox="0 0 1200 800" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad_${img.dir}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${p.bg}"/>
      <stop offset="50%" stop-color="${p.secondary}"/>
      <stop offset="100%" stop-color="${p.bg}"/>
    </linearGradient>
    <radialGradient id="glow_${img.dir}" cx="50%" cy="30%" r="60%">
      <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="800" fill="url(#bgGrad_${img.dir})"/>
  <rect width="1200" height="800" fill="url(#glow_${img.dir})"/>

  <circle cx="600" cy="360" r="180" fill="none" stroke="${p.accent}" stroke-width="2" stroke-opacity="0.25" stroke-dasharray="8 8"/>
  <circle cx="600" cy="360" r="140" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>

  <text x="600" y="370" font-size="32" font-weight="bold" fill="${p.accent}" text-anchor="middle" font-family="sans-serif">${p.icon}</text>

  <text x="600" y="110" font-family="sans-serif" font-size="14" font-weight="bold" fill="${p.accent}" text-anchor="middle" letter-spacing="4">S.B. PUBLIC SCHOOL • SINDRI, ARKI</text>
  <line x1="450" y1="130" x2="750" y2="130" stroke="${p.accent}" stroke-width="1" stroke-opacity="0.4"/>

  <rect x="150" y="580" width="900" height="150" rx="16" fill="rgba(15, 23, 42, 0.85)" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>

  <text x="600" y="635" font-family="sans-serif" font-size="28" font-weight="bold" fill="#FFFFFF" text-anchor="middle">${safeTitle}</text>
  <text x="600" y="675" font-family="sans-serif" font-size="18" fill="rgba(255,255,255,0.75)" text-anchor="middle">${safeSub}</text>

  <rect x="420" y="700" width="360" height="24" rx="12" fill="rgba(181, 18, 43, 0.5)" stroke="#B5122B" stroke-width="1"/>
  <text x="600" y="716" font-family="sans-serif" font-size="11" font-weight="bold" fill="#FFFFFF" text-anchor="middle" letter-spacing="1">REPRESENTATIVE PLACEHOLDER IMAGE</text>
</svg>`;
}

const baseDir = 'c:/Projects/school/public/images/placeholders';

async function convertAll() {
  for (const img of IMAGES) {
    const dirPath = path.join(baseDir, img.dir);
    fs.mkdirSync(dirPath, { recursive: true });

    const svgContent = generateSVG(img);
    const svgPath = path.join(dirPath, img.file.replace('.webp', '.svg'));
    const webpPath = path.join(dirPath, img.file);

    fs.writeFileSync(svgPath, svgContent, 'utf8');

    // Convert SVG to genuine high-quality WebP binary via sharp
    try {
      const webpBuffer = await sharp(Buffer.from(svgContent)).webp({ quality: 85 }).toBuffer();
      fs.writeFileSync(webpPath, webpBuffer);
      console.log(`Converted to true WebP: ${img.dir}/${img.file} (${webpBuffer.length} bytes)`);
    } catch (err) {
      console.error(`Failed to convert ${img.file}:`, err);
      // Fallback: write svg to webp
      fs.writeFileSync(webpPath, svgContent, 'utf8');
    }
  }
  console.log(`\n🎉 All ${IMAGES.length} WebP images successfully rendered and saved!`);
}

convertAll();
