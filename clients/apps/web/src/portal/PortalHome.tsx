import { Navigate } from 'react-router';
import { usePermissions } from './permissions';

/** Opens the first page the employee may see. */
export function PortalHome() {
  const { can, loading } = usePermissions();
  if (loading) return null;
  const home = can('projects.view')
    ? '/portal/overview'
    : can('marketplace.view')
      ? '/portal/brokerage'
      : can('team.view')
        ? '/portal/team'
        : '/account/security';
  return <Navigate to={home} replace />;
}
