import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageSquare, Sparkles, Gift } from "lucide-react";
import Lottie from "lottie-react";
import { useEffect, useState } from "react";

interface WelcomeIntroDialogProps {
  open: boolean;
  onClose: () => void;
}

export const WelcomeIntroDialog = ({ open, onClose }: WelcomeIntroDialogProps) => {
  const [ziplaAnim, setZiplaAnim] = useState<any>(null);

  useEffect(() => {
    fetch("/ziplaKarakter.json")
      .then((r) => r.json())
      .then(setZiplaAnim)
      .catch(() => {});
  }, []);

  const handleComplete = () => {
    localStorage.setItem("kelimeci-intro-completed", "true");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) handleComplete();
      }}
    >
      <DialogContent
        className="cream-panel max-w-sm w-[calc(100%-2rem)] rounded-3xl border-0 p-0 overflow-hidden"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div
          className="relative z-10 px-6 pt-5 pb-5 text-center border-b cream-divider"

        >
          <div className="flex items-center justify-center mb-2">
            <div className="w-32 h-32 -mb-2">
              {ziplaAnim && (
                <Lottie animationData={ziplaAnim} loop autoplay style={{ width: "100%", height: "100%" }} />
              )}
            </div>
          </div>
          <h2 className="text-lg font-bold cream-heading mb-1">Kelimele'ye Hoş Geldin</h2>
          <p className="text-sm cream-body">Seni aramızda görmekten mutluluk duyuyoruz</p>
        </div>

        {/* İçerik */}
        <ScrollArea className="relative z-10 h-[52vh] px-6 py-5">
          <div className="space-y-3 text-sm pr-1">
            {/* Hoşgeldin Hediyesi */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-accent flex items-center gap-2 mb-3">
                <Gift className="w-4 h-4" /> Hoş Geldin Hediyesi!
              </h3>
              <p className="cream-body text-xs mb-3">
                Sana özel <span className="font-bold cream-accent">5'er adet joker</span> hediye ettik:
              </p>
              <div className="space-y-2">
                {[
                  { icon: "/icons/degistir.svg", label: "5x Değiştir Jokeri", desc: "Harfleri yenile" },
                  { icon: "/icons/fisilda.svg", label: "5x Fısılda Jokeri", desc: "Kelime önerisi al" },
                  { icon: "/icons/senyaz.svg", label: "5x Sen Yaz Jokeri", desc: "AI sana kelime yazsın" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 p-2 rounded-xl"
                    data-cream-surface
                  >
                    <img src={item.icon} alt={item.label} className="w-7 h-7 object-contain" />
                    <div>
                      <p className="cream-heading font-semibold text-xs">{item.label}</p>
                      <p className="cream-body text-[11px]">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Oyun Modları */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-heading flex items-center gap-2 mb-3">
                <img src="/icons/oyun.svg" alt="" className="w-4 h-4" /> Oyun Modları
              </h3>
              <div className="space-y-2">
                {[
                  {
                    icon: "/icons/aimod.svg",
                    label: "Yapay Zekaya Karşı",
                    desc: "AI rakibine karşı antrenman yap!",
                  },
                  {
                    icon: "/icons/rastgele.svg",
                    label: "Rastgele Eşleşme",
                    desc: "Gerçek oyuncularla eşleş ve rekabet et!",
                  },
                  {
                    icon: "/icons/ozeloda.svg",
                    label: "Özel Oda",
                    desc: "Arkadaşlarınla özel oda oluştur!",
                  },
                  {
                    icon: "/icons/turnuva.svg",
                    label: "Turnuva",
                    desc: "8 kişilik turnuvalara katıl, ödüller kazan!",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 p-3 rounded-xl"
                    data-cream-surface
                  >
                    <img src={item.icon} alt="" className="w-5 h-5 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-xs" >
                        {item.label}
                      </p>
                      <p className="cream-body text-[11px] mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Sohbet */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-heading flex items-center gap-2 mb-2">
                <MessageSquare className="w-4 h-4 cream-accent" /> Sohbet
              </h3>
              <p className="cream-body text-xs leading-relaxed">
                Diğer oyuncularla sohbet et, arkadaşlık kur! Genel sohbet veya özel mesaj gönder.
              </p>
            </div>

            {/* Düello & Görev */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-heading flex items-center gap-2 mb-3">
                <img src="/gorevIkon.svg" alt="" className="w-4 h-4" /> Düello & Challenge
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: "/icons/kelimepuzzle.svg", label: "Kelime Puzzle" },
                  { icon: "/icons/reaktor.svg", label: "Harf Koşusu" },
                  { icon: "/icons/refleks.svg", label: "Refleks" },
                  { icon: "/icons/kelimehafiza.svg", label: "Kelime Hafıza" },
                  { icon: "/brainIkon.svg", label: "Karma" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-2 p-2.5 rounded-xl text-xs"
                    data-cream-surface
                  >
                    <img src={item.icon} alt="" className="w-5 h-5 flex-shrink-0" />
                    <span className="cream-body">{item.label}</span>
                  </div>
                ))}
              </div>

            </div>

            {/* Günlük Çark */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-accent mb-2">🎡 Günlük Çark</h3>
              <p className="cream-body text-xs leading-relaxed">
                Her gün çarkı çevir ve sürpriz ödüller kazan! Jokerler, mürekkep ve daha fazlası seni bekliyor.
              </p>
            </div>

            {/* İpucu */}
            <div
              className="p-4 rounded-2xl"
              data-cream-surface
            >
              <h3 className="font-bold cream-accent mb-2">💡 İpucu</h3>
              <p className="cream-body text-xs leading-relaxed">
                İlk olarak <span className="cream-accent font-semibold">"Yapay Zekaya Karşı"</span> modunda antrenman
                yapmanı öneriyoruz. Böylece oyunu öğrenip rakiplerine karşı hazır olabilirsin!
              </p>
            </div>
          </div>
        </ScrollArea>

        {/* Footer */}
        <div className="relative z-10 px-6 pb-6 pt-4 border-t cream-divider" >
          <Button
            onClick={handleComplete}
            className="w-full h-auto py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            Hadi Başlayalım!
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
