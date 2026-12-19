import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isBotOnline, isBotPlaying, isLeaderboardBotId } from "@/utils/botBehavior";
import { BOT_MESSAGE_NOTICE, fetchBotSummaries, requestBotFriendResolution } from "@/utils/leaderboardBots";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ArrowLeft, MessageCircle, UserMinus, UserPlus, Check, X, Bell, Users } from "lucide-react";
import { useSounds } from "@/hooks/useSounds";
import { useSmartNotifications } from "@/hooks/useSmartNotifications";
import { VipBadge, isUserPremium } from "@/components/VipBadge";
import { IN_GAME_STATUS_POLL_MS, getInGameActivityThreshold } from "@/utils/playerActivityStatus";
import Lottie from "lottie-react";
import friendsSayfaAnim from "@/assets/friendsSayfa.json";
import MatchBackground from "@/components/MatchBackground";

interface FriendItem {
  friendship_id: string;
  friend_id: string;
  username: string;
  avatar_url: string | null;
  is_online: boolean;
  in_game: boolean;
  status: string;
  is_sender: boolean;
  isPremium: boolean;
}

const FriendsPage = () => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { playSound } = useSounds();
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"friends" | "pending">("friends");
  const [friendOnlineNotify, setFriendOnlineNotify] = useState(false);
  const [notifyLoading, setNotifyLoading] = useState(false);
  const { sendFriendAcceptedNotification } = useSmartNotifications();

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    let startY = 0;
    const handleTouchStart = (event: TouchEvent) => {
      startY = event.touches[0]?.clientY ?? 0;
    };
    const handleTouchMove = (event: TouchEvent) => {
      const currentY = event.touches[0]?.clientY ?? startY;
      const pullingPastTop = container.scrollTop <= 0 && currentY > startY;
      const pullingPastBottom =
        container.scrollTop + container.clientHeight >= container.scrollHeight - 1 && currentY < startY;

      if (pullingPastTop || pullingPastBottom) event.preventDefault();
    };

    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, []);

  // Fetch friend online notify preference
  useEffect(() => {
    if (!user) return;
    const fetchNotifPref = async () => {
      const { data } = await supabase
        .from("user_settings")
        .select("friend_online_notify")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) setFriendOnlineNotify(data.friend_online_notify ?? false);
    };
    fetchNotifPref();
  }, [user]);

  const toggleFriendOnlineNotify = async (checked: boolean) => {
    if (!user) return;
    setNotifyLoading(true);
    try {
      const { error } = await supabase.from("user_settings").upsert(
        {
          user_id: user.id,
          friend_online_notify: checked,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

      if (error) throw error;
      setFriendOnlineNotify(checked);
      toast(checked ? "Arkadaş online bildirimleri açıldı 🔔" : "Arkadaş online bildirimleri kapatıldı");
    } catch {
      toast.error("Ayar güncellenemedi");
    } finally {
      setNotifyLoading(false);
    }
  };

  const fetchFriends = useCallback(async (showLoading = true) => {
    if (!user) return;
    if (showLoading) setLoading(true);

    try {
      // Fetch all friendships involving current user
      const { data, error } = await supabase
        .from("friendships")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);

      if (error) throw error;
      if (!data || data.length === 0) {
        setFriends([]);
        setPendingRequests([]);
        setLoading(false);
        return;
      }

      // Get unique friend IDs
      const friendIds = data.map((f) => (f.user_id === user.id ? f.friend_id : f.user_id));

      const oneMinuteAgo = new Date(Date.now() - 120 * 1000).toISOString();
      const activeSince = getInGameActivityThreshold();
      const [{ data: profiles }, { data: presenceData }, { data: activityData }, botMap] = await Promise.all([
        supabase.from("profiles").select("id, username, avatar_url, premium_until").in("id", friendIds),
        supabase.from("user_presence").select("user_id, last_seen").in("user_id", friendIds).gte("last_seen", oneMinuteAgo),
        supabase.from("player_activities").select("player_id").in("player_id", friendIds).gte("last_action_time", activeSince),
        fetchBotSummaries(friendIds),
      ]);

      const onlineSet = new Set(presenceData?.map((p) => p.user_id) || []);
      const inGameSet = new Set((activityData || []).map((a) => a.player_id).filter(Boolean));
      const profileMap = new Map<string, any>(profiles?.map((p) => [p.id, p]) || []);
      botMap.forEach((bot, id) => {
        profileMap.set(id, bot);
        if (isBotOnline(id, Date.now())) onlineSet.add(id);
        if (isBotPlaying(id, Date.now())) inGameSet.add(id);
      });
      if (data.some((f) => f.status === "pending" && f.user_id === user.id && isLeaderboardBotId(f.friend_id))) {
        requestBotFriendResolution();
      }

      const items: FriendItem[] = data.map((f) => {
        const friendId = f.user_id === user.id ? f.friend_id : f.user_id;
        const profile = profileMap.get(friendId);

        return {
          friendship_id: f.id,
          friend_id: friendId,
          username: profile?.username || "Oyuncu",
          avatar_url: profile?.avatar_url || null,
          is_online: onlineSet.has(friendId),
          in_game: inGameSet.has(friendId),
          status: f.status,
          is_sender: f.user_id === user.id,
          isPremium: isUserPremium((profile as any)?.premium_until),
        };
      });

      setFriends(items.filter((i) => i.status === "accepted"));
      setPendingRequests(items.filter((i) => i.status === "pending"));
    } catch (err) {
      console.error("Arkadaş listesi hatası:", err);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchFriends();
  }, [fetchFriends]);

  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => fetchFriends(false), IN_GAME_STATUS_POLL_MS);
    return () => window.clearInterval(interval);
  }, [user, fetchFriends]);

  // Realtime subscription - friendships + presence changes
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("friendships-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "friendships",
        },
        () => {
          fetchFriends();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "user_presence",
        },
        () => {
          // Arkadaşın online durumu değiştiğinde listeyi yenile
          fetchFriends();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchFriends]);

  const handleAccept = async (friendshipId: string, senderId: string) => {
    console.log("🤝 handleAccept - friendshipId:", friendshipId, "senderId:", senderId);

    const { error } = await supabase
      .from("friendships")
      .update({ status: "accepted", updated_at: new Date().toISOString() })
      .eq("id", friendshipId);

    console.log("✅ update error:", error);

    if (error) {
      toast.error("Kabul edilemedi");
    } else {
      const { data: myProfile } = await supabase.from("profiles").select("username").eq("id", user!.id).single();

      console.log("👤 myProfile:", myProfile);
      const accepterName = myProfile?.username || "Bir oyuncu";

      const { error: notifError } = await supabase.from("notifications").insert({
        user_id: senderId,
        type: "friend_request_accepted",
        message: `${accepterName} arkadaşlık davetini kabul etti! 🎉`,
        related_id: user!.id,
      });

      console.log("🔔 notifError:", notifError);

      await sendFriendAcceptedNotification(senderId, accepterName);

      fetchFriends();
    }
  };

  const handleReject = async (friendshipId: string) => {
    const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);

    if (error) {
      toast.error("Reddedilemedi");
    } else {
      toast("Davet reddedildi");
      fetchFriends();
    }
  };

  const handleRemoveFriend = async (friendshipId: string, username: string) => {
    const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);

    if (error) {
      toast.error("Arkadaş çıkarılamadı");
    } else {
      toast(`${username} arkadaş listenizden çıkarıldı`);
      fetchFriends();
    }
  };

  const handleMessage = async (friendId: string) => {
    if (!user) return;
    if (isLeaderboardBotId(friendId)) {
      toast.info(BOT_MESSAGE_NOTICE);
      return;
    }
    const participants = [user.id, friendId].sort();
    const chatId = `chat_${participants.join("_")}`;

    try {
      const { data: existingChat, error: chatError } = await supabase
        .from("private_chats")
        .select("id")
        .eq("id", chatId)
        .maybeSingle();

      if (chatError) throw chatError;

      if (!existingChat) {
        await supabase.from("private_chats").insert({
          id: chatId,
          user1_id: participants[0],
          user2_id: participants[1],
        });
      }

      navigate(`/chat?openPrivateChat=${friendId}`);
    } catch (err) {
      toast.error("Sohbet açılırken hata oluştu");
    }
  };

  const onlineFriends = friends.filter((f) => f.is_online);
  const offlineFriends = friends.filter((f) => !f.is_online);

  const incomingRequests = pendingRequests.filter((p) => !p.is_sender);
  const sentRequests = pendingRequests.filter((p) => p.is_sender);
  const openProfile = (friendId: string) => navigate(`/profile/${friendId}`, { state: { from: "/friends" } });

  return (
    <div className="friends-page fixed inset-0 flex flex-col overflow-hidden">
      <MatchBackground seed="friends" />

      {/* Header */}
      <div className="friends-header flex-none relative z-30">
        <div className="friends-content px-4 pt-3 pb-2">
          <div className="flex items-center justify-between mb-1">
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
            {incomingRequests.length > 0 && (
              <span className="friends-badge" aria-label={`${incomingRequests.length} yeni davet`}>
                {incomingRequests.length}
              </span>
            )}
          </div>
          <h1 className="friends-title">Arkadaşlarım</h1>

          {/* Friend Online Notify Toggle */}
          <div className="friends-notify">
            <span className="friends-notify-icon">
              <Bell className="w-4 h-4" />
            </span>
            <span className="friends-notify-text">Arkadaş çevrimiçi bildirimi</span>
            <Switch
              className="friends-switch"
              checked={friendOnlineNotify}
              onCheckedChange={toggleFriendOnlineNotify}
              disabled={notifyLoading}
              aria-label="Arkadaş çevrimiçi bildirimi"
            />
          </div>

          {/* Tabs */}
          <div className="friends-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={tab === "friends"}
              onClick={() => {
                playSound("buttonClick");
                setTab("friends");
              }}
              className={`friends-tab ${tab === "friends" ? "is-active" : ""}`}
            >
              Arkadaşlar ({friends.length})
            </button>
            <button
              role="tab"
              aria-selected={tab === "pending"}
              onClick={() => {
                playSound("buttonClick");
                setTab("pending");
              }}
              className={`friends-tab ${tab === "pending" ? "is-active" : ""}`}
            >
              Davetler ({pendingRequests.length})
              {incomingRequests.length > 0 && <span className="friends-tab-dot" />}
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div
        ref={scrollContainerRef}
        className="friends-content friends-scroll flex-1 min-h-0 overflow-y-auto px-4 pt-1 relative z-10"
        style={{ overscrollBehavior: "none", WebkitOverflowScrolling: "auto", touchAction: "pan-y" }}
      >
        <Lottie animationData={friendsSayfaAnim} loop autoplay className="friends-hero" />
        {loading ? (
          <p className="friends-empty-title py-10 text-center">Yükleniyor...</p>
        ) : tab === "friends" ? (
          friends.length === 0 ? (
            <div className="friends-empty">
              <Users className="w-11 h-11" />
              <p className="friends-empty-title">Henüz arkadaşınız yok</p>
              <p className="friends-empty-text">Diğer oyuncuların profillerinden arkadaşlık daveti gönderin</p>
            </div>
          ) : (
            <div className="space-y-2">
              {onlineFriends.length > 0 && (
                <>
                  <p className="friends-section">Çevrimiçi — {onlineFriends.length}</p>
                  {onlineFriends.map((friend) => (
                    <FriendCard
                      key={friend.friendship_id}
                      friend={friend}
                      onMessage={() => handleMessage(friend.friend_id)}
                      onRemove={() => handleRemoveFriend(friend.friendship_id, friend.username)}
                      onProfile={() => openProfile(friend.friend_id)}
                    />
                  ))}
                </>
              )}
              {offlineFriends.length > 0 && (
                <>
                  <p className={`friends-section ${onlineFriends.length > 0 ? "pt-3" : ""}`}>
                    Çevrimdışı — {offlineFriends.length}
                  </p>
                  {offlineFriends.map((friend) => (
                    <FriendCard
                      key={friend.friendship_id}
                      friend={friend}
                      onMessage={() => handleMessage(friend.friend_id)}
                      onRemove={() => handleRemoveFriend(friend.friendship_id, friend.username)}
                      onProfile={() => openProfile(friend.friend_id)}
                    />
                  ))}
                </>
              )}
            </div>
          )
        ) : pendingRequests.length === 0 ? (
          <div className="friends-empty">
            <UserPlus className="w-11 h-11" />
            <p className="friends-empty-title">Bekleyen davet yok</p>
          </div>
        ) : (
          <div className="space-y-2">
            {incomingRequests.length > 0 && (
              <>
                <p className="friends-section">Gelen Davetler</p>
                {incomingRequests.map((req) => (
                  <div key={req.friendship_id} className="friends-card">
                    <button onClick={() => openProfile(req.friend_id)} aria-label={`${req.username} profilini aç`}>
                      <Avatar className="friends-avatar">
                        <AvatarImage src={req.avatar_url || ""} />
                        <AvatarFallback className="friends-avatar-fallback">
                          {req.username[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className="friends-name">{req.username}</p>
                      <p className="friends-status">Arkadaşlık daveti gönderdi</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAccept(req.friendship_id, req.friend_id)}
                        className="friends-action friends-action-good"
                        aria-label="Daveti kabul et"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleReject(req.friendship_id)}
                        className="friends-action friends-action-bad"
                        aria-label="Daveti reddet"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
            {sentRequests.length > 0 && (
              <>
                <p className={`friends-section ${incomingRequests.length > 0 ? "pt-3" : ""}`}>Gönderilen Davetler</p>
                {sentRequests.map((req) => (
                  <div key={req.friendship_id} className="friends-card friends-card-quiet">
                    <Avatar className="friends-avatar">
                      <AvatarImage src={req.avatar_url || ""} />
                      <AvatarFallback className="friends-avatar-fallback">{req.username[0]?.toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="friends-name">{req.username}</p>
                      <p className="friends-status">Yanıt bekleniyor...</p>
                    </div>
                    <button onClick={() => handleReject(req.friendship_id)} className="friends-action friends-action-text">
                      İptal
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// Friend Card component
const FriendCard = ({
  friend,
  onMessage,
  onRemove,
  onProfile,
}: {
  friend: FriendItem;
  onMessage: () => void;
  onRemove: () => void;
  onProfile: () => void;
}) => {
  const state = friend.in_game ? "game" : friend.is_online ? "online" : "offline";

  return (
    <div className="friends-card">
      <button onClick={onProfile} className="relative" aria-label={`${friend.username} profilini aç`}>
        <Avatar className="friends-avatar">
          <AvatarImage src={friend.avatar_url || ""} />
          <AvatarFallback className="friends-avatar-fallback">{friend.username[0]?.toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className={`friends-dot friends-dot-${state}`} />
        {friend.isPremium && (
          <div className="absolute -top-1 -left-1 z-20">
            <VipBadge size="xs" />
          </div>
        )}
      </button>

      <button onClick={onProfile} className="flex-1 min-w-0 text-left">
        <p className="friends-name">{friend.username}</p>
        <p className={`friends-status friends-status-${state}`}>
          {friend.in_game ? "Maçta" : friend.is_online ? "Çevrimiçi" : "Çevrimdışı"}
        </p>
      </button>

      <div className="flex gap-2">
        <button onClick={onMessage} className="friends-action friends-action-message" aria-label="Mesaj yaz">
          <MessageCircle className="w-4 h-4" />
        </button>
        <button onClick={onRemove} className="friends-action friends-action-bad" aria-label="Arkadaşlıktan çıkar">
          <UserMinus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default FriendsPage;
