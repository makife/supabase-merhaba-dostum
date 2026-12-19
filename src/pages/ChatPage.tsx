import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useSounds } from "@/hooks/useSounds";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Users, MessageCircle, Hash, Home, Dot, Mail, UserX, UserCheck, Ban, Trash2 } from "lucide-react";
import { ChatMiniMenu } from "@/components/ChatMiniMenu";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GlobalChat } from "@/components/GlobalChat";
import MatchBackground from "@/components/MatchBackground";
import { PrivateChat } from "@/components/PrivateChat";
import { UserAvatar } from "@/components/UserAvatar";
import { useChatNotifications } from "@/hooks/useChatNotifications";
import { useUserBlocking } from "@/hooks/useUserBlocking";
import { usePageResync } from "@/hooks/useGlobalResync";
import { IN_GAME_STATUS_POLL_MS, getInGameActivityThreshold } from "@/utils/playerActivityStatus";
import { toast } from "sonner";
import { chatOnlineCount } from "@/utils/botBehavior";
import { isUserPremium } from "@/components/VipBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ViewMode = "global" | "users" | "private-chat" | "blocked-users";

interface SelectedUser {
  id: string;
  username: string;
  avatar_url?: string;
  premium_until?: string | null;
  in_game?: boolean;
}

interface BanInfo {
  is_banned: boolean;
  ban_reason: string;
  banned_until: string;
  remaining_hours: number;
}

