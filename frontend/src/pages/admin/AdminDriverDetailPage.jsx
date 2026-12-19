import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  UserCheck,
  Ban,
} from "lucide-react";
import { adminService } from "../../services/adminService";
import { useToast } from "../../hooks/useToast";
import { extractApiError, formatDate, formatDateTime, formatStatusLabel } from "../../utils/formatters";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";
import SecureDocumentPreview from "../../components/SecureDocumentPreview";

function InfoGrid({ items }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(({ label, value }) => (
        <div key={label}>
          <p className="text-xs font-medium text-slate-400">{label}</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800">{value || "—"}</p>
        </div>
      ))}
    </div>
  );
}

function SectionVerificationPanel({
  title,
  sectionKey,
  record,
  busySection,
  onVerify,
  onReject,
  children,
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const status = record?.verification_status || "not_submitted";
  const isBusy = busySection === sectionKey;

  const submitReject = async () => {
    if (!reason.trim()) return;
    await onReject(sectionKey, reason.trim(), notes.trim());
    setRejectOpen(false);
    setReason("");
    setNotes("");
  };

  return (
    <div className="card-surface p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <StatusBadge status={status} />
        </div>

        {record && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onVerify(sectionKey)}
              className="btn-success text-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isBusy ? "Updating..." : "Approve"}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setRejectOpen((v) => !v)}
              className="btn-danger text-xs"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject
            </button>
          </div>
        )}
      </div>

      {record?.rejection_reason && (
        <AlertBanner
          variant="error"
          title="Current Rejection Reason"
          message={record.rejection_reason}
          className="mb-4"
        />
      )}

      {rejectOpen && (
        <div className="mb-5 space-y-3 rounded-xl border border-red-200 bg-red-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-800">
            Provide Rejection Reason for {title}
          </p>
          <textarea
            rows={2}
            placeholder="Explain clearly why this document/section is rejected..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="input-field"
          />
          <input
            type="text"
            placeholder="Optional internal notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectOpen(false)}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!reason.trim() || isBusy}
              onClick={submitReject}
              className="btn-danger px-4 py-1.5 text-xs"
            >
              Confirm Rejection
            </button>
          </div>
        </div>
      )}

      {record ? children : <p className="text-sm text-slate-400">Not submitted by driver yet.</p>}
    </div>
  );
}

