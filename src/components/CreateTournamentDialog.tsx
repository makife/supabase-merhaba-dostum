import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trophy, Globe, Lock, Check, ArrowLeft, Images } from "lucide-react";
import { useSounds } from "@/hooks/useSounds";

interface CreateTournamentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onCreate: (opts: { name: string; avatarUrl: string | null; isPrivate: boolean }) => void;
}

const AVATAR_OPTIONS: string[] = Array.from({ length: 42 }, (_, i) => `/turnuvaGorsel/tur${i + 1}.svg`);

const CreateTournamentDialog = ({ open, onOpenChange, loading, onCreate }: CreateTournamentDialogProps) => {
  const { playSound } = useSounds();
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATAR_OPTIONS[0]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  const handleSubmit = () => {
    if (loading) return;
    playSound("buttonClick");
    onCreate({ name: name.trim(), avatarUrl: avatar, isPrivate });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="tournament-theme tournament-dialog w-[calc(100%-2rem)] max-w-sm rounded-lg p-0 gap-0 overflow-hidden">
        <div className="tournament-dialog-header px-5 pt-6 pb-4">
          <DialogTitle className="tournament-title tournament-dialog-title pr-5">Yeni Turnuva</DialogTitle>
          <DialogDescription className="tournament-dialog-muted text-xs mt-2">{avatarPickerOpen ? "Kupanın simgesini seç." : "Kupanı hazırla, rekabet başlasın."}</DialogDescription>
        </div>
        {avatarPickerOpen ? (
          <div className="flex flex-col min-h-0">
            <div className="px-4 pt-3">
              <Button variant="ghost" className="match-chip" onClick={() => { playSound("buttonClick"); setAvatarPickerOpen(false); }}>
                <ArrowLeft className="w-4 h-4" /> Geri
              </Button>
            </div>
            <div className="tournament-avatar-grid grid grid-cols-4 gap-2 p-4 overflow-y-auto">
              {AVATAR_OPTIONS.map((src, i) => (
                <Button key={src} variant="ghost" aria-label={`Turnuva avatarı ${i + 1}`} aria-pressed={avatar === src}
                  className="tournament-avatar-choice relative aspect-square h-auto p-2"
                  onClick={() => { playSound("buttonClick"); setAvatar(src); setAvatarPickerOpen(false); }}>
                  <img src={src} alt="" className="w-full h-full object-contain" />
                  {avatar === src && <Check className="tournament-avatar-check absolute right-1 top-1 w-4 h-4" />}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="tournament-dialog-form px-5 py-5 space-y-5 overflow-y-auto">
            <div className="flex items-center gap-3">
              <div className="tournament-dialog-avatar w-16 h-16 shrink-0 flex items-center justify-center">
                {avatar ? <img src={avatar} alt="Seçili turnuva avatarı" className="w-12 h-12 object-contain" /> : <Trophy className="w-7 h-7" />}
              </div>
              <Button type="button" variant="ghost" className="tournament-dialog-secondary flex-1 gap-2 h-11" onClick={() => { playSound("buttonClick"); setAvatarPickerOpen(true); }}>
                <Images className="w-4 h-4" /> Avatar Seç
              </Button>
            </div>
            <div>
              <label htmlFor="tournament-name" className="tournament-dialog-label block text-xs mb-2">Turnuva İsmi</label>
              <Input id="tournament-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 32))} placeholder="Örn: Hafta Sonu Kupası" className="tournament-dialog-input h-11 rounded-lg" />
            </div>
            <fieldset>
              <legend className="tournament-dialog-label text-xs mb-2">Turnuva Modu</legend>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="ghost" aria-pressed={!isPrivate} onClick={() => { playSound("buttonClick"); setIsPrivate(false); }} className="tournament-mode flex-col gap-1.5 h-auto py-3">
                  <Globe className="w-5 h-5" /><span className="text-xs font-bold">Genel</span><span className="text-[10px]">Herkese açık</span>
                </Button>
                <Button type="button" variant="ghost" aria-pressed={isPrivate} onClick={() => { playSound("buttonClick"); setIsPrivate(true); }} className="tournament-mode flex-col gap-1.5 h-auto py-3">
                  <Lock className="w-5 h-5" /><span className="text-xs font-bold">Özel</span><span className="text-[10px]">Davetle</span>
                </Button>
              </div>
            </fieldset>
            <Button type="submit" variant="ghost" disabled={loading} className="tournament-create-action w-full min-h-12 gap-2">
              <Trophy className="w-5 h-5" /><span className="tournament-create-label">{loading ? "Oluşturuluyor..." : "Turnuvayı Oluştur"}</span>
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateTournamentDialog;
