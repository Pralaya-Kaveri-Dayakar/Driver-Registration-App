export function formatStatusLabel(status) {
  if (!status) return "Unknown";
  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(isoString) {
  if (!isoString) return "—";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function extractApiError(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (!data) {
    if (error?.message) return error.message;
    return fallback;
  }
  const details = data?.error?.details;
  if (Array.isArray(details) && details.length > 0) {
    const first = details[0];
    if (first?.message) return first.message;
  }
  return data.message || data.detail || fallback;
}
