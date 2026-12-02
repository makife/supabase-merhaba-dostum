import { useAuth } from "@/contexts/AuthContext";
import { Navigate, useLocation } from "react-router-dom";
import { ReactNode, useEffect, useState, useRef } from "react";
import { loadSessionFromStorage } from "@/integrations/supabase/client";
import { Capacitor } from "@capacitor/core";
import PageTransitionLoader from "@/components/PageTransitionLoader";

interface ProtectedRouteProps {
  children: ReactNode;
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();

  const isNative = Capacitor.isNativePlatform();

  const [showLoading, setShowLoading] = useState(true);
  const [hasStoredSession, setHasStoredSession] = useState<boolean | null>(null);
  const [giveUp, setGiveUp] = useState(false);

  const checkedStorageRef = useRef(false);

  useEffect(() => {
    if (user) {
      setShowLoading(false);
      setGiveUp(false);
    }
  }, [user]);

  useEffect(() => {
    const handleSessionRecovered = () => {
      console.log("[ProtectedRoute] 🔐 Session recovered eventi alındı!");
    };
    window.addEventListener("session-recovered", handleSessionRecovered);
    return () => window.removeEventListener("session-recovered", handleSessionRecovered);
  }, []);

  useEffect(() => {
    if (!isNative || checkedStorageRef.current) return;
    checkedStorageRef.current = true;

    const checkStorage = async () => {
      try {
        const stored = await loadSessionFromStorage();
        setHasStoredSession(!!(stored?.refresh_token && stored?.user));
      } catch {
        setHasStoredSession(false);
      }
    };

    checkStorage();
  }, [isNative]);

  useEffect(() => {
    let loadingTimeout: NodeJS.Timeout;

    if (!authLoading) {
      loadingTimeout = setTimeout(() => setShowLoading(false), 500);
    }

    const maxWait = isNative && hasStoredSession ? 15000 : 5000;

    const giveUpTimeout = setTimeout(() => {
      if (!user) {
        console.log(`⏰ [ProtectedRoute] ${maxWait}ms timeout, redirect to auth`);
        setGiveUp(true);
      }
    }, maxWait);

    return () => {
      clearTimeout(loadingTimeout);
      clearTimeout(giveUpTimeout);
    };
  }, [authLoading, user, isNative, hasStoredSession]);

  if (user) return <>{children}</>;

  if (authLoading || showLoading) return <PageTransitionLoader />;

  if (isNative && hasStoredSession && !giveUp) return <PageTransitionLoader />;

  if (giveUp) {
    console.log("🚪 [ProtectedRoute] Redirect to /auth");
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  return <PageTransitionLoader />;
};

export default ProtectedRoute;
