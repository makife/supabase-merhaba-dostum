# supabase/functions

- Bot sohbeti: zamanlamayı SQL (`plan_bot_chat`/`dispatch_bot_chat`, oyuncu mesajı tetikleyicisi + 5 dakikalık sessizlik kontrolü) verir, metni `bot-chat-talk` yazar ve `global_chat.bot_id` ile kaydeder; ekran `withChatAuthor` ile tek yazar alanı okur. İşlevdeki `presence.ts`, `botBehavior.ts`'teki `botPresence` ile aynı kalmalı, yoksa yazan oyuncu çevrimdışı görünür.
