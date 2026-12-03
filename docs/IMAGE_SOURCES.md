# S.B. Public School — Image Sources & Attribution Manifest

This document records all image assets, representative placeholder graphics, source attribution, licenses, and designated file locations across the S.B. Public School website.

---

## 1. School Branding Assets

| Asset Name | Relative File Path | Type | Source / Attribution | License |
| :--- | :--- | :--- | :--- | :--- |
| **School Logo** | `/public/images/branding/logo.png` | PNG (`256 × 256`, generated from `/public/logo.png`) | Official S.B. Public School Logo (Provided by School) | Proprietary Institutional Asset |
| **Favicon** | `/public/favicon.png` | PNG (`180 × 180`, generated from `/public/logo.png`) | Derived from official school logo | Proprietary Institutional Asset |
| **School Building** | `/public/images/school/school-building.webp` | WebP (`1600 × 988`) | Official Campus Building Photograph (`Gallery/School/school_pic.png`) | Proprietary Institutional Asset |
| **Principal Portrait** | `/public/images/school/principal.webp` | WebP (`1200 × 731`) | Official Principal Photograph (`Gallery/School/principal.png`) | Proprietary Institutional Asset |

---

## 2. Representative Placeholder Images (38 Slots)

All placeholder images are generated locally via `scripts/generate_placeholder_images.js` (using `sharp`) in the institutional color palette (`#16213E` Navy, `#B5122B` Crimson, `#D97706` Amber, `#059669` Emerald, `#F97316` Saffron). Each placeholder displays:
- The slot title and suggested photograph subject
- The exact replacement path (`Replace: public/images/placeholders/<category>/<file> (1200x800 WebP)`)
- An on-image disclosure (`PHOTO PLACEHOLDER — DROP REAL PHOTO HERE`) so visitors are never misled prior to uploading real school photography.

### A. Campus & Infrastructure (`/public/images/placeholders/campus/`)
- `hero-campus-placeholder.webp`
- `school-building-placeholder.webp`
- `school-entrance-placeholder.webp`
- `campus-environment-placeholder.webp`
- `ground-placeholder.webp`
- `classroom-general-placeholder.webp`
- `admin-office-placeholder.webp`

### B. Academics & Classrooms (`/public/images/placeholders/academics/`)
- `pre-primary-placeholder.webp`
- `primary-placeholder.webp`
- `middle-school-placeholder.webp`
- `classroom-learning-placeholder.webp`
- `classroom-teaching-placeholder.webp`
- `library-placeholder.webp`
- `science-lab-placeholder.webp`
- `computer-lab-placeholder.webp`

### C. Hostel Facilities (`/public/images/placeholders/hostel/`)
- `hostel-exterior-placeholder.webp`
- `hostel-room-placeholder.webp`
- `hostel-study-area-placeholder.webp`
- `hostel-dining-placeholder.webp`
- `hostel-recreation-placeholder.webp`

### D. Transportation (`/public/images/placeholders/transport/`)
- `school-bus-exterior-placeholder.webp`
- `school-bus-interior-placeholder.webp`
- `school-transport-placeholder.webp`

### E. Student Activities & Co-Curriculars (`/public/images/placeholders/activities/`)
- `sports-ground-placeholder.webp`
- `students-sports-placeholder.webp`
- `cultural-activities-placeholder.webp`
- `science-exhibition-placeholder.webp`
- `school-event-placeholder.webp`
- `morning-assembly-placeholder.webp`

### F. Photo Gallery (`/public/images/placeholders/gallery/`)
- `gallery-campus-placeholder.webp`
- `gallery-classroom-placeholder.webp`
- `gallery-activities-placeholder.webp`
- `gallery-celebration-placeholder.webp`
- `sports-day-placeholder.webp`
- `cultural-meet-placeholder.webp`
- `science-exhibition-placeholder.webp`
- `independence-day-placeholder.webp`
- `classroom-learning-placeholder.webp`

---

## 3. Stock Photography Replacement Sources (Optional)

When sourcing temporary licensed stock imagery prior to taking campus photos:
1. **Unsplash** ([https://unsplash.com/license](https://unsplash.com/license)): Free for commercial and non-commercial use.
2. **Pexels** ([https://www.pexels.com/license/](https://www.pexels.com/license/)): Free to use, no attribution required.

> **Crucial Rule:** Whenever real photographs of S.B. Public School students, teachers, and campus become available, replace these placeholder `.webp` files directly following [IMAGE_REPLACEMENT_GUIDE.md](IMAGE_REPLACEMENT_GUIDE.md).
