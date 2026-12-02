import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

interface AvatarViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  avatarUrl: string;
  username: string;
}

export const AvatarViewDialog = ({
  open,
  onOpenChange,
  avatarUrl,
  username,
}: AvatarViewDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="profile-theme profile-dialog profile-avatar-dialog w-[calc(100%-2rem)] max-w-[400px]">
        <DialogHeader className="profile-avatar-header">
          <DialogTitle className="profile-dialog-title">Avatar</DialogTitle>
          <DialogDescription className="profile-ink text-center font-bold break-words">{username}</DialogDescription>
        </DialogHeader>
        <div className="profile-avatar-preview">
          <img
            src={avatarUrl}
            alt={username}
            className="w-full h-full object-cover"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
