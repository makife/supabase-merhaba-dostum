import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { OnboardingPermissions } from "@/components/OnboardingPermissions";
import { WelcomeIntroDialog } from "@/components/WelcomeIntroDialog";
import { completeOnboardingStep, pendingOnboardingStep } from "@/utils/onboardingStorage";

export const AccountOnboarding = ({ userId }: { userId: string }) => {
  const [step, setStep] = useState<"permissions" | "intro" | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setStep(pendingOnboardingStep(localStorage, userId)), 500);
    return () => clearTimeout(timer);
  }, [userId]);

  const handlePermissionsComplete = () => {
    completeOnboardingStep(localStorage, userId, "permissions");
    setStep(pendingOnboardingStep(localStorage, userId));
    window.dispatchEvent(new Event("permissionsCompleted"));
  };

  const handleIntroClose = () => {
    completeOnboardingStep(localStorage, userId, "intro");
    setStep(null);
  };

  return <>
    <OnboardingPermissions open={step === "permissions"} onComplete={handlePermissionsComplete} />
    <WelcomeIntroDialog open={step === "intro"} onClose={handleIntroClose} />
  </>;
};

export const OnboardingWrapper = () => {
  const { user, loading } = useAuth();
  if (loading || !user) return null;
  // Remount all dialog state on account changes, including consent and async work.
  return <AccountOnboarding key={user.id} userId={user.id} />;
};