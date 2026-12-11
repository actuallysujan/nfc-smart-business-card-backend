# Postman Collection & API Reference

**Prod Demo Base URL:** `https://nfc-smart-business-card-backend.onrender.com`  
**Local Base URL:** `http://localhost:5000`

---

## Files in This Folder

| File | Purpose |
| --- | --- |
| `nfc-smart-business-card.postman_collection.json` | Full Postman v2.1 collection with 29 requests covering all API routes, sample bodies, and auto-token test scripts |
| `nfc-smart-business-card.prod.postman_environment.json` | Environment configured for `https://nfc-smart-business-card-backend.onrender.com` |
| `nfc-smart-business-card.local.postman_environment.json` | Environment configured for `http://localhost:5000` |

---

## How to Use in Postman

1. Open Postman → click **Import**.
2. Drag in `nfc-smart-business-card.postman_collection.json` and both `.postman_environment.json` files.
3. In the top-right environment selector, pick **NFC Smart Business Card - Prod Demo** (or **Local**).
4. Run **1. Auth (Public) → Login** (or **Register Super Admin** first if setting up a fresh database).
   - The `Login` request has a test script that automatically saves the returned JWT into `{{token}}` and your ID into `{{userId}}`.
5. Every protected request automatically sends `Authorization: Bearer {{token}}`.

> **Note on Render Free Tier:** If the hosted demo API on Render has been idle, the first request may take ~30–60 seconds to wake up. Uploaded images are stored in MongoDB (`/api/v1/media/:mediaId`) by default so they persist across Render restarts/redeploys (or in Cloudinary if `CLOUDINARY_*` env vars are configured).

---

## Error Format

Success responses return top-level payloads directly (e.g. `{ message, token, user }`, `{ message, user }`, `{ message, count, users }`).

