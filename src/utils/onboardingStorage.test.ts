import { test } from "node:test";
import assert from "node:assert/strict";
import { completeOnboardingStep, hasCompletedOnboardingStep, pendingOnboardingStep } from "./onboardingStorage";

const makeStorage = () => {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
};

test("önceki hesabın ve cihazın tamamladığı izinler yeni hesapta KVKK'yı atlatmaz", () => {
  const storage = makeStorage();
  storage.setItem("kelimeci-permissions-completed", "true");
  storage.setItem("kelimeci-intro-completed", "true");
  completeOnboardingStep(storage, "old-account", "permissions");
  completeOnboardingStep(storage, "old-account", "intro");
  assert.equal(pendingOnboardingStep(storage, "new-account"), "permissions");
});

test("izinlerden sonra karşılama ve hediye gösterilir, bitirilen hesapta tekrarlanmaz", () => {
  const storage = makeStorage();
  completeOnboardingStep(storage, "new-account", "permissions");
  assert.equal(pendingOnboardingStep(storage, "new-account"), "intro");
  completeOnboardingStep(storage, "new-account", "intro");
  assert.equal(pendingOnboardingStep(storage, "new-account"), null);
  assert.equal(pendingOnboardingStep(storage, "other-account"), "permissions");
});

test("tanıtım turu da hesaplar arasında paylaşılmaz", () => {
  const storage = makeStorage();
  completeOnboardingStep(storage, "old-account", "onboarding");
  assert.equal(hasCompletedOnboardingStep(storage, "new-account", "onboarding"), false);
  assert.equal(hasCompletedOnboardingStep(storage, "old-account", "onboarding"), true);
});