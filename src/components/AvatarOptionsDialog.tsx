import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera as CameraIcon, Image, Gamepad2, Trash2 } from "lucide-react";
import { useState } from "react";
import { GameAvatarsDialog } from "./GameAvatarsDialog";

interface AvatarOptionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCameraSelect: () => void;
  onGallerySelect: () => void;
  onGameAvatarsSelect: (avatarPath: string) => void;
  onDelete: () => void;
}

export const AvatarOptionsDialog = ({
  open,
  onOpenChange,
  onCameraSelect,
  onGallerySelect,
  onGameAvatarsSelect,
  onDelete,
}: AvatarOptionsDialogProps) => {
  const [showGameAvatars, setShowGameAvatars] = useState(false);

  const handleGameAvatarsClick = () => {
    onOpenChange(false);
    setShowGameAvatars(true);
  };

  const handleGameAvatarSelect = (avatarPath: string) => {
    onGameAvatarsSelect(avatarPath);
  };

  const options = [
    {
      icon: CameraIcon,
      label: "Kamerayı Kullan",
      sub: "Fotoğraf çek",
      tone: "profile-avatar-option-camera",
      onClick: onCameraSelect,
      danger: false,
    },
    {
      icon: Image,
      label: "Galeriden Seç",
      sub: "Cihazdan resim seç",
      tone: "profile-avatar-option-gallery",
      onClick: onGallerySelect,
      danger: false,
    },
    {
      icon: Gamepad2,
      label: "Oyun Avatarları",
      sub: "Hazır avatarlardan seç",
      tone: "profile-avatar-option-game",
      onClick: handleGameAvatarsClick,
      danger: false,
    },
    {
      icon: Trash2,
      label: "Avatarı Sil",
      sub: "Varsayılan avatara dön",
      tone: "profile-avatar-option-danger",
      onClick: onDelete,
      danger: true,
    },
  ];

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="profile-theme profile-dialog profile-avatar-dialog w-[calc(100%-2rem)] max-w-sm">
          <DialogHeader className="profile-avatar-header">
            <DialogTitle className="profile-dialog-title">Avatar Değiştir</DialogTitle>
            <DialogDescription className="profile-muted text-xs text-center">Profil resmini seç</DialogDescription>
          </DialogHeader>

          {/* Seçenekler */}
          <div className="flex flex-col gap-3">
            {options.map((opt) => {
              const Icon = opt.icon;
              return (
                <Button
                  key={opt.label}
                  onClick={opt.onClick}
                  variant="ghost"
                  className={`profile-avatar-option ${opt.tone}`}
                >
                  <span className="profile-avatar-option-icon"><Icon className="w-5 h-5" /></span>
                  <span className="flex-1 min-w-0 text-left">
                    <span className="block text-sm font-bold">{opt.label}</span>
                    <span className="profile-muted block text-[11px] font-normal mt-1">{opt.sub}</span>
                  </span>
                </Button>
              );
            })}
          </div>

        </DialogContent>
      </Dialog>

      <GameAvatarsDialog open={showGameAvatars} onOpenChange={setShowGameAvatars} onSelect={handleGameAvatarSelect} />
    </>
  );
};
