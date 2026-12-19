import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import { useSmartNotifications } from "@/hooks/useSmartNotifications";
import { useSounds } from "@/hooks/useSounds";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { User, UserPlus, MessageCircle, Gamepad2, Check, Clock } from "lucide-react";
import { toast } from "sonner";
import { planBotInvite, OFFLINE_INVITE_NOTICE, isBotOnline, isBotPlaying, canInviteBot, isLeaderboardBotId } from "@/utils/botBehavior";
import {
  BOT_MESSAGE_NOTICE,
  requestBotFriendResolution,
  resolveBotFriendRequests,
  savePendingBotInvite,
} from "@/utils/leaderboardBots";
import { getOrCreateInviteRoom } from "@/utils/privateInviteRoom";

export interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface UserActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  username?: string;
  avatarUrl?: string | null;
  fromRoute?: string;
  /** Bounding rect (from e.currentTarget.getBoundingClientRect()) of the avatar that was clicked.
   *  The menu anchors itself right next to this instead of centering on screen. */
  anchorRect?: AnchorRect | null;
}

type FriendshipStatus = "none" | "pending_sent" | "pending_received" | "accepted" | "self";

export function UserActionMenu({
  open,
  onOpenChange,
  userId,
  username,
  avatarUrl,
  fromRoute,
  anchorRect,
}: UserActionMenuProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile, isPremium } = useUser();
  const { playSound } = useSounds();
  const { sendFriendRequestNotification, sendMessageNotification, sendGameInviteNotification } =
    useSmartNotifications();
  const [status, setStatus] = useState<FriendshipStatus>("none");
  const [busy, setBusy] = useState(false);
  const [targetPlaying, setTargetPlaying] = useState(false);
  const [acceptsGameInvites, setAcceptsGameInvites] = useState(true);
  const menuRef = useRef<HTMLDivElement>(null);
  const [popStyle, setPopStyle] = useState<React.CSSProperties>({
    position: "fixed",
    top: -9999,
    left: -9999,
    opacity: 0,
  });
  const [arrow, setArrow] = useState<{ left: number; placement: "top" | "bottom" }>({
    left: 24,
    placement: "top",
  });

  const isSelf = !!user && !!userId && user.id === userId;

  // Position the popover next to the clicked avatar (anchorRect), clamped to viewport.
  useLayoutEffect(() => {
    if (!open || !anchorRect || !menuRef.current) return;

    const reposition = () => {
      const menu = menuRef.current;
      if (!menu) return;
      const menuW = menu.offsetWidth;
      const menuH = menu.offsetHeight;
      const gap = 10;
      const margin = 8;

      let left = anchorRect.left + anchorRect.width / 2 - menuW / 2;
      left = Math.min(Math.max(left, margin), window.innerWidth - menuW - margin);

      let top = anchorRect.top - menuH - gap;
      let placement: "top" | "bottom" = "top";
      if (top < margin) {
        top = anchorRect.bottom + gap;
        placement = "bottom";
      }
      if (top + menuH > window.innerHeight - margin) {
        top = Math.max(window.innerHeight - menuH - margin, margin);
      }

      setPopStyle({
        position: "fixed",
        top,
        left,
        opacity: 1,
        transform: "translateY(0)",
        transition: "opacity 120ms ease, transform 120ms ease",
      });
      setArrow({
        left: Math.min(
          Math.max(anchorRect.left + anchorRect.width / 2 - left, 16),
          menuW - 16,
        ),
        placement,
      });
    };

    // Start slightly offset + transparent, then snap into place (no visible centered flash).
    setPopStyle((s) => ({ ...s, position: "fixed", top: anchorRect.top, left: anchorRect.left, opacity: 0 }));
    const raf = requestAnimationFrame(reposition);

    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, anchorRect]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open || !user || !userId) return;
    if (isSelf) {
      setStatus("self");
      return;
    }
    let cancelled = false;
    (async () => {
      if (isLeaderboardBotId(userId)) await resolveBotFriendRequests();
      const { data } = await supabase
        .from("friendships")
        .select("id, user_id, friend_id, status")
        .or(
          `and(user_id.eq.${user.id},friend_id.eq.${userId}),and(user_id.eq.${userId},friend_id.eq.${user.id})`,
        )
        .maybeSingle();
      if (cancelled) return;
      if (!data) return setStatus("none");
      if (data.status === "accepted") setStatus("accepted");
      else if (data.status === "pending" && data.user_id === user.id) setStatus("pending_sent");
      else setStatus("pending_received");
    })();
    return () => {
      cancelled = true;
    };
  }, [open, user, userId, isSelf]);

  useEffect(() => {
    if (!open || !userId || isSelf) return;
    if (isLeaderboardBotId(userId)) {
      setAcceptsGameInvites(true);
      const update = () => setTargetPlaying(isBotPlaying(userId, Date.now()));
      update();
      const timer = window.setInterval(update, 3000);
      return () => window.clearInterval(timer);
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("accepts_game_invites, in_game, last_seen")
        .eq("id", userId)
        .single();
      if (cancelled) return;
      setAcceptsGameInvites(data?.accepts_game_invites !== false);
      setTargetPlaying(!!data?.in_game && Date.parse(data.last_seen || "") > Date.now() - 120000);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, userId, isSelf]);

  const close = () => onOpenChange(false);

  const viewProfile = () => {
    if (!userId) return;
    playSound("buttonClick");
    close();
    navigate(`/profile/${userId}`, fromRoute ? { state: { from: fromRoute } } : undefined);
  };

  const addFriend = async () => {
    if (!user || !userId || busy) return;
    playSound("buttonClick");
    setBusy(true);
    const { error } = await supabase.from("friendships").insert({
      user_id: user.id,
      friend_id: userId,
      status: "pending",
    });
    if (error) {
      if (error.code === "23505") toast.error("Zaten bir davet mevcut");
      else toast.error("Davet gönderilemedi");
    } else if (isLeaderboardBotId(userId)) {
      toast.success("Arkadaşlık daveti gönderildi! 🤝");
      setStatus("pending_sent");
      requestBotFriendResolution();
    } else {
      const { data: myProfile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();
      const senderName = myProfile?.username || "Bir oyuncu";
      await supabase.from("notifications").insert({
        user_id: userId,
        type: "friend_request",
        message: `${senderName} sana arkadaşlık daveti gönderdi!`,
        related_id: user.id,
      });
      await sendFriendRequestNotification(userId, senderName);
      toast.success("Arkadaşlık daveti gönderildi! 🤝");
      setStatus("pending_sent");
    }
    setBusy(false);
  };

  const sendMessage = async () => {
    if (!user || !userId || busy) return;
    playSound("buttonClick");
    if (isLeaderboardBotId(userId)) {
      toast.info(BOT_MESSAGE_NOTICE);
      close();
      return;
    }
    setBusy(true);
    try {
      const participants = [user.id, userId].sort();
      const chatId = `chat_${participants.join("_")}`;
      const { data: existingChat } = await supabase
        .from("private_chats")
        .select("id")
        .eq("id", chatId)
        .maybeSingle();
      if (!existingChat) {
        await supabase.from("private_chats").insert({
          id: chatId,
          user1_id: participants[0],
          user2_id: participants[1],
        });
      }
      close();
      navigate(`/chat?openPrivateChat=${userId}`);
    } catch {
      toast.error("Sohbet açılamadı");
    }
    setBusy(false);
  };

  const inviteToGame = async () => {
    if (!user || !userId || busy || !acceptsGameInvites || targetPlaying) return;
    if (isLeaderboardBotId(userId) && !canInviteBot(userId, Date.now())) return;

    if (!isPremium && (profile?.game_credits || 0) + (profile?.bonus_credits || 0) <= 0) {
      playSound("buttonClick");
      toast.error("Oyun için sayfaların yetersiz!", {
        description: "Özel oda oluşturmak için hak satın alın veya dolmasını bekleyin.",
      });
      return;
    }

    playSound("buttonClick");
    setBusy(true);
    try {
      const now = Date.now();
      let offline = false;
      if (isLeaderboardBotId(userId)) offline = !isBotOnline(userId, now);
      else {
        const { data: presence, error } = await supabase.from("user_presence")
          .select("is_online, last_seen").eq("user_id", userId).maybeSingle();
        if (!error) {
          const lastSeen = presence?.last_seen;
          const seenAt = lastSeen ? Date.parse(/Z$|[+-]\d{2}:?\d{2}$/.test(lastSeen) ? lastSeen : `${lastSeen}Z`) : NaN;
          offline = !presence?.is_online || !Number.isFinite(seenAt) || seenAt < now - 120000;
        }
      }
      const { roomCode: shortCode } = await getOrCreateInviteRoom(user.id);

      if (isLeaderboardBotId(userId)) {
        const plan = planBotInvite(offline, Math.random(), Math.random(), Math.random());
        savePendingBotInvite(shortCode, {
          botId: userId,
          name: username || "Oyuncu",
          avatar: avatarUrl || null,
          decision: plan.decision,
          decideAt: Date.now() + plan.delayMs,
        });
        if (offline) toast.info(OFFLINE_INVITE_NOTICE);
        else toast.success("Oyun daveti gönderildi! 🎮");
        close();
        navigate(`/private-room/waiting/${shortCode}`);
        return;
      }

      const { data: myProfile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();
      const senderName = myProfile?.username || "Bir oyuncu";

      const { error: notifError } = await supabase.from("notifications").insert({
        user_id: userId,
        type: "room_invite",
        message: `${senderName} seni özel odaya davet ediyor! Kod: ${shortCode}`,
        related_id: shortCode,
        is_read: false,
      });
      if (notifError) {
        console.error("Bildirim kaydı oluşturulamadı:", notifError);
        toast.error("Davet gönderilemedi", { description: notifError.message });
        setBusy(false);
        return;
      }

      try {
        await sendGameInviteNotification(userId, senderName, shortCode);
      } catch (pushErr) {
        // In-app bildirim kaydı başarılı oldu (yukarıda), yalnızca push gönderimi
        // başarısız oldu — kullanıcı çevrimiçiyse yine de görecek, o yüzden akışı
        // burada durdurmuyoruz ama loglayıp haber veriyoruz.
        console.error("Push bildirimi gönderilemedi:", pushErr);
        toast.error("Davet gönderildi ama push bildirimi başarısız oldu");
      }

      if (offline) toast.info(OFFLINE_INVITE_NOTICE);
      else toast.success("Oyun daveti gönderildi! 🎮");
      close();
      navigate(`/private-room/waiting/${shortCode}`);
    } catch (error) {
      console.error("Oyun daveti hatası:", error);
      toast.error("Davet gönderilemedi");
    } finally {
      setBusy(false);
    }
  };

  const friendLabel =
    status === "self"
      ? null
      : status === "accepted"
        ? { icon: Check, label: "Arkadaşınız", disabled: true, tone: "emerald" as const }
        : status === "pending_sent"
          ? { icon: Clock, label: "Davet Gönderildi", disabled: true, tone: "amber" as const }
          : status === "pending_received"
            ? { icon: UserPlus, label: "İsteği Yanıtla", disabled: false, tone: "green" as const }
            : { icon: UserPlus, label: "Arkadaş Ekle", disabled: false, tone: "green" as const };

  if (!open) return null;

  return createPortal(
    <>
      {/* Invisible backdrop: click anywhere outside to close, no dark overlay */}
      <div className="fixed inset-0 z-[100]" onClick={close} />

      <div
        ref={menuRef}
        style={popStyle}
        className={`user-action-menu ${fromRoute === "/leaderboard" ? "leaderboard-theme user-action-leaderboard" : "chat-theme user-action-chat"} relative z-[101]`}
        role="dialog"
        aria-label={`${username || "Kullanıcı"} işlemleri`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Little caret pointing at the avatar that was clicked */}
        <div
          className="user-action-caret absolute w-1.5 h-1.5 rotate-45"
          style={{
            left: arrow.left - 3,
            ...(arrow.placement === "top"
              ? { bottom: -3, clipPath: "polygon(100% 0, 0 100%, 100% 100%)" }
              : { top: -3, clipPath: "polygon(0 0, 100% 0, 0 100%)" }),
          }}
        />

        <div className="user-action-header">
          <UserAvatar
            src={avatarUrl || undefined}
            alt={username || "Kullanıcı"}
            fallback={(username || "?").charAt(0).toUpperCase()}
            size="sm"
            className="user-action-avatar !w-9 !h-9"
          />
          <div className="flex-1 min-w-0">
            <p className="user-action-name" title={username}>{username || "Kullanıcı"}</p>
          </div>
        </div>

        {isSelf ? (
          <div className="user-action-self">Bu senin profilin</div>
        ) : (
          <div className="user-action-list">
            <ActionRow
              icon={User}
              tone="profile"
              label="Profili Görüntüle"
              onClick={viewProfile}
            />

            {friendLabel && (
              <ActionRow
                icon={friendLabel.icon}
                tone={friendLabel.tone === "amber" ? "pending" : "friend"}
                label={friendLabel.label}
                disabled={friendLabel.disabled || busy}
                onClick={status === "pending_received" ? viewProfile : addFriend}
              />
            )}

            <ActionRow
              icon={MessageCircle}
              tone="message"
              label="Mesaj Gönder"
              disabled={busy}
              onClick={sendMessage}
            />

            <ActionRow
              icon={Gamepad2}
              tone="game"
              label="Oyuna Davet Et"
              title={targetPlaying ? "Şu anda oyunda" : acceptsGameInvites ? undefined : "Oyun davetlerini kapattı"}
              disabled={busy || !acceptsGameInvites || targetPlaying}
              onClick={inviteToGame}
            />
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}

function ActionRow({
  icon: Icon,
  tone,
  label,
  title,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "profile" | "friend" | "pending" | "message" | "game";
  label: string;
  title?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`user-action-row user-action-${tone}`}
    >
      <span className="user-action-icon"><Icon className="w-4 h-4" /></span>
      <span className="user-action-label">{label}</span>
    </Button>
  );
}
