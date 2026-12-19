export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export const MAX_FILE_SIZE_MB = 5;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ALLOWED_DOCUMENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export const ID_PROOF_OPTIONS = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "pan", label: "PAN Card" },
  { value: "voter_id", label: "Voter ID" },
  { value: "passport", label: "Passport" },
];

export const LICENCE_CATEGORIES = ["LMV", "MCWG", "MCWOG", "TRANS", "HMV", "LMV-TR"];

export const VEHICLE_OWNERSHIP_OPTIONS = [
  { value: "own", label: "Own Vehicle" },
  { value: "rental", label: "Rental Vehicle" },
  { value: "company_provided", label: "Company Provided" },
];

export const VEHICLE_TYPE_OPTIONS = [
  { value: "car", label: "Car" },
  { value: "bike", label: "Bike" },
  { value: "auto", label: "Auto Rickshaw" },
  { value: "van", label: "Van" },
  { value: "truck", label: "Truck" },
];

export const FUEL_TYPE_OPTIONS = [
  { value: "petrol", label: "Petrol" },
  { value: "diesel", label: "Diesel" },
  { value: "ev", label: "Electric (EV)" },
  { value: "cng", label: "CNG" },
  { value: "hybrid", label: "Hybrid" },
];

export const WORKING_TYPE_OPTIONS = [
  { value: "full_time", label: "Full-Time" },
  { value: "part_time", label: "Part-Time" },
];

export const PREFERRED_SHIFT_OPTIONS = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "night", label: "Night" },
  { value: "flexible", label: "Flexible" },
];

export const PREFERRED_SERVICE_OPTIONS = [
  { value: "passenger", label: "Passenger Rides" },
  { value: "delivery", label: "Delivery" },
  { value: "logistics", label: "Logistics & Cargo" },
];

export const WEEKDAYS = [
  { value: "monday", label: "Mon" },
  { value: "tuesday", label: "Tue" },
  { value: "wednesday", label: "Wed" },
  { value: "thursday", label: "Thu" },
  { value: "friday", label: "Fri" },
  { value: "saturday", label: "Sat" },
  { value: "sunday", label: "Sun" },
];

export const REGISTRATION_STEPS = [
  { key: "personal", step: 1, title: "Personal Info", path: "/driver/register/personal" },
  { key: "kyc", step: 2, title: "KYC Verification", path: "/driver/register/kyc" },
  { key: "license", step: 3, title: "Driving Licence", path: "/driver/register/license" },
  { key: "vehicle", step: 4, title: "Vehicle Info", path: "/driver/register/vehicle" },
  { key: "bank", step: 5, title: "Bank Details", path: "/driver/register/bank" },
  { key: "preferences", step: 6, title: "Preferences", path: "/driver/register/preferences" },
  { key: "review", step: 7, title: "Review & Submit", path: "/driver/register/review" },
];

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];
