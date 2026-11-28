# School Administration & Staff User Manual
## S.B. PUBLIC SCHOOL — Portal Operations Guide

**Audience:** School Principal, Admissions Office, Transport In-Charge, Administrative Staff  
**Portal URL:** `https://sbpublicschool.in/admin`  

---

## 1. Accessing the Administration Portal

1. Navigate to `/admin` or click **"Admin Portal"** on the top navigation bar of the website.
2. If not already authenticated, you will be directed to the login screen:
   - **Email:** `admin@sbpublicschool.in`
   - **Password:** *(Enter your assigned administrator password)*
3. Click **"Sign In to Dashboard"**. Upon successful verification, you will enter the administrative command center.

---

## 2. Managing Admission Enquiries

The **Admission Applications** tab is the primary desk for reviewing student submissions:

1. **Viewing New Applications:**
   - Applications appear with status options: `NEW`, `CONTACTED`, `IN_REVIEW`, `ENROLLED`, `CLOSED`.
   - Each row displays the student's name, target grade (e.g. Nursery, Class V), parent's name, telephone number, email, and whether **Hostel** or **Bus Transportation** is requested.
2. **Contacting the Parent:**
   - Open **Details & Notes** to inspect full details and parent contact info.
3. **Updating Status & Adding Notes:**
   - Select the status dropdown (e.g. change from `NEW` to `CONTACTED`).
   - Add follow-up notes regarding document verification or visit scheduling and click **Save Changes**. The system records the change in the database and audit trail.

---

## 3. Dedicated Facility Enquiries (Hostel & Transport)

1. Click the **"Hostel & Transport"** tab on the dashboard navigation.
2. Inquiries are automatically categorized into `HOSTEL` (Classes I–VIII residential) and `TRANSPORT` (Nursery–Class VIII bus transit).
3. Update status to `RESOLVED` (with follow-up notes) once the transport coordinator or warden has contacted the parent.

---

## 4. Managing School Bus Routes & Stops

The **Bus Routes** tab lets `ADMIN` and `SUPER_ADMIN` staff manage routes and schedules cleanly:

1. **Adding or Editing a Bus Route:**
   - Click **+ Add New Route** (or **Edit** on an existing route) to configure Route Number, Route Name, Driver details, Vehicle Number, Capacity, and Timings.
   - Add, edit, or remove individual stops (or clear all stops cleanly) and click **Save Route**.
   - Active routes immediately update on the public `/facilities#transport` page.

---

## 5. Publishing News & Official Notices

1. Click the **News & Notices** tab.
2. Create or edit a News Post (`title`, `slug`, `category`, `summary`, `content`) or Official Notice (`circularNumber`, `targetAudience`, attachment URL, and optional **Show in Top Announcement Ticker** flag).
3. Toggle **Published** to display live on `/news`, `/news/[slug]`, and the homepage announcement ticker.

---

## 6. Updating Mandatory Public Disclosure Documents

1. Click the **Disclosures** tab.
2. Add or edit statutory certificates with title, category, verified attachment URL (`/docs/...` or `https://...`), document number, and issuing authority.
3. Only documents marked **Published on Website** appear on `/mandatory-disclosure`.

---

## 7. Logging Out

When your session is complete:
- Click **"Sign Out"** at the top right of the dashboard.
- This immediately invalidates your session cookie and returns you to the login screen, preventing unauthorized access on shared office computers.
