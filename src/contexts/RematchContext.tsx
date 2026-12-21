import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useGame } from "@/contexts/GameContext";
import { autoReconnect } from "@/utils/supabaseAutoReconnect";
import { setLastRoomId } from "@/utils/persistentState";
import { enterRematchRoom, incomingRematchAction, rematchAcceptAction, rematchRejectionNotice, rematchSendAction } from "@/utils/rematchOutcome";

interface RematchRequest {
  id: string;
  room_code: string;
  from_user_id: string;
  to_user_id: string;
  status: "pending" | "accepted" | "rejected";
  game_type: "timed" | "score";
  created_at: string;
}

interface IncomingRequest {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  roomCode: string;
  gameType: "timed" | "score";
}

/** MatchResultCard / RematchRoboAnimation'ın beklediği animasyon durumu. */
export type RematchStatus = "idle" | "waiting" | "accepted" | "declined";

interface RematchContextType {
  isSending: boolean;
  isWaiting: boolean;
  /** MatchResultCard'daki robot animasyonuna doğrudan bağlanacak durum. */
  rematchStatus: RematchStatus;
  incomingRequest: IncomingRequest | null;
  sendRematchRequest: (opponentId: string, gameType: "timed" | "score", currentGameMode: string) => Promise<boolean>;
  acceptRematch: () => Promise<void>;
  rejectRematch: () => Promise<void>;
  resetRematchState: () => void;
  /** Robot animasyonu (yes/no) bittiğinde çağrılır; bekleyen maç geçişini tetikler. */
  notifyRematchAnimationFinished: () => void;
}

const RematchContext = createContext<RematchContextType | undefined>(undefined);

const REMATCH_REQUEST_TTL_MS = 30000;
// Rakibin ekranında yeniden maç kartının garanti kalma süresi (cevap yoksa otomatik red)
const INCOMING_DISPLAY_MS = 15000;
const REJECT_COOLDOWN_MS = 15000;

export const useRematchContext = () => {
  const context = useContext(RematchContext);
  if (!context) {
    throw new Error("useRematchContext must be used within RematchProvider");
  }
  return context;
};

