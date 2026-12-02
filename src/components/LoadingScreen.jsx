import React, { useState, useEffect, useRef } from "react";
import Lottie from "lottie-react";
import { ensureImagesLoaded } from "./GameCountdown";
import { preloadHomeIslands } from "@/lib/homeIslandAssets";
import erganGif from "@/assets/ergan.gif";
import wormAnimationData from "@/assets/ilerlemeCubugu.json";
import kelimeleImage from "@/assets/girisKelimele.png.asset.json";
import LoadingLetters from "./LoadingLetters";

const LoadingScreen = ({ onLoadingComplete }) => {
  const [tips, setTips] = useState(["Oyun yükleniyor..."]);
  const [currentTip, setCurrentTip] = useState("");
  const [progress, setProgress] = useState(0);
  const [loadingText, setLoadingText] = useState("Oyun hazırlanıyor...");
  const [isComplete, setIsComplete] = useState(false);
  const [showErganImage, setShowErganImage] = useState(true);
  const [showLoading, setShowLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isGifReady, setIsGifReady] = useState(false);
  const [letterStep, setLetterStep] = useState(0);
  const [letterDuration, setLetterDuration] = useState(1000);

  // GIF 5 saniye (54 frame) ve sonsuz döngüde (loop) oynuyor,
  // videoda olduğu gibi "onEnded" event'i yok, bu yüzden süresini
  // biliyor olmamız ve elle bir timer ile intro'yu bitirmemiz gerekiyor.
  const ERGAN_GIF_DURATION_MS = 5000;

  const loadingSteps = [
    { text: "Oyun hazırlanıyor...", progress: 0 },
    { text: "Harfler yükleniyor...", progress: 15 },
    { text: "Kelimeler kontrol ediliyor...", progress: 30 },
    { text: "Joker kartları hazırlanıyor...", progress: 45 },
    { text: "Geri sayım görselleri yükleniyor...", progress: 55 },
    { text: "Sözlük güncelleniyor...", progress: 70 },
    { text: "Oyun kuralları yükleniyor...", progress: 85 },
    { text: "Son hazırlıklar...", progress: 95 },
    { text: "Tamamlandı!", progress: 100 },
  ];

  useEffect(() => {
    const loadAssets = async () => {
      const ASSET_TIMEOUT = 5000;

      try {
        const islandsPromise = Promise.race([
          preloadHomeIslands(),
          new Promise((resolve) => setTimeout(resolve, ASSET_TIMEOUT)),
        ]);

        const countdownPromise = Promise.race([
          ensureImagesLoaded(),
          new Promise((resolve) => setTimeout(resolve, ASSET_TIMEOUT)),
        ]);

        const tipsPromise = Promise.race([
          fetch("/ipucu.txt")
            .then(async (response) => {
              if (response.ok) {
                const text = await response.text();
                const tipsArray = text.split("\n").filter((line) => line.trim() !== "");
                setTips(tipsArray);
                setCurrentTip(tipsArray[Math.floor(Math.random() * tipsArray.length)]);
              }
            })
            .catch((error) => {
              console.warn("İpucu dosyası okunamadı:", error);
              setCurrentTip(tips[0]);
            }),
          new Promise((resolve) => setTimeout(resolve, ASSET_TIMEOUT)),
        ]);

        await Promise.all([countdownPromise, tipsPromise, islandsPromise]);
        console.log("✅ LoadingScreen: All assets preloaded");
      } catch (error) {
        console.warn("Asset yükleme hatası:", error);
      }
    };

    loadAssets();
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  const introFinishedRef = useRef(false);
  const finishIntro = () => {
    if (introFinishedRef.current) return;
    introFinishedRef.current = true;
    setShowErganImage(false);
    setShowLoading(true);
  };

  useEffect(() => {
    if (!mounted) return;
    // Gif zaten ERGAN_GIF_DURATION_MS sonra finishIntro'yu tetikliyor;
    // bu, olması gerekmeyen ama garanti olsun diye duran bir son çare (safety net).
    const introFallback = setTimeout(finishIntro, ERGAN_GIF_DURATION_MS + 3000);
    return () => clearTimeout(introFallback);
  }, [mounted]);

  // GIF her zaman "autoplay" olduğu için (img tag'i ekrana geldiği an oynamaya başlar,
  // iOS'un video'da yaptığı gibi kullanıcı etkileşimi/mute kontrolü YOK), sadece
  // süresi kadar bekleyip intro'yu bitiriyoruz.
  useEffect(() => {
    if (!mounted) return;
    const gifTimer = setTimeout(finishIntro, ERGAN_GIF_DURATION_MS);
    return () => clearTimeout(gifTimer);
  }, [mounted]);

  useEffect(() => {
    if (!showLoading) return;

    let cancelled = false;
    const timers = [];

    const failsafeTimer = setTimeout(() => {
      console.log("⚠️ LoadingScreen: Failsafe timeout");
      if (onLoadingComplete) onLoadingComplete();
    }, 15000);
    timers.push(failsafeTimer);

    let currentStep = 0;
    const updateStep = () => {
      if (cancelled || currentStep >= loadingSteps.length) return;
      const step = loadingSteps[currentStep];
      setProgress(step.progress);
      setLoadingText(step.text);
      setLetterStep(currentStep);
      const stepDelay = Math.random() * 500 + 700;
      setLetterDuration(currentStep === loadingSteps.length - 1 ? 1500 : stepDelay);
      currentStep++;

      if (currentStep < loadingSteps.length) {
        timers.push(setTimeout(updateStep, stepDelay));
      } else {
        timers.push(
          setTimeout(() => {
            setLoadingText("Oyun başlıyor...");
            setIsComplete(true);
            timers.push(
              setTimeout(() => {
                clearTimeout(failsafeTimer);
                if (onLoadingComplete) onLoadingComplete();
              }, 1000)
            );
          }, 500)
        );
      }
    };

    updateStep();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [showLoading, onLoadingComplete]);

  return (
    <div className="loading-screen entry-loading-screen">
      <LoadingLetters active={showLoading} step={letterStep} duration={letterDuration} />
      {showErganImage || !mounted ? (
        <div className="entry-loading-intro">
          <img
            src={erganGif}
            alt=""
            onLoad={() => setIsGifReady(true)}
            onError={finishIntro}
            className={isGifReady ? "entry-loading-intro-image is-ready" : "entry-loading-intro-image"}
          />
        </div>
      ) : showLoading ? (
        <>
          <div className="entry-loading-header">
            <div className="entry-loading-tip">
              <span className="entry-loading-tip-label">Biliyor muydunuz?</span>
              <div className="entry-loading-tip-text">{currentTip || tips[0]}</div>
            </div>
            <img className="entry-loading-logo" src={kelimeleImage.url} alt="Kelimele" />
          </div>
          <div className="entry-loading-footer">
            <div className="entry-loading-worm">
              <Lottie animationData={wormAnimationData} loop={false} autoplay className="entry-loading-worm-animation" />
            </div>
            <div className={isComplete ? "entry-loading-status is-complete" : "entry-loading-status"} role="status">
              {loadingText} (%{progress})
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default LoadingScreen;
