import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Lottie from "lottie-react";
import parmakLoadingAnim from "@/assets/parmakLoading.json";
import logoImage from "@/assets/girisKelimele.png.asset.json";
import MatchBackground from "./MatchBackground";

/** Yükleme ekranının sola kayarak çıkış süresi; CSS'teki `page-transition-leave` ile aynı olmalı. */
export const PAGE_TRANSITION_LEAVE_MS = 420;

let activeLoaders = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isActive = () => activeLoaders > 0;

/**
 * Sayfa yüklenirken render edilir. Asıl ekranı `PageTransitionHost` çizer; böylece
 * bu bileşen kaldırıldığında ekran sola kayarak çıkabilir.
 */
const PageTransitionLoader = () => {
  useLayoutEffect(() => {
    activeLoaders += 1;
    notify();
    return () => {
      activeLoaders -= 1;
      notify();
    };
  }, []);

  return <div className="page-transition-placeholder" aria-hidden="true" />;
};

export const PageTransitionHost = () => {
  const active = useSyncExternalStore(subscribe, isActive, isActive);
  const [leaving, setLeaving] = useState(false);
  const shownRef = useRef(false);

  useLayoutEffect(() => {
    if (active) {
      shownRef.current = true;
      setLeaving(false);
      return;
    }
    if (!shownRef.current) return;
    shownRef.current = false;
    setLeaving(true);
    const timer = window.setTimeout(() => setLeaving(false), PAGE_TRANSITION_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  if (!active && !leaving) return null;

  return createPortal(
    <div
      className={`page-transition ${active ? "is-entering" : "is-leaving"}`}
      role="status"
      aria-live="polite"
      aria-hidden={!active}
      data-testid="page-transition"
    >
      <MatchBackground seed="page-transition" />
      <div className="page-transition-content">
        <img src={logoImage.url} alt="Kelimele" className="page-transition-logo" />
        <Lottie animationData={parmakLoadingAnim} loop autoplay style={{ width: 96, height: 96 }} />
        <p className="page-transition-text">Yükleniyor</p>
      </div>
    </div>,
    document.body,
  );
};

export default PageTransitionLoader;
