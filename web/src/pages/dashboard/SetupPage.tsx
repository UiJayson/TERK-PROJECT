import { Navigate, useLocation } from "react-router-dom";

/** The five-question setup form now lives in the business profile flow. */
export function SetupPage() {
  const location = useLocation();
  return <Navigate to={{ pathname: "/app/onboarding", search: location.search }} replace />;
}
