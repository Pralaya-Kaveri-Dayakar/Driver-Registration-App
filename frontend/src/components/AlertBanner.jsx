import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

const VARIANT_STYLES = {
  error: {
    container: "border-red-200 bg-red-50 text-red-900",
    Icon: AlertCircle,
  },
  success: {
    container: "border-emerald-200 bg-emerald-50 text-emerald-900",
    Icon: CheckCircle2,
  },
  warning: {
    container: "border-amber-200 bg-amber-50 text-amber-900",
    Icon: AlertTriangle,
  },
  info: {
    container: "border-blue-200 bg-blue-50 text-blue-900",
    Icon: Info,
  },
};

export default function AlertBanner({ variant = "info", title, message, className = "" }) {
  if (!message && !title) return null;
  const { container, Icon } = VARIANT_STYLES[variant] || VARIANT_STYLES.info;
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 ${container} ${className}`}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="text-sm leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {message && <p className={title ? "mt-0.5 opacity-90" : ""}>{message}</p>}
      </div>
    </div>
  );
}
