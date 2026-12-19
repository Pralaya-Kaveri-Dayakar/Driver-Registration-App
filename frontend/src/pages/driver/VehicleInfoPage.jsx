import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { driverService } from "../../services/driverService";
import { useToast } from "../../hooks/useToast";
import {
  FUEL_TYPE_OPTIONS,
  VEHICLE_OWNERSHIP_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from "../../utils/constants";
import {
  validateFile,
  validateManufacturingYear,
  validateRequired,
  validateVehicleRegistration,
} from "../../utils/validators";
import { extractApiError } from "../../utils/formatters";
import RegistrationStepper from "../../components/RegistrationStepper";
import FormField from "../../components/FormField";
import FileUploadField from "../../components/FileUploadField";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";
import StatusBadge from "../../components/StatusBadge";

export default function VehicleInfoPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);
  const [isExisting, setIsExisting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [existingVeh, setExistingVeh] = useState(null);
  const [apiError, setApiError] = useState("");
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    vehicle_ownership: "own",
    vehicle_type: "car",
    registration_number: "",
    vehicle_brand: "",
    vehicle_model: "",
    manufacturing_year: String(new Date().getFullYear()),
    vehicle_colour: "",
    fuel_type: "petrol",
    permit_details: "",
  });

  const [rcDoc, setRcDoc] = useState(null);
  const [insuranceDoc, setInsuranceDoc] = useState(null);
  const [fitnessDoc, setFitnessDoc] = useState(null);
  const [permitDoc, setPermitDoc] = useState(null);
  const [vehiclePhotos, setVehiclePhotos] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [statusRes, profileRes, vehRes] = await Promise.allSettled([
          driverService.getRegistrationStatus(),
          driverService.getProfile(),
          driverService.getVehicleDetails(),
        ]);
        if (!active) return;

        if (statusRes.status === "fulfilled") setStatusData(statusRes.value.data);
        if (profileRes.status === "rejected" && profileRes.reason?.response?.status === 404) {
          setHasProfile(false);
        }
        if (vehRes.status === "fulfilled") {
          const v = vehRes.value.data;
          setIsExisting(true);
          setExistingVeh(v);
          setForm({
            vehicle_ownership: v.vehicle_ownership || "own",
            vehicle_type: v.vehicle_type || "car",
            registration_number: v.registration_number || "",
            vehicle_brand: v.vehicle_brand || "",
            vehicle_model: v.vehicle_model || "",
            manufacturing_year: String(v.manufacturing_year || ""),
            vehicle_colour: v.vehicle_colour || "",
            fuel_type: v.fuel_type || "petrol",
            permit_details: v.permit_details || "",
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
    const regErr = validateVehicleRegistration(form.registration_number);
    if (regErr) next.registration_number = regErr;

    const brandErr = validateRequired(form.vehicle_brand, "Vehicle brand");
    if (brandErr) next.vehicle_brand = brandErr;

    const modelErr = validateRequired(form.vehicle_model, "Vehicle model");
    if (modelErr) next.vehicle_model = modelErr;

    const yearErr = validateManufacturingYear(form.manufacturing_year);
    if (yearErr) next.manufacturing_year = yearErr;

    const colourErr = validateRequired(form.vehicle_colour, "Vehicle colour");
    if (colourErr) next.vehicle_colour = colourErr;

    const rcErr = validateFile(rcDoc, {
      required: !isExisting && !existingVeh?.rc_document_url,
      label: "RC document",
    });
    if (rcErr) next.rc_document = rcErr;

    const insErr = validateFile(insuranceDoc, {
      required: !isExisting && !existingVeh?.insurance_document_url,
      label: "Insurance document",
    });
    if (insErr) next.insurance_document = insErr;

    const fitErr = validateFile(fitnessDoc, { required: false, label: "Fitness certificate" });
    if (fitErr) next.fitness_certificate = fitErr;

    const permErr = validateFile(permitDoc, { required: false, label: "Permit document" });
    if (permErr) next.permit_document = permErr;

    if (!isExisting && vehiclePhotos.length === 0) {
      next.vehicle_photos = "Please upload at least 1 vehicle photo (max 6).";
    } else if (vehiclePhotos.length > 6) {
      next.vehicle_photos = "You can upload up to 6 vehicle photos.";
    } else {
      for (const p of vehiclePhotos) {
        const pErr = validateFile(p, { imageOnly: true, label: "Vehicle photo" });
        if (pErr) {
          next.vehicle_photos = pErr;
          break;
        }
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    const fd = new FormData();
    fd.append("vehicle_ownership", form.vehicle_ownership);
    fd.append("vehicle_type", form.vehicle_type);
    fd.append("registration_number", form.registration_number.trim().toUpperCase());
    fd.append("vehicle_brand", form.vehicle_brand.trim());
    fd.append("vehicle_model", form.vehicle_model.trim());
    fd.append("manufacturing_year", String(Number(form.manufacturing_year)));
    fd.append("vehicle_colour", form.vehicle_colour.trim());
    fd.append("fuel_type", form.fuel_type);
    if (form.permit_details.trim()) fd.append("permit_details", form.permit_details.trim());
    if (rcDoc) fd.append("rc_document", rcDoc);
    if (insuranceDoc) fd.append("insurance_document", insuranceDoc);
    if (fitnessDoc) fd.append("fitness_certificate", fitnessDoc);
    if (permitDoc) fd.append("permit_document", permitDoc);
    vehiclePhotos.forEach((photo) => fd.append("vehicle_photos", photo));

    setSaving(true);
    try {
      if (isExisting) {
        await driverService.updateVehicle(fd);
        toast.success("Vehicle details updated.");
      } else {
        await driverService.addVehicle(fd);
        toast.success("Vehicle registered! Proceed to Bank Details.");
      }
      navigate("/driver/register/bank");
    } catch (err) {
      const msg = extractApiError(err, "Unable to save vehicle details.");
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading vehicle details..." />;

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        <RegistrationStepper currentStep={4} statusData={statusData} />
        <AlertBanner
          variant="warning"
          title="Personal Information Required First"
          message="Please complete Step 1 before registering your vehicle."
        />
        <Link to="/driver/register/personal" className="btn-primary">
          Go to Step 1
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RegistrationStepper currentStep={4} statusData={statusData} />

      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Step 4: Vehicle Information</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your vehicle specifications, RC, insurance, and upload vehicle photos.
            </p>
          </div>
          {existingVeh && <StatusBadge status={existingVeh.verification_status} />}
        </div>

        {existingVeh?.verification_status === "rejected" && existingVeh?.rejection_reason && (
          <AlertBanner
            variant="error"
            title="Vehicle Verification Rejected"
            message={existingVeh.rejection_reason}
            className="mb-5"
          />
        )}

        <AlertBanner variant="error" message={apiError} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <FormField label="Vehicle Ownership" htmlFor="vehicle_ownership" required>
              <select
                id="vehicle_ownership"
                className="input-field"
                value={form.vehicle_ownership}
                onChange={(e) => setForm({ ...form, vehicle_ownership: e.target.value })}
              >
                {VEHICLE_OWNERSHIP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Vehicle Type" htmlFor="vehicle_type" required>
              <select
                id="vehicle_type"
                className="input-field"
                value={form.vehicle_type}
                onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
              >
                {VEHICLE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Fuel Type" htmlFor="fuel_type" required>
              <select
                id="fuel_type"
                className="input-field"
                value={form.fuel_type}
                onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}
              >
                {FUEL_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="Registration Number"
              htmlFor="registration_number"
              required
              error={errors.registration_number}
            >
              <input
                id="registration_number"
                type="text"
                className={`input-field uppercase ${errors.registration_number ? "input-error" : ""}`}
                placeholder="e.g. KA01AB1234"
                value={form.registration_number}
                onChange={(e) =>
                  setForm({ ...form, registration_number: e.target.value.toUpperCase() })
                }
              />
            </FormField>

            <FormField label="Vehicle Brand" htmlFor="vehicle_brand" required error={errors.vehicle_brand}>
              <input
                id="vehicle_brand"
                type="text"
                className={`input-field ${errors.vehicle_brand ? "input-error" : ""}`}
                placeholder="e.g. Maruti Suzuki"
                value={form.vehicle_brand}
                onChange={(e) => setForm({ ...form, vehicle_brand: e.target.value })}
              />
            </FormField>

            <FormField label="Vehicle Model" htmlFor="vehicle_model" required error={errors.vehicle_model}>
              <input
                id="vehicle_model"
                type="text"
                className={`input-field ${errors.vehicle_model ? "input-error" : ""}`}
                placeholder="e.g. Dzire"
                value={form.vehicle_model}
                onChange={(e) => setForm({ ...form, vehicle_model: e.target.value })}
              />
            </FormField>

            <FormField
              label="Manufacturing Year"
              htmlFor="manufacturing_year"
              required
              error={errors.manufacturing_year}
            >
              <input
                id="manufacturing_year"
                type="number"
                min={1995}
                max={new Date().getFullYear() + 1}
                className={`input-field ${errors.manufacturing_year ? "input-error" : ""}`}
                value={form.manufacturing_year}
                onChange={(e) => setForm({ ...form, manufacturing_year: e.target.value })}
              />
            </FormField>

            <FormField label="Vehicle Colour" htmlFor="vehicle_colour" required error={errors.vehicle_colour}>
              <input
                id="vehicle_colour"
                type="text"
                className={`input-field ${errors.vehicle_colour ? "input-error" : ""}`}
                placeholder="e.g. White"
                value={form.vehicle_colour}
                onChange={(e) => setForm({ ...form, vehicle_colour: e.target.value })}
              />
            </FormField>

            <FormField label="Permit Details (Optional)" htmlFor="permit_details">
              <input
                id="permit_details"
                type="text"
                className="input-field"
                placeholder="e.g. State / All India Tourist Permit"
                value={form.permit_details}
                onChange={(e) => setForm({ ...form, permit_details: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FileUploadField
              id="rc_document"
              label="RC Document"
              required
              file={rcDoc}
              existingUrl={existingVeh?.rc_document_url}
              error={errors.rc_document}
              onChange={(f) => setRcDoc(f)}
              onClear={() => setRcDoc(null)}
            />

            <FileUploadField
              id="insurance_document"
              label="Vehicle Insurance Document"
              required
              file={insuranceDoc}
              existingUrl={existingVeh?.insurance_document_url}
              error={errors.insurance_document}
              onChange={(f) => setInsuranceDoc(f)}
              onClear={() => setInsuranceDoc(null)}
            />

            <FileUploadField
              id="fitness_certificate"
              label="Fitness Certificate (If Applicable)"
              file={fitnessDoc}
              existingUrl={existingVeh?.fitness_certificate_url}
              error={errors.fitness_certificate}
              onChange={(f) => setFitnessDoc(f)}
              onClear={() => setFitnessDoc(null)}
            />

            <FileUploadField
              id="permit_document"
              label="Permit Document (If Applicable)"
              file={permitDoc}
              existingUrl={existingVeh?.permit_document_url}
              error={errors.permit_document}
              onChange={(f) => setPermitDoc(f)}
              onClear={() => setPermitDoc(null)}
            />
          </div>

          <FileUploadField
            id="vehicle_photos"
            label="Vehicle Photos (1 to 6 images)"
            required={!isExisting}
            multiple
            accept=".jpg,.jpeg,.png,.webp"
            hint={
              existingVeh?.vehicle_photo_urls?.length
                ? `${existingVeh.vehicle_photo_urls.length} photo(s) currently on file — upload new ones only to replace`
                : "Upload exterior & interior photos (JPG, PNG, WEBP up to 5 MB each)"
            }
            files={vehiclePhotos}
            existingUrl={existingVeh?.vehicle_photo_urls?.[0]}
            error={errors.vehicle_photos}
            onChange={(list) => setVehiclePhotos(list)}
            onClear={(idx) => setVehiclePhotos((prev) => prev.filter((_, i) => i !== idx))}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link to="/driver/register/license" className="btn-secondary">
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
