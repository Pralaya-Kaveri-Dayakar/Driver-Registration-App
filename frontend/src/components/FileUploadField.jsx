import { Upload, FileText, CheckCircle2, X } from "lucide-react";
import { MAX_FILE_SIZE_MB } from "../utils/constants";
import { useSecureDocument } from "../hooks/useSecureDocument";

export default function FileUploadField({
  id,
  label,
  required = false,
  accept = ".jpg,.jpeg,.png,.webp,.pdf",
  hint,
  error,
  file,
  files,
  multiple = false,
  existingUrl,
  onChange,
  onClear,
}) {
  const { objectUrl } = useSecureDocument(existingUrl);
  const selectedList = multiple ? files || [] : file ? [file] : [];

  const handleFileInput = (e) => {
    if (multiple) {
      const next = Array.from(e.target.files || []);
      onChange(next);
    } else {
      const next = e.target.files?.[0] || null;
      onChange(next);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
        {required && !existingUrl && <span className="ml-1 text-red-500">*</span>}
      </label>

      <label
        htmlFor={id}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${
          error
            ? "border-red-300 bg-red-50/40 hover:bg-red-50"
            : selectedList.length > 0
              ? "border-blue-400 bg-blue-50/40 hover:bg-blue-50/70"
              : "border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30"
        }`}
      >
        <input
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleFileInput}
          className="sr-only"
        />
        <Upload className="mb-1.5 h-5 w-5 text-blue-600" />
        <p className="text-xs font-semibold text-slate-700">
          {selectedList.length > 0
            ? `${selectedList.length} file(s) selected — click to replace`
            : "Click to choose file"}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {hint || `Max ${MAX_FILE_SIZE_MB} MB (${accept.replaceAll(".", "").toUpperCase()})`}
        </p>
      </label>

      {selectedList.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedList.map((f, idx) => (
            <div
              key={`${f.name}-${idx}`}
              className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs text-blue-800"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[200px] truncate font-medium">{f.name}</span>
              <span className="text-[11px] opacity-75">
                ({(f.size / 1024).toFixed(0)} KB)
              </span>
              {onClear && (
                <button
                  type="button"
                  onClick={() => onClear(idx)}
                  className="rounded p-0.5 hover:bg-blue-100"
                  aria-label="Remove selected file"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {existingUrl && selectedList.length === 0 && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Previously uploaded document on file
          </span>
          {objectUrl && (
            <a
              href={objectUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-blue-700 underline hover:text-blue-800"
            >
              View
            </a>
          )}
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
