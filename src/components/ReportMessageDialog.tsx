import { isLeaderboardBotId } from '@/utils/botBehavior';
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Flag, ShieldAlert, MessageSquareWarning, Skull, Flame, Megaphone, HelpCircle, Send, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ReportMessageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  messageId: string;
  messageType: 'global' | 'private';
  reportedUserId: string;
  reportedUsername: string;
}

type ReportReason = 'spam' | 'harassment' | 'inappropriate_content' | 'hate_speech' | 'violence' | 'other';

const REPORT_REASONS: { value: ReportReason; label: string; icon: React.ReactNode }[] = [
  { value: 'spam', label: 'Spam', icon: <Megaphone className="w-4 h-4" /> },
  { value: 'harassment', label: 'Taciz', icon: <ShieldAlert className="w-4 h-4" /> },
  { value: 'inappropriate_content', label: 'Uygunsuz İçerik', icon: <MessageSquareWarning className="w-4 h-4" /> },
  { value: 'hate_speech', label: 'Nefret Söylemi', icon: <Flame className="w-4 h-4" /> },
  { value: 'violence', label: 'Şiddet', icon: <Skull className="w-4 h-4" /> },
  { value: 'other', label: 'Diğer', icon: <HelpCircle className="w-4 h-4" /> },
];

export function ReportMessageDialog({
  isOpen,
  onClose,
  messageId,
  messageType,
  reportedUserId,
  reportedUsername,
}: ReportMessageDialogProps) {
  const { user } = useAuth();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user) {
      toast.error('Rapor göndermek için giriş yapmalısınız');
      return;
    }

    try {
      const { data: canReport } = await supabase
        .rpc('check_report_rate_limit', { p_user_id: user.id });

      if (!canReport) {
        toast.error('Çok fazla rapor gönderdiniz. Lütfen daha sonra tekrar deneyin.');
        return;
      }
    } catch (error) {
      console.error('Rate limit check error:', error);
    }

    setIsSubmitting(true);

    try {
      // Hazır oyuncuların hesabı olmadığı için kayıt açılamaz; akış aynı kalır.
      const { error } = isLeaderboardBotId(reportedUserId) ? { error: null } : await supabase
        .from('message_reports')
        .insert({
          message_id: messageId,
          message_type: messageType,
          reporter_id: user.id,
          reported_user_id: reportedUserId,
          reason: reason,
          description: description.trim() || null,
        });

      if (error) {
        if (error.code === '23505') {
          toast.info('Bu mesajı zaten raporladınız');
        } else {
          throw error;
        }
        return;
      }

      toast.success(`${reportedUsername} kullanıcısının mesajı bildirildi`, {
        description: 'Raporunuz incelemeye alındı. Teşekkür ederiz.',
        icon: '✅',
      });

      onClose();
      setReason('spam');
      setDescription('');
    } catch (error) {
      console.error('Error reporting message:', error);
      toast.error('Rapor gönderilirken hata oluştu');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="chat-theme chat-report-dialog p-0 gap-0">
        {/* Header */}
        <DialogHeader className="chat-report-header">
          <div className="flex items-center gap-3">
            <div className="chat-report-emblem">
              <Flag className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="chat-report-title">Mesajı Bildir</DialogTitle>
              <DialogDescription className="chat-report-user">
                <span className="font-semibold">{reportedUsername}</span> adlı kullanıcı
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="chat-report-body space-y-4">
          {/* Reason chips */}
          <div>
            <p className="chat-report-label mb-2">Bildirme Nedeni</p>
            <div className="grid grid-cols-2 gap-1.5">
              {REPORT_REASONS.map((item) => (
                <Button
                  key={item.value}
                  variant="ghost"
                  aria-pressed={reason === item.value}
                  onClick={() => setReason(item.value)}
                  className={cn(
                    "chat-report-reason",
                    reason === item.value && "is-selected"
                  )}
                >
                  {item.icon}
                  {item.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="chat-report-description" className="chat-report-label block mb-1.5">Açıklama (Opsiyonel)</label>
            <Textarea
              id="chat-report-description"
              placeholder="Ek bilgi ekleyebilirsiniz..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={2}
              className="chat-report-field"
            />
            <p className="chat-report-count">{description.length}/500</p>
          </div>

          {/* Warning */}
          <p className="chat-report-warning">
            ⚠️ Yanlış veya kötü niyetli raporlar hesabınıza yaptırım uygulanmasına sebep olabilir.
          </p>

          {/* Buttons */}
          <div className="flex gap-2 pt-1">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="chat-report-cancel flex-1"
            >
              <X className="w-4 h-4 mr-1" />
              Vazgeç
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="chat-report-submit flex-1"
            >
              <Send className="w-4 h-4 mr-1" />
              {isSubmitting ? 'Gönderiliyor...' : 'Bildir'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
