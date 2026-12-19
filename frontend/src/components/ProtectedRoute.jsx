import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export default function ProtectedRoute({ allowedRole, children }) {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    const loginPath = allowedRole === "admin" ? "/admin/login" : "/login";
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (allowedRole && role !== allowedRole) {
    const fallback = role === "admin" ? "/admin/dashboard" : "/driver/dashboard";
    return <Navigate to={fallback} replace />;
  }

  return children;
}
