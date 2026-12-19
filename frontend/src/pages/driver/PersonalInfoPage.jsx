import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { GENDER_OPTIONS, INDIAN_STATES } from "../../utils/constants";
import {
  validateDOB,
  validateEmail,
  validateFile,
  validateMobile,
  validatePinCode,
  validateRequired,
} from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import FileUploadField from "../../components/FileUploadField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";

export default function PersonalInfoPage() {
  const { user, updateAuthUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    full_name: "",
    mobile_number: user?.mobile_number || "",
    email: "",
    date_of_birth: "",
    gender: "",
    residential_address: "",
    city: "",
    state: "",
    pin_code: "",
    accepted_terms: true,
    accepted_privacy_policy: true,
    accepted_code_of_conduct: true,
    accepted_safety_guidelines: true,
  });
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") {
          setStatusData(statusRes.value.data);
        }
        if (profileRes.status === "fulfilled") {
          const p = profileRes.value.data;
          setIsExisting(true);
          setForm((prev) => ({
            ...prev,
            full_name: p.full_name || "",
            mobile_number: p.mobile_number || user?.mobile_number || "",
            email: p.email || "",
            date_of_birth: p.date_of_birth || "",
            gender: p.gender || "",
            residential_address: p.residential_address || "",
            city: p.city || "",
            state: p.state || "",
            pin_code: p.pin_code || "",
          }));
          setExistingPhotoUrl(p.profile_photo_url || null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.mobile_number]);

  const validate = () => {
    const next = {};
    const nameErr = validateRequired(form.full_name, "Full name");
    if (nameErr) next.full_name = nameErr;
    else if (form.full_name.trim().length < 2) next.full_name = "Full name must be at least 2 characters.";

    const mobErr = validateMobile(form.mobile_number);
    if (mobErr) next.mobile_number = mobErr;

    const emailErr = validateEmail(form.email);
    if (emailErr) next.email = emailErr;

    const dobErr = validateDOB(form.date_of_birth);
    if (dobErr) next.date_of_birth = dobErr;

    const addrErr = validateRequired(form.residential_address, "Residential address");
    if (addrErr) next.residential_address = addrErr;
    else if (form.residential_address.trim().length < 5) {
      next.residential_address = "Residential address must be at least 5 characters.";
    }

    const cityErr = validateRequired(form.city, "City");
    if (cityErr) next.city = cityErr;

    const stateErr = validateRequired(form.state, "State");
    if (stateErr) next.state = stateErr;

    const pinErr = validatePinCode(form.pin_code);
    if (pinErr) next.pin_code = pinErr;

    const photoErr = validateFile(profilePhoto, {
      imageOnly: true,
      required: false,
      label: "Profile photo",
    });
    if (photoErr) next.profile_photo = photoErr;

    if (!isExisting && (!form.accepted_terms || !form.accepted_privacy_policy)) {
      next.declarations = "Please accept Terms & Conditions and Privacy Policy to continue.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const fd = new FormData();
    fd.append("full_name", form.full_name.trim());
    fd.append("email", form.email.trim());
    fd.append("date_of_birth", form.date_of_birth);
    if (form.gender) fd.append("gender", form.gender);
    fd.append("residential_address", form.residential_address.trim());
    fd.append("city", form.city.trim());
    fd.append("state", form.state.trim());
    fd.append("pin_code", form.pin_code.trim());
    if (!isExisting) {
      fd.append("mobile_number", form.mobile_number.trim());
      fd.append("accepted_terms", String(form.accepted_terms));
      fd.append("accepted_privacy_policy", String(form.accepted_privacy_policy));
      fd.append("accepted_code_of_conduct", String(form.accepted_code_of_conduct));
      fd.append("accepted_safety_guidelines", String(form.accepted_safety_guidelines));
    }
    if (profilePhoto) {
      fd.append("profile_photo", profilePhoto);
    }

    setSaving(true);
    try {
      const res = isExisting
        ? await driverService.updateProfile(fd)
        : await driverService.registerProfile(fd);
      const driverData = res.data;
      updateAuthUser({ driver_id: driverData.driver_id, is_profile_completed: true });
      toast.success(
        isExisting ? "Personal profile updated." : "Personal information saved! Proceed to KYC."
      );
      navigate("/driver/register/kyc");
    } catch (err) {
      const msg = extractApiError(err, "Unable to save personal details.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading personal profile..." />;

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={1} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900">Step 1: Personal Information</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your legal name and contact information exactly as shown on your government ID.
          </p>
        </div>

        <AlertBanner variant="error" message={apiError} className="mb-6" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField label="Full Name (as per ID)" htmlFor="full_name" required error={errors.full_name}>
              <input
                id="full_name"
                type="text"
                className={`input-field ${errors.full_name ? "input-error" : ""}`}
                placeholder="e.g. Ravi Kumar"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </FormField>

            <FormField
              label="Mobile Number"
              htmlFor="mobile_number"
              required
              hint="OTP-verified primary mobile number"
              error={errors.mobile_number}
            >
              <input
                id="mobile_number"
                type="tel"
                disabled
                className="input-field"
                value={form.mobile_number}
              />
            </FormField>

            <FormField label="Email Address" htmlFor="email" required error={errors.email}>
              <input
                id="email"
                type="email"
                className={`input-field ${errors.email ? "input-error" : ""}`}
                placeholder="driver@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>

            <FormField label="Date of Birth" htmlFor="date_of_birth" required error={errors.date_of_birth}>
              <input
                id="date_of_birth"
                type="date"
                className={`input-field ${errors.date_of_birth ? "input-error" : ""}`}
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              />
            </FormField>

            <FormField label="Gender" htmlFor="gender" error={errors.gender}>
              <select
                id="gender"
                className="input-field"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="">Select gender (optional)</option>
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="PIN Code" htmlFor="pin_code" required error={errors.pin_code}>
              <input
                id="pin_code"
                type="text"
                maxLength={6}
                inputMode="numeric"
                className={`input-field ${errors.pin_code ? "input-error" : ""}`}
                placeholder="6-digit PIN code"
                value={form.pin_code}
                onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, "") })}
              />
            </FormField>
          </div>

          <FormField
            label="Current Residential Address"
            htmlFor="residential_address"
            required
            error={errors.residential_address}
          >
            <textarea
              id="residential_address"
              rows={2}
              className={`input-field ${errors.residential_address ? "input-error" : ""}`}
              placeholder="House/Flat no., Street, Locality"
              value={form.residential_address}
              onChange={(e) => setForm({ ...form, residential_address: e.target.value })}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField label="City" htmlFor="city" required error={errors.city}>
              <input
                id="city"
                type="text"
                className={`input-field ${errors.city ? "input-error" : ""}`}
                placeholder="e.g. Bengaluru"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </FormField>

            <FormField label="State" htmlFor="state" required error={errors.state}>
              <select
                id="state"
                className={`input-field ${errors.state ? "input-error" : ""}`}
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FileUploadField
            id="profile_photo"
            label="Profile Photo"
            accept=".jpg,.jpeg,.png,.webp"
            hint="Clear front-facing photo (JPG, PNG, WEBP up to 5 MB)"
            file={profilePhoto}
            existingUrl={existingPhotoUrl}
            error={errors.profile_photo}
            onChange={(file) => setProfilePhoto(file)}
            onClear={() => setProfilePhoto(null)}
          />

          {!isExisting && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Driver Declarations
              </p>
              {[
                { key: "accepted_terms", label: "I accept the Driver Terms and Conditions" },
                { key: "accepted_privacy_policy", label: "I consent to the Privacy Policy" },
                { key: "accepted_code_of_conduct", label: "I agree to the Driver Code of Conduct" },
                { key: "accepted_safety_guidelines", label: "I acknowledge all Safety Guidelines" },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form[item.key]}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
              {errors.declarations && (
                <p className="text-xs font-medium text-red-600">{errors.declarations}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : isExisting ? "Update & Continue" : "Save & Continue"}
              {!saving && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
