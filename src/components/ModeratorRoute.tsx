import { useAuth } from '@/contexts/AuthContext';
import { useUserRole } from '@/hooks/useUserRole';
import { Navigate } from 'react-router-dom';
import { ReactNode } from 'react';
import PageTransitionLoader from '@/components/PageTransitionLoader';

interface ModeratorRouteProps {
  children: ReactNode;
}

const ModeratorRoute = ({ children }: ModeratorRouteProps) => {
  const { user, loading: authLoading } = useAuth();
  const { isModerator, loading: roleLoading } = useUserRole();

  if (authLoading || roleLoading) {
    return <PageTransitionLoader />;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!isModerator) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default ModeratorRoute;
