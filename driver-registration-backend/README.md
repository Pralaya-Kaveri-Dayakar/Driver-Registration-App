# Driver Registration and Verification Backend API

A production-oriented REST API backend built with **FastAPI**, **PyMongo (MongoDB)**, **Pydantic v2**, **JWT Authentication**, and **OTP Verification** for a multi-step Driver Registration, Document Verification, and Admin Approval platform.

> **Scope**: Backend and MongoDB database only. Ready for React.js frontend integration via CORS and OpenAPI/Swagger.

---

## Technology Stack

- **Python** 3.12+ (tested on Python 3.14)
- **FastAPI** & **Uvicorn**
- **MongoDB** & **PyMongo**
- **Pydantic v2** & **pydantic-settings**
- **PyJWT** (Access & Refresh tokens with JTI revocation)
- **bcrypt** (Admin password hashing)
- **cryptography (Fernet)** (Field-level encryption for Aadhaar & bank account numbers)
- **Pytest** & **HTTPX** (Automated API + MongoDB test suite)

---

## Project Structure

```text
driver-registration-backend/
├── app/
│   ├── main.py                     # FastAPI app factory, lifespan, CORS, Swagger/ReDoc
│   ├── config/
│   │   ├── settings.py             # Environment configuration (pydantic-settings)
│   │   └── security.py             # JWT, bcrypt, OTP HMAC, Fernet encryption, RBAC
│   ├── database/
│   │   └── mongodb.py              # MongoClient lifecycle, indexes, default admin seed
│   ├── models/
│   │   ├── enums.py                # Domain enums
│   │   └── documents.py            # Driver ID generator & timestamps
│   ├── schemas/                    # Pydantic request/response schemas
│   ├── routes/
│   │   ├── auth.py                 # OTP & JWT authentication routes
│   │   ├── driver.py               # Driver personal info & registration status
│   │   ├── kyc.py                  # KYC verification routes
│   │   ├── license.py              # Driving licence routes
│   │   ├── vehicle.py              # Vehicle registration routes
│   │   ├── bank.py                 # Bank & payout details routes
│   │   ├── preferences.py          # Work preferences routes
│   │   ├── admin.py                # Admin management & verification routes
│   │   └── documents.py            # Authenticated document download route
│   ├── services/                   # Business logic & MongoDB operations
│   ├── middleware/
│   │   └── error_handler.py        # Global exception handlers & request ID timing
│   └── utils/                      # Validators, masking, file upload checks, SMS
├── uploads/                        # Local secure upload storage (owner/admin access only)
├── tests/                          # Automated Pytest suite
├── postman_collection.json         # Postman collection for manual API testing
├── .env.example                    # Environment template
├── requirements.txt
└── README.md
```

---

## MongoDB Collections

1. `users` — Driver (OTP) and Admin (email + bcrypt password) accounts, active refresh JTIs, revoked access JTIs
2. `drivers` — Personal profile, unique `driver_id` (`DRV-YYYYMMDD-XXXXXX`), unique `mobile_number`, `registration_status`, `account_status`
3. `otp_verifications` — HMAC-hashed OTPs, expiration timestamps, attempt counters, rate-limit tracking
4. `kyc_documents` — ID proof metadata, encrypted Aadhaar/PAN numbers, masked display values, uploaded document paths
5. `driving_licenses` — Unique `licence_number`, issue/expiry dates, front/back image paths, verification status
6. `vehicles` — Unique `registration_number`, vehicle specs, RC/insurance/fitness/permit documents, multiple photos
7. `bank_details` — Encrypted account number, `masked_account_number`, IFSC, cancelled cheque path, `payout_enabled` flag
8. `work_preferences` — City, working areas, shift, available days, service type, max hours, languages
9. `admin_reviews` — Audit log of section verifications, rejections (with reasons), and final approvals/rejections

---

## Setup & Installation

