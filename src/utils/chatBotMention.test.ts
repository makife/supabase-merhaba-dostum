import { test } from "node:test";
import assert from "node:assert/strict";
import { mentionsBotName } from "./chatBotMention";

const mentions = (message: string) => mentionsBotName(message, "kelimele");

test("bot @ olmadan sadece adı yazılınca cevap verir", () => {
  assert.equal(mentions("kelimele bugün hava nasıl"), true);
  assert.equal(mentions("Selam KELİMELE, nasılsın?"), true);
  assert.equal(mentions("KELIMELE'ye sorayım"), true);
});

test("@kelimele yazınca da cevap verir", () => {
  assert.equal(mentions("@kelimele merhaba"), true);
});

test("ad başka bir kelimenin parçasıysa ya da yoksa bot susar", () => {
  assert.equal(mentions("kelimelerle oynuyorum"), false);
  assert.equal(mentions("merhaba millet"), false);
});