export default function ChatPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile, onlineUsers, isUserOnline, isSystemConnected } = useUser();

  const [botIds, setBotIds] = useState<string[]>([]);
  const [presenceNow, setPresenceNow] = useState(Date.now);
  useEffect(() => {
    let cancelled = false;
    (supabase as any).from("leaderboard_bots").select("id").then(({ data, error }) => {
      if (!cancelled && !error) setBotIds((data || []).map((bot: { id: string }) => bot.id));
    });
    const update = () => setPresenceNow(Date.now());
    const timer = window.setInterval(update, IN_GAME_STATUS_POLL_MS);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const totalOnline = chatOnlineCount(onlineUsers.map(player => player.id), botIds, presenceNow);

  const { playSound } = useSounds();
  const [viewMode, setViewMode] = useState<ViewMode>("global");
  const [selectedUser, setSelectedUser] = useState<SelectedUser | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<SelectedUser[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<{ [key: string]: number }>({});
  const [banInfo, setBanInfo] = useState<BanInfo | null>(null);
  const [showBanDialog, setShowBanDialog] = useState(false);
  const [isMiniMenuOpen, setIsMiniMenuOpen] = useState(false);
  const { unreadCount, markAllAsRead, markPrivateMessagesAsRead, markGlobalMessagesAsRead, refreshUnreadCounts } =
    useChatNotifications();
  const { blockedUsers, blockUser, unblockUser, isUserBlocked } = useUserBlocking();

  // 🔄 Global Resync Hook - bağlantı geri geldiğinde otomatik veri tazeleme
  const handleChatResync = useCallback(() => {
    if (user?.id) {
      console.log("🔄 [ChatPage] Resync triggered - veriler yeniden yükleniyor...");
      fetchAllUsers();
      fetchUnreadCounts();
      refreshUnreadCounts();
    }
  }, [user?.id]);

  // PrivateChat kritik sayfa - öncelikli resync
  usePageResync(handleChatResync, "ChatPage", true);

  // Yasak kontrolü
  useEffect(() => {
    const checkBanStatus = async () => {
      if (!user?.id) return;

      try {
        const { data, error } = await supabase.rpc("check_user_ban_status", {
          p_user_id: user.id,
        });

        if (error) {
          console.error("Ban check error:", error);
          return;
        }

        if (data && data.length > 0 && data[0].is_banned) {
          setBanInfo(data[0]);
          setShowBanDialog(true);
        }
      } catch (err) {
        console.error("Ban status check failed:", err);
      }
    };

    checkBanStatus();
  }, [user?.id]);

  const formatBanDuration = (hours: number): string => {
    if (hours < 1) {
      const minutes = Math.round(hours * 60);
      return `${minutes} dakika`;
    } else if (hours < 24) {
      return `${Math.round(hours)} saat`;
    } else {
      const days = Math.floor(hours / 24);
      const remainingHours = Math.round(hours % 24);
      if (remainingHours > 0) {
        return `${days} gün ${remainingHours} saat`;
      }
      return `${days} gün`;
    }
  };

  const fetchAllUsers = async () => {
    try {
      console.log("🔍 DEBUG: fetchAllUsers başladı, user.id:", user?.id);

      const { data: messages, error: messagesError } = await supabase
        .from("private_messages")
        .select("sender_id, recipient_id")
        .or(`sender_id.eq.${user?.id},recipient_id.eq.${user?.id}`)
        .not("sender_id", "is", null)
        .not("recipient_id", "is", null);

      if (messagesError) {
        console.error("🔍 DEBUG: Messages query error:", messagesError);
        return;
      }

      const userIDs = new Set<string>();
      messages?.forEach((msg) => {
        if (msg.sender_id && msg.sender_id !== user?.id) {
          userIDs.add(msg.sender_id);
        }
        if (msg.recipient_id && msg.recipient_id !== user?.id) {
          userIDs.add(msg.recipient_id);
        }
      });

      if (userIDs.size === 0) {
        setAllUsers([]);
        return;
      }

      const validUserIDs = Array.from(userIDs).filter((id) => {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return id && uuidRegex.test(id);
      });

      if (validUserIDs.length === 0) {
        setAllUsers([]);
        return;
      }

      const { data: users, error: usersError } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, premium_until")
        .in("id", validUserIDs);

      if (usersError) {
        console.error("🔍 DEBUG: Users query error:", usersError);
        return;
      }

      // Maç durumu sadece taze heartbeat ile geçerli; eski in_game=true değerine takılmasın
      const activeSince = getInGameActivityThreshold();
      const { data: activityData } = await supabase
        .from("player_activities")
        .select("player_id")
        .in("player_id", validUserIDs)
        .gte("last_action_time", activeSince);
      const activeSet = new Set((activityData || []).map((a) => a.player_id).filter(Boolean));

      const merged = (users || []).map((u) => ({
        ...u,
        in_game: activeSet.has(u.id),
      }));

      setAllUsers(merged);
    } catch (error) {
      console.error("🔍 DEBUG: fetchAllUsers error:", error);
    }
  };

  const fetchUnreadCounts = async () => {
    if (!user) return;
    try {
      const { data: unreadMessages, error } = await supabase
        .from("private_messages")
        .select("sender_id")
        .eq("recipient_id", user.id)
        .eq("is_read", false);

      if (error) {
        console.error("Unread count fetch error:", error);
        setUnreadCounts({});
        return;
      }

      const counts: { [key: string]: number } = {};
      unreadMessages?.forEach((msg) => {
        const senderId = msg.sender_id;
        if (senderId) {
          counts[senderId] = (counts[senderId] || 0) + 1;
        }
      });

      setUnreadCounts(counts);
    } catch (error) {
      console.error("Error with unread counts:", error);
      setUnreadCounts({});
    }
  };

  useEffect(() => {
    if (viewMode === "users" && user?.id) {
      fetchAllUsers();
      fetchUnreadCounts();
    }
  }, [viewMode, user?.id]);

  useEffect(() => {
    if (viewMode !== "users" || !user?.id) return;

    const interval = window.setInterval(fetchAllUsers, IN_GAME_STATUS_POLL_MS);

    return () => window.clearInterval(interval);
  }, [viewMode, user?.id]);

  useEffect(() => {
    if (viewMode !== "users" || !user?.id) return;

    const channel = supabase
      .channel(`chat-in-game-status-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "player_activities" },
        () => fetchAllUsers(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles" },
        () => fetchAllUsers(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [viewMode, user?.id]);

  // URL'den openPrivateChat parametresini kontrol et
  useEffect(() => {
    const openPrivateChatUserId = searchParams.get("openPrivateChat");
    if (openPrivateChatUserId && user?.id) {
      const openChatFromNotification = async () => {
        try {
          const { data: targetUserData, error } = await supabase
            .from("profiles")
            .select("id, username, avatar_url")
            .eq("id", openPrivateChatUserId)
            .single();

          if (!error && targetUserData) {
            await startPrivateChat(targetUserData);
            // URL parametresini temizle
            setSearchParams({});
          }
        } catch (err) {
          console.error("Error opening private chat from notification:", err);
        }
      };
      openChatFromNotification();
    }
  }, [searchParams, user?.id]);

  const handleBackToMenu = () => {
    navigate("/");
  };

  const handleViewChange = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode !== "private-chat") {
      setSelectedUser(null);
      setActiveChatId(null);
    }

    // Badge temizleme
    if (mode === "global") {
      markGlobalMessagesAsRead();
    }
  };

  const startPrivateChat = async (targetUser: SelectedUser) => {
    // Engellenen kullanıcı kontrolü
    if (isUserBlocked(targetUser.id)) {
      toast.error("Bu kullanıcıyı engellemişsiniz");
      return;
    }
    if (!user) return;

    try {
      playSound("buttonClick");

      const participants = [user.id, targetUser.id].sort();
      const chatId = `chat_${participants.join("_")}`;

      const { data: existingChat, error: chatError } = await supabase
        .from("private_chats")
        .select("*")
        .eq("id", chatId)
        .single();

      if (chatError && chatError.code !== "PGRST116") {
        throw chatError;
      }

      if (!existingChat) {
        const { error: createError } = await supabase.from("private_chats").insert({
          id: chatId,
          user1_id: participants[0],
          user2_id: participants[1],
        });

        if (createError) throw createError;
      }

      setSelectedUser(targetUser);
      setActiveChatId(chatId);

      // Özel sohbete girildiğinde badge'leri temizle
      markPrivateMessagesAsRead();
      setViewMode("private-chat");
    } catch (error) {
      console.error("Error starting private chat:", error);
    }
  };

  const deletePrivateChat = async (otherUserId: string) => {
    if (!user) return;

    try {
      const chatId = `chat_${[user.id, otherUserId].sort().join("_")}`;

      const { data: existingMessages } = await supabase.from("private_messages").select("id").eq("chat_id", chatId);

      const { error: reactionsError } = await supabase
        .from("message_reactions")
        .delete()
        .in("message_id", existingMessages?.map((m) => m.id) || []);

      const { error: messagesError } = await supabase.from("private_messages").delete().eq("chat_id", chatId);

      if (messagesError) throw messagesError;

      const { error: chatError } = await supabase.from("private_chats").delete().eq("id", chatId);

      setAllUsers((prev) => prev.filter((u) => u.id !== otherUserId));
      setUnreadCounts((prev) => {
        const updated = { ...prev };
        delete updated[otherUserId];
        return updated;
      });

      toast.success("Özel sohbet silindi");
    } catch (error) {
      console.error("Error deleting private chat:", error);
      toast.error("Sohbet silinirken hata oluştu");
    }
  };

  // Ortak header bileşeni - Mini floating menü ile güncellenmiş versiyon
  const renderHeader = (title: string, subtitle: string, showBackButton: boolean = false) => (
    <div className="chat-header">
      <div className="chat-header-main">
        {showBackButton && (
          <Button
            variant="ghost"
            onClick={() => {
              playSound("buttonClick");
              if (viewMode === "private-chat") {
                handleViewChange("users");
              } else {
                handleViewChange("global");
              }
            }}
            className="match-chip match-chip-icon"
            aria-label="Geri"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
        )}
        {title === "Sohbet" && <img src="/icons/sohbet-gorsel.svg" alt="" className="chat-header-icon" />}
        {title === "Özel Sohbet" && <img src="/icons/ozelsohbet-gorsel.svg" alt="" className="chat-header-icon" />}
        {title === "Yasaklı" && <img src="/icons/engellediklerim-gorsel.svg" alt="" className="chat-header-icon" />}
        <div className="min-w-0">
          <h1 className="chat-title">{title}</h1>
          {subtitle && <p className="chat-subtitle">{subtitle}</p>}
        </div>
      </div>

      {/* Mini Floating Menu - Sadece global view'da göster */}
      {viewMode === "global" && (
        <ChatMiniMenu
          onViewChange={handleViewChange}
          onGoHome={handleBackToMenu}
          currentView={viewMode}
          onOpenChange={setIsMiniMenuOpen}
          privateUnreadCount={unreadCount}
        />
      )}

      {/* Diğer view'larda sadece Ana Sayfa butonu */}
      {viewMode !== "global" && (
        <Button
          variant="ghost"
          onClick={() => {
            playSound("buttonClick");
            handleBackToMenu();
          }}
          className="match-chip match-chip-icon"
          aria-label="Ana Sayfa"
        >
          <Home className="w-5 h-5" />
        </Button>
      )}
    </div>
  );

  const renderUsersList = () => {
    const visibleUsers = allUsers.filter((user) => !isUserBlocked(user.id));
    return (
      <div className="chat-scroll">
        {visibleUsers.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-icon">
              <Users className="w-9 h-9" />
            </div>
            <p className="chat-empty-title">Henüz özel mesajınız yok</p>
            <p className="chat-empty-text">Genel sohbetten birine özel mesaj gönderin</p>
          </div>
        ) : (
          <div className="chat-list">
            {visibleUsers.map((targetUser) => {
              const unreadCount = unreadCounts[targetUser.id] || 0;
              const isActive = isUserOnline(targetUser.id) || targetUser.in_game;

              return (
                <div
                  key={targetUser.id}
                  className={`chat-card chat-user-card ${unreadCount > 0 ? "chat-user-card-unread" : ""}`}
                  onClick={() => startPrivateChat(targetUser)}
                >
                  <UserAvatar
                    src={targetUser.avatar_url}
                    alt={targetUser.username}
                    fallback={targetUser.username.charAt(0).toUpperCase()}
                    size="sm"
                    isPremium={isUserPremium(targetUser.premium_until)}
                    className={`border-2 ${isActive ? "border-green-500" : "border-gray-300"}`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="chat-user-name">{targetUser.username}</p>
                    {unreadCount > 0 ? (
                      <p className="chat-user-meta chat-user-meta-unread">{unreadCount} okunmamış mesaj</p>
                    ) : (
                      <p className="chat-user-meta">
                        {targetUser.in_game ? "Maçta" : isActive ? "Çevrimiçi" : "Mesaj geçmişi var"}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isActive ? (
                      <div
                        className={`w-3.5 h-3.5 rounded-full border border-white ${
                          targetUser.in_game ? "bg-blue-500" : "bg-green-500"
                        }`}
                        title={targetUser.in_game ? "Maçta" : "Çevrimiçi"}
                      />
                    ) : null}
                    {unreadCount > 0 && <div className="chat-badge">{unreadCount > 9 ? "9+" : unreadCount}</div>}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        blockUser(targetUser.id);
                        toast.success("Kullanıcı engellendi");
                      }}
                      className="chat-icon-action"
                      title="Kullanıcıyı Engelle"
                      aria-label="Kullanıcıyı Engelle"
                    >
                      <UserX className="w-4 h-4 text-red-600" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePrivateChat(targetUser.id);
                      }}
                      className="chat-icon-action"
                      title="Sohbeti Sil"
                      aria-label="Sohbeti Sil"
                    >
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderBlockedUsersList = () => (
    <div className="chat-scroll">
      {blockedUsers.length === 0 ? (
        <div className="chat-empty">
          <div className="chat-empty-icon">
            <UserX className="w-9 h-9" />
          </div>
          <p className="chat-empty-title">Engellenen kullanıcı yok</p>
          <p className="chat-empty-text">Kullanıcıları engellemek için özel sohbet listesini kullanın</p>
        </div>
      ) : (
        <div className="chat-list">
          {allUsers
            .filter((user) => blockedUsers.includes(user.id))
            .map((blockedUser) => (
              <div key={blockedUser.id} className="chat-card chat-user-card chat-user-card-blocked">
                <div
                  className="cursor-pointer"
                  onClick={() => navigate(`/profile/${blockedUser.id}`, { state: { from: "/chat" } })}
                >
                  <UserAvatar
                    src={blockedUser.avatar_url}
                    alt={blockedUser.username}
                    fallback={blockedUser.username.charAt(0).toUpperCase()}
                    size="md"
                    className="border-2 border-red-300 opacity-70"
                  />
                </div>
                <div
                  className="flex-1 min-w-0 cursor-pointer"
                  onClick={() => navigate(`/profile/${blockedUser.id}`, { state: { from: "/chat" } })}
                >
                  <p className="chat-user-name">{blockedUser.username}</p>
                  <p className="chat-user-meta chat-user-meta-blocked">Engellendi</p>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => {
                    unblockUser(blockedUser.id);
                    toast.success(`${blockedUser.username} engellemeden kaldırıldı`);
                  }}
                  className="chat-pill"
                >
                  Engeli Kaldır
                </Button>
              </div>
            ))}
        </div>
      )}
    </div>
  );

  // ── RENDER CONTENT
  // Header blur almaz (ChatMiniMenu orada), sadece altındaki içerik blur alır
  const renderContent = () => {
    if (viewMode === "private-chat" && selectedUser && activeChatId) {
      return (
        <div className="h-full flex flex-col">
          {/* Header — blur almaz */}
          {renderHeader("Özel Sohbet", "", true)}
          <div className="flex-1 min-h-0">
            <PrivateChat chatId={activeChatId} otherUser={selectedUser} onBack={() => handleViewChange("users")} />
          </div>
        </div>
      );
    }

    if (viewMode === "users") {
      return (
        <div className="h-full flex flex-col">
          {/* Header — blur almaz */}
          {renderHeader("Özel Sohbet", `${totalOnline} kişi çevrimiçi`, true)}
          <div className="flex-1 min-h-0">
            {renderUsersList()}
          </div>
        </div>
      );
    }

    if (viewMode === "blocked-users") {
      return (
        <div className="h-full flex flex-col">
          {/* Header — blur almaz */}
          {renderHeader("Yasaklı", `${blockedUsers.length} kişi engellendi`, true)}
          <div className="flex-1 min-h-0">
            {renderBlockedUsersList()}
          </div>
        </div>
      );
    }

    // Global chat (default)
    return (
      <div className="h-full flex flex-col">
        {/* Header — ChatMiniMenu burada, blur almaz */}
        {renderHeader("Sohbet", `${totalOnline} kişi çevrimiçi`)}
        <div className="flex-1 min-h-0">
          <GlobalChat isOpen={true} onClose={() => {}} isFullPage={true} onStartPrivateChat={startPrivateChat} />
        </div>
      </div>
    );
  };

  // Real-time subscription (aynı kalacak)
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel("chatpage-private-messages", {
        config: {
          broadcast: { self: true },
        },
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "private_messages",
        },
        (payload) => {
          const newMessage = payload.new as any;

          if (newMessage.sender_id === user.id || newMessage.recipient_id === user.id) {
            setTimeout(() => {
              fetchAllUsers();
              fetchUnreadCounts();
            }, 1000);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  return (
    <div className="chat-page fixed inset-0 flex flex-col overflow-hidden">
      <MatchBackground />
      <div className="chat-shell">
        {/* Content Area */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{renderContent()}</div>
      </div>

      {/* Ban Dialog */}
      <AlertDialog open={showBanDialog} onOpenChange={setShowBanDialog}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <Ban className="w-6 h-6" />
              Sohbet Yasağı
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mt-2">
                <p className="font-semibold text-red-800 mb-2">Yasak Sebebi:</p>
                <p className="text-red-700">{banInfo?.ban_reason || "Uygunsuz davranış"}</p>
              </div>
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <p className="font-semibold text-orange-800 mb-2">Kalan Süre:</p>
                <p className="text-orange-700 text-lg font-bold">
                  {banInfo ? formatBanDuration(banInfo.remaining_hours) : ""}
                </p>
              </div>
              <p className="text-sm text-gray-600 mt-4">
                Yasak süreniz dolana kadar sohbet özelliklerini kullanamazsınız!
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                setShowBanDialog(false);
                navigate("/");
              }}
              className="bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700"
            >
              Anladım
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
