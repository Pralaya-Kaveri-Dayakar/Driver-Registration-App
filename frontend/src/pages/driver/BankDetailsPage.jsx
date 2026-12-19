import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import {
  validateAccountNumber,
  validateFile,
  validateIFSC,
  validateRequired,
  validateUPI,
} from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import FileUploadField from "../../components/FileUploadField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";

export default function BankDetailsPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [existingBank, setExistingBank] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    account_holder_name: "",
    bank_name: "",
    account_number: "",
    confirm_account_number: "",
    ifsc_code: "",
    upi_id: "",
  });
  const [chequeFile, setChequeFile] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes, bankRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getBankDetails(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") setStatusData(statusRes.value.data);
        if (profileRes.status === "rejected" && profileRes.reason?.response?.status === 404) {
          setHasProfile(false);
        }
        if (bankRes.status === "fulfilled") {
          const b = bankRes.value.data;
          setIsExisting(true);
          setExistingBank(b);
          setForm({
            account_holder_name: b.account_holder_name || "",
            bank_name: b.bank_name || "",
            account_number: "",
            confirm_account_number: "",
            ifsc_code: b.ifsc_code || "",
            upi_id: b.upi_id || "",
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
    const holderErr = validateRequired(form.account_holder_name, "Account holder name");
    if (holderErr) next.account_holder_name = holderErr;

    const bankErr = validateRequired(form.bank_name, "Bank name");
    if (bankErr) next.bank_name = bankErr;

    if (!isExisting || form.account_number.trim() || form.confirm_account_number.trim()) {
      const accErr = validateAccountNumber(form.account_number);
      if (accErr) next.account_number = accErr;
      if (form.account_number.trim() !== form.confirm_account_number.trim()) {
        next.confirm_account_number = "Account numbers do not match.";
      }
    }

    const ifscErr = validateIFSC(form.ifsc_code);
    if (ifscErr) next.ifsc_code = ifscErr;

    const upiErr = validateUPI(form.upi_id);
    if (upiErr) next.upi_id = upiErr;

    const fileErr = validateFile(chequeFile, {
      required: !isExisting && !existingBank?.cancelled_cheque_url,
      label: "Cancelled cheque / Passbook",
    });
    if (fileErr) next.cancelled_cheque = fileErr;

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const fd = new FormData();
    fd.append("account_holder_name", form.account_holder_name.trim());
    fd.append("bank_name", form.bank_name.trim());
    if (form.account_number.trim()) {
      fd.append("account_number", form.account_number.trim());
      fd.append("confirm_account_number", form.confirm_account_number.trim());
    }
    fd.append("ifsc_code", form.ifsc_code.trim().toUpperCase());
    if (form.upi_id.trim()) fd.append("upi_id", form.upi_id.trim().toLowerCase());
    if (chequeFile) fd.append("cancelled_cheque", chequeFile);

    setSaving(true);
    try {
      if (isExisting) {
        await driverService.updateBank(fd);
        toast.success("Bank details updated.");
      } else {
        await driverService.addBank(fd);
        toast.success("Bank details saved! Proceed to Work Preferences.");
      }
      navigate("/driver/register/preferences");
    } catch (err) {
      const msg = extractApiError(err, "Unable to save bank details.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading bank details..." />;

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        <RegistrationStepper currentStep={5} statusData={statusData} />
        <AlertBanner
          variant="warning"
          title="Personal Information Required First"
          message="Please complete Step 1 before adding bank details."
        />
        <Link to="/driver/register/personal" className="btn-primary">
          Go to Step 1
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={5} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Step 5: Bank &amp; Payout Details</h2>
            <p className="mt-1 text-sm text-slate-500">
              Bank verification is required before enabling driver payouts. Account numbers are
              encrypted and masked.
            </p>
          </div>
          {existingBank && <StatusBadge status={existingBank.verification_status} />}
        </div>

        {existingBank?.verification_status === "rejected" && existingBank?.rejection_reason && (
          <AlertBanner
            variant="error"
            title="Bank Verification Rejected"
            message={existingBank.rejection_reason}
            className="mb-5"
          />
        )}

        <AlertBanner variant="error" message={apiError} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField
              label="Account Holder Name"
              htmlFor="account_holder_name"
              required
              error={errors.account_holder_name}
            >
              <input
                id="account_holder_name"
                type="text"
                className={`input-field ${errors.account_holder_name ? "input-error" : ""}`}
                placeholder="Name as on bank account"
                value={form.account_holder_name}
                onChange={(e) => setForm({ ...form, account_holder_name: e.target.value })}
              />
            </FormField>

            <FormField label="Bank Name" htmlFor="bank_name" required error={errors.bank_name}>
              <input
                id="bank_name"
                type="text"
                className={`input-field ${errors.bank_name ? "input-error" : ""}`}
                placeholder="e.g. HDFC Bank, State Bank of India"
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
              />
            </FormField>

            <FormField
              label="Account Number"
              htmlFor="account_number"
              required={!isExisting}
              hint={
                existingBank?.masked_account_number
                  ? `On file: ${existingBank.masked_account_number} (leave blank to keep unchanged)`
                  : "9 to 18 digits"
              }
              error={errors.account_number}
            >
              <input
                id="account_number"
                type="password"
                autoComplete="off"
                inputMode="numeric"
                maxLength={18}
                className={`input-field ${errors.account_number ? "input-error" : ""}`}
                placeholder={existingBank?.masked_account_number || "Enter account number"}
                value={form.account_number}
                onChange={(e) =>
                  setForm({ ...form, account_number: e.target.value.replace(/\D/g, "") })
                }
              />
            </FormField>

            <FormField
              label="Confirm Account Number"
              htmlFor="confirm_account_number"
              required={!isExisting || Boolean(form.account_number)}
              error={errors.confirm_account_number}
            >
              <input
                id="confirm_account_number"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                maxLength={18}
                className={`input-field ${errors.confirm_account_number ? "input-error" : ""}`}
                placeholder="Re-enter account number"
                value={form.confirm_account_number}
                onChange={(e) =>
                  setForm({ ...form, confirm_account_number: e.target.value.replace(/\D/g, "") })
                }
              />
            </FormField>

            <FormField label="IFSC Code" htmlFor="ifsc_code" required error={errors.ifsc_code}>
              <input
                id="ifsc_code"
                type="text"
                maxLength={11}
                className={`input-field uppercase ${errors.ifsc_code ? "input-error" : ""}`}
                placeholder="e.g. HDFC0001234"
                value={form.ifsc_code}
                onChange={(e) => setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })}
              />
            </FormField>

            <FormField label="UPI ID (Optional)" htmlFor="upi_id" error={errors.upi_id}>
              <input
                id="upi_id"
                type="text"
                className={`input-field ${errors.upi_id ? "input-error" : ""}`}
                placeholder="e.g. driver@okhdfcbank"
                value={form.upi_id}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
              />
            </FormField>
          </div>

          <FileUploadField
            id="cancelled_cheque"
            label="Cancelled Cheque / Bank Passbook Front Page"
            required
            file={chequeFile}
            existingUrl={existingBank?.cancelled_cheque_url}
            error={errors.cancelled_cheque}
            onChange={(f) => setChequeFile(f)}
            onClear={() => setChequeFile(null)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link to="/driver/register/vehicle" className="btn-secondary">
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
