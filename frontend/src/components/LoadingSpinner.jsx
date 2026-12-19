import { Loader2 } from "lucide-react";

export default function LoadingSpinner({ label = "Loading...", fullPage = false }) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 py-8 text-slate-500">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">{content}</div>
    );
  }
  return content;
}
