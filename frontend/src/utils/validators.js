import {
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_IMAGE_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
} from "./constants";

const MOBILE_REGEX = /^(?:\+91|91)?([6-9]\d{9})$/;
const E164_REGEX = /^\+[1-9]\d{7,14}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_REGEX = /^\d{6}$/;
const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_ACC_REGEX = /^\d{9,18}$/;
const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const LICENCE_REGEX = /^[A-Z0-9\- ]{6,25}$/;
const VEHICLE_REG_REGEX = /^[A-Z0-9\- ]{5,15}$/;

export function validateMobile(value) {
  if (!value || !value.trim()) return "Mobile number is required.";
  const cleaned = value.trim().replace(/[\s\-()]/g, "");
  if (MOBILE_REGEX.test(cleaned) || E164_REGEX.test(cleaned)) return null;
  return "Enter a valid 10-digit Indian mobile number (or E.164 format).";
}

export function validateEmail(value) {
  if (!value || !value.trim()) return "Email address is required.";
  if (!EMAIL_REGEX.test(value.trim())) return "Enter a valid email address.";
  return null;
}

export function validateRequired(value, label) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return `${label} is required.`;
  }
  return null;
}

export function validateDOB(value) {
  if (!value) return "Date of birth is required.";
  const dob = new Date(`${value}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return "Invalid date of birth.";
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  if (age < 18) return "Driver must be at least 18 years old.";
  if (age > 85) return "Enter a valid date of birth.";
  return null;
}

export function validatePinCode(value) {
  if (!value || !value.trim()) return "PIN code is required.";
  if (!PIN_REGEX.test(value.trim())) return "PIN code must be exactly 6 digits.";
  return null;
}

export function validateAadhaar(value) {
  if (!value || !value.trim()) return "Aadhaar number is required.";
  const cleaned = value.replace(/[\s\-]/g, "");
  if (!AADHAAR_REGEX.test(cleaned)) return "Aadhaar number must be exactly 12 digits.";
  return null;
}

export function validatePAN(value) {
  if (!value || !value.trim()) return "PAN number is required.";
  const cleaned = value.trim().toUpperCase();
  if (!PAN_REGEX.test(cleaned)) return "Invalid PAN format (example: ABCDE1234F).";
  return null;
}

export function validateLicenceNumber(value) {
  if (!value || !value.trim()) return "Driving licence number is required.";
  const cleaned = value.trim().toUpperCase();
  if (!LICENCE_REGEX.test(cleaned)) return "Enter a valid driving licence number (6–25 alphanumeric chars).";
  return null;
}

export function validateLicenceDates(issueDate, expiryDate) {
  const errors = {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!issueDate) {
    errors.issue_date = "Issue date is required.";
  } else {
    const issue = new Date(`${issueDate}T00:00:00`);
    if (issue > today) errors.issue_date = "Issue date cannot be in the future.";
  }

  if (!expiryDate) {
    errors.expiry_date = "Expiry date is required.";
  } else {
    const expiry = new Date(`${expiryDate}T00:00:00`);
    if (expiry <= today) {
      errors.expiry_date = "Licence is expired. Expiry date must be in the future.";
    } else if (issueDate) {
      const issue = new Date(`${issueDate}T00:00:00`);
      if (expiry <= issue) {
        errors.expiry_date = "Expiry date must be later than issue date.";
      }
    }
  }
  return errors;
}

export function validateVehicleRegistration(value) {
  if (!value || !value.trim()) return "Registration number is required.";
  const cleaned = value.trim().toUpperCase().replace(/[\s\-]/g, "");
  if (!VEHICLE_REG_REGEX.test(cleaned)) return "Invalid vehicle registration number (e.g., KA01AB1234).";
  return null;
}

export function validateManufacturingYear(value) {
  const year = Number(value);
  const maxYear = new Date().getFullYear() + 1;
  if (!value || Number.isNaN(year) || year < 1995 || year > maxYear) {
    return `Manufacturing year must be between 1995 and ${maxYear}.`;
  }
  return null;
}

export function validateAccountNumber(value) {
  if (!value || !value.trim()) return "Account number is required.";
  const cleaned = value.replace(/\s+/g, "");
  if (!BANK_ACC_REGEX.test(cleaned)) return "Account number must contain 9 to 18 digits.";
  return null;
}

export function validateIFSC(value) {
  if (!value || !value.trim()) return "IFSC code is required.";
  const cleaned = value.trim().toUpperCase();
  if (!IFSC_REGEX.test(cleaned)) return "Invalid IFSC format (example: HDFC0001234).";
  return null;
}

export function validateUPI(value) {
  if (!value || !value.trim()) return null;
  if (!UPI_REGEX.test(value.trim())) return "Invalid UPI ID format (example: name@okhdfcbank).";
  return null;
}

export function validateFile(file, { imageOnly = false, required = false, label = "File" } = {}) {
  if (!file) {
    return required ? `${label} is required.` : null;
  }
  const allowed = imageOnly ? ALLOWED_IMAGE_TYPES : ALLOWED_DOCUMENT_TYPES;
  const typeLabel = imageOnly ? "JPG, PNG, or WEBP image" : "JPG, PNG, WEBP, or PDF file";
  if (file.type && !allowed.includes(file.type.toLowerCase())) {
    return `${label} must be a ${typeLabel}.`;
  }
  if (file.size === 0) {
    return `${label} cannot be empty.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `${label} exceeds the ${MAX_FILE_SIZE_MB} MB limit.`;
  }
  return null;
}
