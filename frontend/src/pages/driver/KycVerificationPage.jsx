import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import { ID_PROOF_OPTIONS } from "../../utils/constants";
import {
  validateAadhaar,
  validateFile,
  validateMobile,
  validatePAN,
  validateRequired,
} from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import FileUploadField from "../../components/FileUploadField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";

export default function KycVerificationPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [existingKyc, setExistingKyc] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    id_proof_type: "aadhaar",
    aadhaar_number: "",
    pan_number: "",
    emergency_contact_name: "",
    emergency_contact_number: "",
  });

  const [files, setFiles] = useState({
    aadhaar_document: null,
    pan_document: null,
    address_proof: null,
    selfie_verification: null,
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes, kycRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getKycStatus(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") setStatusData(statusRes.value.data);
        if (profileRes.status === "rejected" && profileRes.reason?.response?.status === 404) {
          setHasProfile(false);
        }
        if (kycRes.status === "fulfilled") {
          const k = kycRes.value.data;
          setIsExisting(true);
          setExistingKyc(k);
          setForm({
            id_proof_type: k.id_proof_type || "aadhaar",
            aadhaar_number: "",
            pan_number: "",
            emergency_contact_name: k.emergency_contact_name || "",
            emergency_contact_number: k.emergency_contact_number || "",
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
    if (form.id_proof_type === "aadhaar") {
      if (!isExisting || form.aadhaar_number.trim()) {
        const err = validateAadhaar(form.aadhaar_number);
        if (err) next.aadhaar_number = err;
      }
      const docErr = validateFile(files.aadhaar_document, {
        required: !isExisting && !existingKyc?.aadhaar_document_url,
        label: "Aadhaar document",
      });
      if (docErr) next.aadhaar_document = docErr;
    } else if (form.aadhaar_number.trim()) {
      const err = validateAadhaar(form.aadhaar_number);
      if (err) next.aadhaar_number = err;
    }

    if (form.id_proof_type === "pan") {
      if (!isExisting || form.pan_number.trim()) {
        const err = validatePAN(form.pan_number);
        if (err) next.pan_number = err;
      }
      const docErr = validateFile(files.pan_document, {
        required: !isExisting && !existingKyc?.pan_document_url,
        label: "PAN card document",
      });
      if (docErr) next.pan_document = docErr;
    } else if (form.pan_number.trim()) {
      const err = validatePAN(form.pan_number);
      if (err) next.pan_number = err;
    }

    const addrErr = validateFile(files.address_proof, {
      required: !isExisting && !existingKyc?.address_proof_url,
      label: "Address proof",
    });
    if (addrErr) next.address_proof = addrErr;

    const selfieErr = validateFile(files.selfie_verification, {
      imageOnly: true,
      required: !isExisting && !existingKyc?.selfie_verification_url,
      label: "Selfie verification",
    });
    if (selfieErr) next.selfie_verification = selfieErr;

    const ecNameErr = validateRequired(form.emergency_contact_name, "Emergency contact name");
    if (ecNameErr) next.emergency_contact_name = ecNameErr;

    const ecPhoneErr = validateMobile(form.emergency_contact_number);
    if (ecPhoneErr) next.emergency_contact_number = ecPhoneErr;

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const fd = new FormData();
    fd.append("id_proof_type", form.id_proof_type);
    fd.append("emergency_contact_name", form.emergency_contact_name.trim());
    fd.append("emergency_contact_number", form.emergency_contact_number.trim());
    if (form.aadhaar_number.trim()) fd.append("aadhaar_number", form.aadhaar_number.trim());
    if (form.pan_number.trim()) fd.append("pan_number", form.pan_number.trim().toUpperCase());
    if (files.aadhaar_document) fd.append("aadhaar_document", files.aadhaar_document);
    if (files.pan_document) fd.append("pan_document", files.pan_document);
    if (files.address_proof) fd.append("address_proof", files.address_proof);
    if (files.selfie_verification) fd.append("selfie_verification", files.selfie_verification);

    setSaving(true);
    try {
      if (isExisting) {
        await driverService.updateKyc(fd);
        toast.success("KYC details updated and queued for verification.");
      } else {
        await driverService.uploadKyc(fd);
        toast.success("KYC documents uploaded! Proceed to Driving Licence.");
      }
      navigate("/driver/register/license");
    } catch (err) {
      const msg = extractApiError(err, "Failed to submit KYC details.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading KYC verification..." />;

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        <RegistrationStepper currentStep={2} statusData={statusData} />
        <AlertBanner
          variant="warning"
          title="Personal Information Required First"
          message="Please complete Step 1 (Personal Information) before uploading KYC documents."
        />
        <Link to="/driver/register/personal" className="btn-primary">
          Go to Step 1: Personal Information
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={2} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Step 2: Identity Verification (KYC)</h2>
            <p className="mt-1 text-sm text-slate-500">
              Sensitive Aadhaar and PAN numbers are encrypted at rest and masked for your safety.
            </p>
          </div>
          {existingKyc && <StatusBadge status={existingKyc.verification_status} />}
        </div>

        {existingKyc?.verification_status === "rejected" && existingKyc?.rejection_reason && (
          <AlertBanner
            variant="error"
            title="KYC Rejected — Re-upload Required"
            message={existingKyc.rejection_reason}
            className="mb-5"
          />
        )}

        <AlertBanner variant="error" message={apiError} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <FormField label="Primary ID Proof Type" htmlFor="id_proof_type" required>
              <select
                id="id_proof_type"
                className="input-field"
                value={form.id_proof_type}
                onChange={(e) => setForm({ ...form, id_proof_type: e.target.value })}
              >
                {ID_PROOF_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="Aadhaar Number"
              htmlFor="aadhaar_number"
              required={form.id_proof_type === "aadhaar" && !isExisting}
              hint={
                existingKyc?.aadhaar_masked
                  ? `On file: ${existingKyc.aadhaar_masked} (leave blank to keep)`
                  : "12-digit Aadhaar number"
              }
              error={errors.aadhaar_number}
            >
              <input
                id="aadhaar_number"
                type="text"
                maxLength={12}
                inputMode="numeric"
                className={`input-field ${errors.aadhaar_number ? "input-error" : ""}`}
                placeholder={existingKyc?.aadhaar_masked || "123456789012"}
                value={form.aadhaar_number}
                onChange={(e) =>
                  setForm({ ...form, aadhaar_number: e.target.value.replace(/\D/g, "") })
                }
              />
            </FormField>

            <FormField
              label="PAN Number"
              htmlFor="pan_number"
              required={form.id_proof_type === "pan" && !isExisting}
              hint={
                existingKyc?.pan_masked
                  ? `On file: ${existingKyc.pan_masked} (leave blank to keep)`
                  : "Format: ABCDE1234F"
              }
              error={errors.pan_number}
            >
              <input
                id="pan_number"
                type="text"
                maxLength={10}
                className={`input-field uppercase ${errors.pan_number ? "input-error" : ""}`}
                placeholder={existingKyc?.pan_masked || "ABCDE1234F"}
                value={form.pan_number}
                onChange={(e) => setForm({ ...form, pan_number: e.target.value.toUpperCase() })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FileUploadField
              id="aadhaar_document"
              label="Aadhaar Card Document"
              required={form.id_proof_type === "aadhaar"}
              file={files.aadhaar_document}
              existingUrl={existingKyc?.aadhaar_document_url}
              error={errors.aadhaar_document}
              onChange={(f) => setFiles({ ...files, aadhaar_document: f })}
              onClear={() => setFiles({ ...files, aadhaar_document: null })}
            />

            <FileUploadField
              id="pan_document"
              label="PAN Card Document"
              required={form.id_proof_type === "pan"}
              file={files.pan_document}
              existingUrl={existingKyc?.pan_document_url}
              error={errors.pan_document}
              onChange={(f) => setFiles({ ...files, pan_document: f })}
              onClear={() => setFiles({ ...files, pan_document: null })}
            />

            <FileUploadField
              id="address_proof"
              label="Current Address Proof"
              required
              file={files.address_proof}
              existingUrl={existingKyc?.address_proof_url}
              error={errors.address_proof}
              onChange={(f) => setFiles({ ...files, address_proof: f })}
              onClear={() => setFiles({ ...files, address_proof: null })}
            />

            <FileUploadField
              id="selfie_verification"
              label="Selfie Verification Photo"
              required
              accept=".jpg,.jpeg,.png,.webp"
              hint="Clear selfie photo (JPG, PNG, WEBP up to 5 MB)"
              file={files.selfie_verification}
              existingUrl={existingKyc?.selfie_verification_url}
              error={errors.selfie_verification}
              onChange={(f) => setFiles({ ...files, selfie_verification: f })}
              onClear={() => setFiles({ ...files, selfie_verification: null })}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 border-t border-slate-100 pt-5 md:grid-cols-2">
            <FormField
              label="Emergency Contact Name"
              htmlFor="emergency_contact_name"
              required
              error={errors.emergency_contact_name}
            >
              <input
                id="emergency_contact_name"
                type="text"
                className={`input-field ${errors.emergency_contact_name ? "input-error" : ""}`}
                placeholder="Full name of family member or contact"
                value={form.emergency_contact_name}
                onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
              />
            </FormField>

            <FormField
              label="Emergency Contact Number"
              htmlFor="emergency_contact_number"
              required
              error={errors.emergency_contact_number}
            >
              <input
                id="emergency_contact_number"
                type="tel"
                className={`input-field ${errors.emergency_contact_number ? "input-error" : ""}`}
                placeholder="e.g. 9844444444"
                value={form.emergency_contact_number}
                onChange={(e) => setForm({ ...form, emergency_contact_number: e.target.value })}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link to="/driver/register/personal" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Previous
            </Link>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? "Uploading..." : isExisting ? "Update & Continue" : "Save & Continue"}
              {!saving && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
