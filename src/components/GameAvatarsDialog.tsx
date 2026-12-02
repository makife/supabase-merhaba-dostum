import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface GameAvatarsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (avatarPath: string) => void;
}

export const GameAvatarsDialog = ({ open, onOpenChange, onSelect }: GameAvatarsDialogProps) => {
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);

  const allAvatars = Array.from({ length: 90 }, (_, i) => `/avatarlar/${i + 1}.svg`);

  const handleAvatarSelect = (avatarPath: string) => {
    setSelectedAvatar(avatarPath);
    onSelect(avatarPath);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="profile-theme profile-dialog profile-avatar-dialog w-[calc(100%-2rem)] sm:max-w-2xl max-h-[80dvh]">
        <DialogHeader className="profile-avatar-header">
          <DialogTitle className="profile-dialog-title">Oyun Avatarları</DialogTitle>
          <DialogDescription className="profile-muted text-center text-xs">Bir avatar seç</DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[min(60dvh,480px)] pr-3">
          <div className="grid grid-cols-4 gap-3">
            {allAvatars.map((avatarPath, index) => (
              <Button
                key={index}
                variant="ghost"
                aria-label={`Avatar ${index + 1}`}
                aria-pressed={selectedAvatar === avatarPath}
                onClick={() => handleAvatarSelect(avatarPath)}
                className={cn(
                  "profile-avatar-tile",
                  selectedAvatar === avatarPath && "profile-avatar-tile-selected",
                )}
              >
                <img
                  src={avatarPath}
                  alt={`Avatar ${index + 1}`}
                  className="h-full w-full object-contain"
                />
              </Button>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
