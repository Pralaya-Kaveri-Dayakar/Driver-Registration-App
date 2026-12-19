import { ExternalLink, FileText, ImageOff, Loader2 } from "lucide-react";
import { useSecureDocument } from "../hooks/useSecureDocument";

export default function SecureDocumentPreview({ url, label = "Document", className = "" }) {
  const { objectUrl, mimeType, loading, error } = useSecureDocument(url);

  if (!url) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-400 ${className}`}
      >
        <ImageOff className="mb-1 h-5 w-5" />
        <span>No {label}</span>
      </div>
    );
  }

  const isPdf = mimeType.includes("pdf") || url.toLowerCase().endsWith(".pdf");

  return (
    <div className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white ${className}`}>
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
        <span className="truncate text-xs font-semibold text-slate-700">{label}</span>
        {objectUrl && (
          <a
            href={objectUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Open
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      <div className="flex min-h-[140px] items-center justify-center bg-slate-50/50 p-2">
        {loading && <Loader2 className="h-6 w-6 animate-spin text-blue-600" />}
        {!loading && error && <p className="text-xs text-red-500">{error}</p>}
        {!loading && !error && objectUrl && (
          isPdf ? (
            <div className="flex flex-col items-center gap-2 py-4 text-slate-600">
              <FileText className="h-9 w-9 text-blue-600" />
              <span className="text-xs font-medium">PDF Document Ready</span>
              <a
                href={objectUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Preview PDF
              </a>
            </div>
          ) : (
            <img
              src={objectUrl}
              alt={label}
              className="max-h-44 w-full rounded-lg object-contain"
            />
          )
        )}
      </div>
    </div>
  );
}
