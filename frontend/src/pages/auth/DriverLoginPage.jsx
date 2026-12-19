import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Phone, ArrowRight, Shield, Truck, CheckCircle2 } from "lucide-react";
import { authService } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { validateMobile } from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import {
  clearRecaptchaVerifier,
  isFirebaseWebConfigured,
  sendFirebasePhoneOtp,
} from "../../utils/firebase";
import AlertBanner from "../../components/AlertBanner";

export default function DriverLoginPage() {
  const { isAuthenticated, role } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [mobileNumber, setMobileNumber] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpConfig, setOtpConfig] = useState({ firebase_enabled: false, resend_cooldown_seconds: 30 });

  useEffect(() => {
    let active = true;
    authService
      .getOtpConfig()
      .then((res) => {
        if (active && res?.data) setOtpConfig(res.data);
      })
      .catch(() => {
        // Fallback to standard backend OTP mode if config fetch fails
      });
    return () => {
      active = false;
      clearRecaptchaVerifier();
    };
  }, []);

  if (isAuthenticated) {
    return <Navigate to={role === "admin" ? "/admin/dashboard" : "/driver/dashboard"} replace />;
  }

  const useFirebaseMode = otpConfig.firebase_enabled && isFirebaseWebConfigured();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    const err = validateMobile(mobileNumber);
    setFieldError(err);
    if (err) return;

    setLoading(true);
    try {
      if (otpConfig.firebase_enabled) {
        if (!isFirebaseWebConfigured()) {
          throw new Error(
            "Backend has Firebase Phone Auth enabled, but frontend/.env is missing VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID."
          );
        }
        const fbRes = await sendFirebasePhoneOtp(mobileNumber.trim(), "recaptcha-container");
        toast.success("Firebase SMS OTP sent to your mobile number.");
        navigate("/verify-otp", {
          state: {
            mode: "firebase",
            mobileNumber: fbRes.mobileNumber,
            cooldownSeconds: otpConfig.resend_cooldown_seconds || 30,
          },
        });
        return;
      }

      const res = await authService.sendOtp(mobileNumber.trim());
      const data = res.data;
      toast.success("OTP sent successfully.");
      navigate("/verify-otp", {
        state: {
          mode: "backend",
          mobileNumber: data.mobile_number,
          cooldownSeconds: data.resend_cooldown_seconds || 30,
          expiresInSeconds: data.expires_in_seconds || 300,
          devOtp: data.dev_otp || null,
        },
      });
    } catch (error) {
      const msg = extractApiError(error, "Failed to send OTP.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 lg:flex-row">
      {/* Left Hero Panel */}
      <div className="flex flex-1 flex-col justify-between p-8 text-white lg:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/20 ring-1 ring-blue-400/40">
            <Truck className="h-6 w-6 text-blue-300" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">DriveVerify</span>
            <p className="text-xs text-blue-300">Driver Onboarding &amp; KYC Platform</p>
          </div>
        </div>

        <div className="my-10 max-w-lg space-y-6">
          <span className="inline-flex items-center rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/30">
            Fast &amp; Secure Partner Verification
          </span>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
            Register, verify your documents, and start driving.
          </h1>
          <p className="text-sm leading-relaxed text-blue-100/80 sm:text-base">
            Complete your personal profile, KYC, driving licence, vehicle details, and payout bank
            account in guided steps with real-time verification status tracking.
          </p>
          <ul className="space-y-3 text-sm text-blue-100">
            {[
              "Instant OTP sign-in — save progress and resume anytime",
              "Encrypted Aadhaar, PAN & bank account handling",
              "Live approval status & document re-upload support",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-blue-300/70">
          Need administrative access?{" "}
          <Link to="/admin/login" className="font-semibold text-white underline hover:text-blue-200">
            Sign in to Admin Portal
          </Link>
        </p>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 sm:p-10 lg:rounded-l-3xl">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-9">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl font-bold text-slate-900">Driver Sign In</h2>
              {useFirebaseMode && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                  Firebase SMS
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Enter your mobile number to receive a one-time verification code.
            </p>
          </div>

          <AlertBanner variant="error" message={apiError} />

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label htmlFor="mobile_number" className="mb-1.5 block text-sm font-medium text-slate-700">
                Mobile Number <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="mobile_number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="e.g. 9876543210 or +919876543210"
                  value={mobileNumber}
                  onChange={(e) => {
                    setMobileNumber(e.target.value);
                    if (fieldError) setFieldError(null);
                  }}
                  className={`input-field pl-10 ${fieldError ? "input-error" : ""}`}
                />
              </div>
              {fieldError ? (
                <p className="mt-1.5 text-xs font-medium text-red-600">{fieldError}</p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  We will send a 6-digit OTP to verify your phone number.
                </p>
              )}
            </div>

            <div id="recaptcha-container" />

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? "Sending OTP..." : "Send OTP"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="border-t border-slate-100 pt-5 text-center">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin Portal Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
