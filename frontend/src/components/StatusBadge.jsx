import { formatStatusLabel } from "../utils/formatters";

const STATUS_STYLE_MAP = {
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  completed: "bg-blue-50 text-blue-700 border-blue-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  pending_verification: "bg-amber-50 text-amber-700 border-amber-200",
  under_review: "bg-indigo-50 text-indigo-700 border-indigo-200",
  in_progress: "bg-sky-50 text-sky-700 border-sky-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  inactive: "bg-red-50 text-red-700 border-red-200",
  suspended: "bg-red-50 text-red-700 border-red-200",
  not_submitted: "bg-slate-100 text-slate-600 border-slate-200",
  not_started: "bg-slate-100 text-slate-600 border-slate-200",
  not_activated: "bg-slate-100 text-slate-700 border-slate-200",
  draft: "bg-slate-100 text-slate-600 border-slate-200",
  incomplete: "bg-amber-50 text-amber-700 border-amber-200",
};

export default function StatusBadge({ status, label }) {
  const key = (status || "").toLowerCase();
  const classes = STATUS_STYLE_MAP[key] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {label || formatStatusLabel(status)}
    </span>
  );
}