Error responses (`400`, `401`, `403`, `404`, `409`, `422`, `500`) use a consistent structure:
```json
{
  "success": false,
  "message": "Email already registered.",
  "error": {
    "code": "EMAIL_ALREADY_REGISTERED",
    "message": "Email already registered.",
    "fields": {
      "email": "Email already registered."
    }
  }
}
```
- `message` & `error.message`: Human-friendly message safe to display directly in UI toasts/alerts.
- `error.code`: Stable machine-readable string for frontend switching (`VALIDATION_ERROR`, `EMAIL_ALREADY_REGISTERED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `FORBIDDEN_RESOURCE_ACCESS`, `USER_NOT_FOUND`, etc.).
- `error.fields`: Present on field/validation errors so forms can highlight exact inputs.

---

## Complete API Listing

All API routes are mounted under `/api/v1/auth` and `/api/v1/media` (plus `/uploads` for legacy static files).

### 1. Auth (Public)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register-super-admin` | Public | Create a `SUPER_ADMIN` account |
| `POST` | `/api/v1/auth/login` | Public | Authenticate and receive a 7-day JWT |
| `GET` | `/api/v1/auth/public/users/:userId` | Public | View full public NFC portfolio with `views.people` & `views.developer` (optional `?view=people\|developer`) |
| `GET` | `/api/v1/auth/public/users/:userId/people` | Public | View only **People View** (personal bio, gallery max 4 items incl. max 1 video, Facebook/Instagram/WhatsApp) |
| `GET` | `/api/v1/auth/public/users/:userId/developer` | Public | View only **Developer View** (current role years, previous companies, projects, resume, skills, GitHub/LinkedIn/Naukri) |
| `POST` | `/api/v1/auth/public/users/:userId/contact` | Public | Submit contact form (`name`, `email`, `message`) to a portfolio |

#### `POST /api/v1/auth/register-super-admin`
- **Content-Type:** `application/json`
- **Body Keys:**
  - `name` *(string, required)* — Full name
  - `email` *(string, required)* — Unique email address
  - `password` *(string, required)* — Account password

#### `POST /api/v1/auth/login`
- **Content-Type:** `application/json`
- **Body Keys:**
  - `email` *(string, required)* — Registered email
  - `password` *(string, required)* — Account password

---

### 2. Profile (Authenticated User)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/auth/profile` | Bearer Token | Get your own profile |
| `PUT` | `/api/v1/auth/profile` | Bearer Token | Update profile fields (JSON or `form-data` with optional `profileImage`) |
| `PATCH` | `/api/v1/auth/profile/password` | Bearer Token | Change your own password (`{ currentPassword, newPassword }`) |
| `GET` / `PUT` | `/api/v1/auth/profile/people` | Bearer Token | Get or update **People View** fields only (keeps Developer View fields intact) |
| `GET` / `PUT` | `/api/v1/auth/profile/developer` | Bearer Token | Get or update **Developer View** fields (supports 7 sections: `home`, `about`, `career`, `qualification`, `skills`, `projects`, `contact`, `theme`) |

#### `PUT /api/v1/auth/profile`
Supports either **`application/json`** or **`multipart/form-data`** (provide at least one field or file):
- `name` *(string, optional)* — First/full name
- `lastName` *(string, optional)* — Last name
- `peopleTitle`, `peopleRole`, `peopleMobileNumber`, `peopleEmail`, `personalBio`, `whatIDoInLife`, `personalLocation` *(optional, People View basic contact, role, title & bio; or pass nested `people: { title, role, mobileNumber, email, ... }`)*
- `developerTitle`, `developerRole`, `developerMobileNumber`, `developerEmail`, `currentPosition`, `mobileNumber` *(optional, Developer View basic contact, role & title; or pass nested `developer: { title, role, mobileNumber, email, ... }`)*
- `bio` *(string, optional, max 1500 chars)* — 100–150 word About bio
- `valueStatement` *(string, optional, max 300 chars)* — Hero one-sentence value statement
- `location` *(string, optional, max 150 chars)* — Location
- `availability` *(string, optional, max 120 chars)* — Job/freelance availability
- `whatImGoodAt` *(string, optional, max 300 chars)* — Short specialty summary
- `nowLine` *(string, optional, max 300 chars)* — What you're currently building/learning
- `permanentAddress` *(string, optional)* — Address
- `profileImage` *(file, optional, `form-data` only)* — Profile picture (`jpeg`, `jpg`, `png`, `gif`, `webp`, max 5MB; `image` key also accepted)
- `socialLinks` *(object, optional)* — `{ linkedin, github, behance, dribbble, website, whatsapp, calendly }`
- `skills` *(object, optional)* — `{ development: string[], design: string[], tools: string[] }`
- `projects` *(array of objects, optional)* — `{ title*, summary, coverImage, screenshots, demoVideoUrl, problem, role, techStack, challenge, outcome, liveUrl, githubUrl, designUrl, wireframesUrl, userFlow, finalUiImages, isFeatured, order }`
- `experience` *(array of objects, optional; JSON string if using `form-data`)*:
  - `company` *(string, required)*
  - `position` *(string, required)*
  - `location` *(string, optional — e.g. `"Bengaluru, India"`, `"Dubai, UAE"`)*
  - `type` *(string, optional — e.g. `"Full-time"`, `"Remote"`, `"Freelance"`, `"Internship"`)*
  - `startDate` *(ISO date string, optional)*
  - `endDate` *(ISO date string, optional)*
  - `impact` *(string, optional — one line of impact)*
  - `description` *(string, optional, max 4000 chars — supports multi-paragraph career cards)*
  - `tags` *(string[], optional — bottom skill/tech pills on each career card)*
  - `isCurrent` *(boolean, optional, default `false`)*
- `education` *(array of objects, optional; JSON string if using `form-data`)*:
  - `institution` *(string, required)*
  - `degree` *(string, required)*
  - `entryType` *(string, optional — `"degree"`, `"course"`, or `"certification"`)*
  - `fieldOfStudy` *(string, optional)*
  - `credentialUrl` *(string, optional)*
  - `startDate` *(ISO date string, optional)*
  - `endDate` *(ISO date string, optional)*
  - `description` *(string, optional)*
- `testimonials` *(array, optional)* — `{ name*, role, company, quote* }`
- `howIWork` *(array, optional)* — `{ stepNumber, title*, description }`
- `articles` *(array, optional)* — `{ title*, summary, url, content, tags, publishedAt }`
- `experiments` *(array, optional)* — `{ title*, description, url, techStack }`
- `seo` *(object, optional)* — `{ metaTitle, metaDescription, socialShareImage }`

Additional portfolio endpoints for the logged-in user (and `/api/v1/auth/users/:userId/...` for `ADMIN`/`SUPER_ADMIN`):
- `POST` / `PUT` / `DELETE` `/api/v1/auth/profile/resume` — Upload/replace/delete downloadable PDF resume (`resume` or `file` field, `.pdf`, max 10MB)
- `POST /api/v1/auth/profile/projects/images` — Upload 1–10 project images (`images` field)
- `GET /api/v1/auth/profile/messages` — List visitor contact messages
- `PATCH /api/v1/auth/profile/messages/:messageId/read` & `DELETE /api/v1/auth/profile/messages/:messageId` — Manage contact messages

---

### 3. Profile Picture & Images (Authenticated User)

Supported formats: `jpeg`, `jpg`, `png`, `gif`, `webp` (max **5MB** per file).

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/profile/picture` | Bearer Token | Upload or replace profile picture |
| `PUT` | `/api/v1/auth/profile/picture` | Bearer Token | Replace profile picture (alias of `POST`) |
| `DELETE` | `/api/v1/auth/profile/picture` | Bearer Token | Remove profile picture and delete stored file |
| `GET` | `/api/v1/auth/profile/images` | Bearer Token | List `profileImage` and all gallery `images` |
| `POST` | `/api/v1/auth/profile/images` | Bearer Token | Upload 1–10 gallery images |
| `PATCH` | `/api/v1/auth/profile/images/:imageId` | Bearer Token | Update a gallery image caption |
| `DELETE` | `/api/v1/auth/profile/images/:imageId` | Bearer Token | Delete a gallery image and its file |
| `GET` | `/api/v1/media/:mediaId` | Public | Serve an uploaded image stored in MongoDB |

#### `POST` / `PUT /api/v1/auth/profile/picture`
- **Content-Type:** `multipart/form-data`
- **Body Keys:**
  - `profileImage` *(File, required — `image` key also accepted)* — Image file

#### `POST /api/v1/auth/profile/images`
- **Content-Type:** `multipart/form-data`
- **Body Keys:**
  - `images` *(File(s), required — `image` key also accepted; 1–10 files)* — Image file(s)
  - `caption` *(Text, optional, max 200 chars)* — Single caption applied to uploaded file(s)
  - `captions` *(Text, optional)* — JSON array string of captions matching file order, e.g. `["Front", "Back"]`

#### `PATCH /api/v1/auth/profile/images/:imageId`
- **Path Params:** `imageId` *(MongoDB ObjectId of the image)*
- **Content-Type:** `application/json`
- **Body Keys:**
  - `caption` *(string, required, max 200 chars)* — Updated caption text

#### `DELETE /api/v1/auth/profile/images/:imageId`
- **Path Params:** `imageId` *(MongoDB ObjectId of the image)*
- **Body:** None

---

### 4. User Management (`ADMIN` & `SUPER_ADMIN`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/auth/users` | `SUPER_ADMIN`, `ADMIN` | List all users (newest first) |
| `GET` | `/api/v1/auth/users/:userId` | Any authenticated user | Get a user by ID (`USER` gets public profile fields; `ADMIN`/`SUPER_ADMIN` get full details) |
| `PUT` | `/api/v1/auth/users/:userId` | `SUPER_ADMIN`, `ADMIN` | Update a user's profile (JSON or `form-data` with optional `profileImage`) |
| `POST` / `PUT` | `/api/v1/auth/users/:userId/picture` | `SUPER_ADMIN`, `ADMIN` | Upload or replace a user's profile picture |
| `DELETE` | `/api/v1/auth/users/:userId/picture` | `SUPER_ADMIN`, `ADMIN` | Remove a user's profile picture |
| `POST` | `/api/v1/auth/users/:userId/images` | `SUPER_ADMIN`, `ADMIN` | Upload 1–10 gallery images for a user |
| `PATCH` | `/api/v1/auth/users/:userId/images/:imageId` | `SUPER_ADMIN`, `ADMIN` | Update a user's gallery image caption |
| `DELETE` | `/api/v1/auth/users/:userId/images/:imageId` | `SUPER_ADMIN`, `ADMIN` | Delete a user's gallery image |
| `PATCH` | `/api/v1/auth/users/:userId/deactivate` | `SUPER_ADMIN`, `ADMIN` | Deactivate a user (`isActive: false`) |
| `PATCH` | `/api/v1/auth/users/:userId/activate` | `SUPER_ADMIN`, `ADMIN` | Activate a user (`isActive: true`) |
| `PATCH` | `/api/v1/auth/users/:userId/reset-password` | `SUPER_ADMIN`, `ADMIN` | Reset user password (`{ newPassword }`; `/password` alias also supported) |
| `DELETE` | `/api/v1/auth/users/:userId` | `SUPER_ADMIN`, `ADMIN` | Permanently delete a user and their images |

- **Path Params:** `userId` *(sequential ID like `uid_001` or MongoDB ObjectId)*, `imageId` *(image subdocument ObjectId for image caption/delete routes)*.
- **Notes:** `PUT /api/v1/auth/users/:userId` accepts all profile keys from `PUT /api/v1/auth/profile` plus `email`. `ADMIN` users can update/reset passwords for `USER` accounts or themselves, and cannot modify or reset `SUPER_ADMIN` or peer `ADMIN` accounts. `SUPER_ADMIN` can update/reset passwords for `USER`, `ADMIN`, or themselves.

---

### 5. Role Management (`SUPER_ADMIN` Only)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register-user` | `SUPER_ADMIN` | Create a new `USER` or `ADMIN` |
| `PATCH` | `/api/v1/auth/users/:userId/promote` | `SUPER_ADMIN` | Promote a `USER` to `ADMIN` |
| `PATCH` | `/api/v1/auth/users/:userId/demote` | `SUPER_ADMIN` | Demote an `ADMIN` to `USER` |

#### `POST /api/v1/auth/register-user`
- **Content-Type:** `application/json`
- **Body Keys:**
  - `name` *(string, required)* — Full name
  - `email` *(string, required)* — Unique email
  - `password` *(string, required)* — Account password
  - `role` *(string, optional)* — `"USER"` (default) or `"ADMIN"`

#### `PATCH /api/v1/auth/users/:userId/promote` & `.../demote`
- **Path Params:** `userId` *(sequential ID like `uid_001` or MongoDB ObjectId of the target user)*
- **Body:** None.
