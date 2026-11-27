import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const baseDir = path.resolve(__dirname, '../public/images/placeholders');

const PALETTES = {
  campus: { bg: '#16213E', accent: '#B5122B', secondary: '#1E2D56', icon: 'CAMPUS' },
  academics: { bg: '#0F172A', accent: '#D97706', secondary: '#1E293B', icon: 'ACADEMICS' },
  hostel: { bg: '#1A365D', accent: '#059669', secondary: '#2A4365', icon: 'HOSTEL' },
  transport: { bg: '#233876', accent: '#F97316', secondary: '#1E2D56', icon: 'TRANSPORT' },
  activities: { bg: '#311B92', accent: '#E91E63', secondary: '#4527A0', icon: 'ACTIVITIES' },
  gallery: { bg: '#1E293B', accent: '#B5122B', secondary: '#334155', icon: 'GALLERY' },
};

const IMAGES = [
  // Campus (7)
  { dir: 'campus', file: 'hero-campus-placeholder.webp', title: 'Main Campus and Academic Wing', category: 'campus', sub: 'Wide-angle campus facade — Sindri, Arki, Khunti' },
  { dir: 'campus', file: 'school-building-placeholder.webp', title: 'Senior and Junior School Blocks', category: 'campus', sub: 'Well-ventilated classroom blocks and building exterior' },
  { dir: 'campus', file: 'school-entrance-placeholder.webp', title: 'School Entrance and Security Gate', category: 'campus', sub: 'Main entry gate, signage, and security monitoring' },
  { dir: 'campus', file: 'campus-environment-placeholder.webp', title: 'Green Campus and Nature Grounds', category: 'campus', sub: 'Eco-friendly open surroundings and campus greenery' },
  { dir: 'campus', file: 'ground-placeholder.webp', title: 'Campus Assembly and Play Ground', category: 'campus', sub: 'Open grounds for morning assembly and outdoor sports' },
  { dir: 'campus', file: 'classroom-general-placeholder.webp', title: 'Teaching Faculty & Classrooms', category: 'campus', sub: 'Faculty and students during interactive class sessions' },
  { dir: 'campus', file: 'admin-office-placeholder.webp', title: 'Principal Office & Administration', category: 'campus', sub: 'Principal portrait or administrative office reception' },

  // Academics (8)
  { dir: 'academics', file: 'pre-primary-placeholder.webp', title: 'Pre-Primary Wing (Nursery to UKG)', category: 'academics', sub: 'Early childhood activity room and playful learning' },
  { dir: 'academics', file: 'primary-placeholder.webp', title: 'Primary School Wing (Classes I to V)', category: 'academics', sub: 'Primary classroom learning in languages, math, and EVS' },
  { dir: 'academics', file: 'middle-school-placeholder.webp', title: 'Middle School Wing (Classes VI to VIII)', category: 'academics', sub: 'Middle school classes with science and IT focus' },
  { dir: 'academics', file: 'classroom-learning-placeholder.webp', title: 'Interactive Learning Environment', category: 'academics', sub: 'Child-friendly desks and interactive display boards' },
  { dir: 'academics', file: 'classroom-teaching-placeholder.webp', title: 'Dedicated Faculty Teaching', category: 'academics', sub: 'Teachers delivering CBSE-aligned lessons at whiteboard' },
  { dir: 'academics', file: 'library-placeholder.webp', title: 'School Library and Reading Zone', category: 'academics', sub: 'Reference books, encyclopedias, and reading tables' },
  { dir: 'academics', file: 'science-lab-placeholder.webp', title: 'Junior Science Laboratory', category: 'academics', sub: 'Practical demonstrations and experimental apparatus' },
  { dir: 'academics', file: 'computer-lab-placeholder.webp', title: 'Computer Literacy Center', category: 'academics', sub: 'Desktop computer workstations and digital skills lab' },

  // Hostel (5)
  { dir: 'hostel', file: 'hostel-exterior-placeholder.webp', title: 'Hostel Boarding House Exterior', category: 'hostel', sub: 'Residential complex with 24/7 warden supervision' },
  { dir: 'hostel', file: 'hostel-room-placeholder.webp', title: 'Student Dormitory and Bedding', category: 'hostel', sub: 'Clean beds, personal lockers, and study desks' },
  { dir: 'hostel', file: 'hostel-study-area-placeholder.webp', title: 'Supervised Evening Study Hall', category: 'hostel', sub: 'Quiet evening study sessions guided by resident tutors' },
  { dir: 'hostel', file: 'hostel-dining-placeholder.webp', title: 'Hostel Dining Hall and Mess', category: 'hostel', sub: 'Hygienic dining tables and nutritious vegetarian meals' },
  { dir: 'hostel', file: 'hostel-recreation-placeholder.webp', title: 'Boarders Indoor Recreation Area', category: 'hostel', sub: 'Indoor games, reading corner, and weekend leisure' },

  // Transport (3)
  { dir: 'transport', file: 'school-bus-exterior-placeholder.webp', title: 'School Bus Fleet — Exterior', category: 'transport', sub: 'Yellow safety buses serving Arki and Khunti routes' },
  { dir: 'transport', file: 'school-bus-interior-placeholder.webp', title: 'Clean and Safe Bus Seating', category: 'transport', sub: 'Assigned seats, safety rails, and attendant onboard' },
  { dir: 'transport', file: 'school-transport-placeholder.webp', title: 'Daily Commute and Route Coverage', category: 'transport', sub: 'School bus boarding at designated village stops' },

  // Activities (6)
  { dir: 'activities', file: 'sports-ground-placeholder.webp', title: 'Open Athletic Ground and Field', category: 'activities', sub: 'Track events, football, cricket, and volleyball pitches' },
  { dir: 'activities', file: 'students-sports-placeholder.webp', title: 'Annual Athletic Meet and Games', category: 'activities', sub: 'Students competing in track and field events' },
  { dir: 'activities', file: 'cultural-activities-placeholder.webp', title: 'Cultural Program and Annual Day', category: 'activities', sub: 'Folk dances, drama, music, and stage performances' },
  { dir: 'activities', file: 'science-exhibition-placeholder.webp', title: 'Annual Science and Tech Fair', category: 'activities', sub: 'Student working models and creative science exhibits' },
  { dir: 'activities', file: 'school-event-placeholder.webp', title: 'National Day and Flag Hoisting', category: 'activities', sub: 'Republic Day, Independence Day, and campus assemblies' },
  { dir: 'activities', file: 'morning-assembly-placeholder.webp', title: 'Morning Drill and Physical Assembly', category: 'activities', sub: 'Students gathered for morning prayer and PT drills' },

  // Gallery (9)
  { dir: 'gallery', file: 'gallery-campus-placeholder.webp', title: 'S.B. Public School Campus Overview', category: 'gallery', sub: 'Panoramic view of campus architecture and grounds' },
  { dir: 'gallery', file: 'gallery-classroom-placeholder.webp', title: 'Primary Classes in Session', category: 'gallery', sub: 'Foundational literacy and numeracy classroom activities' },
  { dir: 'gallery', file: 'gallery-activities-placeholder.webp', title: 'Co-Curricular Arts and Crafts', category: 'gallery', sub: 'Hands-on creative expression and art workshops' },
  { dir: 'gallery', file: 'gallery-celebration-placeholder.webp', title: 'Festival and Cultural Celebration', category: 'gallery', sub: 'Joyful community celebrations and school functions' },
  { dir: 'gallery', file: 'sports-day-placeholder.webp', title: 'Annual Sports Day Sprint & Games', category: 'gallery', sub: 'Athletic track events and inter-house competitions' },
  { dir: 'gallery', file: 'cultural-meet-placeholder.webp', title: 'Cultural Meet & Folk Dance', category: 'gallery', sub: 'Traditional Jharkhand folk performances and music' },
  { dir: 'gallery', file: 'science-exhibition-placeholder.webp', title: 'Science & Art Exhibition Showcase', category: 'gallery', sub: 'Students presenting science and craft exhibits' },
  { dir: 'gallery', file: 'independence-day-placeholder.webp', title: 'Independence Day Flag Ceremony', category: 'gallery', sub: 'Flag salutation, march past, and patriotic choir' },
  { dir: 'gallery', file: 'classroom-learning-placeholder.webp', title: 'Interactive Classroom Learning', category: 'gallery', sub: 'Group problem solving and teacher-guided sessions' },
];

