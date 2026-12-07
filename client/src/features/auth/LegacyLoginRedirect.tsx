import { Navigate, useLocation } from "react-router-dom"

/** Preserve bookmarked login destinations and password-change notices. */
export default function LegacyLoginRedirect() {
  const { search, hash } = useLocation()
  return <Navigate to={`/login${search}${hash}`} replace />
}
