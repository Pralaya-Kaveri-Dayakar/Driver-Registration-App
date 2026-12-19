import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import DriverLayout from "./layouts/DriverLayout";
import AdminLayout from "./layouts/AdminLayout";

import DriverLoginPage from "./pages/auth/DriverLoginPage";
import VerifyOtpPage from "./pages/auth/VerifyOtpPage";
import AdminLoginPage from "./pages/auth/AdminLoginPage";

import DriverDashboardPage from "./pages/driver/DriverDashboardPage";
import PersonalInfoPage from "./pages/driver/PersonalInfoPage";
import KycVerificationPage from "./pages/driver/KycVerificationPage";
import DrivingLicensePage from "./pages/driver/DrivingLicensePage";
import VehicleInfoPage from "./pages/driver/VehicleInfoPage";
import BankDetailsPage from "./pages/driver/BankDetailsPage";
import WorkPreferencesPage from "./pages/driver/WorkPreferencesPage";
import ReviewSubmitPage from "./pages/driver/ReviewSubmitPage";

import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminDriversPage from "./pages/admin/AdminDriversPage";
import AdminDriverDetailPage from "./pages/admin/AdminDriverDetailPage";

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<DriverLoginPage />} />
            <Route path="/verify-otp" element={<VerifyOtpPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Driver Protected Routes */}
            <Route
              path="/driver"
              element={
                <ProtectedRoute allowedRole="driver">
                  <DriverLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/driver/dashboard" replace />} />
              <Route path="dashboard" element={<DriverDashboardPage />} />
              <Route path="register/personal" element={<PersonalInfoPage />} />
              <Route path="register/kyc" element={<KycVerificationPage />} />
              <Route path="register/license" element={<DrivingLicensePage />} />
              <Route path="register/vehicle" element={<VehicleInfoPage />} />
              <Route path="register/bank" element={<BankDetailsPage />} />
              <Route path="register/preferences" element={<WorkPreferencesPage />} />
              <Route path="register/review" element={<ReviewSubmitPage />} />
            </Route>

            {/* Admin Protected Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="drivers" element={<AdminDriversPage />} />
              <Route path="drivers/:driverId" element={<AdminDriverDetailPage />} />
            </Route>

            {/* Fallback Redirect */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
