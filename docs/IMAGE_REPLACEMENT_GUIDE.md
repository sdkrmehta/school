# S.B. Public School — Image Replacement Guide

This guide explains how school administration or technical staff can easily replace placeholder graphics with actual campus, classroom, hostel, transport, and event photographs.

---

## 1. Zero-Code Image Replacement

The website uses a **central static image convention** under `public/images/placeholders/`. Every photo slot on the site displays a labeled placeholder graphic showing:
- What photograph to take
- The exact file path to overwrite (`Replace: public/images/placeholders/<category>/<filename>`)
- Recommended dimensions (`1200 × 800` pixels, `3:2` landscape WebP)

To replace any placeholder image:
1. Prepare your real photograph (recommended resolution: `1200 × 800` or `1920 × 1080`, landscape `3:2` or `16:9` aspect ratio).
2. Convert and compress it to `.webp` format (target size: `50 KB – 150 KB` at ~80–85% quality using [Squoosh](https://squoosh.app/) or similar).
3. Name it **exactly** the same as the target `.webp` placeholder filename below.
4. Copy and overwrite the file inside `public/images/placeholders/<category>/` (also delete or ignore the matching `.svg` file if desired; the site loads `.webp`).
5. **Rebuild/restart** if running a production build (`npm run build`), or reload immediately in `npm run dev`.

---

## 2. Complete Placeholder Directory & Filename Mapping (38 Slots)

### A. Campus Photographs (`public/images/placeholders/campus/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `hero-campus-placeholder.webp` | Wide-angle shot of the main school building and campus grounds | Homepage (`/`) Hero background, default Open Graph image |
| `school-building-placeholder.webp` | Exterior view of the main academic classroom blocks | Homepage (`/`), About Us (`/about`), Gallery (`/gallery`), `seed.mjs` |
| `school-entrance-placeholder.webp` | Main entry gate, security post, and school signboard | Registered in `SCHOOL_CONFIG` (`src/config/school.ts`) |
| `campus-environment-placeholder.webp` | Trees, courtyards, and green campus surroundings | Available for campus overview sections |
| `ground-placeholder.webp` | Open school assembly and sports play ground | About Us (`/about`), `SCHOOL_CONFIG`, `seed.mjs` |
| `classroom-general-placeholder.webp` | Teaching staff and students in a general classroom | About Us (`/about` — Teaching Staff card), `SCHOOL_CONFIG` |
| `admin-office-placeholder.webp` | School administrative office reception | About Us (`/about` — SMC card), `SCHOOL_CONFIG` (Principal portrait uses `public/images/school/principal.webp`) |

### B. Academics Photographs (`public/images/placeholders/academics/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `pre-primary-placeholder.webp` | Nursery/LKG/UKG activity classroom with young learners | Homepage (`/`), Academics (`/academics`), `SCHOOL_CONFIG` |
| `primary-placeholder.webp` | Classes I–V classroom learning and writing activities | Homepage (`/`), Academics (`/academics`), `SCHOOL_CONFIG` |
| `middle-school-placeholder.webp` | Classes VI–VIII classroom discussion or board work | Homepage (`/`), Academics (`/academics`), `SCHOOL_CONFIG` |
| `classroom-learning-placeholder.webp` | Students engaged in group learning at desks | `seed.mjs` (`NewsPost`, `Event`) |
| `classroom-teaching-placeholder.webp` | Teacher explaining a lesson at the board | `seed.mjs` (`GalleryImage`) |
| `library-placeholder.webp` | Students reading or browsing books in the school library | Gallery (`/gallery`), `SCHOOL_CONFIG` |
| `science-lab-placeholder.webp` | Science lab with demonstration kits and apparatus | `SCHOOL_CONFIG`, `seed.mjs` (`GalleryImage`) |
| `computer-lab-placeholder.webp` | Students learning on desktop computers | Gallery (`/gallery`), `SCHOOL_CONFIG` |

### C. Hostel Boarding Photographs (`public/images/placeholders/hostel/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `hostel-exterior-placeholder.webp` | Exterior view of the student residential boarding block | Homepage (`/`), Facilities (`/facilities#hostel`) |
| `hostel-room-placeholder.webp` | Clean student dormitory beds, lockers, and study desks | Facilities (`/facilities#hostel`), Gallery (`/gallery`) |
| `hostel-study-area-placeholder.webp` | Supervised evening study hall with resident tutors | Facilities (`/facilities#hostel`) |
| `hostel-dining-placeholder.webp` | Clean hostel dining hall and meal serving area | Facilities (`/facilities#hostel`), Gallery (`/gallery`) |
| `hostel-recreation-placeholder.webp` | Indoor recreation room with board games and reading corner | Facilities (`/facilities#hostel`) |

### D. Transportation Photographs (`public/images/placeholders/transport/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `school-bus-exterior-placeholder.webp` | Exterior view of school bus with school lettering | Homepage (`/`), Facilities (`/facilities#transport`), Gallery (`/gallery`) |
| `school-bus-interior-placeholder.webp` | Clean bus aisle, seats, and safety handrails | Facilities (`/facilities#transport`) |
| `school-transport-placeholder.webp` | School bus at a village pickup stop or campus porch | Facilities (`/facilities#transport`) |

### E. Sports, Events & Extracurriculars (`public/images/placeholders/activities/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `sports-ground-placeholder.webp` | Wide view of the sports ground and track/pitches | Available for sports & activities sections |
| `students-sports-placeholder.webp` | Students competing in track races, football, or cricket | `seed.mjs` (`NewsPost`, `GalleryImage`) |
| `cultural-activities-placeholder.webp` | Annual Day stage dance, music, or drama performance | Available for cultural sections |
| `science-exhibition-placeholder.webp` | Students demonstrating working science fair models | `seed.mjs` (`NewsPost`, `GalleryImage`) |
| `school-event-placeholder.webp` | Republic Day / Independence Day flag hoisting assembly | `seed.mjs` (`Event`) |
| `morning-assembly-placeholder.webp` | Morning assembly prayer and PT exercises | Gallery (`/gallery` fallback) |

### F. Photo Gallery (`public/images/placeholders/gallery/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `gallery-campus-placeholder.webp` | Panoramic overview of campus buildings and grounds | Available for gallery uploads |
| `gallery-classroom-placeholder.webp` | Primary classroom session in progress | Available for gallery uploads |
| `gallery-activities-placeholder.webp` | Art, craft, and co-curricular workshop | Available for gallery uploads |
| `gallery-celebration-placeholder.webp` | School festival and community celebration | Available for gallery uploads |
| `sports-day-placeholder.webp` | Annual Sports Day sprint and athletics | Homepage (`/`), Gallery (`/gallery` fallback), `SCHOOL_CONFIG` |
| `cultural-meet-placeholder.webp` | Jharkhand folk dance and cultural meet | Homepage (`/`), Gallery (`/gallery` fallback), `SCHOOL_CONFIG` |
| `science-exhibition-placeholder.webp` | Science and art exhibition models | Homepage (`/`), Gallery (`/gallery` fallback), `SCHOOL_CONFIG` |
| `independence-day-placeholder.webp` | Independence Day flag ceremony and choir | Homepage (`/`), Gallery (`/gallery` fallback), `SCHOOL_CONFIG` |
| `classroom-learning-placeholder.webp` | Interactive middle-school classroom session | Homepage (`/`), Gallery (`/gallery` fallback), `SCHOOL_CONFIG` |

---

## 3. Best Practices for School Photography

1. **Child Safeguarding & Parental Consent:** Ensure signed parent/guardian consent is on file before publishing photographs identifying students.
2. **Lighting:** Shoot outdoors in morning light (8:00 AM – 10:30 AM) or late afternoon (3:00 PM – 4:30 PM) for natural colors.
3. **Image Compression:** Save real photos as WebP at quality `80–85%` (`50 KB – 150 KB` per photo) for fast loading on rural mobile networks.
4. **Dimensions:** Maintain a `3:2` landscape aspect ratio (`1200 × 800 px` minimum).
5. **School Logo Optimization Note:** Also resize `public/images/branding/logo.png` and `public/favicon.png` (currently `2400 × 1792`, `4.7 MB`) down to web-appropriate sizes (`~256px` for header/footer and `32px`/`180px` for favicons).
