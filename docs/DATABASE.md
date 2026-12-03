# Database Architecture & Entity-Relationship Documentation
## S.B. PUBLIC SCHOOL (v2.0)

**Database Technology:** PostgreSQL (Production) / SQLite (Local Development & Testing)  
**ORM:** Prisma ORM v6  
**Seed Script:** `scripts/seed.mjs` / `prisma/seed.ts`  

---

## 1. Dual-Database Strategy Rationale

To make the codebase accessible for local development without requiring external database servers or Docker daemons, this platform implements a dual-database architecture:

| Environment | Database Engine | Connection String | Use Case |
|---|---|---|---|
| **Development** | SQLite (`dev.db`) | `file:./dev.db` | Zero-configuration local development, fast automated unit testing. |
| **Production** | PostgreSQL (v15+) | `postgresql://user:pass@host:5432/sb_school?schema=public` | Production reliability, ACID concurrency, foreign key constraints, connection pooling. |

- The default development schema is in `prisma/schema.prisma`.
- The production PostgreSQL schema is maintained in `prisma/schema.postgresql.prisma`.
- To switch to PostgreSQL in production:
  ```bash
  npx prisma db push --schema=prisma/schema.postgresql.prisma
  ```

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    AdminUser ||--o{ AuditLog : creates
    BusRoute ||--|{ BusStop : contains
    
    AdminUser {
        string id PK
        string email UK
        string passwordHash
        string fullName
        string role
        boolean isActive
        datetime lastLogin
        datetime createdAt
    }

    AdmissionEnquiry {
        string id PK
        string studentName
        string applyingForGrade
        string academicYear
        string parentName
        string relationship
        string email
        string phone
        boolean isHostelRequired
        boolean isTransportRequired
        string status
        string notes
        datetime createdAt
    }

    ContactMessage {
        string id PK
        string fullName
        string email
        string phone
        string subject
        string message
        string status
        string replyNotes
        datetime createdAt
    }

    FacilityEnquiry {
        string id PK
        string facilityType
        string parentName
        string studentName
        string grade
        string phone
        string email
        string details
        string status
        datetime createdAt
    }

    NewsPost {
        string id PK
        string title
        string slug UK
        string summary
        string content
        string category
        string featuredImage
        boolean isPublished
        datetime publishedAt
        int viewCount
    }

    Notice {
        string id PK
        string title
        string slug UK
        string circularNumber
        string category
        string fileUrl
        boolean isImportant
        boolean isPublished
        datetime publishedAt
    }

    GalleryImage {
        string id PK
        string title
        string caption
        string category
        string imageUrl
        string thumbnail
        string altText
        int displayOrder
        boolean isPublished
    }

    PublicDocument {
        string id PK
        string title
        string category
        string fileUrl
        string documentNumber
        boolean isVerified
        boolean isPublished
        datetime createdAt
    }

    BusRoute {
        string id PK
        string routeNumber UK
        string routeName
        string description
        string driverName
        string driverPhone
        int capacity
        boolean isActive
    }

    BusStop {
        string id PK
        string routeId FK
        string stopName
        string pickupTime
        string dropTime
        int stopOrder
    }

    SchoolSettings {
        string id PK
        string schoolName
        string hindiName
        int establishedYear
        string addressLine1
        string district
        string state
        string pincode
        string primaryPhone
        string email
        string officeHours
    }

    AuditLog {
        string id PK
        string adminUserId FK
        string action
        string entity
        string entityId
        string details
        string ipAddress
        datetime createdAt
    }
```

---

## 3. Data Dictionary

### A. Core Operational Tables
1. **`AdminUser`**: Stores system operators and school staff. Password stored as 12-round bcrypt hash.
2. **`AdmissionEnquiry`**: Central storage for student admission applications. Supports lifecycle states: `NEW` &rarr; `CONTACTED` &rarr; `IN_REVIEW` &rarr; `ENROLLED` &rarr; `CLOSED`.
3. **`FacilityEnquiry`**: Stores dedicated inquiries for Hostel Boarding (`facilityType: HOSTEL`) and Bus Transportation (`facilityType: TRANSPORT`).
4. **`ContactMessage`**: Public inquiries submitted through the contact page.
5. **`BusRoute` & `BusStop`**: Relational tables modeling school transportation. Cascading deletes ensure stops are pruned if a route is deleted.
6. **`PublicDocument`**: Institutional compliance and administrative document records. Includes verification flags and document categories.
7. **`NewsPost` & `Notice`**: School chronicles and official administrative circulars with publication controls.
8. **`GalleryImage`**: Curated photography metadata mapped to categories (`CAMPUS`, `ACADEMICS`, `HOSTEL`, `TRANSPORT`, `SPORTS`, `ACTIVITIES`).
9. **`SchoolSettings`**: Singleton record holding institutional facts.
10. **`AuditLog`**: Append-only log recording state-mutating actions (Logins, updates, deletions).

---

## 4. Seeding & Initial Database Setup

To seed the development database with baseline records:
```bash
npm run db:seed
```

Initial administrator provisioning reads `INITIAL_ADMIN_EMAIL` (default `admin@sbpublicschool.in`) and `INITIAL_ADMIN_PASSWORD` (minimum 12 characters required in `NODE_ENV=production`). If the admin user already exists, `seed.mjs` leaves its password and active status untouched. In local development when `INITIAL_ADMIN_PASSWORD` is unset, a one-time random password is generated and printed once in stdout.
