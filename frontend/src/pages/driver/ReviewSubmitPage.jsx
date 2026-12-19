import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Edit3, ArrowLeft, AlertTriangle } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import { formatDate, formatStatusLabel } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import AlertBanner from "../../components/AlertBanner";
import SecureDocumentPreview from "../../components/SecureDocumentPreview";

function SectionCard({ title, status, editPath, children }) {
  return (
    <div className="card-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-3">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          {status && <StatusBadge status={status} />}
        </div>
        <Link
          to={editPath}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
        >
          <Edit3 className="h-3.5 w-3.5" />
          Edit
        </Link>
      </div>
      {children}
    </div>
  );
}

function InfoPair({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-slate-800">{value || "—"}</p>
    </div>
  );
}

export default function ReviewSubmitPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState({
    status: null,
    profile: null,
    kyc: null,
    license: null,
    vehicle: null,
    bank: null,
    preferences: null,
  });

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      const [statusRes, profileRes, kycRes, licRes, vehRes, bankRes, prefsRes] =
        await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getKycStatus(),
          driverService.getLicenseDetails(),
          driverService.getVehicleDetails(),
          driverService.getBankDetails(),
          driverService.getPreferences(),
        ]);

      if (!active) return;
      setData({
        status: statusRes.status === "fulfilled" ? statusRes.value.data : null,
        profile: profileRes.status === "fulfilled" ? profileRes.value.data : null,
        kyc: kycRes.status === "fulfilled" ? kycRes.value.data : null,
        license: licRes.status === "fulfilled" ? licRes.value.data : null,
        vehicle: vehRes.status === "fulfilled" ? vehRes.value.data : null,
        bank: bankRes.status === "fulfilled" ? bankRes.value.data : null,
        preferences: prefsRes.status === "fulfilled" ? prefsRes.value.data : null,
      });
      setLoading(false);
    }
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await driverService.getRegistrationStatus();
      const st = res.data;
      if (st.completion_percentage < 100 && st.next_step) {
        toast.info("All saved sections are preserved. Complete any remaining step anytime.");
      } else {
        toast.success("Application verified & queued for admin approval!");
      }
      navigate("/driver/dashboard");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Preparing full registration summary..." />;

  const { status, profile, kyc, license, vehicle, bank, preferences } = data;
  const missingSections = [];
  if (!profile) missingSections.push("Personal Information");
  if (!kyc) missingSections.push("KYC Verification");
  if (!license) missingSections.push("Driving Licence");
  if (!vehicle) missingSections.push("Vehicle Information");
  if (!bank) missingSections.push("Bank Details");
  if (!preferences) missingSections.push("Work Preferences");

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={7} statusData={status} />

      <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 7: Review &amp; Submit Application</h2>
          <p className="mt-1 text-sm text-slate-500">
            Verify all entered details below before heading to your verification status dashboard.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-600">
            Completion: {status?.completion_percentage ?? 0}%
          </span>
          {status && <StatusBadge status={status.overall_registration_status} />}
        </div>
      </div>

      {missingSections.length > 0 && (
        <AlertBanner
          variant="warning"
          title="Incomplete Sections Detected"
          message={`You still need to complete: ${missingSections.join(", ")}.`}
        />
      )}

      <SectionCard
        title="1. Personal Information"
        status={status?.personal_info_status}
        editPath="/driver/register/personal"
      >
        {profile ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfoPair label="Driver ID" value={profile.driver_id} />
            <InfoPair label="Full Name" value={profile.full_name} />
            <InfoPair label="Mobile Number" value={profile.mobile_number} />
            <InfoPair label="Email" value={profile.email} />
            <InfoPair label="Date of Birth" value={formatDate(profile.date_of_birth)} />
            <InfoPair label="Gender" value={formatStatusLabel(profile.gender)} />
            <InfoPair
              label="Address"
              value={`${profile.residential_address}, ${profile.city}, ${profile.state} - ${profile.pin_code}`}
            />
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="2. KYC Verification"
        status={kyc?.verification_status || "not_submitted"}
        editPath="/driver/register/kyc"
      >
        {kyc ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <InfoPair label="ID Proof Type" value={formatStatusLabel(kyc.id_proof_type)} />
              <InfoPair label="Aadhaar (Masked)" value={kyc.aadhaar_masked} />
              <InfoPair label="PAN (Masked)" value={kyc.pan_masked} />
              <InfoPair
                label="Emergency Contact"
                value={`${kyc.emergency_contact_name} (${kyc.emergency_contact_number})`}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SecureDocumentPreview url={kyc.aadhaar_document_url} label="Aadhaar Doc" />
              <SecureDocumentPreview url={kyc.pan_document_url} label="PAN Doc" />
              <SecureDocumentPreview url={kyc.address_proof_url} label="Address Proof" />
              <SecureDocumentPreview url={kyc.selfie_verification_url} label="Selfie" />
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="3. Driving Licence"
        status={license?.verification_status || "not_submitted"}
        editPath="/driver/register/license"
      >
        {license ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <InfoPair label="Licence Number" value={license.licence_number} />
              <InfoPair label="Issuing State" value={license.issuing_state} />
              <InfoPair label="Category" value={license.licence_category} />
              <InfoPair label="Issue Date" value={formatDate(license.issue_date)} />
              <InfoPair label="Expiry Date" value={formatDate(license.expiry_date)} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SecureDocumentPreview url={license.front_image_url} label="Licence Front" />
              <SecureDocumentPreview url={license.back_image_url} label="Licence Back" />
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="4. Vehicle Information"
        status={vehicle?.verification_status || "not_submitted"}
        editPath="/driver/register/vehicle"
      >
        {vehicle ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <InfoPair label="Ownership" value={formatStatusLabel(vehicle.vehicle_ownership)} />
              <InfoPair label="Vehicle Type" value={formatStatusLabel(vehicle.vehicle_type)} />
              <InfoPair label="Registration No." value={vehicle.registration_number} />
              <InfoPair
                label="Brand / Model"
                value={`${vehicle.vehicle_brand} ${vehicle.vehicle_model} (${vehicle.manufacturing_year})`}
              />
              <InfoPair label="Colour" value={vehicle.vehicle_colour} />
              <InfoPair label="Fuel Type" value={formatStatusLabel(vehicle.fuel_type)} />
              <InfoPair label="Permit Details" value={vehicle.permit_details} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SecureDocumentPreview url={vehicle.rc_document_url} label="RC Document" />
              <SecureDocumentPreview url={vehicle.insurance_document_url} label="Insurance" />
              <SecureDocumentPreview url={vehicle.fitness_certificate_url} label="Fitness Cert" />
              <SecureDocumentPreview url={vehicle.vehicle_photo_urls?.[0]} label="Vehicle Photo" />
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="5. Bank & Payout Details"
        status={bank?.verification_status || "not_submitted"}
        editPath="/driver/register/bank"
      >
        {bank ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InfoPair label="Account Holder" value={bank.account_holder_name} />
            <InfoPair label="Bank Name" value={bank.bank_name} />
            <InfoPair label="Account (Masked)" value={bank.masked_account_number} />
            <InfoPair label="IFSC Code" value={bank.ifsc_code} />
            <InfoPair label="UPI ID" value={bank.upi_id} />
            <InfoPair label="Payouts Enabled" value={bank.payout_enabled ? "Yes" : "Pending Verification"} />
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="6. Work Preferences"
        status={preferences ? "completed" : "not_submitted"}
        editPath="/driver/register/preferences"
      >
        {preferences ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InfoPair label="Preferred City" value={preferences.preferred_city} />
            <InfoPair
              label="Working Areas"
              value={(preferences.preferred_working_areas || []).join(", ")}
            />
            <InfoPair label="Working Type" value={formatStatusLabel(preferences.working_type)} />
            <InfoPair label="Preferred Shift" value={formatStatusLabel(preferences.preferred_shift)} />
            <InfoPair label="Service" value={formatStatusLabel(preferences.preferred_service)} />
            <InfoPair label="Max Hours / Day" value={`${preferences.maximum_working_hours} hrs`} />
            <InfoPair
              label="Available Days"
              value={(preferences.available_days || []).map(formatStatusLabel).join(", ")}
            />
            <InfoPair label="Languages" value={(preferences.languages_known || []).join(", ")} />
          </div>
        ) : (
          <p className="text-sm text-slate-500">Not submitted yet.</p>
        )}
      </SectionCard>

      <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
        <Link to="/driver/register/preferences" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Back to Preferences
        </Link>

        <div className="flex items-center gap-3">
          {missingSections.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <AlertTriangle className="h-4 w-4" />
              Progress saved automatically
            </span>
          )}
          <button
            type="button"
            disabled={submitting}
            onClick={handleFinalSubmit}
            className="btn-primary px-6 py-3"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? "Submitting..." : "Confirm & Go to Dashboard"}
          </button>
        </div>
      </div>
    </div>
  );
}
