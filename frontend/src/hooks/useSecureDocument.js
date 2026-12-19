import { useEffect, useState } from "react";
import { driverService } from "../services/driverService";

export function useSecureDocument(documentUrl) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [mimeType, setMimeType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!documentUrl) {
      setObjectUrl(null);
      setMimeType("");
      setError(null);
      return;
    }

    let cancelled = false;
    let localUrl = null;
    setLoading(true);
    setError(null);

    driverService
      .fetchDocumentBlob(documentUrl)
      .then((blob) => {
        if (cancelled) return;
        localUrl = URL.createObjectURL(blob);
        setObjectUrl(localUrl);
        setMimeType(blob.type || "");
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load secure document.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [documentUrl]);

  return { objectUrl, mimeType, loading, error };
}
