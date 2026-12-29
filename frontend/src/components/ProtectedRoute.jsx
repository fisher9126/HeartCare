import { Navigate } from 'react-router-dom';
import { useAuth, getDefaultRouteForRole } from '../context/AuthContext';

export function ProtectedRoute({ allowedRoles, children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/dang-nhap" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return children;
}
