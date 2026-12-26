import { MusicPackSelector } from "@/components/MusicPackSelector";
import { usePageSwipeNav } from "@/hooks/usePageSwipeNav";
import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import { useSounds } from "@/hooks/useSounds";
import { useMusic } from "@/contexts/MusicContext";
import { useUserPurchases } from "@/hooks/useUserPurchases";
import { nativeStorage, STORAGE_KEYS } from "@/utils/nativeStorage";
import { ContactDialog } from "@/components/ContactDialog";
import { useExitGameConfirm } from "@/hooks/useExitGameConfirm";
import { showSignedOutCard } from "@/components/SignedOutOverlay";
import MatchBackground from "@/components/MatchBackground";
import DeleteAccountCardDialog from "@/components/DeleteAccountCardDialog";
import {
  ArrowLeft,
  ChevronRight,
  Bell,
  Info,
  Shield,
  HelpCircle,
  Mail,
  Smartphone,
  PlayCircle,
  ShieldCheck,
  Settings,
  Trash2,
  AlertTriangle,
  Music,
  Volume,
  Gamepad2,
  LogOut,
} from "lucide-react";
import { triggerGlobalStorageClear } from "@/hooks/useLocalStorageClear";
import { useMobileNotifications } from "@/hooks/useMobileNotifications";

// ─── OS uygulama ayarlarını açar (capacitor-native-settings gerektirmez) ───
const openAppSettings = async () => {
  try {
    const { Capacitor } = await import("@capacitor/core");
    const platform = Capacitor.getPlatform();
    if (platform === "android") {
      const { App } = await import("@capacitor/app");
      const info = await App.getInfo();
      window.open(`package:${info.id}`, "_system");
    } else if (platform === "ios") {
      window.open("app-settings:", "_system");
    }
  } catch (e) {
    console.error("Ayarlar açılamadı:", e);
  }
};

