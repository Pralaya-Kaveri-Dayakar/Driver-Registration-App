import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  CreditCard,
  Car,
  Landmark,
  ArrowRight,
  UserCheck,
} from "lucide-react";
import { adminService } from "../../services/adminService";
import { extractApiError, formatDateTime } from "../../utils/formatters";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState(null);
  const [recentDrivers, setRecentDrivers] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [dashRes, listRes] = await Promise.all([
          adminService.getDashboard(),
          adminService.listDrivers({ page: 1, limit: 6 }),
        ]);
        if (!active) return;
        setStats(dashRes.data);
        setRecentDrivers(listRes.data?.items || []);
      } catch (err) {
        if (active) setError(extractApiError(err, "Failed to load admin dashboard."));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading admin dashboard..." />;

  const drv = stats?.drivers || {};
  const pendingSec = stats?.pending_verifications || {};

  const kpiCards = [
    {
      label: "Total Registered Drivers",
      value: drv.total ?? 0,
      icon: Users,
      color: "bg-blue-50 text-blue-600",
    },
    {
      label: "Pending / In Review",
      value: drv.pending_or_in_review ?? 0,
      icon: Clock,
      color: "bg-amber-50 text-amber-600",
    },
    {
      label: "Approved Drivers",
      value: drv.approved ?? 0,
      icon: CheckCircle2,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Rejected Applications",
      value: drv.rejected ?? 0,
      icon: XCircle,
      color: "bg-red-50 text-red-600",
    },
    {
      label: "Active Accounts",
      value: drv.active_accounts ?? 0,
      icon: UserCheck,
      color: "bg-indigo-50 text-indigo-600",
    },
  ];

  const queueCards = [
    { label: "Pending KYC", count: pendingSec.kyc ?? 0, icon: ShieldCheck, filter: "kyc_status=pending" },
    { label: "Pending Licences", count: pendingSec.license ?? 0, icon: CreditCard, filter: "license_status=pending" },
    { label: "Pending Vehicles", count: pendingSec.vehicle ?? 0, icon: Car, filter: "vehicle_status=pending" },
    { label: "Pending Bank", count: pendingSec.bank ?? 0, icon: Landmark, filter: "bank_status=pending" },
  ];

  return (
    <div className="space-y-6">
      <AlertBanner variant="error" message={error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card-surface p-5">
            <div className="flex items-center justify-between">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-2xl font-extrabold text-slate-900">{value}</span>
            </div>
            <p className="mt-3 text-xs font-semibold text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      {/* Pending Section Queues */}
      <div className="card-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Pending Verification Queues</h2>
          <Link
            to="/admin/drivers"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            View All Drivers
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {queueCards.map(({ label, count, icon: Icon, filter }) => (
            <Link
              key={label}
              to={`/admin/drivers?${filter}`}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-blue-300 hover:bg-blue-50/40"
            >
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-blue-600" />
                <span className="text-sm font-semibold text-slate-700">{label}</span>
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-bold text-slate-900 shadow-xs">
                {count}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Driver Applications */}
      <div className="card-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">Recent Driver Registrations</h2>
          <Link to="/admin/drivers" className="btn-secondary px-3.5 py-1.5 text-xs">
            Manage Drivers
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Driver</th>
                <th className="px-6 py-3">City</th>
                <th className="px-6 py-3">Registration</th>
                <th className="px-6 py-3">Account</th>
                <th className="px-6 py-3">Registered On</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentDrivers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No driver applications found yet.
                  </td>
                </tr>
              ) : (
                recentDrivers.map((d) => (
                  <tr key={d.driver_id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900">{d.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {d.driver_id} • {d.mobile_number}
                      </p>
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">{d.city}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={d.registration_status} />
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={d.account_status} />
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-500">
                      {formatDateTime(d.created_at)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        to={`/admin/drivers/${d.driver_id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Review
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
