import fs from 'fs';
import path from 'path';

const dirs = [
  'public/images/branding',
  'public/images/placeholders/campus',
  'public/images/placeholders/academics',
  'public/images/placeholders/hostel',
  'public/images/placeholders/transport',
  'public/images/placeholders/activities',
  'public/images/placeholders/gallery',
  'public/documents',
  'public/favicon',
  'src/components/layout',
  'src/components/navigation',
  'src/components/common',
  'src/components/forms',
  'src/components/hostel',
  'src/components/transport',
  'src/components/gallery',
  'src/components/dashboard',
  'src/layouts',
  'src/pages/api/enquiries',
  'src/pages/api/auth',
  'src/pages/api/admin',
  'src/pages/admin',
  'src/pages/news',
  'src/pages/notices',
  'src/content',
  'src/config',
  'src/db',
  'src/lib',
  'src/services',
  'src/middleware',
  'src/styles',
  'src/types',
  'docs',
  'tests/unit',
  'tests/integration'
];

dirs.forEach(d => {
  const full = path.join('c:/Projects/school', d);
  fs.mkdirSync(full, { recursive: true });
});

console.log('Successfully created all project directories.');
