export type OnboardingStepKey = "permissions" | "intro" | "onboarding";

type CompletionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const onboardingKey = (userId: string, step: OnboardingStepKey) =>
  `kelimeci-${step}-completed:${userId}`;

// Legacy device-wide flags cannot prove which account completed a step.
export const hasCompletedOnboardingStep = (
  storage: CompletionStorage, userId: string, step: OnboardingStepKey,
) => storage.getItem(onboardingKey(userId, step)) === "true";

export const completeOnboardingStep = (
  storage: CompletionStorage, userId: string, step: OnboardingStepKey,
) => storage.setItem(onboardingKey(userId, step), "true");

export const pendingOnboardingStep = (storage: CompletionStorage, userId: string) => {
  if (!hasCompletedOnboardingStep(storage, userId, "permissions")) return "permissions";
  if (!hasCompletedOnboardingStep(storage, userId, "intro")) return "intro";
  return null;
};