export const RematchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { joinRoom } = useGame();
  const roomEntryRef = useRef<{ roomId: string; promise: Promise<void> } | null>(null);
  const enterRoom = useCallback((roomId: string, gameType: "timed" | "score") => {
    // RPC response and outgoing realtime/polling can resolve the same room together.
    if (roomEntryRef.current?.roomId === roomId) return roomEntryRef.current.promise;
    const promise = enterRematchRoom(roomId, () => setLastRoomId(null), joinRoom, () => {
      navigate(`/game/private-room?room=${roomId}&type=${gameType}`, { replace: true });
    }).catch((error) => {
      if (roomEntryRef.current?.roomId === roomId) roomEntryRef.current = null;
      throw error;
    });
    roomEntryRef.current = { roomId, promise };
    return promise;
  }, [joinRoom, navigate]);

  const [isSending, setIsSending] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [rematchStatus, setRematchStatus] = useState<RematchStatus>("idle");
  const [incomingRequest, setIncomingRequest] = useState<IncomingRequest | null>(null);

  const sendingRef = useRef(false);
  // 📺 Oyuncu ödüllü reklam izliyor: gelen rematch istekleri gösterilmez
  const adBusyRef = useRef(false);
  const processedRef = useRef<Set<string>>(new Set());
  const waitingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const incomingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const incomingRequestRef = useRef<IncomingRequest | null>(null);
  const dismissedIncomingRequestIdsRef = useRef<Set<string>>(new Set());
  // 🔒 Reddedilen rakip için kısa süreli bekleme (kalıcı kilit YOK)
  const rejectedOpponentsRef = useRef<Map<string, number>>(new Map());
  // 📤 Şu an bekleyen kendi isteğimizin id'si (eski kayıtlar yanıt sanılmasın)
  const outgoingRequestIdRef = useRef<string | null>(null);
  // 📤 Gönderdiğimiz istekler (id → gönderim zamanı). resetRematchState bunu
  // temizlemez; böylece maç sayfası sıfırlansa da kabul yanıtı kaçmaz.
  const sentRequestsRef = useRef<Map<string, number>>(new Map());
  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  // 🤖 AI robo animasyonu kaldırıldı: geçişler anında yapılır, kuyruk yok.
  const pendingNavigationRef = useRef<(() => void) | null>(null);

  const runPendingNavigation = useCallback(() => {
    const run = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    run?.();
  }, []);

  const queueNavigationAfterAnimation = useCallback((run: () => void) => {
    run();
  }, []);

  const userId = user?.id;

  useEffect(() => {
    incomingRequestRef.current = incomingRequest;
  }, [incomingRequest]);

  const clearIncomingTimeout = useCallback(() => {
    if (incomingTimeoutRef.current) {
      clearTimeout(incomingTimeoutRef.current);
      incomingTimeoutRef.current = null;
    }
  }, []);

  // Yanıt bekleme durumunu kapatır (maça girilirken "süre doldu" uyarısı çıkmasın)
  const stopWaitingForResponse = useCallback(() => {
    if (waitingTimeoutRef.current) {
      clearTimeout(waitingTimeoutRef.current);
      waitingTimeoutRef.current = null;
    }
    outgoingRequestIdRef.current = null;
    setIsWaiting(false);
  }, []);

  const rejectPendingRequest = useCallback(async (requestId: string) => {
    const { error } = await supabase
      .from("rematch_requests")
      .update({
        status: "rejected",
        responded_at: new Date().toISOString(),
      })
      .eq("id", requestId)
      .eq("status", "pending");

    if (error) {
      console.warn("⚠️ Rematch isteği pasifleştirilemedi:", error);
    }
  }, []);

  const expireIncomingRequest = useCallback(
    async (requestId: string) => {
      dismissedIncomingRequestIdsRef.current.add(requestId);
      if (incomingRequestRef.current?.id === requestId) {
        setIncomingRequest(null);
      }
      await rejectPendingRequest(requestId);
    },
    [rejectPendingRequest],
  );

  // 📺 Reklam başladığı an açık duran rematch penceresi de kapatılır; gönderen
  // taraf "oyuncu ayrıldı" bildirimi alır.
  useEffect(() => {
    const handler = (e: Event) => {
      adBusyRef.current = (e as CustomEvent).detail?.busy ?? false;
      const openRequestId = incomingRequestRef.current?.id;
      if (adBusyRef.current && openRequestId) {
        if (incomingTimeoutRef.current) {
          clearTimeout(incomingTimeoutRef.current);
          incomingTimeoutRef.current = null;
        }
        void expireIncomingRequest(openRequestId);
      }
    };
    window.addEventListener("adBusyChange", handler);
    return () => window.removeEventListener("adBusyChange", handler);
  }, [expireIncomingRequest]);

  const startIncomingExpiryTimer = useCallback(
    (request: RematchRequest) => {
      clearIncomingTimeout();
      // Kart gösterildiği andan itibaren tam 20 saniye ekranda kalır.
      incomingTimeoutRef.current = setTimeout(() => {
        incomingTimeoutRef.current = null;
        void expireIncomingRequest(request.id);
      }, INCOMING_DISPLAY_MS);
    },
    [clearIncomingTimeout, expireIncomingRequest],
  );

  // Generate random grid
  const generateGrid = () => {
    const letterPool = [
      "A",
      "A",
      "A",
      "A",
      "A",
      "A",
      "A",
      "A",
      "E",
      "E",
      "E",
      "E",
      "E",
      "E",
      "E",
      "İ",
      "İ",
      "İ",
      "İ",
      "İ",
      "İ",
      "I",
      "I",
      "I",
      "I",
      "I",
      "O",
      "O",
      "O",
      "O",
      "O",
      "U",
      "U",
      "U",
      "U",
      "Ü",
      "Ü",
      "Ü",
      "Ö",
      "Ö",
      "Ö",
      "L",
      "L",
      "L",
      "L",
      "L",
      "N",
      "N",
      "N",
      "N",
      "N",
      "R",
      "R",
      "R",
      "R",
      "R",
      "K",
      "K",
      "K",
      "K",
      "M",
      "M",
      "M",
      "M",
      "T",
      "T",
      "T",
      "T",
      "S",
      "S",
      "S",
      "S",
      "D",
      "D",
      "D",
      "Y",
      "Y",
      "Y",
      "B",
      "B",
      "B",
      "C",
      "C",
      "Ç",
      "Ç",
      "F",
      "F",
      "G",
      "G",
      "Ğ",
      "Ğ",
      "H",
      "H",
      "J",
      "P",
      "P",
      "Ş",
      "Ş",
      "V",
      "V",
      "Z",
    ];
    const grid: string[] = [];
    for (let i = 0; i < 16; i++) {
      grid.push(letterPool[Math.floor(Math.random() * letterPool.length)]);
    }
    return grid;
  };

  const getFreshPlayAccess = useCallback(async (targetUserId: string) => {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("game_credits, bonus_credits, premium_until, unlimited_lives_until")
      .eq("id", targetUserId)
      .single();

    if (error || !profile) {
      console.error("❌ Profil erişim kontrolü başarısız:", error);
      throw new Error("Profil bilgileri alınamadı");
    }

    const now = new Date();
    const hasUnlimitedAccess =
      (profile.premium_until && new Date(profile.premium_until) > now) ||
      (profile.unlimited_lives_until && new Date(profile.unlimited_lives_until) > now);

    const totalCredits = (profile.game_credits || 0) + (profile.bonus_credits || 0);

    return {
      hasAccess: Boolean(hasUnlimitedAccess || totalCredits >= 1),
      hasUnlimitedAccess: Boolean(hasUnlimitedAccess),
      totalCredits,
    };
  }, []);

  // Send rematch request
  const sendRematchRequest = useCallback(
    async (opponentId: string, gameType: "timed" | "score", currentGameMode: string): Promise<boolean> => {
      if (!userId) {
        toast({
          title: "❗",
          description: "Giriş yapmanız gerekiyor",
          variant: "destructive",
        });
        return false;
      }

      if (!opponentId) {
        toast({
          title: "❗",
          description: "Rakip bulunamadı",
          variant: "destructive",
          duration: 1000,
        });
        return false;
      }

      if (sendingRef.current) {
        return false;
      }

      // 🔒 Az önce reddedildiyse kısa süre bekle (kalıcı engel değil)
      const rejectedAt = rejectedOpponentsRef.current.get(opponentId);
      if (rejectedAt && Date.now() - rejectedAt < REJECT_COOLDOWN_MS) {
        const wait = Math.ceil((REJECT_COOLDOWN_MS - (Date.now() - rejectedAt)) / 1000);
        toast({
          title: "Rematch Gönderilemedi",
          description: `Rakibiniz isteği reddetti. ${wait} saniye sonra tekrar deneyebilirsiniz.`,
          variant: "destructive",
          duration: 2000,
        });
        return false;
      }
      if (rejectedAt) rejectedOpponentsRef.current.delete(opponentId);

      sendingRef.current = true;
      setIsSending(true);

      try {
        console.log("🔄 Rematch gönderiliyor:", { from: userId.slice(-8), to: opponentId.slice(-8) });

        // ⚡ Ön kontroller paralel: hak ve opt-out (karşı istek kontrolü sunucuda yapılır)
        const [senderAccess, , optOutRes] = await Promise.all([
          getFreshPlayAccess(userId),
          supabase.from("rematch_opt_outs").delete().eq("user_id", userId),
          supabase
            .from("rematch_opt_outs")
            .select("opt_out_until, updated_at")
            .eq("user_id", opponentId)
            .maybeSingle(),
        ]);

        if (!senderAccess.hasAccess) {
          toast({
            title: "Yetersiz Hak",
            description:
              "Aktif sınırsız hakkınız veya oyun hakkınız bulunmamaktadır. Marketten hak satın alabilirsiniz.",
            variant: "destructive",
            duration: 3000,
          });
          navigate("/market");
          return false;
        }

        const optOut = optOutRes.data;
        const now = new Date();
        const thirtySecondsAgo = new Date(now.getTime() - 30000);

        if (optOut && new Date(optOut.opt_out_until) > now && new Date(optOut.updated_at) > thirtySecondsAgo) {
          toast({
            title: "Rematch Gönderilemedi",
            description: "Rakibiniz oyunu terk etti",
            variant: "destructive",
            duration: 1000,
          });
          return false;
        }

        // Sunucu aynı oyuncu çifti için rematch işlemlerini sırayla yapar: rakip
        // zaten istek gönderdiyse onun odasına alınırız, yoksa yeni oda açılır.
        // Böylece aynı anda basıldığında iki ayrı oda (iki ayrı ızgara) oluşmaz.
        const { data: sendResult, error: sendError } = await supabase.rpc("send_rematch_request", {
          p_opponent_id: opponentId,
          p_game_type: gameType,
          p_grid: generateGrid(),
          p_visible_request_id: incomingRequestRef.current?.id ?? null,
          p_dismissed_request_ids: Array.from(dismissedIncomingRequestIdsRef.current).slice(-50),
        });
        if (sendError) {
          console.error("❌ send_rematch_request hatası:", sendError);
          throw new Error("Rematch isteği gönderilemedi");
        }

        const sendAction = rematchSendAction(sendResult);
        if (sendAction.kind === "error") throw new Error("Rematch isteği gönderilemedi");

        if (sendAction.kind === "enter-room") {
          console.log("✅ Rakip zaten istek göndermiş, onun odasına giriliyor:", sendAction.roomId);
          if (sendAction.requestId) dismissedIncomingRequestIdsRef.current.add(sendAction.requestId);
          clearIncomingTimeout();
          setIncomingRequest(null);
          stopWaitingForResponse();

          toast({
            title: "✅ Rematch Eşleşti",
            description: "Her iki oyuncu da aynı anda istek gönderdi!",
            duration: 1000,
          });

          await enterRoom(sendAction.roomId, sendAction.gameType);
          return true;
        }

        const roomCode = sendAction.roomCode;
        outgoingRequestIdRef.current = sendAction.requestId;
        sentRequestsRef.current.set(sendAction.requestId, Date.now());

        // Get sender profile for notification
        // Bildirim arka planda — bekleme ekranını geciktirmez
        void (async () => {
          const { data: profile } = await supabase.from("profiles").select("username").eq("id", userId).single();
          await supabase.rpc("create_notification", {
            p_user_id: opponentId,
            p_type: "rematch",
            p_message: `${profile?.username || "Bir oyuncu"} tekrar oyun istiyor`,
            p_related_id: roomCode,
          });
        })();

        // Push bildirim gönderilMEZ - rematch sadece in-app realtime + polling ile çalışır
        console.log("ℹ️ Rematch push bildirimi atlandı (tasarım gereği)");

        setIsWaiting(true);
        setRematchStatus("waiting");
        toast({
          title: "🔄 Tekrar Oyun İsteği Gönderildi",
          description: "Rakibinizin yanıtını bekliyoruz...",
          duration: 3000,
        });

        // Set timeout
        waitingTimeoutRef.current = setTimeout(() => {
          const timedOutRequestId = outgoingRequestIdRef.current;
          outgoingRequestIdRef.current = null;
          setIsWaiting(false);
          setRematchStatus("idle");
          toast({
            title: "⏰ Süre Doldu",
            description: "Rakibiniz yanıt vermedi.",
            variant: "destructive",
            duration: 1000,
          });
          if (timedOutRequestId) {
            // Takipten çıkarmıyoruz: son anda kabul edildiyse polling yakalar.
            void rejectPendingRequest(timedOutRequestId);
          }
        }, REMATCH_REQUEST_TTL_MS);

        return true;
      } catch (error: any) {
        console.error("❌ Rematch hatası:", error);
        toast({
          title: "❗",
          description: error.message || "Rematch gönderilemedi",
          variant: "destructive",
          duration: 1000,
        });
        return false;
      } finally {
        setIsSending(false);
        setTimeout(() => {
          sendingRef.current = false;
        }, 2000);
      }
    },
    [userId, toast, navigate, enterRoom, getFreshPlayAccess, rejectPendingRequest, clearIncomingTimeout, stopWaitingForResponse],
  );

  // Accept rematch - HAK KONTROLÜ EKLENDİ
  const acceptRematch = useCallback(async () => {
    if (!userId || !incomingRequest) return;
    const requestToAccept = incomingRequest;

    try {
      console.log("✅ Rematch kabul ediliyor:", requestToAccept.id);

      clearIncomingTimeout();

      // 🔒 HAK KONTROLÜ: Kabul etmeden önce taze profil ve aktif hakları kontrol et
      const receiverAccess = await getFreshPlayAccess(userId);

      if (!receiverAccess.hasAccess) {
        console.log("❌ Yetersiz hak, rematch kabul edilemiyor");
        toast({
          title: "Yetersiz Hak",
          description: "Aktif sınırsız hakkınız veya oyun hakkınız bulunmamaktadır. Marketten hak satın alabilirsiniz.",
          variant: "destructive",
          duration: 3000,
        });

        // Rematch'i reddet
        await supabase
          .from("rematch_requests")
          .update({
            status: "rejected",
            responded_at: new Date().toISOString(),
          })
          .eq("id", requestToAccept.id);

        dismissedIncomingRequestIdsRef.current.add(requestToAccept.id);
        clearIncomingTimeout();
        setIncomingRequest(null);
        navigate("/market");
        return;
      }

      // Kabul işlemi sunucuda sırayla yapılır; karşılıklı iki istek varsa
      // sunucu tek odayı seçer ve iki oyuncu da o odaya girer.
      const { data: acceptResult, error: acceptError } = await supabase.rpc("accept_rematch_request", {
        p_request_id: requestToAccept.id,
      });
      if (acceptError) throw acceptError;

      const acceptAction = rematchAcceptAction(acceptResult);
      dismissedIncomingRequestIdsRef.current.add(requestToAccept.id);
      clearIncomingTimeout();
      setIncomingRequest(null);

      if (acceptAction.kind !== "enter-room") {
        toast(
          acceptAction.kind === "room-missing"
            ? { title: "❗", description: "Oda bulunamadı", variant: "destructive", duration: 1000 }
            : {
                title: "⏰ Süre Doldu",
                description: "Rematch isteğinin süresi doldu.",
                variant: "destructive",
                duration: 1500,
              },
        );
        return;
      }

      // Kendi bekleyen isteğimiz artık geçersiz (sunucu sildi ya da rakip kabul etti)
      if (acceptAction.ownRequestId) {
        handledResponseIdsRef.current.add(acceptAction.ownRequestId);
        sentRequestsRef.current.delete(acceptAction.ownRequestId);
      }
      stopWaitingForResponse();

      await enterRoom(acceptAction.roomId, acceptAction.gameType);
    } catch (error) {
      console.error("❌ Rematch kabul hatası:", error);
        dismissedIncomingRequestIdsRef.current.add(requestToAccept.id);
        clearIncomingTimeout();
        setIncomingRequest(null);
      toast({
        title: "❗",
        description: "Rematch kabul edilemedi",
        variant: "destructive",
        duration: 1000,
      });
    }
  }, [userId, incomingRequest, toast, navigate, enterRoom, getFreshPlayAccess, clearIncomingTimeout, rejectPendingRequest, stopWaitingForResponse]);

  // Reject rematch
  const rejectRematch = useCallback(async () => {
    if (!userId || !incomingRequest) return;
    const requestToReject = incomingRequest;

    try {
      console.log("❌ Rematch reddediliyor:", requestToReject.id);

      await supabase
        .from("rematch_requests")
        .update({
          status: "rejected",
          responded_at: new Date().toISOString(),
        })
        .eq("id", requestToReject.id)
        .eq("status", "pending");

      dismissedIncomingRequestIdsRef.current.add(requestToReject.id);
      clearIncomingTimeout();
      setIncomingRequest(null);
    } catch (error) {
      console.error("❌ Rematch red hatası:", error);
    }
  }, [userId, incomingRequest, clearIncomingTimeout]);

  // Reset state
  const resetRematchState = useCallback(() => {
    setIsSending(false);
    setIsWaiting(false);
    setRematchStatus("idle");
    // Gelen rematch kartı globaldir; oda/state resetleri kartı erken kapatmasın.
    processedRef.current.clear();
    outgoingRequestIdRef.current = null;
    if (waitingTimeoutRef.current) {
      clearTimeout(waitingTimeoutRef.current);
      waitingTimeoutRef.current = null;
    }
  }, []);

  // Giden isteğin yanıtını işler (realtime UPDATE + polling fallback aynı fonksiyonu kullanır)
  const handleOutgoingResponse = useCallback(
    async (request: RematchRequest) => {
      // Sadece bizim gönderdiğimiz ve hâlâ takip ettiğimiz istekler.
      // outgoingRequestIdRef maç sayfası sıfırlamasıyla temizlenebildiği için
      // sentRequestsRef (sıfırlamadan etkilenmez) da kabul edilir.
      const isTracked =
        request.id === outgoingRequestIdRef.current || sentRequestsRef.current.has(request.id);
      if (!isTracked) return;
      if (handledResponseIdsRef.current.has(request.id)) return;
      if (request.status !== "accepted" && request.status !== "rejected") return;
      handledResponseIdsRef.current.add(request.id);
      sentRequestsRef.current.delete(request.id);
      if (outgoingRequestIdRef.current === request.id) outgoingRequestIdRef.current = null;

      if (request.status === "accepted") {
        console.log("✅ Rematch kabul edildi:", request.room_code);
        outgoingRequestIdRef.current = null;

        if (waitingTimeoutRef.current) {
          clearTimeout(waitingTimeoutRef.current);
          waitingTimeoutRef.current = null;
        }
        setIsWaiting(false);
        setRematchStatus("accepted");

        const { data: room } = await supabase
          .from("game_rooms")
          .select("id, game_mode")
          .eq("room_code", request.room_code)
          .maybeSingle();

        if (room) {
          const gameType = room.game_mode?.includes("score") ? "score" : "timed";

          // Kendi satırımızı hazır işaretle (UPDATE tetikleyicisi geri sayımı başlatır)
          if (userId) {
            await supabase
              .from("game_participants")
              .update({ is_ready: true })
              .eq("room_id", room.id)
              .eq("user_id", userId);
          }

          try {
            await enterRoom(room.id, gameType);
            toast({
              title: "✅ Rematch Kabul Edildi",
              description: "Oyun başlıyor...",
              duration: 1000,
            });
          } catch (error) {
            console.error("❌ Rematch odasına giriş hatası:", error);
            setRematchStatus("idle");
            toast({ title: "Bağlantı Hatası", description: "Yeni maç odasına bağlanılamadı", variant: "destructive" });
          }
        } else {
          // Oda bulunamazsa bekleme ekranında kilitlenmeyelim
          setRematchStatus("idle");
        }
      } else if (request.status === "rejected") {
        console.log("❌ Rematch reddedildi");
        outgoingRequestIdRef.current = null;

        if (waitingTimeoutRef.current) {
          clearTimeout(waitingTimeoutRef.current);
          waitingTimeoutRef.current = null;
        }
        setIsWaiting(false);
        setRematchStatus("declined");
        setTimeout(() => setRematchStatus("idle"), 2500);

        if (request.to_user_id) {
          rejectedOpponentsRef.current.set(request.to_user_id, Date.now());
        }

        // Rakip reklam izliyorsa ya da maçtan çıktıysa "reddetti" demek yanıltıcı olur
        let notice: "left" | "declined" = "declined";
        if (request.to_user_id) {
          const { data: optOut } = await supabase
            .from("rematch_opt_outs")
            .select("opt_out_until")
            .eq("user_id", request.to_user_id)
            .maybeSingle();
          notice = rematchRejectionNotice(optOut, Date.now());
        }

        toast(
          notice === "left"
            ? { title: "Oyuncu Ayrıldı", description: "Rakibiniz şu an tekrar oynayamıyor.", variant: "destructive", duration: 3000 }
            : {
                title: "❌ Rematch Reddedildi",
                description: "Rakip yeniden maç isteğini reddetti.",
                variant: "destructive",
                duration: 3000,
              },
        );
      }
    },
    [userId, toast, enterRoom],
  );

  // 🔁 Polling fallback: realtime UPDATE kaçarsa (iOS socket kopması vb.)
  // "rakibinizin yanıtı bekleniyor" ekranında kilitlenmeyi önler.
  // isWaiting'e bağlı DEĞİL: maç sayfası state'i sıfırlasa bile gönderilen
  // istek TTL boyunca takip edilir, kabul edilirse gönderen de maça girer.
  useEffect(() => {
    if (!userId) return;

    const interval = setInterval(async () => {
      const tracked = sentRequestsRef.current;
      if (tracked.size === 0) return;

      const now = Date.now();
      for (const [id, sentAt] of tracked) {
        if (now - sentAt > REMATCH_REQUEST_TTL_MS + 15000) tracked.delete(id);
      }
      const ids = Array.from(tracked.keys());
      if (ids.length === 0) return;

      const { data, error } = await supabase
        .from("rematch_requests")
        .select("id, room_code, from_user_id, to_user_id, status, game_type, created_at")
        .in("id", ids);

      if (error || !data) return;
      for (const row of data) {
        if (row.status === "pending") continue;
        console.log("🔁 Rematch yanıtı polling ile yakalandı:", row.status);
        await handleOutgoingResponse(row as RematchRequest);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [userId, handleOutgoingResponse]);

  // Gelen istek işleyici (realtime + polling ortak)
  const handleIncomingRequestRef = useRef<(request: RematchRequest) => Promise<void>>(async () => {});
  handleIncomingRequestRef.current = async (request: RematchRequest) => {
    if (request.status !== "pending") return;
    if (processedRef.current.has(request.id)) return;
    processedRef.current.add(request.id);

    if (Date.now() - new Date(request.created_at).getTime() > REMATCH_REQUEST_TTL_MS) {
      await rejectPendingRequest(request.id);
      return;
    }

    if (incomingRematchAction(adBusyRef.current) === "dismiss") {
      await expireIncomingRequest(request.id);
      return;
    }

    const { data: sender } = await supabase
      .from("profiles")
      .select("username, avatar_url")
      .eq("id", request.from_user_id)
      .single();

    // Profil isteği sürerken karşılıklı rematch zaten eşleşmiş olabilir.
    // Güncel olmayan INSERT olayı sonradan kabul penceresini geri açmasın.
    const { data: freshRequest } = await supabase
      .from("rematch_requests")
      .select("status")
      .eq("id", request.id)
      .maybeSingle();
    if (freshRequest?.status !== "pending" || dismissedIncomingRequestIdsRef.current.has(request.id)) return;

    // Profil okunurken reklam başlamış olabilir
    if (incomingRematchAction(adBusyRef.current) === "dismiss") {
      await expireIncomingRequest(request.id);
      return;
    }

    if (Date.now() - new Date(request.created_at).getTime() > REMATCH_REQUEST_TTL_MS) {
      await rejectPendingRequest(request.id);
      return;
    }

    setIncomingRequest({
      id: request.id,
      senderId: request.from_user_id,
      senderName: sender?.username || "Bilinmeyen oyuncu",
      senderAvatar: sender?.avatar_url || null,
      roomCode: request.room_code,
      gameType: request.game_type,
    });
    startIncomingExpiryTimer(request);
  };

  // 🔁 Gelen istek polling'i: canlı bağlantı kaçarsa istek en geç ~1.5 sn'de görünür
  useEffect(() => {
    if (!userId) return;
    const interval = setInterval(async () => {
      if (incomingRequestRef.current) return;
      const since = new Date(Date.now() - REMATCH_REQUEST_TTL_MS).toISOString();
      const { data } = await supabase
        .from("rematch_requests")
        .select("id, room_code, from_user_id, to_user_id, status, game_type, created_at")
        .eq("to_user_id", userId)
        .eq("status", "pending")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1);
      const row = data?.[0];
      if (row) await handleIncomingRequestRef.current(row as RematchRequest);
    }, 1500);
    return () => clearInterval(interval);
  }, [userId]);

  // Global listener for rematch requests (auto-reconnect destekli)
  useEffect(() => {
    if (!userId) return;

    console.log("🎮 RematchContext: Global listener başlatılıyor (auto-reconnect)");

    const channelName = `global-rematch-${userId}`;

    autoReconnect.registerChannel(channelName, () =>
      supabase
        .channel(channelName)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "rematch_requests",
            filter: `to_user_id=eq.${userId}`,
          },
          async (payload) => {
            await handleIncomingRequestRef.current(payload.new as RematchRequest);
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "rematch_requests",
            filter: `from_user_id=eq.${userId}`,
          },
          async (payload) => {
            await handleOutgoingResponse(payload.new as RematchRequest);
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "rematch_requests",
            filter: `to_user_id=eq.${userId}`,
          },
          async (payload) => {
            const request = payload.new as RematchRequest;
            if (request.status === "pending") return;
            if (incomingRequestRef.current?.id !== request.id) return;

            dismissedIncomingRequestIdsRef.current.add(request.id);
            clearIncomingTimeout();
            setIncomingRequest(null);
          },
        )
        .subscribe((status) => {
          console.log("🔌 RematchContext channel:", status);
        }),
    );

    return () => {
      autoReconnect.unregisterChannel(channelName);
      if (waitingTimeoutRef.current) {
        clearTimeout(waitingTimeoutRef.current);
      }
      clearIncomingTimeout();
      pendingNavigationRef.current = null;
    };
  }, [userId, toast, navigate, handleOutgoingResponse, clearIncomingTimeout, rejectPendingRequest, startIncomingExpiryTimer]);

  return (
    <RematchContext.Provider
      value={{
        isSending,
        isWaiting,
        rematchStatus,
        incomingRequest,
        sendRematchRequest,
        acceptRematch,
        rejectRematch,
        resetRematchState,
        notifyRematchAnimationFinished: runPendingNavigation,
      }}
    >
      {children}
    </RematchContext.Provider>
  );
};
