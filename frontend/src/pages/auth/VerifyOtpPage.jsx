import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, RefreshCw, CheckCircle2 } from "lucide-react";
import { authService } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { extractApiError } from "../../utils/formatters";
import {
  clearRecaptchaVerifier,
  confirmFirebasePhoneOtp,
  hasPendingFirebaseConfirmation,
  sendFirebasePhoneOtp,
} from "../../utils/firebase";
import AlertBanner from "../../components/AlertBanner";

export default function VerifyOtpPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, role, loginDriverWithOtp } = useAuth();
  const toast = useToast();

  const state = location.state || {};
  const [mode] = useState(state.mode || "backend");
  const [mobileNumber] = useState(state.mobileNumber || "");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState(state.devOtp || null);
  const [cooldown, setCooldown] = useState(state.cooldownSeconds ?? 30);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    return () => {
      clearRecaptchaVerifier();
    };
  }, []);

  if (isAuthenticated) {
    return <Navigate to={role === "admin" ? "/admin/dashboard" : "/driver/dashboard"} replace />;
  }

  if (!mobileNumber) {
    return <Navigate to="/login" replace />;
  }

  if (mode === "firebase" && !hasPendingFirebaseConfirmation()) {
    return <Navigate to="/login" replace />;
  }

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");
    const cleaned = otp.trim();
    if (!/^\d{4,10}$/.test(cleaned)) {
      setError("Please enter the numeric OTP code.");
      return;
    }

    setLoading(true);
    try {
      let data;
      if (mode === "firebase") {
        const idToken = await confirmFirebasePhoneOtp(cleaned);
        const res = await authService.verifyFirebaseToken(idToken);
        data = res.data;
      } else {
        const res = await authService.verifyOtp(mobileNumber, cleaned);
        data = res.data;
      }

      loginDriverWithOtp(data);
      toast.success("Phone verified! Welcome to DriveVerify.");
      if (data.user?.is_profile_completed) {
        navigate("/driver/dashboard", { replace: true });
      } else {
        navigate("/driver/register/personal", { replace: true });
      }
    } catch (err) {
      const msg = extractApiError(err, "OTP verification failed.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setError("");
    setResending(true);
    try {
      if (mode === "firebase") {
        await sendFirebasePhoneOtp(mobileNumber, "recaptcha-resend-container");
        setCooldown(30);
        toast.success("A new Firebase SMS OTP has been sent.");
      } else {
        const res = await authService.sendOtp(mobileNumber);
        const data = res.data;
        setCooldown(data.resend_cooldown_seconds || 30);
        setDevOtp(data.dev_otp || null);
        toast.success("A new OTP has been sent.");
      }
    } catch (err) {
      const msg = extractApiError(err, "Unable to resend OTP right now.");
      setError(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 via-white to-slate-100 p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-9">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Change mobile number
        </Link>

        <div>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Verify OTP</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter the verification code sent to{" "}
            <span className="font-semibold text-slate-800">{mobileNumber}</span>
          </p>
        </div>

        {devOtp && (
          <AlertBanner
            variant="info"
            title="Development Test OTP Mode"
            message={`Your verification OTP is: ${devOtp}`}
          />
        )}

        <AlertBanner variant="error" message={error} />

        <form onSubmit={handleVerify} className="space-y-5" noValidate>
          <div>
            <label htmlFor="otp" className="mb-1.5 block text-sm font-medium text-slate-700">
              One-Time Password <span className="text-red-500">*</span>
            </label>
            <input
              id="otp"
              type="text"
              inputMode="numeric"
              maxLength={10}
              autoFocus
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, ""));
                if (error) setError("");
              }}
              className="input-field text-center text-lg font-bold tracking-[0.35em]"
            />
          </div>

          <div id="recaptcha-resend-container" />

          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            <CheckCircle2 className="h-4 w-4" />
            {loading ? "Verifying..." : "Verify & Continue"}
          </button>
        </form>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
          <span className="text-slate-500">Didn&apos;t receive the code?</span>
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={handleResend}
            className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
            {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? "Resending..." : "Resend OTP"}
          </button>
        </div>
      </div>
    </div>
  );
}
