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
   - Applications appear with status badges: `PENDING` (Orange), `CONTACTED` (Blue), `ADMITTED` (Green), `CLOSED` (Gray).
   - Each card displays the student's name, target grade (e.g. Nursery, Class V), parent's name, telephone number, email, and whether **Hostel** or **Bus Transportation** is requested.
2. **Contacting the Parent:**
   - Click the phone number to dial directly or copy the parent's contact info.
3. **Updating Status & Adding Notes:**
   - Select the status dropdown (e.g. change from `PENDING` to `CONTACTED`).
   - Add notes regarding document submission or interview date (e.g., *"Called father; verified birth certificate; visit scheduled for Friday"*).
   - Click **"Update Status & Notes"**. The system records your update in the database and audit trail.

---

## 3. Dedicated Facility Enquiries (Hostel & Transport)

1. Click the **"Facility Enquiries"** tab on the dashboard sidebar.
2. Inquiries are automatically categorized:
   - **Hostel Boarding Inquiries:** Contains details such as home village/town, guardian contact, and boarding accommodation questions.
   - **School Transport Inquiries:** Contains the student's pickup village, landmark, and road junction requirements.
3. Mark inquiries as `RESOLVED` once the transport supervisor or hostel warden has contacted the parent.

---

## 4. Managing School Bus Routes & Stops

The **Transportation Fleet** tab lets staff manage routes and schedules without touching any website code:

1. **Adding a New Bus Route:**
   - In the "Add New Bus Route" section, enter:
     - **Route Number:** (e.g., `Route 3`)
     - **Route Name:** (e.g., `Tamar Highway & Saiko Circuit`)
     - **Driver Name & Phone:** (e.g., `Shri Ramesh Gope — 9876543210`)
     - **Bus Capacity:** (e.g., `42`)
     - **Description:** Route coverage notes.
   - Click **"Create Route"**.
2. **Adding Pickup Stops:**
   - Under the created route, use the stop input fields to specify:
     - Stop name (e.g., `Birbanki More`)
     - Morning pickup time (e.g., `07:15 AM`)
     - Afternoon drop time (e.g., `02:40 PM`)
   - Click **"Add Stop"**. The website's `/transport` page updates dynamically for parents.
3. **Deactivating / Deleting Routes:**
   - Click the red delete button to remove a discontinued route.

---

## 5. Publishing News & Official Notices

1. Click the **"News & Notices"** tab.
2. **Publishing a Circular / Notice:**
   - Enter title (e.g., *"Notice: Annual Examination Schedule 2025"*).
   - Select category: `Academic`, `Admission`, `Holiday`, `Event`, or `General`.
   - Toggle **Important / Flag as NEW** if this should display in the top marquee ticker.
   - Click **"Publish Notice"**. The notice immediately appears on the homepage notice board and news archive.

---

## 6. Updating Mandatory Public Disclosure Documents

1. Click the **"Mandatory Disclosure"** tab.
2. To update statutory documents (e.g. Fire Safety Certificate, Building Safety, Affiliation letter):
   - Enter document title.
   - Select compliance category (`LEGAL`, `SAFETY`, `ACADEMIC`, `FINANCE`).
   - Enter file URL or document reference number.
   - Click **"Save Document"**. The `/mandatory-disclosure` page automatically renders the updated certificate verification link.

---

## 7. Logging Out

When your session is complete:
- Click **"Sign Out"** at the top right of the dashboard.
- This immediately invalidates your session cookie and returns you to the login screen, preventing unauthorized access on shared office computers.
