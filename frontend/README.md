# DriveVerify — Driver Registration & Verification Frontend

React.js + Vite frontend application integrated with the FastAPI & MongoDB backend (`../driver-registration-backend`).

## Tech Stack
- **React 19** & **Vite 6**
- **Tailwind CSS v4**
- **React Router DOM v7**
- **Axios** (JWT interceptor, automatic token refresh, multipart uploads, authenticated document blob previews)
- **Lucide React**

## Project Structure
```text
frontend/
├── src/
│   ├── assets/          # Static brand SVG/images
│   ├── components/      # Stepper, FileUploadField, SecureDocumentPreview, StatusBadge, ProtectedRoute
│   ├── context/         # AuthContext, ToastContext
│   ├── hooks/           # useAuth, useToast, useSecureDocument
│   ├── layouts/         # Responsive DriverLayout & AdminLayout
│   ├── pages/
│   │   ├── auth/        # DriverLoginPage, VerifyOtpPage, AdminLoginPage
│   │   ├── driver/      # 7-step registration wizard + DriverDashboardPage
│   │   └── admin/       # AdminDashboardPage, AdminDriversPage, AdminDriverDetailPage
│   ├── services/        # apiClient, authService, driverService, adminService
│   ├── styles/          # Tailwind & shared form/card utility classes
│   ├── utils/           # constants, validators, formatters
│   ├── App.jsx
│   └── main.jsx
├── .env.example
└── package.json
```

## Setup & Execution

### 1. Ensure Backend Is Running
Start the FastAPI backend on `http://127.0.0.1:8000` (see `../driver-registration-backend/README.md`).

> **Development OTP Tip:** For local testing without sending paid SMS, set `SMS_PROVIDER=console` and `OTP_DEV_MODE=true` in `driver-registration-backend/.env` so the OTP is printed in the backend terminal and displayed in the UI banner.

### 2. Configure Frontend Environment
```powershell
cd frontend
copy .env.example .env
```
Verify `.env` contains:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

### 3. Install Dependencies & Run Dev Server
```powershell
npm install
npm run dev
```
Open: `http://127.0.0.1:5173`

### 4. Production Build
```powershell
npm run build
npm run preview
```

## Routes Overview
- **Driver Auth**: `/login`, `/verify-otp`
- **Driver Portal**: `/driver/dashboard`, `/driver/register/personal`, `/driver/register/kyc`, `/driver/register/license`, `/driver/register/vehicle`, `/driver/register/bank`, `/driver/register/preferences`, `/driver/register/review`
- **Admin Portal**: `/admin/login`, `/admin/dashboard`, `/admin/drivers`, `/admin/drivers/:driverId`
