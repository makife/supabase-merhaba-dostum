import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Award, Lock } from "lucide-react";
import { useSounds } from "@/hooks/useSounds";

interface BadgeData {
  id: string;
  name: string;
  description: string;
  icon: string;
  earned: boolean;
  earned_at?: string;
  condition_type?: string;
  condition_value?: number;
}

interface UserStats {
  total_games?: number;
  total_score?: number;
  win_streak?: number;
  total_words_created?: number;
  longest_word_length?: number;
  tournament_wins?: number;
  degistir_joker_used?: number;
  fisilida_joker_used?: number;
  senyaz_joker_used?: number;
  vs_bot_games?: number;
  private_room_games?: number;
  random_match_games?: number;
  wins?: number;
  fastest_word_time?: number;
}

interface BadgesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  badges: BadgeData[];
  userStats?: UserStats;
}

const getCurrentValue = (conditionType: string, stats: UserStats): number => {
  switch (conditionType) {
    case "total_games":
      return stats.total_games || 0;
    case "total_score":
      return stats.total_score || 0;
    case "win_streak":
      return stats.win_streak || 0;
    case "total_words":
      return stats.total_words_created || 0;
    case "longest_word":
      return stats.longest_word_length || 0;
    case "tournament_wins":
    case "tournaments_won":
      return stats.tournament_wins || 0;
    case "degistir_joker_used":
      return stats.degistir_joker_used || 0;
    case "fisilida_joker_used":
      return stats.fisilida_joker_used || 0;
    case "senyaz_joker_used":
      return stats.senyaz_joker_used || 0;
    case "vs_bot_games":
      return stats.vs_bot_games || 0;
    case "private_room_games":
      return stats.private_room_games || 0;
    case "random_match_games":
      return stats.random_match_games || 0;
    case "wins":
      return stats.wins || 0;
    case "fast_typing":
      return stats.fastest_word_time || 0;
    default:
      return 0;
  }
};

const formatProgress = (current: number, target: number): string => {
  if (current >= target) return "Tamamlandı!";
  return `${current.toLocaleString("tr-TR")} / ${target.toLocaleString("tr-TR")}`;
};

export const BadgesDialog = ({ open, onOpenChange, badges, userStats }: BadgesDialogProps) => {
  const earnedBadges = badges.filter((b) => b.earned);
  const lockedBadges = badges.filter((b) => !b.earned);
  const { playSound } = useSounds();

  const handleOpenChange = (next: boolean) => {
    if (!next && open) {
      playSound("buttonClick");
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="profile-theme profile-dialog max-w-2xl max-h-[85vh] w-[calc(100%-1.5rem)]">
        <DialogHeader>
          <DialogTitle className="profile-dialog-title">
            <Award className="w-6 h-6" />
            Rozetler
          </DialogTitle>
          <DialogDescription className="profile-muted text-xs">
            Kazanılan ve kilitli rozetlerin
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="h-[62vh] pr-3">
          <div className="space-y-5 pb-2">
            {earnedBadges.length > 0 && (
              <div>
                <h3 className="profile-dialog-heading">Kazanılan Rozetler ({earnedBadges.length})</h3>
                <div className="grid grid-cols-1 gap-2.5">
                  {earnedBadges.map((badge) => (
                    <div key={badge.id} className="profile-badge-card profile-badge-card-earned">
                      <div className="profile-badge-icon">{badge.icon}</div>
                      <div className="flex-1 min-w-0">
                        <h4 className="profile-badge-name">{badge.name}</h4>
                        <p className="profile-badge-text">{badge.description}</p>
                        {badge.earned_at && (
                          <span className="profile-pill profile-pill-gold mt-1.5">
                            {new Date(badge.earned_at).toLocaleDateString("tr-TR")}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {lockedBadges.length > 0 && (
              <div>
                <h3 className="profile-dialog-heading">Kilitli Rozetler ({lockedBadges.length})</h3>
                <div className="grid grid-cols-1 gap-2.5">
                  {lockedBadges.map((badge) => {
                    const currentValue =
                      userStats && badge.condition_type
                        ? getCurrentValue(badge.condition_type, userStats)
                        : 0;
                    const targetValue = badge.condition_value || 1;
                    const progressPercent = Math.min((currentValue / targetValue) * 100, 100);
                    const hasProgress = userStats && badge.condition_type && badge.condition_value;

                    return (
                      <div key={badge.id} className="profile-badge-card profile-badge-card-locked">
                        <div className="relative shrink-0">
                          <div className="profile-badge-icon grayscale opacity-50">{badge.icon}</div>
                          <Lock className="w-4 h-4 absolute -top-1 -right-1 profile-muted" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="profile-badge-name">{badge.name}</h4>
                          <p className="profile-badge-text">{badge.description}</p>

                          {hasProgress && (
                            <div className="mt-2 space-y-1">
                              <div className="profile-bar-label">
                                <span>İlerleme</span>
                                <span>{formatProgress(currentValue, targetValue)}</span>
                              </div>
                              <div className="profile-bar profile-bar-thin">
                                <div className="profile-bar-fill" style={{ width: `${progressPercent}%` }} />
                              </div>
                              <div className="profile-badge-text text-right">%{Math.round(progressPercent)}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
