export const NATIVE_AUTH_REDIRECT = "kelimele://auth/callback";

type OAuthCallback =
  | { kind: "code"; code: string }
  | { kind: "tokens"; accessToken: string; refreshToken: string }
  | { kind: "error"; message: string };

// Keep credentials local to the callback handler; never log the source URL.
export function parseNativeOAuthCallback(rawUrl: string): OAuthCallback | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol.toLowerCase() !== "kelimele:" || url.hostname !== "auth" || url.pathname !== "/callback") return null;
  const hash = new URLSearchParams(url.hash.slice(1));
  const error = url.searchParams.get("error_description") || hash.get("error_description") || url.searchParams.get("error") || hash.get("error");
  if (error) return { kind: "error", message: error };
  const code = url.searchParams.get("code");
  if (code) return { kind: "code", code };
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (accessToken && refreshToken) return { kind: "tokens", accessToken, refreshToken };
  return { kind: "error", message: "Giriş bağlantısı eksik veya süresi dolmuş. Lütfen yeniden giriş yapın." };
}