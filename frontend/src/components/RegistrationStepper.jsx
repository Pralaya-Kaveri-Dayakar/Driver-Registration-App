import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import { REGISTRATION_STEPS } from "../utils/constants";

export default function RegistrationStepper({ currentStep, statusData }) {
  const isStepDone = (key) => {
    if (!statusData) return false;
    if (key === "personal") return statusData.personal_info_status === "completed";
    if (key === "preferences") return statusData.preferences_status === "completed";
    if (key === "review") return ["pending_verification", "under_review", "approved"].includes(statusData.overall_registration_status);
    const val = statusData[`${key}_status`];
    return Boolean(val && val !== "not_submitted");
  };

  return (
    <div className="card-surface p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {REGISTRATION_STEPS.map((item) => {
          const isCurrent = item.step === currentStep;
          const done = isStepDone(item.key);
          return (
            <Link
              key={item.key}
              to={item.path}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                isCurrent
                  ? "border-blue-600 bg-blue-50 text-blue-900 shadow-xs"
                  : done
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCurrent
                    ? "bg-blue-600 text-white"
                    : done
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-700"
                }`}
              >
                {done && !isCurrent ? <Check className="h-3.5 w-3.5" /> : item.step}
              </span>
              <span className="truncate text-xs font-semibold">{item.title}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
