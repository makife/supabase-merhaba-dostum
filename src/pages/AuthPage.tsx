import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Preferences } from "@capacitor/preferences";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Eye, EyeOff, Mail, Lock, User, CheckCircle2, LogIn, UserPlus, Loader2 } from "lucide-react";
import { useSounds } from "@/hooks/useSounds";
import { checkUsernameAvailable, usernameErrorMessage } from "@/utils/usernameValidation";
import kelimeleImage from "@/assets/girisKelimele.png";
import MatchBackground from "@/components/MatchBackground";
import { Browser } from "@capacitor/browser";
import { NATIVE_AUTH_REDIRECT } from "@/utils/nativeOAuth";

const AuthPage = () => {
  const navigate = useNavigate();
  const { signIn, signUp, resetPassword, user } = useAuth();
  const { toast } = useToast();
  const { playSound } = useSounds();

  const [activeTab, setActiveTab] = useState<"signin" | "signup">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [showEmailConfirmation, setShowEmailConfirmation] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [signUpCooldown, setSignUpCooldown] = useState(0);

  const [signInData, setSignInData] = useState({
    email: "",
    password: "",
  });

  const [signUpData, setSignUpData] = useState({
    email: "",
    password: "",
    username: "",
  });

  // User varsa ana sayfaya yönlendir
  useEffect(() => {
    if (user) {
      console.log("[AuthPage] ✅ User detected, navigating to home...");
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  // Kayıtlı bilgileri yükle
  useEffect(() => {
    const loadSavedCredentials = async () => {
      const { value: savedEmail } = await Preferences.get({ key: "kelimele-saved-email" });
      const { value: savedPassword } = await Preferences.get({ key: "kelimele-saved-password" });
      if (savedEmail || savedPassword) {
        setSignInData({
          email: savedEmail || "",
          password: savedPassword || "",
        });
      }
    };
    loadSavedCredentials();
  }, []);

  // Cooldown timer
  useEffect(() => {
    if (signUpCooldown <= 0) return;
    const timer = setInterval(() => {
      setSignUpCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [signUpCooldown]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    await Preferences.set({ key: "kelimele-saved-email", value: signInData.email });
    await Preferences.set({ key: "kelimele-saved-password", value: signInData.password });

    const { error } = await signIn(signInData.email, signInData.password);
    setLoading(false);

    if (!error) {
      console.log("[AuthPage] ✅ SignIn successful, navigating to home...");
      navigate("/", { replace: true });
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signUpCooldown > 0) return;
    setLoading(true);

    // Username (rumuz) doğrulaması: benzersizlik (büyük/küçük harf duyarsız) + banlist
    const usernameCheck = await checkUsernameAvailable(signUpData.username);
    if (usernameCheck !== "ok") {
      setLoading(false);
      toast({
        title: "Geçersiz Rumuz",
        description: usernameErrorMessage(usernameCheck) ?? "Lütfen başka bir rumuz deneyin.",
        variant: "destructive",
      });
      return;
    }


    const { data: existingUser } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", signUpData.email)
      .maybeSingle();

    if (existingUser) {
      setLoading(false);
      toast({
        title: "Bu e-posta zaten kayıtlı",
        description: "Bu e-posta adresiyle zaten bir hesap mevcut. Lütfen giriş yapın.",
        variant: "destructive",
      });
      return;
    }

    const { error } = await signUp(signUpData.email, signUpData.password, signUpData.username);
    setLoading(false);

    if (error) {
      if (error.message?.includes("rate") || error.message?.includes("429") || error.status === 429) {
        toast({
          title: "Çok Hızlı İstek",
          description: "Lütfen 60 saniye bekleyip tekrar deneyin.",
          variant: "destructive",
        });
        setSignUpCooldown(60);
      }
    } else {
      setRegisteredEmail(signUpData.email);
      setShowEmailConfirmation(true);
      setSignUpData({ email: "", password: "", username: "" });
      setSignUpCooldown(60);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      const redirectUrl = isNative ? NATIVE_AUTH_REDIRECT : window.location.origin;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: isNative,
        },
      });
      if (error) {
        toast({ title: "Google Giriş Hatası", description: error.message, variant: "destructive" });
        return;
      }
      if (isNative && data?.url) {
        await Browser.open({ url: data.url });
      }
    } catch (err: any) {
      toast({ title: "Google Giriş Hatası", description: err?.message || "Bir hata oluştu", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    setLoading(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      const redirectUrl = isNative ? NATIVE_AUTH_REDIRECT : window.location.origin;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: isNative,
        },
      });
      if (error) {
        toast({ title: "Apple Giriş Hatası", description: error.message, variant: "destructive" });
        return;
      }
      if (isNative && data?.url) {
        await Browser.open({ url: data.url });
      }
    } catch (err: any) {
      toast({ title: "Apple Giriş Hatası", description: err?.message || "Bir hata oluştu", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetLoading(true);
    const { error } = await resetPassword(resetEmail);
    setResetLoading(false);

    if (!error) {
      setResetDialogOpen(false);
      setResetEmail("");
    }
  };

  const isSignIn = activeTab === "signin";
  const passwordToggle = (
    <Button type="button" variant="ghost" size="icon" className="auth-password-toggle"
      aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
      title={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
      onClick={() => setShowPassword(!showPassword)}>
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </Button>
  );

  return (
    <div className="auth-page auth-theme">
      <MatchBackground seed="auth" />
      <main className="auth-layout">
        <img src={kelimeleImage} alt="Kelimele" className="auth-logo" />
        <section className="auth-card" aria-label="Hesap">
          <div className="auth-tabs" role="tablist" aria-label="Hesap işlemleri">
            <Button variant="ghost" role="tab" id="signin-tab" aria-controls="auth-panel"
              aria-selected={isSignIn} className={`auth-tab ${isSignIn ? "is-active" : ""}`}
              onClick={() => { playSound("buttonClick"); setActiveTab("signin"); }}>
              <LogIn size={18} /> Giriş Yap
            </Button>
            <Button variant="ghost" role="tab" id="signup-tab" aria-controls="auth-panel"
              aria-selected={!isSignIn} className={`auth-tab ${!isSignIn ? "is-active" : ""}`}
              onClick={() => { playSound("buttonClick"); setActiveTab("signup"); }}>
              <UserPlus size={18} /> Kayıt Ol
            </Button>
          </div>
          <div className="auth-panel" role="tabpanel" id="auth-panel" aria-labelledby={isSignIn ? "signin-tab" : "signup-tab"}>
            {!isSignIn && showEmailConfirmation ? (
              <div className="auth-confirmation">
                <CheckCircle2 className="auth-confirmation-icon" size={56} />
                <h1>E-postanı kontrol et</h1>
                <p><strong>{registeredEmail}</strong> adresine doğrulama bağlantısını gönderdik.</p>
                <p>Spam klasörüne de bakabilirsin.</p>
                <Button className="auth-submit" onClick={() => setShowEmailConfirmation(false)}>Yeni Kayıt Yap</Button>
              </div>
            ) : (
              <>
                <h1 className="auth-heading">{isSignIn ? "Hoş geldin" : "Hesap oluştur"}</h1>
                <form onSubmit={isSignIn ? handleSignIn : handleSignUp} className="auth-form">
                  {!isSignIn && (
                    <div className="auth-field">
                      <Label htmlFor="signup-username">Kullanıcı Adı</Label>
                      <div className="auth-input-wrap">
                        <User className="auth-input-icon" size={18} />
                        <Input id="signup-username" autoComplete="username" placeholder="Kullanıcı adın"
                          value={signUpData.username} onChange={(e) => setSignUpData({ ...signUpData, username: e.target.value })}
                          required className="auth-input" />
                      </div>
                    </div>
                  )}
                  <div className="auth-field">
                    <Label htmlFor={isSignIn ? "signin-email" : "signup-email"}>E-posta</Label>
                    <div className="auth-input-wrap">
                      <Mail className="auth-input-icon" size={18} />
                      <Input id={isSignIn ? "signin-email" : "signup-email"} type="email" autoComplete="email"
                        autoCapitalize="none" placeholder="ornek@email.com"
                        value={isSignIn ? signInData.email : signUpData.email}
                        onChange={(e) => isSignIn ? setSignInData({ ...signInData, email: e.target.value }) : setSignUpData({ ...signUpData, email: e.target.value })}
                        required className="auth-input" />
                    </div>
                  </div>
                  <div className="auth-field">
                    <Label htmlFor={isSignIn ? "signin-password" : "signup-password"}>Şifre</Label>
                    <div className="auth-input-wrap">
                      <Lock className="auth-input-icon" size={18} />
                      <Input id={isSignIn ? "signin-password" : "signup-password"} type={showPassword ? "text" : "password"}
                        autoComplete={isSignIn ? "current-password" : "new-password"} placeholder="••••••••"
                        value={isSignIn ? signInData.password : signUpData.password}
                        onChange={(e) => isSignIn ? setSignInData({ ...signInData, password: e.target.value }) : setSignUpData({ ...signUpData, password: e.target.value })}
                        required className="auth-input auth-input-password" />
                      {passwordToggle}
                    </div>
                  </div>
                  {isSignIn && (
                    <Button type="button" variant="link" className="auth-forgot" onClick={() => setResetDialogOpen(true)}>
                      Şifremi unuttum
                    </Button>
                  )}
                  <Button type="submit" className="auth-submit" disabled={loading || (!isSignIn && signUpCooldown > 0)}>
                    {loading ? <Loader2 className="animate-spin" size={18} /> : isSignIn ? <LogIn size={18} /> : <UserPlus size={18} />}
                    {loading ? (isSignIn ? "Giriş yapılıyor..." : "Kayıt olunuyor...") : !isSignIn && signUpCooldown > 0 ? `Bekleyin (${signUpCooldown}s)` : isSignIn ? "Giriş Yap" : "Kayıt Ol"}
                  </Button>
                </form>
                <div className="auth-divider"><span>veya</span></div>
                <div className="auth-socials">
                  <Button type="button" variant="outline" className="auth-social" onClick={handleGoogleSignIn} disabled={loading}>
                    <img src="/auth-google.svg" alt="" width="20" height="20" />
                    Google ile {isSignIn ? "Giriş Yap" : "Kayıt Ol"}
                  </Button>
                  {Capacitor.getPlatform() !== "android" && (
                    <Button type="button" variant="outline" className="auth-social" onClick={handleAppleSignIn} disabled={loading}>
                      <img src="/auth-apple.svg" alt="" width="20" height="20" />
                      Apple ile {isSignIn ? "Giriş Yap" : "Kayıt Ol"}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </main>
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="auth-theme auth-dialog">
          <DialogHeader>
            <DialogTitle>Şifre sıfırlama</DialogTitle>
            <DialogDescription>E-postana şifre sıfırlama bağlantısı göndereceğiz.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="auth-form">
            <div className="auth-field">
              <Label htmlFor="reset-email">E-posta</Label>
              <div className="auth-input-wrap">
                <Mail className="auth-input-icon" size={18} />
                <Input id="reset-email" type="email" autoComplete="email" placeholder="ornek@email.com"
                  value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} required className="auth-input" />
              </div>
            </div>
            <Button type="submit" disabled={resetLoading} className="auth-submit">
              {resetLoading ? <Loader2 className="animate-spin" size={18} /> : <Mail size={18} />}
              {resetLoading ? "Gönderiliyor..." : "Sıfırlama Linki Gönder"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AuthPage;
