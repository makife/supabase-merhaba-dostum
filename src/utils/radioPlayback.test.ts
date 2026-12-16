import { test } from "node:test";
import assert from "node:assert/strict";
import { keepRadioOnMusicResume, needsHlsPlayback } from "./radioPlayback";

test("Slow Türk yeni HLS yayını Android için HLS oynatıcı kullanır", () => {
  assert.equal(needsHlsPlayback("https://stream.radyotvonline.net/hls/play/slowturk.m3u8", false), true);
});

test("iPhone yerel HLS ve diğer radyo MP3 yayınları mevcut oynatıcıda kalır", () => {
  assert.equal(needsHlsPlayback("https://stream.radyotvonline.net/hls/play/slowturk.m3u8", true), false);
  assert.equal(needsHlsPlayback("https://listen.powerapp.com.tr/powerfmadver/mpeg/icecast.audio", false), false);
});

test("Maç bitişi ve çıkışı açık radyoyu yeniden başlatmaz veya müzikle değiştirmez", () => {
  assert.equal(keepRadioOnMusicResume(true), true);
});

test("Radyo kapalıysa mevcut müzik dönüşü engellenmez", () => {
  assert.equal(keepRadioOnMusicResume(false), false);
});

test("Oyuncu açıkça müziği seçerse radyo yerine müzik açılabilir", () => {
  assert.equal(keepRadioOnMusicResume(true, true), false);
});