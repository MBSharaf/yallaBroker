import { Navigate } from 'react-router';
import { usePermissions } from './permissions';

/** Opens the first page the employee may see. */
export function PortalHome() {
  const { can, loading } = usePermissions();
  if (loading) return null;
  return <Navigate to={can('team.view') ? '/portal/team' : '/account/security'} replace />;
}