### 1. Prerequisites
- Python **3.12+**
- MongoDB **6.0+** / **8.x** running locally (default `mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

### 2. Create Virtual Environment & Install Dependencies
```bash
cd driver-registration-backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1

# Linux / macOS
# source .venv/bin/activate

pip install -r requirements.txt
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and update secrets before running in staging/production:
```bash
cp .env.example .env
```

Key variables in `.env`:
- `MONGODB_URI` — MongoDB connection string (`mongodb://127.0.0.1:27017`)
- `MONGODB_DB_NAME` — Database name (`driver_registration_db`)
- `JWT_SECRET_KEY` / `JWT_REFRESH_SECRET_KEY` — Strong random secrets
- `ENCRYPTION_KEY` — 32-byte URL-safe base64 Fernet key (required in production)
- `OTP_DEV_MODE` — Set `true` in local development to include `dev_otp` in `/api/auth/send-otp`; strictly ignored when `ENVIRONMENT=production`
- `SMS_PROVIDER` — `console`, `fast2sms`, `webhook`, `msg91`, `twilio`, or `firebase`
- `FIREBASE_ENABLED` / `FIREBASE_CREDENTIALS_PATH` / `FIREBASE_PROJECT_ID` — Firebase Admin SDK Phone Auth verification
- `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` — Initial admin seeded on startup

### 4. Start the FastAPI Server
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 5. Interactive API Documentation
- **Swagger UI**: http://127.0.0.1:8000/docs
- **ReDoc**: http://127.0.0.1:8000/redoc
- **Health Check**: http://127.0.0.1:8000/health

---

## API Endpoints Summary

### Authentication & OTP (`/api/auth`)
- `GET /api/auth/otp-config` — Return active OTP provider mode (`firebase` vs backend OTP)
- `POST /api/auth/firebase-verify` — Verify Firebase Phone Auth ID token via Firebase Admin SDK & issue JWT tokens
- `POST /api/auth/send-otp` — Send OTP (rate-limited + cooldown enforced)
- `POST /api/auth/verify-otp` — Verify OTP & issue JWT access + refresh tokens
- `POST /api/auth/refresh-token` — Rotate refresh & access tokens
- `POST /api/auth/logout` — Revoke access & refresh tokens

### Driver Personal Information & Status (`/api/drivers`)
- `POST /api/drivers/register` — Register personal details + optional profile photo (`multipart/form-data`)
- `GET /api/drivers/profile` — Get authenticated driver's profile
- `PUT /api/drivers/profile` — Partial profile update (supports saving progress)
- `GET /api/drivers/registration-status` — Section statuses, rejection reasons, completion %, and activation state
- `GET /api/drivers/{driver_id}` — View driver profile (owner or admin only)

### KYC Verification (`/api/kyc`)
- `POST /api/kyc/upload` — Upload Aadhaar/PAN, address proof, selfie, and emergency contact
- `GET /api/kyc/status` — Get masked KYC info and verification status
- `PUT /api/kyc/update` — Update KYC info/documents (resets status to `pending`)

### Driving Licence (`/api/license`)
- `POST /api/license/add` — Add licence details & front/back images (validates future expiry date)
- `GET /api/license/details` — Get licence details & verification status
- `PUT /api/license/update` — Update licence info/images

### Vehicle Registration (`/api/vehicles`)
- `POST /api/vehicles/add` — Add vehicle specs, RC, insurance, optional fitness/permit, and photos
- `GET /api/vehicles/details` — Get vehicle details & verification status
- `PUT /api/vehicles/update` — Update vehicle info/documents

### Bank Details (`/api/bank`)
- `POST /api/bank/add` — Add validated & encrypted bank details + cancelled cheque/passbook
- `GET /api/bank/details` — Get masked bank details & `payout_enabled` status
- `PUT /api/bank/update` — Update bank details (disables payouts until re-verified)

### Work Preferences (`/api/preferences`)
- `POST /api/preferences/add` — Save work city, areas, shift, days, service type, max hours, languages
- `GET /api/preferences` — Get work preferences
- `PUT /api/preferences/update` — Update work preferences

### Admin Management (`/api/admin`)
- `POST /api/admin/login` — Admin login with email & password
- `GET /api/admin/dashboard` — Aggregate registration & pending verification counts
- `GET /api/admin/drivers` — Search & filter drivers with pagination
- `GET /api/admin/drivers/{driver_id}` — Full driver dossier & review history
- `PUT /api/admin/kyc/{driver_id}/verify` — Approve/reject KYC
- `PUT /api/admin/license/{driver_id}/verify` — Approve/reject driving licence
- `PUT /api/admin/vehicle/{driver_id}/verify` — Approve/reject vehicle
- `PUT /api/admin/bank/{driver_id}/verify` — Approve/reject bank (enables payouts on approval)
- `PUT /api/admin/drivers/{driver_id}/approve` — Final registration approval & account activation (requires all sections verified)
- `PUT /api/admin/drivers/{driver_id}/reject` — Final rejection with reason

### Secure Document Access (`/api/documents`)
- `GET /api/documents/{driver_id}/{category}/{filename}` — Authorized download for owning driver or admin

---

## Automated Testing (Pytest)

Run the full test suite:
```bash
python -m pytest -v
```

> If local MongoDB on port `27017` is not running, `tests/conftest.py` automatically launches an isolated temporary `mongod` instance on port `27018` (when `mongod` is installed) and cleans up the test database on exit.

---

## Manual Testing with Postman

Import `postman_collection.json` into Postman, configure the collection variables (`base_url = http://127.0.0.1:8000`), and run the folders in sequence:
1. **Auth** (`send-otp` -> `verify-otp`)
2. **Driver Onboarding** (`register` -> `kyc/upload` -> `license/add` -> `vehicles/add` -> `bank/add` -> `preferences/add` -> `registration-status`)
3. **Admin Review** (`admin/login` -> verify sections -> `drivers/{driver_id}/approve`)
