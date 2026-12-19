import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import {
  PREFERRED_SERVICE_OPTIONS,
  PREFERRED_SHIFT_OPTIONS,
  WEEKDAYS,
  WORKING_TYPE_OPTIONS,
} from "../../utils/constants";
import { validateRequired } from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";

export default function WorkPreferencesPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    preferred_city: "",
    working_areas_text: "",
    working_type: "full_time",
    preferred_shift: "flexible",
    available_days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
    preferred_service: "passenger",
    maximum_working_hours: "8",
    languages_text: "English, Hindi",
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes, prefsRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getPreferences(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") setStatusData(statusRes.value.data);
        if (profileRes.status === "rejected" && profileRes.reason?.response?.status === 404) {
          setHasProfile(false);
        }
        if (profileRes.status === "fulfilled") {
          setForm((prev) => ({
            ...prev,
            preferred_city: prev.preferred_city || profileRes.value.data.city || "",
          }));
        }
        if (prefsRes.status === "fulfilled") {
          const p = prefsRes.value.data;
          setIsExisting(true);
          setForm({
            preferred_city: p.preferred_city || "",
            working_areas_text: (p.preferred_working_areas || []).join(", "),
            working_type: p.working_type || "full_time",
            preferred_shift: p.preferred_shift || "flexible",
            available_days: p.available_days || [],
            preferred_service: p.preferred_service || "passenger",
            maximum_working_hours: String(p.maximum_working_hours || 8),
            languages_text: (p.languages_known || []).join(", "),
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const toggleDay = (day) => {
    setForm((prev) => {
      const exists = prev.available_days.includes(day);
      return {
        ...prev,
        available_days: exists
          ? prev.available_days.filter((d) => d !== day)
          : [...prev.available_days, day],
      };
    });
  };

  const parseList = (text) =>
    text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const validate = () => {
    const next = {};
    const cityErr = validateRequired(form.preferred_city, "Preferred city");
    if (cityErr) next.preferred_city = cityErr;

    const areas = parseList(form.working_areas_text);
    if (areas.length === 0) next.working_areas_text = "Enter at least one preferred working area.";

    if (form.available_days.length === 0) {
      next.available_days = "Select at least one available day.";
    }

    const hrs = Number(form.maximum_working_hours);
    if (!hrs || Number.isNaN(hrs) || hrs < 1 || hrs > 16) {
      next.maximum_working_hours = "Maximum working hours must be between 1 and 16.";
    }

    const langs = parseList(form.languages_text);
    if (langs.length === 0) next.languages_text = "Enter at least one language known.";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const payload = {
      preferred_city: form.preferred_city.trim(),
      preferred_working_areas: parseList(form.working_areas_text),
      working_type: form.working_type,
      preferred_shift: form.preferred_shift,
      available_days: form.available_days,
      preferred_service: form.preferred_service,
      maximum_working_hours: Number(form.maximum_working_hours),
      languages_known: parseList(form.languages_text),
    };

    setSaving(true);
    try {
      if (isExisting) {
        await driverService.updatePreferences(payload);
        toast.success("Work preferences updated.");
      } else {
        await driverService.addPreferences(payload);
        toast.success("Work preferences saved! Review your application.");
      }
      navigate("/driver/register/review");
    } catch (err) {
      const msg = extractApiError(err, "Unable to save work preferences.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading work preferences..." />;

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        <RegistrationStepper currentStep={6} statusData={statusData} />
        <AlertBanner
          variant="warning"
          title="Personal Information Required First"
          message="Please complete Step 1 before configuring work preferences."
        />
        <Link to="/driver/register/personal" className="btn-primary">
          Go to Step 1
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={6} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900">Step 6: Work Preferences</h2>
          <p className="mt-1 text-sm text-slate-500">
            Let our operations team know your preferred city, shifts, service type, and availability.
          </p>
        </div>

        <AlertBanner variant="error" message={apiError} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField
              label="Preferred Working City"
              htmlFor="preferred_city"
              required
              error={errors.preferred_city}
            >
              <input
                id="preferred_city"
                type="text"
                className={`input-field ${errors.preferred_city ? "input-error" : ""}`}
                placeholder="e.g. Bengaluru"
                value={form.preferred_city}
                onChange={(e) => setForm({ ...form, preferred_city: e.target.value })}
              />
            </FormField>

            <FormField
              label="Preferred Working Areas"
              htmlFor="working_areas_text"
              required
              hint="Comma-separated areas (e.g. Indiranagar, Koramangala, HSR Layout)"
              error={errors.working_areas_text}
            >
              <input
                id="working_areas_text"
                type="text"
                className={`input-field ${errors.working_areas_text ? "input-error" : ""}`}
                placeholder="Indiranagar, Koramangala"
                value={form.working_areas_text}
                onChange={(e) => setForm({ ...form, working_areas_text: e.target.value })}
              />
            </FormField>

            <FormField label="Working Type" htmlFor="working_type" required>
              <select
                id="working_type"
                className="input-field"
                value={form.working_type}
                onChange={(e) => setForm({ ...form, working_type: e.target.value })}
              >
                {WORKING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Preferred Shift" htmlFor="preferred_shift" required>
              <select
                id="preferred_shift"
                className="input-field"
                value={form.preferred_shift}
                onChange={(e) => setForm({ ...form, preferred_shift: e.target.value })}
              >
                {PREFERRED_SHIFT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Preferred Service" htmlFor="preferred_service" required>
              <select
                id="preferred_service"
                className="input-field"
                value={form.preferred_service}
                onChange={(e) => setForm({ ...form, preferred_service: e.target.value })}
              >
                {PREFERRED_SERVICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="Maximum Working Hours / Day"
              htmlFor="maximum_working_hours"
              required
              hint="Between 1 and 16 hours"
              error={errors.maximum_working_hours}
            >
              <input
                id="maximum_working_hours"
                type="number"
                min={1}
                max={16}
                className={`input-field ${errors.maximum_working_hours ? "input-error" : ""}`}
                value={form.maximum_working_hours}
                onChange={(e) => setForm({ ...form, maximum_working_hours: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Available Days" required error={errors.available_days}>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const selected = form.available_days.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      selected
                        ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </FormField>

          <FormField
            label="Languages Known"
            htmlFor="languages_text"
            required
            hint="Comma-separated languages (e.g. English, Kannada, Hindi)"
            error={errors.languages_text}
          >
            <input
              id="languages_text"
              type="text"
              className={`input-field ${errors.languages_text ? "input-error" : ""}`}
              placeholder="English, Hindi"
              value={form.languages_text}
              onChange={(e) => setForm({ ...form, languages_text: e.target.value })}
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link to="/driver/register/bank" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Previous
            </Link>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : isExisting ? "Update & Review" : "Save & Review"}
              {!saving && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
