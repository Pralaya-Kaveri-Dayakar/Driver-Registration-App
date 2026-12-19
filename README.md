# Driver-Registration-App

**DriveVerify — Driver Registration and Verification Web Application**

A complete, production-oriented full-stack **Driver Registration, Document Verification, and Admin Approval Platform** built with **FastAPI**, **MongoDB (PyMongo)**, **Firebase Phone Auth + OTP/JWT**, and **React.js + Vite + Tailwind CSS**.

---

## Table of Contents

1. [Overview & Key Features](#1-overview--key-features)
2. [Technology Stack](#2-technology-stack)
3. [Complete Project File Structure](#3-complete-project-file-structure)
4. [Application Workflow & Architecture](#4-application-workflow--architecture)
5. [MongoDB Collections](#5-mongodb-collections)
6. [Backend API Endpoints](#6-backend-api-endpoints)
7. [Frontend Pages & Routes](#7-frontend-pages--routes)
8. [Step-by-Step Setup & Running Instructions](#8-step-by-step-setup--running-instructions)
9. [Running Automated Tests & Production Builds](#9-running-automated-tests--production-builds)
10. [API Documentation & Postman](#10-api-documentation--postman)

---

## 1. Overview & Key Features

- **OTP & Firebase Phone Authentication**:
  - Supports **Firebase Phone Auth** (invisible reCAPTCHA + SMS OTP + server-side `firebase-admin` ID token verification) as well as backend-generated OTP delivery (`console`, `fast2sms`, `twilio`, `msg91`, `webhook`).
  - Rate limiting, resend cooldowns, attempt lockouts, JWT access/refresh token rotation, and `jti`-based logout revocation.
- **7-Step Driver Onboarding Wizard (Save Progress & Resume Later)**:
  1. Personal Information & Declarations (`DRV-YYYYMMDD-XXXXXX` unique ID)
  2. Identity Verification (KYC — Aadhaar, PAN, Address Proof, Selfie, Emergency Contact)
  3. Driving Licence (Front/Back uploads + future expiry date validation)
  4. Vehicle Registration (Specs, RC, Insurance, Fitness/Permit, up to 6 photos)
  5. Bank & Payout Details (IFSC validation, account number matching, payout gating)
  6. Work Preferences (City, working areas, shift, available days, service type, max hours, languages)
  7. Review & Submit Summary
- **Driver Status Dashboard**:
  - Completion percentage, section-level verification badges (`Pending`, `Under Review`, `Verified`, `Rejected`, `Approved`), rejection reasons/history, document re-upload, and account activation/payout status.
- **Admin Verification Console (RBAC)**:
  - Email + bcrypt-hashed password admin login, aggregate dashboard metrics, driver search/multi-filter table with pagination, secure document preview, individual section Approve/Reject (with mandatory rejection reasons), and gated final driver activation (allowed only after Personal Info, KYC, Licence, Vehicle, and Bank are all verified).
- **Security**:
  - Fernet field-level encryption for Aadhaar, PAN, and bank account numbers (`XXXX-XXXX-1234`, `XXXXXXXX9012` masked responses).
  - File upload validation (extension, MIME type, 5 MB limit, and file magic-byte checks) served exclusively via authenticated owner/admin endpoints.

---

## 2. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12+ (tested on 3.14), FastAPI, Uvicorn, Pydantic v2, pydantic-settings |
| **Database** | MongoDB / MongoDB Atlas, PyMongo (`>=4.10.0,<4.18.0`), Certifi |
| **Auth & Security** | PyJWT, bcrypt, cryptography (Fernet), Firebase Admin SDK (`firebase-admin`) |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router DOM v7, Axios, Firebase JS SDK, Lucide React |
| **Testing & Docs** | Pytest, HTTPX, Swagger UI (`/docs`), ReDoc (`/redoc`), Postman Collection |

---

## 3. Complete Project File Structure

```text
Driver-Registration-App/
├── README.md                                 # Root full-stack documentation (this file)
│
├── driver-registration-backend/              # FastAPI + MongoDB Backend
│   ├── .env                                  # Local environment variables (gitignored)
│   ├── .env.example                          # Environment variables template
│   ├── .gitignore
│   ├── firebase-service-account.json         # Firebase Admin SDK credentials (gitignored)
│   ├── postman_collection.json               # 35-request Postman collection
│   ├── requirements.txt                      # Python dependencies
│   ├── README.md                             # Backend-specific documentation
│   ├── uploads/                              # Secure local document storage
│   │   └── .gitkeep
│   ├── tests/                                # Automated Pytest suite
│   │   ├── __init__.py
│   │   ├── conftest.py                       # Ephemeral/local MongoDB + TestClient fixtures
│   │   ├── test_admin_and_approval.py
│   │   ├── test_auth.py
│   │   ├── test_driver_and_sections.py
│   │   └── test_mongodb_and_health.py
│   └── app/
│       ├── __init__.py
│       ├── main.py                           # FastAPI factory, lifespan, CORS, router wiring
│       ├── config/
│       │   ├── __init__.py
│       │   ├── security.py                   # JWT, bcrypt, OTP HMAC, Fernet, RBAC deps
│       │   └── settings.py                   # pydantic-settings configuration
│       ├── database/
│       │   ├── __init__.py
│       │   └── mongodb.py                    # MongoClient lifecycle, indexes, admin seed
│       ├── middleware/
│       │   ├── __init__.py
│       │   └── error_handler.py              # Request ID timing & global exception handlers
│       ├── models/
│       │   ├── __init__.py
│       │   ├── documents.py                  # Driver ID generator & UTC timestamps
│       │   └── enums.py                      # Status, role, vehicle, shift enums
│       ├── routes/
│       │   ├── __init__.py
│       │   ├── admin.py                      # Admin login, dashboard, review & approval
│       │   ├── auth.py                       # OTP, Firebase verify, refresh & logout
│       │   ├── bank.py                       # Bank & payout routes
│       │   ├── documents.py                  # Authenticated document download route
│       │   ├── driver.py                     # Personal info & registration-status routes
│       │   ├── kyc.py                        # KYC upload, status & update
│       │   ├── license.py                    # Driving licence routes
│       │   ├── preferences.py                # Work preferences routes
│       │   └── vehicle.py                    # Vehicle registration routes
│       ├── schemas/
│       │   ├── __init__.py
│       │   ├── admin.py
│       │   ├── auth.py
│       │   ├── bank.py
│       │   ├── common.py
│       │   ├── driver.py
│       │   ├── kyc.py
│       │   ├── license.py
│       │   ├── preferences.py
│       │   └── vehicle.py
│       ├── services/
│       │   ├── __init__.py
│       │   ├── admin_service.py
│       │   ├── auth_service.py
│       │   ├── bank_service.py
│       │   ├── driver_service.py
│       │   ├── kyc_service.py
│       │   ├── license_service.py
│       │   ├── preferences_service.py
│       │   ├── status_service.py
│       │   └── vehicle_service.py
│       └── utils/
│           ├── __init__.py
│           ├── file_handler.py               # Extension, MIME, size & magic-byte validation
│           ├── firebase_auth.py              # Firebase Admin SDK ID token verification
│           ├── response.py                   # Standard success/error envelopes
│           ├── serializers.py                # ObjectId & datetime JSON serialization
│           ├── sms.py                        # console / fast2sms / twilio / msg91 / webhook
│           └── validators.py                 # Mobile, Aadhaar, PAN, IFSC, UPI & masking
│
└── frontend/                                 # React.js + Vite + Tailwind CSS Frontend
    ├── .env                                  # Frontend Vite env vars (gitignored)
    ├── .env.example                          # Frontend env template
    ├── .gitignore
    ├── index.html
    ├── package.json
    ├── README.md                             # Frontend-specific documentation
    ├── vite.config.js
    └── src/
        ├── App.jsx                           # Router & role-protected routes
        ├── main.jsx
        ├── assets/
        │   └── logo.svg
        ├── components/
        │   ├── AlertBanner.jsx
        │   ├── FileUploadField.jsx
        │   ├── FormField.jsx
        │   ├── LoadingSpinner.jsx
        │   ├── ProtectedRoute.jsx
        │   ├── RegistrationStepper.jsx
        │   ├── SecureDocumentPreview.jsx
        │   └── StatusBadge.jsx
        ├── context/
        │   ├── AuthContext.jsx
        │   └── ToastContext.jsx
        ├── hooks/
        │   ├── useAuth.js
        │   ├── useSecureDocument.js
        │   └── useToast.js
        ├── layouts/
        │   ├── AdminLayout.jsx               # Admin responsive sidebar + header
        │   └── DriverLayout.jsx              # Driver responsive sidebar + header
        ├── pages/
        │   ├── admin/
        │   │   ├── AdminDashboardPage.jsx
        │   │   ├── AdminDriverDetailPage.jsx
        │   │   └── AdminDriversPage.jsx
        │   ├── auth/
        │   │   ├── AdminLoginPage.jsx
        │   │   ├── DriverLoginPage.jsx
        │   │   └── VerifyOtpPage.jsx
        │   └── driver/
        │       ├── BankDetailsPage.jsx
        │       ├── DriverDashboardPage.jsx
        │       ├── DrivingLicensePage.jsx
        │       ├── KycVerificationPage.jsx
        │       ├── PersonalInfoPage.jsx
        │       ├── ReviewSubmitPage.jsx
        │       ├── VehicleInfoPage.jsx
        │       └── WorkPreferencesPage.jsx
        ├── services/
        │   ├── adminService.js
        │   ├── apiClient.js                  # Axios + JWT refresh interceptor
        │   ├── authService.js
        │   └── driverService.js
        ├── styles/
        │   └── index.css
        └── utils/
            ├── constants.js
            ├── firebase.js                   # Firebase Web SDK Phone Auth + reCAPTCHA
            ├── formatters.js
            └── validators.js
```

---

## 4. Application Workflow & Architecture

```mermaid
flowchart LR
  D["Driver (Browser)"] -->|"1. Phone + OTP (Firebase / Backend)"| A["Auth Routes (/api/auth)"]
  A -->|"2. Issue Backend JWT"| D
  D -->|"3. Multi-Step Forms & Uploads"| API["FastAPI REST API"]
  API -->|"4. Encrypted Data + Indexes"| DB[("MongoDB")]
  API -->|"5. Validated Files"| FS["uploads/ Storage"]
  AD["Admin (Browser)"] -->|"6. Admin Login + Review"| ADM["Admin Routes (/api/admin)"]
  ADM -->|"7. Verify Sections & Activate Driver"| DB
```

---

## 5. MongoDB Collections

1. `users` — Driver & Admin accounts, password hashes, Firebase UIDs, active refresh JTIs, revoked access JTIs.
2. `drivers` — Personal profile, unique `driver_id`, unique `mobile_number`, `registration_status`, `account_status`.
3. `otp_verifications` — HMAC-SHA256 OTP hashes, expiration timestamps, attempt counters, rate-limit tracking.
4. `kyc_documents` — ID proof type, Fernet-encrypted Aadhaar/PAN, masked values, document paths, verification status.
5. `driving_licenses` — Unique `licence_number`, issue/expiry dates, front/back image paths, verification status.
6. `vehicles` — Unique `registration_number`, specs, RC/insurance/fitness/permit documents, multiple photos.
7. `bank_details` — Fernet-encrypted account number, `masked_account_number`, IFSC, cancelled cheque, `payout_enabled`.
8. `work_preferences` — Preferred city, working areas, working type, shift, available days, service, max hours, languages.
9. `admin_reviews` — Audit log of section reviews, rejections with reasons, and final driver approvals/rejections.

---

## 6. Backend API Endpoints

- **Health & Docs**: `GET /health`, `GET /docs`, `GET /redoc`, `GET /openapi.json`
- **Auth & OTP**: `GET /api/auth/otp-config`, `POST /api/auth/firebase-verify`, `POST /api/auth/send-otp`, `POST /api/auth/verify-otp`, `POST /api/auth/refresh-token`, `POST /api/auth/logout`
- **Driver Profile & Status**: `POST /api/drivers/register`, `GET /api/drivers/profile`, `PUT /api/drivers/profile`, `GET /api/drivers/registration-status`, `GET /api/drivers/{driver_id}`
- **KYC**: `POST /api/kyc/upload`, `GET /api/kyc/status`, `PUT /api/kyc/update`
- **Driving Licence**: `POST /api/license/add`, `GET /api/license/details`, `PUT /api/license/update`
- **Vehicle**: `POST /api/vehicles/add`, `GET /api/vehicles/details`, `PUT /api/vehicles/update`
- **Bank**: `POST /api/bank/add`, `GET /api/bank/details`, `PUT /api/bank/update`
- **Work Preferences**: `POST /api/preferences/add`, `GET /api/preferences`, `PUT /api/preferences/update`
- **Admin**: `POST /api/admin/login`, `GET /api/admin/dashboard`, `GET /api/admin/drivers`, `GET /api/admin/drivers/{driver_id}`, `PUT /api/admin/kyc/{driver_id}/verify`, `PUT /api/admin/license/{driver_id}/verify`, `PUT /api/admin/vehicle/{driver_id}/verify`, `PUT /api/admin/bank/{driver_id}/verify`, `PUT /api/admin/drivers/{driver_id}/approve`, `PUT /api/admin/drivers/{driver_id}/reject`
- **Documents**: `GET /api/documents/{driver_id}/{category}/{filename}`

---

## 7. Frontend Pages & Routes

- **Public Auth**:
  - `/login` — Driver mobile login & OTP dispatch
  - `/verify-otp` — OTP verification & resend timer
  - `/admin/login` — Administrator sign-in
- **Driver Portal** *(Driver JWT required)*:
  - `/driver/dashboard` — Completion %, status cards, rejection reasons, activation & payout status
  - `/driver/register/personal` — Step 1: Personal info & declarations
  - `/driver/register/kyc` — Step 2: KYC & emergency contact
  - `/driver/register/license` — Step 3: Driving licence
  - `/driver/register/vehicle` — Step 4: Vehicle & documents
  - `/driver/register/bank` — Step 5: Bank & payout details
  - `/driver/register/preferences` — Step 6: Work preferences
  - `/driver/register/review` — Step 7: Review & submit summary
- **Admin Portal** *(Admin JWT required)*:
  - `/admin/dashboard` — KPI cards, pending queues, recent applications
  - `/admin/drivers` — Search, multi-attribute filtering & paginated table
  - `/admin/drivers/:driverId` — Complete dossier, secure document previews, section & final approve/reject

---

## 8. Step-by-Step Setup & Running Instructions

### Prerequisites
- **Python 3.12+**
- **Node.js 20+** and **npm**
- **MongoDB** (MongoDB Atlas URI or local MongoDB Server)

---

### Step 1: Configure & Start the Backend (Terminal 1)

1. Navigate to the backend folder and create/activate a virtual environment:
   ```powershell
   cd c:\Users\KISHORE\Driver-Registration-App\driver-registration-backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
2. Install Python dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
3. Configure `.env` (copy `.env.example` to `.env` if setting up fresh):
   - Set `MONGODB_URI` and `MONGODB_DB_NAME`.
   - Set strong `JWT_SECRET_KEY`, `JWT_REFRESH_SECRET_KEY`, and 32-byte URL-safe base64 `ENCRYPTION_KEY`.
   - Set `DEFAULT_ADMIN_EMAIL` and `DEFAULT_ADMIN_PASSWORD`.
   - **OTP Mode**:
     - **Firebase Phone Auth**: Set `SMS_PROVIDER=firebase`, `FIREBASE_ENABLED=true`, `FIREBASE_PROJECT_ID`, and place `firebase-service-account.json` in `driver-registration-backend/`.
     - **Local Dev OTP (no external SMS needed)**: Set `SMS_PROVIDER=console`, `FIREBASE_ENABLED=false`, `OTP_DEV_MODE=true`.
4. Start the FastAPI server:
   ```powershell
   .\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
5. Verify backend health:
   - Health check: `http://127.0.0.1:8000/health`
   - Swagger UI: `http://127.0.0.1:8000/docs`

---

### Step 2: Configure & Start the Frontend (Terminal 2)

1. Open a **new terminal** and navigate to `frontend/`:
   ```powershell
   cd c:\Users\KISHORE\Driver-Registration-App\frontend
   ```
2. Install npm packages:
   ```powershell
   npm install
   ```
3. Configure `frontend/.env` (copy `.env.example` to `.env` if setting up fresh):
   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000
   VITE_FIREBASE_API_KEY=your_firebase_web_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project-id
   VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_web_app_id
   ```
4. Start the Vite React development server:
   ```powershell
   npm run dev
   ```
5. Open the application in your browser:
   - **Driver Portal**: `http://localhost:5173/login` *(note: `localhost` is authorized by default in Firebase Authentication; add `127.0.0.1` in Firebase Console -> Authentication -> Settings -> Authorized domains if using `127.0.0.1`)*
   - **Admin Portal**: `http://localhost:5173/admin/login`

---

## 9. Running Automated Tests & Production Builds

### Backend Pytest Suite
```powershell
cd c:\Users\KISHORE\Driver-Registration-App\driver-registration-backend
.\venv\Scripts\python.exe -m pytest -v
```
*(Covers MongoDB connectivity, indexes, admin seeding, OTP & Firebase auth, JWT lifecycle, duplicate mobile prevention, masked PII, licence expiry, file upload validation, RBAC, and admin approval flows.)*

### Frontend Production Build
```powershell
cd c:\Users\KISHORE\Driver-Registration-App\frontend
npm run build
npm run preview
```

---

## 10. API Documentation & Postman

- **Swagger UI**: `http://127.0.0.1:8000/docs`
- **ReDoc**: `http://127.0.0.1:8000/redoc`
- **Postman Collection**: Import [driver-registration-backend/postman_collection.json](driver-registration-backend/postman_collection.json) into Postman (`35` pre-configured requests across `9` folders with automatic token variable capture).
