# S.B. Public School — Image Replacement Guide

This guide explains how the school administration or technical staff can easily replace placeholder stock images with actual campus and student photographs.

---

## 1. Zero-Code Image Replacement

The website architecture uses a **central image convention**. Every placeholder image has a dedicated, static file path in the `public/images/placeholders/` directory.

To replace any placeholder image:
1. Prepare your photograph (ideally landscape, recommended resolution: `1200 × 800` or `1920 × 1080` pixels).
2. Optimize it to `.webp` format (or `.jpg`/`.png` converted to `.webp`).
3. Name it **exactly** the same as the target placeholder filename.
4. Copy and overwrite the file in the designated folder under `public/images/placeholders/<category>/`.
5. **Done!** Every page, gallery item, and card referencing that image will update immediately without modifying any code.

---

## 2. Directory & Filename Mapping

### A. Campus Photographs (`public/images/placeholders/campus/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `hero-campus-placeholder.webp` | Wide-angle shot of the main school building with school name/crest visible | Homepage Hero background |
| `school-building-placeholder.webp` | Clean exterior view of the classroom blocks and building facade | About Us page, Facilities page |
| `school-entrance-placeholder.webp` | Main entry gate, security booth, and school name signage | About Us, Contact page |
| `campus-environment-placeholder.webp` | Green trees, courtyards, or assembly area on campus | About Us, Campus Life |

### B. Academics Photographs (`public/images/placeholders/academics/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `classroom-learning-placeholder.webp` | Students seated at desks engaged in group learning or writing | Academics page, Homepage |
| `classroom-teaching-placeholder.webp` | Teacher explaining lesson at the whiteboard to students | Academics page |
| `library-placeholder.webp` | Students browsing or reading books in the library | Facilities page, Academics |
| `science-lab-placeholder.webp` | Science laboratory with beakers, microscope, or models | Facilities page, Academics |
| `computer-lab-placeholder.webp` | Students working on desktop computer systems | Facilities page |

### C. Hostel Boarding Photographs (`public/images/placeholders/hostel/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `hostel-exterior-placeholder.webp` | Exterior view of the student residential boarding block | Dedicated Hostel page (`/hostel`) |
| `hostel-room-placeholder.webp` | Neatly made student dormitory beds, wardrobe, and study nook | Hostel page, Facilities |
| `hostel-study-area-placeholder.webp` | Evening supervised study room with students studying | Hostel page |
| `hostel-dining-placeholder.webp` | Dining hall tables and clean meal serving area | Hostel page |
| `hostel-recreation-placeholder.webp` | Indoor recreation room with table games or reading space | Hostel page |

### D. Transportation Photographs (`public/images/placeholders/transport/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `school-bus-exterior-placeholder.webp` | Clean side/front view of the school bus with "S.B. PUBLIC SCHOOL" lettering | Transportation page (`/transport`) |
| `school-bus-interior-placeholder.webp` | Bus aisle view showing clean upholstered seats and seatbelts | Transportation page |
| `school-transport-placeholder.webp` | School bus at a pickup point or campus porch | Transportation page, Facilities |

### E. Sports & Extracurriculars (`public/images/placeholders/activities/`)
| Placeholder Filename | What Photograph to Take | Where It Appears |
| :--- | :--- | :--- |
| `sports-ground-placeholder.webp` | Wide view of the sports playground and goalposts/pitches | Student Life page (`/student-life`) |
| `students-sports-placeholder.webp` | Students in sports uniforms running, playing football or cricket | Student Life, Homepage |
| `cultural-activities-placeholder.webp` | Stage performance, traditional dance, drama, or song choir | Student Life, About Us |
| `science-exhibition-placeholder.webp` | Students demonstrating working science fair projects | Student Life, News |
| `school-event-placeholder.webp` | Republic Day or Independence Day flag hoisting assembly | Student Life, News |

---

## 3. Best Practices for School Photography

1. **Child Safeguarding & Parental Consent:** Ensure signed parent/guardian consent is on file before publishing photographs identifying students.
2. **Lighting:** Shoot outdoors in morning light (8:00 AM - 10:30 AM) or late afternoon (3:00 PM - 4:30 PM) for vibrant, natural colors.
3. **Image Compression:** Use tools like [Squoosh](https://squoosh.app/) or Adobe Photoshop to save images as WebP at quality `80-85%`. This keeps file sizes between `50KB - 150KB` for instant page loads.
4. **Dimensions:** Maintain a `3:2` or `16:9` aspect ratio (minimum width: `1200px`).