function escapeXml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function generateSVG(img) {
  const p = PALETTES[img.category];
  const safeTitle = escapeXml(img.title);
  const safeSub = escapeXml(img.sub);
  const replacePath = escapeXml(`public/images/placeholders/${img.dir}/${img.file}`);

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

  <!-- Viewfinder Corner Guides -->
  <path d="M56 96 V56 H96 M1104 56 H1144 V96 M56 704 V744 H96 M1104 744 H1144 V704" stroke="rgba(255,255,255,0.22)" stroke-width="3" stroke-linecap="round"/>

  <!-- Center Photo Slot Emblem -->
  <circle cx="600" cy="315" r="160" fill="none" stroke="${p.accent}" stroke-width="2" stroke-opacity="0.3" stroke-dasharray="8 8"/>
  <circle cx="600" cy="315" r="122" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
  <rect x="556" y="255" width="88" height="62" rx="10" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3"/>
  <circle cx="582" cy="276" r="7" fill="rgba(255,255,255,0.45)"/>
  <path d="M566 308 L592 284 L610 300 L622 289 L634 308" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <text x="600" y="362" font-size="26" font-weight="bold" fill="${p.accent}" text-anchor="middle" font-family="sans-serif" letter-spacing="3">${p.icon}</text>

  <text x="600" y="102" font-family="sans-serif" font-size="14" font-weight="bold" fill="${p.accent}" text-anchor="middle" letter-spacing="4">S.B. PUBLIC SCHOOL • SINDRI, ARKI</text>
  <line x1="450" y1="122" x2="750" y2="122" stroke="${p.accent}" stroke-width="1" stroke-opacity="0.4"/>

  <rect x="110" y="535" width="980" height="205" rx="16" fill="rgba(15, 23, 42, 0.88)" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>

  <text x="600" y="586" font-family="sans-serif" font-size="28" font-weight="bold" fill="#FFFFFF" text-anchor="middle">${safeTitle}</text>
  <text x="600" y="624" font-family="sans-serif" font-size="18" fill="rgba(255,255,255,0.78)" text-anchor="middle">${safeSub}</text>
  <text x="600" y="666" font-family="monospace" font-size="14" fill="#FBBF24" text-anchor="middle">Replace: ${replacePath} (1200x800 WebP)</text>

  <rect x="410" y="690" width="380" height="26" rx="13" fill="rgba(181, 18, 43, 0.55)" stroke="#B5122B" stroke-width="1"/>
  <text x="600" y="707" font-family="sans-serif" font-size="11" font-weight="bold" fill="#FFFFFF" text-anchor="middle" letter-spacing="1.2">PHOTO PLACEHOLDER — DROP REAL PHOTO HERE</text>
</svg>`;
}

async function convertAll() {
  for (const img of IMAGES) {
    const dirPath = path.join(baseDir, img.dir);
    fs.mkdirSync(dirPath, { recursive: true });

    const svgContent = generateSVG(img);
    const svgPath = path.join(dirPath, img.file.replace('.webp', '.svg'));
    const webpPath = path.join(dirPath, img.file);

    fs.writeFileSync(svgPath, svgContent, 'utf8');

    try {
      const webpBuffer = await sharp(Buffer.from(svgContent)).webp({ quality: 85 }).toBuffer();
      fs.writeFileSync(webpPath, webpBuffer);
      console.log(`Generated WebP: ${img.dir}/${img.file} (${webpBuffer.length} bytes)`);
    } catch (err) {
      console.error(`Failed to convert ${img.file}:`, err);
      process.exitCode = 1;
    }
  }
  console.log(`\nAll ${IMAGES.length} placeholder images generated in ${baseDir}`);
}

convertAll();