const SettingsPage = () => {
  const navigate = useNavigate();
  const { containerRef: swipeRef, swipeHandlers } = usePageSwipeNav({ route: "/settings" });
  const { toast } = useToast();
  const { user, signOut } = useAuth();
  const { requestExit: requestSignOut, ExitConfirmDialog: SignOutConfirmDialog } = useExitGameConfirm();
  const { theme, setTheme } = useTheme();
  const { soundsEnabled, setSoundsEnabled, playSound } = useSounds();
  const { musicEnabled, setMusicEnabled } = useMusic();
  const { hasPurchased, settings, updateSettings } = useUserPurchases();
  const {
    isPermissionGranted,
    isMobile,
    requestPermissions,
    disableNotifications,
    showLocalNotification,
    checkPermissionStatus,
  } = useMobileNotifications();

  // Settings state
  const [notifications, setNotifications] = useState(false);
  const [language, setLanguage] = useState("tr");
  const [gameInvitesEnabled, setGameInvitesEnabled] = useState(true);
  const [gameInvitesLoading, setGameInvitesLoading] = useState(false);

  // Auto-save tracking
  const initialSettingsRef = useRef<any>(null);
  const hasChangedRef = useRef(false);
  const isInitialMount = useRef(true);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState({ title: "", content: "" });
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteFinalConfirmOpen, setDeleteFinalConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [notificationWarningOpen, setNotificationWarningOpen] = useState(false);

  // Load settings and check real OS permission status
  useEffect(() => {
    const loadSettings = async () => {
      const savedSettings = await nativeStorage.getItem(STORAGE_KEYS.SETTINGS);

      // 🔧 FIX: Gerçek OS izin durumunu kontrol et (localStorage'a güvenme)
      let realPermissionGranted = false;
      if (Capacitor.isNativePlatform()) {
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications");
          const status = await PushNotifications.checkPermissions();
          realPermissionGranted = status.receive === "granted";
          console.log("📱 [Settings] Gerçek OS bildirim izni:", status.receive);
        } catch (e) {
          console.log("Push permission check failed:", e);
        }
      } else if ("Notification" in window) {
        realPermissionGranted = Notification.permission === "granted";
      }

      setNotifications(realPermissionGranted);

      if (savedSettings) {
        const s = JSON.parse(savedSettings);
        setLanguage(s.language ?? "tr");
        initialSettingsRef.current = {
          notifications: realPermissionGranted,
          sounds: soundsEnabled,
          music: musicEnabled,
          theme,
          language: s.language ?? "tr",
        };
      } else {
        initialSettingsRef.current = {
          notifications: realPermissionGranted,
          sounds: soundsEnabled,
          music: musicEnabled,
          theme,
          language: "tr",
        };
      }
    };

    loadSettings();
  }, [soundsEnabled, musicEnabled, theme]);

  // Oyun daveti ayarını Supabase'den yükle
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("accepts_game_invites")
        .eq("id", user.id)
        .single();
      if (data && data.accepts_game_invites !== null && data.accepts_game_invites !== undefined) {
        setGameInvitesEnabled(data.accepts_game_invites);
      }
    })();
  }, [user]);

  const handleGameInvitesChange = async (checked: boolean) => {
    if (!user || gameInvitesLoading) return;
    setGameInvitesEnabled(checked);
    setGameInvitesLoading(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ accepts_game_invites: checked })
        .eq("id", user.id);
      if (error) throw error;
      playSound("buttonClick");
    } catch (error) {
      console.error("Oyun daveti ayarı güncellenemedi:", error);
      setGameInvitesEnabled(!checked);
      toast({
        title: "Hata",
        description: "Ayar güncellenemedi. Lütfen tekrar deneyin.",
        variant: "destructive",
      });
    } finally {
      setGameInvitesLoading(false);
    }
  };

  // Uygulama ön plana geldiğinde OS izin durumunu yeniden kontrol et
  useEffect(() => {
    if (!isMobile) return;
    let cleanup: (() => void) | undefined;

    const setupListener = async () => {
      try {
        const { App } = await import("@capacitor/app");
        const listener = await App.addListener("appStateChange", async ({ isActive }) => {
          if (isActive) {
            await checkPermissionStatus();
            const { SafePushNotifications } = await import("@/utils/safePluginWrapper");
            const status = await SafePushNotifications.checkPermissions();
            if (status?.receive === "granted") {
              setNotifications(true);
            } else if (status?.receive === "denied") {
              setNotifications(false);
            }
          }
        });
        cleanup = () => listener.remove();
      } catch (e) {
        console.log("App listener setup failed:", e);
      }
    };

    setupListener();
    return () => cleanup?.();
  }, [isMobile, checkPermissionStatus]);

  // Auto-save when settings change
  useEffect(() => {
    if (!initialSettingsRef.current) return;

    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    const currentSettings = {
      notifications,
      sounds: soundsEnabled,
      music: musicEnabled,
      theme,
      language,
    };

    const hasRealChange = JSON.stringify(currentSettings) !== JSON.stringify(initialSettingsRef.current);

    if (hasRealChange) {
      hasChangedRef.current = true;
      nativeStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(currentSettings));
      window.dispatchEvent(new Event("settingsChanged"));
      initialSettingsRef.current = currentSettings;
      playSound("buttonClick");
      toast({
        title: "✅ Ayarlar Kaydedildi",
        description: "Değişiklikleriniz başarıyla kaydedildi.",
      });
    }
  }, [notifications, soundsEnabled, musicEnabled, theme, language, playSound, toast]);

  // ─── Bildirim switch handler ────────────────────────────────────────────────
  const handleNotificationChange = async (checked: boolean) => {
    try {
      if (checked) {
        // Switch ON → izin iste
        if (isMobile) {
          const { SafePushNotifications } = await import("@/utils/safePluginWrapper");
          const currentStatus = await SafePushNotifications.checkPermissions();

          if (currentStatus?.receive === "denied") {
            // Daha önce reddedilmiş → OS ayarlarına yönlendir
            setNotifications(false);
            toast({
              title: "📱 Ayarlardan İzin Verin",
              description: "Bildirim izni daha önce kapatılmış. Ayarlar'dan açabilirsiniz.",
              action: (
                <ToastAction altText="Ayarları Aç" onClick={openAppSettings}>
                  Ayarları Aç
                </ToastAction>
              ),
            });
            return;
          }

          // İzin prompt ya da granted → iste
          const permissionGranted = await requestPermissions();
          if (permissionGranted) {
            setNotifications(true);
            toast({
              title: "✅ Bildirimler Aktif",
              description: "Oyun bildirimleri başarıyla aktif edildi.",
            });
            setTimeout(() => {
              showLocalNotification("Bildirimler Aktif", "Kelimele bildirimleriniz aktif edildi!");
            }, 1000);
          } else {
            setNotifications(false);
            toast({
              title: "⚠️ İzin Verilmedi",
              description: "Ayarlar'dan bildirim iznini açabilirsiniz.",
              action: (
                <ToastAction altText="Ayarları Aç" onClick={openAppSettings}>
                  Ayarları Aç
                </ToastAction>
              ),
            });
          }
        } else {
          // Web
          setNotifications(true);
        }
      } else {
        // Switch OFF → uyarı dialogu göster, switch'i geri aç
        // Çünkü uygulama içinden bildirim kapatılamaz, OS ayarlarından kapatılmalı
        setNotificationWarningOpen(true);
        // Switch'i tekrar açık konuma getir (gerçek kapatma OS'tan yapılır)
      }
    } catch (error) {
      console.error("❌ Bildirim ayarı hatası:", error);
      toast({
        title: "Hata",
        description: "Bildirim ayarları güncellenirken bir hata oluştu.",
        variant: "destructive",
      });
      setNotifications(false);
    }
  };

  // ─── Modal helpers ───────────────────────────────────────────────────────────
  const openModal = (title: string, content: string) => {
    setModalContent({ title, content });
    setModalOpen(true);
  };

  const openHowToPlay = () => {
    const content = `
      <div class="space-y-4">
        <h3 class="font-semibold text-lg">Oyunun Amacı</h3>
        <p>4x4 ızgarada bulunan harf karelerinden kelimeler oluşturarak puan toplamak ve rakibinizi geçmek.</p>
        
        <h3 class="font-semibold text-lg">Nasıl Oynanır</h3>
        <ol class="list-decimal list-inside space-y-2">
          <li>Harf karelerine tıklayarak harfleri seçin</li>
          <li>Seçtiğiniz harflerden anlamlı kelimeler oluşturun</li>
          <li>Kelime en az 3 harf olmalıdır</li>
          <li>Doğru kelimeler için puan kazanın</li>
          <li>Yanlış kelimeler puan vermez</li>
          <li>Süre bitiminde en yüksek puanı alan kazanır</li>
        </ol>
        
        <h3 class="font-semibold text-lg">Oyun Modları</h3>
        <ul class="list-disc list-inside space-y-2">
          <li><strong>Yapay Zekaya Karşı:</strong> AI rakibe karşı oynayın</li>
          <li><strong>Özel Oda:</strong> Arkadaşlarınızla özel oyun oluşturun</li>
          <li><strong>Rastgele Rakip:</strong> Online oyuncularla eşleşin</li>
          <li><strong>Turnuva:</strong> 8 kişilik turnuvalara katılın</li>
        </ul>
        
        <h3 class="font-semibold text-lg">Puanlama</h3>
        <ul class="list-disc list-inside space-y-1">
          <li><strong>Rastgele Rakip, Özel Oda ve Turnuva:</strong> Her harf 3 puan kazandırır.</li>
          <li>3 harfli kelime: 9 puan; 4 harfli kelime: 12 puan; 5 harfli kelime: 15 puan. Daha uzun kelimelerde her harf için 3 puan eklenir.</li>
          <li><strong>Yapay Zekaya Karşı:</strong> Her harf 2 puan kazandırır (3 harf: 6, 4 harf: 8, 5 harf: 10 puan).</li>
          <li>Kelimedeki her J, Z, Ğ, Ü, Ö, Ç veya Ş harfi ayrıca 3 bonus puan kazandırır. Yukarıdaki örneklere bu bonus dahil değildir.</li>
          <li>Başlangıçta 1–2 harf kutusunda +8 ile +15 arasında ek puan bulunur. Geçerli kelimede kullandığınız kutuların bonusları puanınıza eklenir ve söner; rakibinizin bonusları ayrıdır. Değiştir jokeriyle gelen harfler rastgele yeni bonus kazanabilir; aynı anda en fazla 2 kullanılmamış bonus bulunur.</li>
          <li>Güncel ızgaranın en uzun kelimesini bulunca bir kez +50 ekstra puan kazanırsınız. 1:30 kala ilk 3 harfi ipucu olarak yanar. 1:00 kala ilk 4 ve 0:30 kala ilk 5 harf, yalnız en uzun kelime son gösterilen ipucundan beri değişmişse yanar. Değiştir jokeri en uzun kelimeyi değiştirmediyse ipucu tekrarlanmaz. Her zaman eşiği maçta bir kez değerlendirilir.</li>
        </ul>
      </div>
    `;
    openModal("Nasıl Oynanır", content);
  };

  const openSupport = () => {
    const content = `
      <div class="space-y-4">
        <h3 class="font-semibold text-lg">Yardım & Destek</h3>
        <p>Kelimele oyunu hakkında soru, görüş ve önerilerinizi iletişim butonuna tıklayarak açılan formu doldurup iletebilirsiniz:</p>
        
        <div class="space-y-3">
          <div class="p-3 bg-[#0f1829] rounded-lg border border-indigo-500/20">
            <h4 class="font-medium text-white">E-posta Desteği</h4>
            <p class="text-sm text-slate-400">team@kelimele.site</p>
            <p class="text-sm text-slate-300">24 saat içinde yanıtlanır</p>
          </div>
          
          <div class="p-3 bg-[#0f1829] rounded-lg border border-indigo-500/20">
            <h4 class="font-medium text-white">Teknik Sorunlar</h4>
            <p class="text-sm text-slate-300">Uygulama ile ilgili teknik sorunları bildirin. Cihaz modelinizi ve hatanın ne zaman oluştuğunu belirtmeyi unutmayın.</p>
          </div>
        </div>
      </div>
    `;
    openModal("Yardım & Destek", content);
  };

  const openPrivacyPolicy = () => {
    const content = `
      <div class="space-y-4">
        <h3 class="font-semibold text-lg">Gizlilik Politikası</h3>
        
        <div class="space-y-3">
          <section>
            <h4 class="font-medium">Toplanan Bilgiler</h4>
            <p class="text-sm text-slate-400">• E-posta adresi (hesap oluşturma için)</p>
            <p class="text-sm text-slate-400">• Oyun istatistikleri</p>
            <p class="text-sm text-slate-400">• Uygulama kullanım verileri</p>
          </section>
          
          <section>
            <h4 class="font-medium text-white">Verilerin Kullanımı</h4>
            <p class="text-sm text-slate-400">• Oyun deneyimini geliştirmek</p>
            <p class="text-sm text-slate-400">• Hesap güvenliğini sağlamak</p>
            <p class="text-sm text-slate-400">• İstatistik ve liderlik tabloları</p>
          </section>
          
          <section>
            <h4 class="font-medium text-white">Veri Güvenliği</h4>
            <p class="text-sm text-slate-400">Tüm veriler şifrelenerek güvenli sunucularda saklanır. Kişisel bilgileriniz üçüncü taraflarla paylaşılmaz.</p>
          </section>
        </div>
      </div>
    `;
    openModal("Gizlilik Politikası", content);
  };

  const openAbout = () => {
    const content = `
      <div class="space-y-4">
        <div class="text-center space-y-2">
          <h4 class="text-2xl font-bold text-primary">KELİMELE</h4>
          <p class="text-lg font-medium">Versiyon 6.6.4</p>
        </div>
        
        <div class="space-y-3">
          <section>
            <h4 class="font-medium">Geliştirici</h4>
            <p class="text-sm text-slate-400">Ergan Game&App ekibi tarafından geliştirilmiştir.</p>
          </section>
        </div>
        
        <div class="text-center text-xs text-slate-500 border-t border-indigo-500/20 pt-3">
          <p>© 2026 Ergan Game&App</p>
        </div>
      </div>
    `;
    openModal("Hakkımızda", content);
  };

  return (
    <div
      ref={swipeRef}
      {...swipeHandlers}
      className="settings-page fixed inset-0 flex flex-col overflow-hidden"
    >
      <MatchBackground />

      {/* Header */}
      <div className="settings-header flex-none relative z-30">
        <div className="settings-content px-4 pt-3 pb-2">
          <div className="flex items-center mb-2">
            <Button
              onClick={() => {
                playSound("buttonClick");
                navigate("/");
              }}
              className="match-chip"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Geri
            </Button>
          </div>
          <h1 className="settings-title">Ayarlar</h1>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="settings-content flex-1 min-h-0 overflow-y-auto px-4 pt-2 pb-4 space-y-4 relative z-10">
        {/* Game Settings */}
        <section className="settings-card">
          <h2 className="settings-card-title"><Smartphone className="w-5 h-5" />Oyun Ayarları</h2>
          <div className="space-y-2">
            <div className="settings-row">
              <div className="settings-row-icon"><Bell className="w-5 h-5" /></div>
              <div className="flex-1 min-w-0">
                <p className="settings-row-title">Bildirimler</p>
                <p className="settings-row-text">Oyun bildirimlerini alın</p>
              </div>
              <Switch
                checked={notifications}
                onCheckedChange={handleNotificationChange}
                className="settings-switch"
              />
            </div>
            <div className="settings-row">
              <div className="settings-row-icon"><Volume className="w-5 h-5" /></div>
              <div className="flex-1 min-w-0">
                <p className="settings-row-title">Ses Efektleri</p>
                <p className="settings-row-text">Oyun seslerini aç/kapat</p>
              </div>
              <Switch
                checked={soundsEnabled}
                onCheckedChange={(checked) => {
                  setSoundsEnabled(checked);
                  if (checked) playSound("buttonClick");
                }}
                className="settings-switch"
              />
            </div>
            <div className="settings-row">
              <div className="settings-row-icon"><Music className="w-5 h-5" /></div>
              <div className="flex-1 min-w-0">
                <p className="settings-row-title">Arka Plan Müziği</p>
                <p className="settings-row-text">Oyun müziğini aç/kapat</p>
              </div>
              <Switch
                checked={musicEnabled}
                onCheckedChange={(checked) => {
                  setMusicEnabled(checked);
                  if (checked) playSound("buttonClick");
                }}
                className="settings-switch"
              />
            </div>
            <div className="settings-row">
              <div className="settings-row-icon"><Gamepad2 className="w-5 h-5" /></div>
              <div className="flex-1 min-w-0">
                <p className="settings-row-title">Oyun Davet İstekleri</p>
                <p className="settings-row-text">Diğer oyunculardan davet al</p>
              </div>
              <Switch
                checked={gameInvitesEnabled}
                onCheckedChange={handleGameInvitesChange}
                disabled={gameInvitesLoading}
                className="settings-switch"
              />
            </div>
          </div>
        </section>

        {/* Support & Info */}
        <section className="settings-card">
          <h2 className="settings-card-title"><Info className="w-5 h-5" />Destek & Bilgi</h2>
          <div className="space-y-2">
            <button onClick={openHowToPlay} className="settings-row settings-row-link">
              <div className="settings-row-icon"><PlayCircle className="w-5 h-5" /></div>
              <span className="settings-row-title flex-1 text-left">Nasıl Oynanır</span>
              <ChevronRight className="w-4 h-4 settings-muted" />
            </button>
            <button onClick={openSupport} className="settings-row settings-row-link">
              <div className="settings-row-icon"><HelpCircle className="w-5 h-5" /></div>
              <span className="settings-row-title flex-1 text-left">Yardım & Destek</span>
              <ChevronRight className="w-4 h-4 settings-muted" />
            </button>
            <button onClick={openPrivacyPolicy} className="settings-row settings-row-link">
              <div className="settings-row-icon"><Shield className="w-5 h-5" /></div>
              <span className="settings-row-title flex-1 text-left">Gizlilik Politikası</span>
              <ChevronRight className="w-4 h-4 settings-muted" />
            </button>
            <button onClick={openAbout} className="settings-row settings-row-link">
              <div className="settings-row-icon"><Info className="w-5 h-5" /></div>
              <span className="settings-row-title flex-1 text-left">Hakkımızda</span>
              <ChevronRight className="w-4 h-4 settings-muted" />
            </button>
            <button onClick={() => setContactOpen(true)} className="settings-row settings-row-link">
              <div className="settings-row-icon"><Mail className="w-5 h-5" /></div>
              <span className="settings-row-title flex-1 text-left">İletişim</span>
              <ChevronRight className="w-4 h-4 settings-muted" />
            </button>
          </div>
        </section>

        {/* Admin Panel */}
        {user?.email === "info@kelimele.site" && (
          <section className="settings-card settings-card-danger">
            <h2 className="settings-card-title"><ShieldCheck className="w-5 h-5" />Admin Panel</h2>
            <Button
              onClick={async () => {
                const result = await triggerGlobalStorageClear();
                if (result.success) {
                  toast({
                    title: "Başarılı",
                    description: "Tüm kullanıcıların localStorage'ı temizlenecek.",
                  });
                }
              }}
              className="settings-action settings-action-danger w-full"
            >
              <ShieldCheck className="w-4 h-4 mr-2" />
              Tüm Kullanıcı Ayarlarını Sıfırla
            </Button>
          </section>
        )}

        {/* Çıkış Yap */}
        <section className="settings-card">
          <h2 className="settings-card-title"><LogOut className="w-5 h-5" />Hesap</h2>
          <p className="settings-row-text mb-3">Hesabından çıkış yaparak giriş ekranına dönebilirsin.</p>
          <Button
            onClick={() => {
              requestSignOut(async () => {
                try {
                  showSignedOutCard();
                  await signOut();
                  setTimeout(() => navigate("/auth"), 1800);
                } catch (e) {
                  toast({ title: "Hata", description: "Çıkış yapılamadı.", variant: "destructive" });
                }
              });
            }}
            className="settings-action w-full"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Çıkış Yap
          </Button>
        </section>

        {/* Delete Account */}
        <section className="settings-card settings-card-danger">
          <h2 className="settings-card-title"><AlertTriangle className="w-5 h-5" />Hesap Silme</h2>
          <p className="settings-row-text mb-3">Hesabınızı sildiğinizde tüm verileriniz kalıcı olarak silinecektir.</p>
          <Button onClick={() => setDeleteConfirmOpen(true)} className="settings-action settings-action-danger w-full">
            <Trash2 className="w-4 h-4 mr-2" />
            Hesabımı Sil
          </Button>
        </section>

        {/* Version */}
        <div className="settings-version">
          <p>Kelimele v6.5.5</p>
          <p>© 2026 Ergan Game&App</p>
        </div>

        {/* Bottom Spacer */}
        <div className="h-16" />
      </div>

      {/* Modal Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="settings-theme settings-dialog max-w-2xl max-h-[80vh] w-[calc(100%-1.5rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="settings-dialog-title">{modalContent.title}</DialogTitle>
          </DialogHeader>
          <div
            className="prose prose-sm prose-invert max-w-none"
            dangerouslySetInnerHTML={{ __html: modalContent.content }}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <DeleteAccountCardDialog
        open={deleteConfirmOpen}
        step="confirm"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          setDeleteFinalConfirmOpen(true);
        }}
      />

      <ContactDialog open={contactOpen} onOpenChange={setContactOpen} />

      {/* Final Delete Confirmation Dialog */}
      <DeleteAccountCardDialog
        open={deleteFinalConfirmOpen}
        step="final"
        loading={isDeleting}
        onCancel={() => setDeleteFinalConfirmOpen(false)}
        onConfirm={async () => {
          setIsDeleting(true);
          try {
            const { data, error } = await supabase.functions.invoke("delete-user-account");

            if (error) throw error;
            if (data?.error) throw new Error(data.error);

            setDeleteFinalConfirmOpen(false);
            setDeleteConfirmOpen(false);

            await nativeStorage.clear();
            await supabase.auth.signOut();

            window.location.href = "/auth";
          } catch (error) {
            console.error("Delete error:", error);
            toast({
              title: "Hata",
              description: "Hesap silinemedi. Lütfen tekrar deneyin.",
              variant: "destructive",
            });
            setIsDeleting(false);
            setDeleteFinalConfirmOpen(false);
          }
        }}
      />

      {/* Bildirim Kapatma Uyarı Dialogu */}
      <AlertDialog open={notificationWarningOpen} onOpenChange={setNotificationWarningOpen}>
        <AlertDialogContent className="settings-theme settings-dialog max-w-sm w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="settings-dialog-title flex items-center gap-2">
              <Bell className="w-5 h-5" />
              Bildirimleri Kapatma
            </AlertDialogTitle>
            <AlertDialogDescription className="settings-dialog-text leading-relaxed">
              <p>
                Bildirimleri uygulama içinden kapatmak mümkün değildir. Telefonunuzun ayarlarından kapatabilirsiniz.
              </p>
              <p className="text-xs mt-3">
                Bildirimleri tekrar açmak için de aynı yolu izleyebilirsiniz.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4">
            <AlertDialogCancel className="settings-action w-full h-10 mt-0">
              Tamam
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Çıkış Yap onay diyaloğu */}
      {SignOutConfirmDialog}

    </div>
  );
};

export default SettingsPage;