export default function AdminDriverDetailPage() {
  const { driverId } = useParams();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dossier, setDossier] = useState(null);
  const [busySection, setBusySection] = useState("");
  const [finalActionLoading, setFinalActionLoading] = useState(false);
  const [showFinalReject, setShowFinalReject] = useState(false);
  const [finalRejectReason, setFinalRejectReason] = useState("");
  const [approvalNotes, setApprovalNotes] = useState("");

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminService.getDriverDetails(driverId);
      setDossier(res.data);
    } catch (err) {
      setError(extractApiError(err, "Failed to load driver details."));
    } finally {
      setLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const handleSectionVerify = async (section) => {
    setBusySection(section);
    try {
      await adminService.verifySection(section, driverId, {
        status: "verified",
        notes: `${section.toUpperCase()} verified by administrator`,
      });
      toast.success(`${formatStatusLabel(section)} approved.`);
      await loadDossier();
    } catch (err) {
      toast.error(extractApiError(err, `Failed to verify ${section}.`));
    } finally {
      setBusySection("");
    }
  };

  const handleSectionReject = async (section, rejectionReason, notes) => {
    setBusySection(section);
    try {
      await adminService.verifySection(section, driverId, {
        status: "rejected",
        rejection_reason: rejectionReason,
        notes: notes || undefined,
      });
      toast.info(`${formatStatusLabel(section)} rejected.`);
      await loadDossier();
    } catch (err) {
      toast.error(extractApiError(err, `Failed to reject ${section}.`));
    } finally {
      setBusySection("");
    }
  };

  const handleFinalApprove = async () => {
    setFinalActionLoading(true);
    try {
      const res = await adminService.approveDriver(driverId, approvalNotes.trim());
      setDossier(res.data);
      toast.success("Driver registration approved and account activated!");
    } catch (err) {
      toast.error(extractApiError(err, "Cannot approve driver yet."));
    } finally {
      setFinalActionLoading(false);
    }
  };

  const handleFinalReject = async () => {
    if (finalRejectReason.trim().length < 5) {
      toast.error("Rejection reason must be at least 5 characters.");
      return;
    }
    setFinalActionLoading(true);
    try {
      const res = await adminService.rejectDriver(driverId, {
        rejection_reason: finalRejectReason.trim(),
      });
      setDossier(res.data);
      setShowFinalReject(false);
      setFinalRejectReason("");
      toast.info("Driver application rejected.");
    } catch (err) {
      toast.error(extractApiError(err, "Failed to reject driver application."));
    } finally {
      setFinalActionLoading(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading complete driver dossier..." />;
  if (error || !dossier) {
    return (
      <div className="space-y-4">
        <Link to="/admin/drivers" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Back to Drivers
        </Link>
        <AlertBanner variant="error" message={error || "Driver not found."} />
      </div>
    );
  }

  const { driver, kyc, license, vehicle, bank, work_preferences: prefs, registration_status: regStatus, review_history: history } =
    dossier;

  const allVerified =
    regStatus?.personal_info_status === "completed" &&
    regStatus?.kyc_status === "verified" &&
    regStatus?.license_status === "verified" &&
    regStatus?.vehicle_status === "verified" &&
    regStatus?.bank_status === "verified";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/drivers" className="btn-secondary px-3.5 py-2 text-xs">
          <ArrowLeft className="h-4 w-4" />
          Back to Drivers List
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={driver.registration_status} />
          <StatusBadge status={driver.account_status} />
        </div>
      </div>

      {/* Header + Final Approval Action Box */}
      <div className="card-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              {driver.driver_id}
            </p>
            <h2 className="text-2xl font-bold text-slate-900">{driver.full_name}</h2>
            <p className="text-sm text-slate-500">
              {driver.mobile_number} • {driver.email} • {driver.city}, {driver.state}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!allVerified || finalActionLoading}
                onClick={handleFinalApprove}
                title={
                  allVerified
                    ? "Activate driver account"
                    : "Verify KYC, Licence, Vehicle, and Bank first"
                }
                className="btn-success"
              >
                <UserCheck className="h-4 w-4" />
                Approve &amp; Activate Driver
              </button>
              <button
                type="button"
                disabled={finalActionLoading}
                onClick={() => setShowFinalReject((v) => !v)}
                className="btn-danger"
              >
                <Ban className="h-4 w-4" />
                Reject Application
              </button>
            </div>
            {!allVerified && (
              <p className="text-xs text-amber-700">
                Approve KYC, Licence, Vehicle, and Bank individually to enable final activation.
              </p>
            )}
          </div>
        </div>

        {driver.rejection_reason && (
          <AlertBanner
            variant="error"
            title="Overall Application Rejection Reason"
            message={driver.rejection_reason}
            className="mt-4"
          />
        )}

        {allVerified && driver.registration_status !== "approved" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <input
              type="text"
              placeholder="Optional approval note..."
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              className="input-field max-w-md bg-white py-1.5"
            />
            <span className="text-xs font-medium text-emerald-800">
              All required verifications passed. Ready for final activation.
            </span>
          </div>
        )}

        {showFinalReject && (
          <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-bold uppercase text-red-800">
              Final Application Rejection Reason
            </p>
            <textarea
              rows={2}
              placeholder="Enter final rejection reason (min 5 characters)..."
              value={finalRejectReason}
              onChange={(e) => setFinalRejectReason(e.target.value)}
              className="input-field"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFinalReject(false)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={finalActionLoading}
                onClick={handleFinalReject}
                className="btn-danger px-4 py-1.5 text-xs"
              >
                Confirm Application Rejection
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Personal Info */}
      <div className="card-surface p-6">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">1. Personal Information</h3>
          <StatusBadge status={regStatus?.personal_info_status} />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <div className="lg:col-span-3">
            <InfoGrid
              items={[
                { label: "Full Name", value: driver.full_name },
                { label: "Date of Birth", value: formatDate(driver.date_of_birth) },
                { label: "Gender", value: formatStatusLabel(driver.gender) },
                { label: "PIN Code", value: driver.pin_code },
                { label: "Address", value: driver.residential_address },
                { label: "City", value: driver.city },
                { label: "State", value: driver.state },
                { label: "Registered At", value: formatDateTime(driver.created_at) },
              ]}
            />
          </div>
          <SecureDocumentPreview url={driver.profile_photo_url} label="Profile Photo" />
        </div>
      </div>

      {/* KYC */}
      <SectionVerificationPanel
        title="2. KYC Verification"
        sectionKey="kyc"
        record={kyc}
        busySection={busySection}
        onVerify={handleSectionVerify}
        onReject={handleSectionReject}
      >
        {kyc && (
          <div className="space-y-4">
            <InfoGrid
              items={[
                { label: "ID Proof Type", value: formatStatusLabel(kyc.id_proof_type) },
                { label: "Aadhaar (Masked)", value: kyc.aadhaar_masked },
                { label: "PAN (Masked)", value: kyc.pan_masked },
                {
                  label: "Emergency Contact",
                  value: `${kyc.emergency_contact_name} (${kyc.emergency_contact_number})`,
                },
              ]}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SecureDocumentPreview url={kyc.aadhaar_document_url} label="Aadhaar Document" />
              <SecureDocumentPreview url={kyc.pan_document_url} label="PAN Document" />
              <SecureDocumentPreview url={kyc.address_proof_url} label="Address Proof" />
              <SecureDocumentPreview url={kyc.selfie_verification_url} label="Selfie Verification" />
            </div>
          </div>
        )}
      </SectionVerificationPanel>

      {/* Licence */}
      <SectionVerificationPanel
        title="3. Driving Licence"
        sectionKey="license"
        record={license}
        busySection={busySection}
        onVerify={handleSectionVerify}
        onReject={handleSectionReject}
      >
        {license && (
          <div className="space-y-4">
            <InfoGrid
              items={[
                { label: "Licence Number", value: license.licence_number },
                { label: "Issuing State", value: license.issuing_state },
                { label: "Category", value: license.licence_category },
                { label: "Issue Date", value: formatDate(license.issue_date) },
                { label: "Expiry Date", value: formatDate(license.expiry_date) },
              ]}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SecureDocumentPreview url={license.front_image_url} label="Licence Front" />
              <SecureDocumentPreview url={license.back_image_url} label="Licence Back" />
            </div>
          </div>
        )}
      </SectionVerificationPanel>

      {/* Vehicle */}
      <SectionVerificationPanel
        title="4. Vehicle Registration"
        sectionKey="vehicle"
        record={vehicle}
        busySection={busySection}
        onVerify={handleSectionVerify}
        onReject={handleSectionReject}
      >
        {vehicle && (
          <div className="space-y-4">
            <InfoGrid
              items={[
                { label: "Ownership", value: formatStatusLabel(vehicle.vehicle_ownership) },
                { label: "Type", value: formatStatusLabel(vehicle.vehicle_type) },
                { label: "Registration No.", value: vehicle.registration_number },
                {
                  label: "Brand / Model",
                  value: `${vehicle.vehicle_brand} ${vehicle.vehicle_model} (${vehicle.manufacturing_year})`,
                },
                { label: "Colour", value: vehicle.vehicle_colour },
                { label: "Fuel Type", value: formatStatusLabel(vehicle.fuel_type) },
                { label: "Permit Details", value: vehicle.permit_details },
              ]}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SecureDocumentPreview url={vehicle.rc_document_url} label="RC Document" />
              <SecureDocumentPreview url={vehicle.insurance_document_url} label="Insurance" />
              <SecureDocumentPreview url={vehicle.fitness_certificate_url} label="Fitness Cert" />
              <SecureDocumentPreview url={vehicle.permit_document_url} label="Permit Doc" />
              {(vehicle.vehicle_photo_urls || []).map((pUrl, idx) => (
                <SecureDocumentPreview
                  key={pUrl}
                  url={pUrl}
                  label={`Vehicle Photo #${idx + 1}`}
                />
              ))}
            </div>
          </div>
        )}
      </SectionVerificationPanel>

      {/* Bank */}
      <SectionVerificationPanel
        title="5. Bank & Payout Details"
        sectionKey="bank"
        record={bank}
        busySection={busySection}
        onVerify={handleSectionVerify}
        onReject={handleSectionReject}
      >
        {bank && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
            <div className="lg:col-span-3">
              <InfoGrid
                items={[
                  { label: "Account Holder", value: bank.account_holder_name },
                  { label: "Bank Name", value: bank.bank_name },
                  { label: "Account (Masked)", value: bank.masked_account_number },
                  { label: "IFSC Code", value: bank.ifsc_code },
                  { label: "UPI ID", value: bank.upi_id },
                  { label: "Payout Enabled", value: bank.payout_enabled ? "Yes" : "No" },
                ]}
              />
            </div>
            <SecureDocumentPreview url={bank.cancelled_cheque_url} label="Cancelled Cheque / Passbook" />
          </div>
        )}
      </SectionVerificationPanel>

      {/* Work Preferences */}
      <div className="card-surface p-6">
        <h3 className="mb-4 border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
          6. Work Preferences
        </h3>
        {prefs ? (
          <InfoGrid
            items={[
              { label: "Preferred City", value: prefs.preferred_city },
              { label: "Working Areas", value: (prefs.preferred_working_areas || []).join(", ") },
              { label: "Working Type", value: formatStatusLabel(prefs.working_type) },
              { label: "Preferred Shift", value: formatStatusLabel(prefs.preferred_shift) },
              { label: "Service", value: formatStatusLabel(prefs.preferred_service) },
              { label: "Max Hours/Day", value: `${prefs.maximum_working_hours} hrs` },
              {
                label: "Available Days",
                value: (prefs.available_days || []).map(formatStatusLabel).join(", "),
              },
              { label: "Languages", value: (prefs.languages_known || []).join(", ") },
            ]}
          />
        ) : (
          <p className="text-sm text-slate-400">Not submitted yet.</p>
        )}
      </div>

      {/* Audit History */}
      <div className="card-surface p-6">
        <h3 className="mb-4 border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
          Admin Review Audit Log
        </h3>
        {history?.length > 0 ? (
          <div className="divide-y divide-slate-100 text-sm">
            {history.map((rev) => (
              <div key={rev.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <span className="font-semibold text-slate-800">
                    {formatStatusLabel(rev.section)}
                  </span>{" "}
                  — <StatusBadge status={rev.decision} />
                  {rev.rejection_reason && (
                    <span className="ml-2 text-red-700">Reason: {rev.rejection_reason}</span>
                  )}
                  {rev.notes && <span className="ml-2 text-slate-500">({rev.notes})</span>}
                </div>
                <span className="text-xs text-slate-400">
                  {rev.admin_email} • {formatDateTime(rev.reviewed_at)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No review actions recorded yet.</p>
        )}
      </div>
    </div>
  );
}
