import type { ChatRow } from "./pick.ts";

export type GameAction = { action: "invite" | "join"; code: string | null };

/** Only explicit game requests become actions; model prose never grants consent. */
export const gameAction = (message: string): GameAction | null => {
  const normalized = message.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c");
  if (/\b(gonderme|girme|katilma|acma|istemi?yorum|iptal)\b/.test(normalized)) return null;
  const candidates = message.match(/\b[a-zA-Z0-9]{6}\b/g) ?? [];
  const explicit = message.match(/\b(?:kod|kodu)\s*[:=]?\s*([a-zA-Z0-9]{6})\b/i)?.[1];
  const code = candidates.find((value) => /\d/.test(value) || value === value.toUpperCase()) ?? explicit;
  if (code && !["GONDER", "DAVETI", "ODADAN", "OYUNDA"].includes(code.toUpperCase())) return { action: "join", code: code.toUpperCase() };
  if (/\bdavet\w*\s+(?:bi\s+|bir\s+)?(?:gonder|at|yolla)/.test(normalized) || /\b(?:gonder|at|yolla)\w*\s+(?:bi\s+|bir\s+)?davet/.test(normalized) || /\b(?:oda|odayi|ozel oda)\s+ac\w*/.test(normalized) || /\bac\s+kodu\s+gonder/.test(normalized)) return { action: "invite", code: null };
  return null;
};

export const actionText = (result: string, player: string): string => {
  const texts: Record<string, string> = {
    invited: "davet gönderdim kabul edince maç atalım",
    joined: "odana girdim hazırım sen de hazır ol",
    no_credit: "oyun hakkın bitmiş hak alınca tekrar deneyelim",
    invites_disabled: "oyun davetlerin kapalı ayarlardan açarsan oynayalım",
    recent: "az önceki davetle devam edelim",
    room_not_owned: "kendi açtığın özel odanın kodunu yaz ona geleyim",
    room_closed: "o oda kapanmış yeni özel oda açıp kodunu yaz",
    room_full: "odada başka biri var boş bir oda açalım",
    host_missing: "önce kendi odana gir sonra kodunu yaz",
    invalid_code: "altı karakterli oda kodunu tekrar yazar mısın",
  };
  return `${player} ${texts[result] ?? "şu an katılamadım biraz sonra deneyelim"}`.slice(0, 160);
};

export const latestRequests = (rows: ChatRow[]): ChatRow[] =>
  rows.filter((row, index) => row.user_id && !rows.slice(index + 1).some((later) => later.user_id === row.user_id));