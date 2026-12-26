import { memo, useEffect, useRef, useState } from "react";

interface NiceCatchTextProps {
  eventId: number;
  wordLength: number;
  hintEventId: number;
  hintText: string;
}

const POOL_5 = ["İyiydi!", "Güzel!", "Fena değil!", "Bravo!"];
const POOL_6 = ["İyi yakaladın!", "Harika!", "Çok iyi!", "Süper"];
const POOL_7 = ["Muhteşem..!", "Fevkalade..!", "Mükemmel..!", "Şahane..!"];

function getTextForLength(length: number): string {
  if (length >= 8) return "EFSANEVİ!";
  const pool = length === 7 ? POOL_7 : length === 6 ? POOL_6 : length === 5 ? POOL_5 : [];
  return pool[Math.floor(Math.random() * pool.length)] ?? "";
}

// A single slot lets the latest hint or word praise replace the previous message.
const NiceCatchText = memo(({ eventId, wordLength, hintEventId, hintText }: NiceCatchTextProps) => {
  const previousEvents = useRef({ word: eventId, hint: hintEventId });
  const [message, setMessage] = useState<{ id: number; text: string; intro?: boolean } | null>({
    id: -1, text: "En uzun kelime ipucu = yanan harfler", intro: true,
  });

  useEffect(() => {
    const wordChanged = eventId > previousEvents.current.word;
    const hintChanged = hintEventId > previousEvents.current.hint;
    previousEvents.current = { word: eventId, hint: hintEventId };
    if (!wordChanged && !hintChanged) return;
    const text = hintChanged ? hintText : getTextForLength(wordLength);
    if (!text) return;
    setMessage({ id: eventId + hintEventId, text });
  }, [eventId, wordLength, hintEventId, hintText]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.intro ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="match-joker-comment-slot" role="status" aria-live="polite">
      {message && <p key={message.id} className={message.intro ? "match-joker-comment match-joker-intro" : "match-joker-comment"}>{message.text}</p>}
    </div>
  );
});

NiceCatchText.displayName = "NiceCatchText";
export default NiceCatchText;
