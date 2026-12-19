import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import { INDIAN_STATES, LICENCE_CATEGORIES } from "../../utils/constants";
import {
  validateFile,
  validateLicenceDates,
  validateLicenceNumber,
  validateRequired,
} from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import FileUploadField from "../../components/FileUploadField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";

export default function DrivingLicensePage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [existingLic, setExistingLic] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    licence_number: "",
    issuing_state: "",
    issue_date: "",
    expiry_date: "",
    licence_category: "LMV",
  });
  const [frontImage, setFrontImage] = useState(null);
  const [backImage, setBackImage] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes, licRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getLicenseDetails(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") setStatusData(statusRes.value.data);
        if (profileRes.status === "rejected" && profileRes.reason?.response?.status === 404) {
          setHasProfile(false);
        }
        if (licRes.status === "fulfilled") {
          const l = licRes.value.data;
          setIsExisting(true);
          setExistingLic(l);
          setForm({
            licence_number: l.licence_number || "",
            issuing_state: l.issuing_state || "",
            issue_date: l.issue_date || "",
            expiry_date: l.expiry_date || "",
            licence_category: l.licence_category || "LMV",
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

  const validate = () => {
    const next = {};
    const numErr = validateLicenceNumber(form.licence_number);
    if (numErr) next.licence_number = numErr;

    const stateErr = validateRequired(form.issuing_state, "Issuing state");
    if (stateErr) next.issuing_state = stateErr;

    const dateErrors = validateLicenceDates(form.issue_date, form.expiry_date);
    Object.assign(next, dateErrors);

    const catErr = validateRequired(form.licence_category, "Licence category");
    if (catErr) next.licence_category = catErr;

    const frontErr = validateFile(frontImage, {
      imageOnly: true,
      required: !isExisting && !existingLic?.front_image_url,
      label: "Front image",
    });
    if (frontErr) next.front_image = frontErr;

    const backErr = validateFile(backImage, {
      imageOnly: true,
      required: !isExisting && !existingLic?.back_image_url,
      label: "Back image",
    });
    if (backErr) next.back_image = backErr;

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const fd = new FormData();
    fd.append("licence_number", form.licence_number.trim().toUpperCase());
    fd.append("issuing_state", form.issuing_state.trim());
    fd.append("issue_date", form.issue_date);
    fd.append("expiry_date", form.expiry_date);
    fd.append("licence_category", form.licence_category.trim().toUpperCase());
    if (frontImage) fd.append("front_image", frontImage);
    if (backImage) fd.append("back_image", backImage);

    setSaving(true);
    try {
      if (isExisting) {
        await driverService.updateLicense(fd);
        toast.success("Driving licence updated.");
      } else {
        await driverService.addLicense(fd);
        toast.success("Driving licence added! Proceed to Vehicle Info.");
      }
      navigate("/driver/register/vehicle");
    } catch (err) {
      const msg = extractApiError(err, "Unable to save driving licence.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading driving licence details..." />;

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        <RegistrationStepper currentStep={3} statusData={statusData} />
        <AlertBanner
          variant="warning"
          title="Personal Information Required First"
          message="Please complete Step 1 before submitting driving licence details."
        />
        <Link to="/driver/register/personal" className="btn-primary">
          Go to Step 1
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={3} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Step 3: Driving Licence Information</h2>
            <p className="mt-1 text-sm text-slate-500">
              Provide a valid, non-expired driving licence and clear front &amp; back photos.
            </p>
          </div>
          {existingLic && <StatusBadge status={existingLic.verification_status} />}
        </div>

        {existingLic?.verification_status === "rejected" && existingLic?.rejection_reason && (
          <AlertBanner
            variant="error"
            title="Driving Licence Rejected"
            message={existingLic.rejection_reason}
            className="mb-5"
          />
        )}

        <AlertBanner variant="error" message={apiError} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField
              label="Driving Licence Number"
              htmlFor="licence_number"
              required
              error={errors.licence_number}
            >
              <input
                id="licence_number"
                type="text"
                className={`input-field uppercase ${errors.licence_number ? "input-error" : ""}`}
                placeholder="e.g. KA0120200012345"
                value={form.licence_number}
                onChange={(e) => setForm({ ...form, licence_number: e.target.value.toUpperCase() })}
              />
            </FormField>

            <FormField label="Issuing State" htmlFor="issuing_state" required error={errors.issuing_state}>
              <select
                id="issuing_state"
                className={`input-field ${errors.issuing_state ? "input-error" : ""}`}
                value={form.issuing_state}
                onChange={(e) => setForm({ ...form, issuing_state: e.target.value })}
              >
                <option value="">Select issuing state</option>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Issue Date" htmlFor="issue_date" required error={errors.issue_date}>
              <input
                id="issue_date"
                type="date"
                className={`input-field ${errors.issue_date ? "input-error" : ""}`}
                value={form.issue_date}
                onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
              />
            </FormField>

            <FormField
              label="Expiry Date"
              htmlFor="expiry_date"
              required
              hint="Must be a valid future date"
              error={errors.expiry_date}
            >
              <input
                id="expiry_date"
                type="date"
                className={`input-field ${errors.expiry_date ? "input-error" : ""}`}
                value={form.expiry_date}
                onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
              />
            </FormField>

            <FormField
              label="Licence Category"
              htmlFor="licence_category"
              required
              error={errors.licence_category}
            >
              <select
                id="licence_category"
                className={`input-field ${errors.licence_category ? "input-error" : ""}`}
                value={form.licence_category}
                onChange={(e) => setForm({ ...form, licence_category: e.target.value })}
              >
                {LICENCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FileUploadField
              id="front_image"
              label="Front Side of Licence"
              required
              accept=".jpg,.jpeg,.png,.webp"
              hint="JPG, PNG, WEBP up to 5 MB"
              file={frontImage}
              existingUrl={existingLic?.front_image_url}
              error={errors.front_image}
              onChange={(f) => setFrontImage(f)}
              onClear={() => setFrontImage(null)}
            />

            <FileUploadField
              id="back_image"
              label="Back Side of Licence"
              required
              accept=".jpg,.jpeg,.png,.webp"
              hint="JPG, PNG, WEBP up to 5 MB"
              file={backImage}
              existingUrl={existingLic?.back_image_url}
              error={errors.back_image}
              onChange={(f) => setBackImage(f)}
              onClear={() => setBackImage(null)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link to="/driver/register/kyc" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Previous
            </Link>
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
