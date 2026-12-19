import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  User,
  ShieldCheck,
  CreditCard,
  Car,
  Landmark,
  SlidersHorizontal,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Wallet,
} from "lucide-react";
import { driverService } from "../../services/driverService";
import { useSecureDocument } from "../../hooks/useSecureDocument";
import { formatDateTime, formatStatusLabel, extractApiError } from "../../utils/formatters";
import StatusBadge from "../../components/StatusBadge";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";

const NEXT_STEP_ROUTES = {
  personal_info: "/driver/register/personal",
  kyc_verification: "/driver/register/kyc",
  driving_license: "/driver/register/license",
  vehicle_registration: "/driver/register/vehicle",
  bank_details: "/driver/register/bank",
  work_preferences: "/driver/register/preferences",
};

export default function DriverDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [statusData, setStatusData] = useState(null);
  const [profile, setProfile] = useState(null);

  const { objectUrl: photoUrl } = useSecureDocument(profile?.profile_photo_url);

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const [statusRes, profileRes] = await Promise.allSettled([
        driverService.getRegistrationStatus(),
        driverService.getProfile(),
      ]);

      if (statusRes.status === "fulfilled") {
        setStatusData(statusRes.value.data);
      } else {
        setError(extractApiError(statusRes.reason, "Could not load registration status."));
      }

      if (profileRes.status === "fulfilled") {
        setProfile(profileRes.value.data);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) return <LoadingSpinner label="Loading your driver dashboard..." />;

  const completion = statusData?.completion_percentage ?? 0;
  const rejectionReasons = statusData?.rejection_reasons || {};
  const nextStepRoute = NEXT_STEP_ROUTES[statusData?.next_step] || "/driver/register/review";

  const sections = [
    {
      key: "personal",
      title: "Personal Information",
      status: statusData?.personal_info_status || "not_started",
      path: "/driver/register/personal",
      icon: User,
      reason: null,
    },
    {
      key: "kyc",
      title: "KYC Verification",
      status: statusData?.kyc_status || "not_submitted",
      path: "/driver/register/kyc",
      icon: ShieldCheck,
      reason: rejectionReasons.kyc,
    },
    {
      key: "license",
      title: "Driving Licence",
      status: statusData?.license_status || "not_submitted",
      path: "/driver/register/license",
      icon: CreditCard,
      reason: rejectionReasons.license,
    },
    {
      key: "vehicle",
      title: "Vehicle Verification",
      status: statusData?.vehicle_status || "not_submitted",
      path: "/driver/register/vehicle",
      icon: Car,
      reason: rejectionReasons.vehicle,
    },
    {
      key: "bank",
      title: "Bank Verification",
      status: statusData?.bank_status || "not_submitted",
      path: "/driver/register/bank",
      icon: Landmark,
      reason: rejectionReasons.bank,
    },
    {
      key: "preferences",
      title: "Work Preferences",
      status: statusData?.preferences_status || "not_submitted",
      path: "/driver/register/preferences",
      icon: SlidersHorizontal,
      reason: null,
    },
  ];

  return (
    <div className="space-y-6">
      <AlertBanner variant="error" message={error} />

      {/* Top Profile + Activation Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card-surface flex flex-col justify-between p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={profile?.full_name || "Driver"}
                  className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <User className="h-8 w-8" />
                </div>
              )}
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {profile?.full_name || "Welcome, New Driver"}
                </h2>
                <p className="text-sm text-slate-500">
                  {profile
                    ? `${profile.driver_id} • ${profile.city}, ${profile.state}`
                    : "Complete Step 1 to generate your unique Driver ID"}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge status={statusData?.overall_registration_status} />
                  <StatusBadge status={statusData?.account_activation_status} />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fetchDashboard(true)}
              disabled={refreshing}
              className="btn-secondary px-3.5 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-700">Registration Progress</span>
              <span className="font-bold text-blue-600">{completion}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-500 transition-all duration-500"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>
        </div>

        {/* Account Activation & Payouts Summary */}
        <div className="card-surface flex flex-col justify-between p-6">
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Account Status
            </h3>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-center gap-2.5">
                <CheckCircle2
                  className={`h-5 w-5 ${
                    statusData?.account_activation_status === "active"
                      ? "text-emerald-600"
                      : "text-slate-400"
                  }`}
                />
                <span className="text-sm font-semibold text-slate-700">Account Activation</span>
              </div>
              <StatusBadge status={statusData?.account_activation_status} />
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-center gap-2.5">
                <Wallet
                  className={`h-5 w-5 ${
                    statusData?.payout_enabled ? "text-emerald-600" : "text-slate-400"
                  }`}
                />
                <span className="text-sm font-semibold text-slate-700">Payouts</span>
              </div>
              <StatusBadge
                status={statusData?.payout_enabled ? "active" : "not_activated"}
                label={statusData?.payout_enabled ? "Enabled" : "Pending Bank"}
              />
            </div>
          </div>

          <Link to={nextStepRoute} className="btn-primary mt-5 w-full">
            {completion < 100
              ? `Continue: ${formatStatusLabel(statusData?.next_step || "Registration")}`
              : "Review Full Application"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Overall Rejection Banner */}
      {rejectionReasons.overall && (
        <AlertBanner
          variant="error"
          title="Application Rejected by Administrator"
          message={rejectionReasons.overall}
        />
      )}

      {/* Section Status Cards */}
      <div>
        <h3 className="mb-3 text-base font-bold text-slate-900">Verification Sections</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sections.map(({ key, title, status, path, icon: Icon, reason }) => {
            const isRejected = status === "rejected";
            const isIncomplete = status === "not_submitted" || status === "not_started" || status === "incomplete";
            return (
              <div
                key={key}
                className={`card-surface flex flex-col justify-between p-5 ${
                  isRejected ? "border-red-200 bg-red-50/20" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          isRejected
                            ? "bg-red-100 text-red-600"
                            : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{title}</h4>
                        <div className="mt-1">
                          <StatusBadge status={status} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {reason && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <strong>Reason:</strong> {reason}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <Link
                    to={path}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isRejected
                        ? "text-red-600 hover:text-red-700"
                        : "text-blue-600 hover:text-blue-700"
                    }`}
                  >
                    {isRejected
                      ? "Re-upload / Fix Document"
                      : isIncomplete
                        ? "Complete Section"
                        : "View / Edit Details"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Rejection History */}
      {statusData?.rejection_history?.length > 0 && (
        <div className="card-surface p-6">
          <h3 className="mb-3 text-base font-bold text-slate-900">Review &amp; Rejection History</h3>
          <div className="divide-y divide-slate-100">
            {statusData.rejection_history.map((item, idx) => (
              <div
                key={`${item.section}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-800">
                    {formatStatusLabel(item.section)}:
                  </span>{" "}
                  <span className="text-red-700">{item.reason}</span>
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(item.reviewed_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
