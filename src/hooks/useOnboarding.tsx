import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { completeOnboardingStep, hasCompletedOnboardingStep, onboardingKey } from "@/utils/onboardingStorage";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  targetSelector?: string; // CSS selector for highlighting
  position?: "top" | "bottom" | "left" | "right";
}

export const useOnboarding = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    setShowOnboarding(false);
    setCurrentStep(0);
    if (!userId) return;
    let initialized = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const checkAndShowOnboarding = () => {
      const hasSeenOnboarding = hasCompletedOnboardingStep(localStorage, userId, "onboarding");
      const hasCompletedPermissions = hasCompletedOnboardingStep(localStorage, userId, "permissions");
      
      if (!hasSeenOnboarding && hasCompletedPermissions && !initialized) {
        initialized = true;
        // Target elementlerin render olmasını bekle
        timer = setTimeout(() => {
          setShowOnboarding(true);
        }, 800);
      }
    };

    // İlk kontrol
    checkAndShowOnboarding();

    // Custom event dinle (aynı sekmede değişiklikler için)
    const handlePermissionComplete = () => {
      checkAndShowOnboarding();
    };

    window.addEventListener('permissionsCompleted', handlePermissionComplete);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('permissionsCompleted', handlePermissionComplete);
    };
  }, [userId]);

  const steps: OnboardingStep[] = [
    {
      id: "welcome",
      title: "Kelime Oyununa Hoş Geldiniz! 🎮",
      description: "Size oyunun özelliklerini tanıtmak isteriz. Hazırsanız başlayalım!",
    },
    {
      id: "floating-menu",
      title: "Yüzer Menü 📱",
      description: "Sağ alttaki yüzer menüden profil, liderlik tablosu, ayarlar ve daha fazlasına erişebilirsiniz.",
      targetSelector: '[data-onboarding="floating-menu"]',
      position: "left",
    },
    {
      id: "daily-wheel",
      title: "Günlük Çark 🎡",
      description: "Her gün çarkı çevirip ödüller kazanabilirsiniz! Joker, sayfa ve daha fazlası...",
      targetSelector: '[data-onboarding="daily-wheel"]',
      position: "bottom",
    },
    {
      id: "mini-games",
      title: "Mini Oyunlar 🎯",
      description: "Hafıza oyunu, puzzle, yılan ve daha fazlası! Eğlenceli mini oyunlarla vakit geçirin.",
      targetSelector: '[data-onboarding="mini-games"]',
      position: "bottom",
    },
    {
      id: "game-modes",
      title: "Oyun Modları 🎮",
      description: "Bilgisayara karşı, rastgele eşleşme, özel oda veya turnuva! Favori oyun modunuzu seçin.",
      targetSelector: '[data-onboarding="game-modes"]',
      position: "top",
    },
    {
      id: "demo",
      title: "Örnek Oyun Oynayalım! 🚀",
      description: "Şimdi bilgisayara karşı bir örnek oyun oynayarak oyunu öğrenelim!",
    },
  ];

  const nextStep = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      completeOnboarding();
    }
  };

  const skipOnboarding = () => {
    completeOnboarding();
  };

  const completeOnboarding = () => {
    if (!userId) return;
    completeOnboardingStep(localStorage, userId, "onboarding");
    setShowOnboarding(false);
    setCurrentStep(0);
  };

  const startDemoGame = () => {
    completeOnboarding();
    // Demo oyunu başlatma eventi
    window.dispatchEvent(new CustomEvent("startDemoGame"));
  };

  const resetOnboarding = () => {
    if (!userId) return;
    localStorage.removeItem(onboardingKey(userId, "onboarding"));
    setCurrentStep(0);
    setShowOnboarding(true);
  };

  return {
    showOnboarding,
    currentStep,
    steps,
    nextStep,
    skipOnboarding,
    completeOnboarding,
    startDemoGame,
    resetOnboarding,
  };
};
