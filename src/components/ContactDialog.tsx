// ContactDialog.tsx
// Bunu components/ klasörüne ekleyin

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Mail, Send, CheckCircle, XCircle, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface ContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SendStatus = "idle" | "loading" | "success" | "error";

export const ContactDialog = ({ open, onOpenChange }: ContactDialogProps) => {
  const { user } = useAuth();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<SendStatus>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) return;

    setStatus("loading");
    setErrorMsg("");

    try {
      const { data, error } = await supabase.functions.invoke("send-contact-email", {
        body: {
          subject: subject.trim(),
          message: message.trim(),
          senderEmail: user?.email ?? "Anonim",
        },
      });

      if (error || data?.error) {
        throw new Error(error?.message || data?.error || "Bilinmeyen hata");
      }

      setStatus("success");
      setSubject("");
      setMessage("");
    } catch (err: any) {
      console.error("Mail gönderilemedi:", err);
      setStatus("error");
      setErrorMsg(err.message ?? "Mail gönderilemedi. Lütfen tekrar deneyin.");
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    // Kısa delay sonra state'i sıfırla (kapanış animasyonu için)
    setTimeout(() => {
      setStatus("idle");
      setSubject("");
      setMessage("");
      setErrorMsg("");
    }, 300);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="settings-theme settings-dialog settings-contact max-w-md w-[calc(100%-1.5rem)] max-h-[calc(100dvh-32px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="settings-dialog-title flex items-center gap-2">
            <span className="settings-row-icon">
              <Mail className="w-5 h-5" />
            </span>
            İletişim
          </DialogTitle>
          <DialogDescription className="settings-dialog-text text-sm text-left">
            Mesajınız doğrudan <span className="settings-contact-mail">team@kelimele.site</span> adresine iletilecektir.
          </DialogDescription>
        </DialogHeader>

        {/* SUCCESS STATE */}
        {status === "success" && (
          <div className="settings-contact-success">
            <div className="settings-contact-success-icon">
              <CheckCircle className="w-9 h-9" />
            </div>
            <h3 className="settings-dialog-title">Mesajınız İletildi!</h3>
            <p className="settings-dialog-text text-sm">En kısa sürede size geri dönüş yapacağız. Teşekkürler 🙏</p>
            <Button onClick={handleClose} className="settings-action mt-2 px-8">
              Kapat
            </Button>
          </div>
        )}

        {/* FORM STATE */}
        {status !== "success" && (
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label htmlFor="contact-subject" className="settings-contact-label">Konu</label>
              <Input
                id="contact-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Örn: Hata bildirimi, öneri, soru..."
                maxLength={100}
                disabled={status === "loading"}
                className="settings-contact-field"
              />
              <p className="settings-contact-count">{subject.length}/100</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-message" className="settings-contact-label">Mesaj</label>
              <Textarea
                id="contact-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Mesajınızı buraya yazın..."
                maxLength={1000}
                rows={5}
                disabled={status === "loading"}
                className="settings-contact-field resize-none"
              />
              <p className="settings-contact-count">{message.length}/1000</p>
            </div>

            {status === "error" && (
              <div className="settings-contact-error" role="alert">
                <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>{errorMsg}</p>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <Button onClick={handleClose} disabled={status === "loading"} className="settings-action-quiet flex-1">
                İptal
              </Button>
              <Button
                onClick={handleSend}
                disabled={!subject.trim() || !message.trim() || status === "loading"}
                className="settings-action flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {status === "loading" ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Gönderiliyor...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Gönder
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
