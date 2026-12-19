import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Lock, Mail, Shield, ArrowLeft } from "lucide-react";
import { adminService } from "../../services/adminService";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { validateEmail } from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import AlertBanner from "../../components/AlertBanner";

export default function AdminLoginPage() {
  const { isAuthenticated, role, loginAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={role === "admin" ? "/admin/dashboard" : "/driver/dashboard"} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    const nextErrors = {};
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;
    if (!password || password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const res = await adminService.login(email.trim(), password);
      loginAdmin(res.data);
      toast.success("Admin login successful.");
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      const msg = extractApiError(err, "Invalid administrator credentials.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-800 bg-white p-7 shadow-2xl sm:p-9">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Driver Portal
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Admin Portal Login</h1>
            <p className="text-xs text-slate-500">Role-based verification & driver management</p>
          </div>
        </div>

        <AlertBanner variant="error" message={apiError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-slate-700">
              Admin Email <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                placeholder="admin@driverapp.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`input-field pl-10 ${errors.email ? "input-error" : ""}`}
              />
            </div>
            {errors.email && <p className="mt-1 text-xs font-medium text-red-600">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-slate-700">
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`input-field pl-10 ${errors.password ? "input-error" : ""}`}
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs font-medium text-red-600">{errors.password}</p>
            )}
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            {loading ? "Signing in..." : "Sign In as Administrator"}
          </button>
        </form>
      </div>
    </div>
  );
}
