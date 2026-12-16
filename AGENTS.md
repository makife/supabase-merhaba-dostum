# Architecture rules

<!-- LOVABLE:BEGIN -->
- Network matches display only the target room's persisted grid, including preparation and rematch; tournament seeds and local computer grids retain ownership so countdown cannot replace visible letters.
<!-- LOVABLE:END -->

- AuthPage reuses MatchBackground and the entry logo asset; scoped `auth-*` tokens/classes also theme its password-reset portal, preserving existing sign-in, registration and OAuth handlers.
- LevelUpDialog owns opening/playing/ready/closing phases; its scoped full-screen MatchBackground and content scale together, and dismissal is allowed only through the close button after every animation completes.

- Onboarding dialogs share a locally scoped semantic CSS theme so their surfaces, text and design-system controls remain consistent without changing the global app theme.
- LoadingScreen preserves its intro and completion timing; LoadingLetters prefetches public letter animations during the intro and advances on each asset's natural completion, independent of progress steps. Entry-loading CSS owns the scoped MatchBackground theme and logo/middle-letter/bottom-worm layout.
- Onboarding completion is account-scoped through `onboardingStorage`; `OnboardingWrapper` owns permission/intro sequencing and remounts on account changes. Never inherit legacy device-wide completion flags, because they cannot establish consent or welcome completion for a different account.

- Android home layout uses native window bounds converted from physical to CSS pixels and visibility-independent system-bar/cutout insets; pin them at startup, exclude IME, and inset the whole home layer so transient bars cannot stretch islands or controls. Never derive CSS layout height from screen.height.

- Normalize profile activity timestamps without timezone offsets as UTC and display both membership and activity dates in the same explicit timezone; this prevents device-dependent date shifts. Ignore activity dates earlier than membership and prefer the freshest valid profile/presence timestamp.
- Random-match and private-room bot difficulty scales with the player's rank group (`getRankTier(profile.rank_points)` → per-group min/max word delay + word-length weights in GamePage's `scheduleNextAIWord`); tournament bots keep round-based difficulty. Values live only in that table so they can be tuned in one place.
- Rematch: the sender joins the new room already ready, the accepter joins the room before marking the request accepted, and the sender tracks sent request ids in a ref that page-level resets never clear (polled until answered); this keeps both players entering the match even when realtime events or page resets are missed.

- `lottie-react` is aliased in vite.config.ts to its ES build (`build/index.es.js`); the package's browser/UMD entry makes the default import an object in dev and crashes every Lottie screen.

- Match screen visuals live in the `match-*` classes at the end of src/index.css (with a `max-height: 700px` compact block); GamePage uses its per-match background selection to choose a blue gradient variant and memoizes decorative letter positions, so styling stays centralized and rerenders never shuffle the pattern.

- Match grid and word-entry letters share a locally bundled font with complete Turkish glyph coverage; this prevents per-character fallback and network-dependent typography.

- MatchWordFeedback renders submitted words and joker-use messages as animated letter tiles; joker tones share the card color tokens. NiceCatchText merges hints and word praise into one bounded joker-header slot, while unrelated notices stay outside word entry.

- The match backdrop (blue gradient + faint letters) is the shared `MatchBackground` component; screens that want the match look reuse it (`animated` for the diagonal letter flow) so the backdrop stays identical everywhere.

- Match reactions use `AnimatedReactionEmoji` with cached, allowlisted animation loads from `public/ifadeEmojiler`; picker, local, remote and bot overlays share the renderer and reuse loaded data without importing public JSON as JavaScript modules.

- Reaction emoji SVG viewboxes use a stable square visible-body crop per asset in `reactionEmojiViewBoxes`; sharing the crop between previews and overlays removes inconsistent source-canvas margins and prevents loose effects from shrinking faces without rescaling each frame.

- Lucky wheel: the gold frame image (`public/sansCarkiSeffaf.png`, background removed, centred on the inner disc) stays static while an SVG disc of equal wedges generated from the reward list rotates inside it; the source artwork's wedge count and widths differ from the reward list, so prizes and odds never depend on the image. Styles live in the `wheel-*` classes in src/index.css.

- Tournament list styling uses page-scoped semantic `tournament-*` tokens, top-aligned timing and a compact action footer; this keeps the shared card readable without changing tournament behavior or other pages.

- Tournament creation portals reuse the locally scoped tournament theme; waiting-page toast styling is gated by the mounted page marker so both toast renderers match without changing global notifications.

- Tournament waiting and bracket screens (loading, champion and eliminated states included) mount under `.tournament-page` with `MatchBackground` and take their look from the shared `tournament-surface-*`, `tournament-row*`, `tournament-banner*` classes in src/index.css; this keeps every tournament screen in one theme without per-page colour utilities.

- Chat screens (global, private list, private chat, blocked) mount under `.chat-page` with `MatchBackground` and take their look from the `chat-*` classes in src/index.css; this keeps every chat view in one green theme without per-component colour utilities.

- The Android activity declares `android:windowSoftInputMode="adjustResize"` in AndroidManifest.xml (the `android.windowSoftInputMode` key in capacitor.config.ts is not read by Capacitor); Capacitor already shrinks the WebView for the keyboard, so the window must not also pan.

- Home reuses `MatchBackground` with page-scoped day/night tokens and a crossfading night layer; keep backdrop changes independent of carousel state and geometry so switching themes never resets the selected island.
- Home radio access uses `HomeRadioButton` below the day/night control and opens the existing `RadioPicker`; keep it out of the shared island list so both island renderers and preloading agree.

- Leaderboard visuals use page-scoped `leaderboard-*` tokens and `MatchBackground`; fetch lifetime `profiles.total_score` alongside presence to calculate profile-consistent levels without changing period ranking sources.

- Profile page, badges and avatar dialogs (options, game-avatar selection and preview) use page-scoped `--pf-*` tokens and `profile-*` classes in src/index.css with `MatchBackground`; portaled dialogs opt in through `.profile-theme` so the red theme never leaks into other screens. Avatar presentation changes must preserve native camera/gallery callbacks and upload recovery.

- Settings page uses page-scoped `--st-*` tokens and `settings-*` classes in src/index.css with `MatchBackground`; its info modals stay dark (`.settings-theme settings-dialog`) because their HTML content is authored for a dark surface.

- Kelime Puzzle and Harf Koşusu (DinoRunner mounts under `.kpuzzle-page` and reads the same tokens from its inline stylesheet) use page-scoped `--pz-*` tokens and `kpuzzle-*` classes in src/index.css with `MatchBackground`; the shared ChallengeLeaderboard keeps its dark look, so the page mounts it inside the dark `kpuzzle-rank-panel` (the older unprefixed `puzzle-*` classes are legacy and must not be reused).

- Harf Koşusu obstacles keep their original hitboxes and only draw a rock image (`public/DinoRunners/rocks`, ceiling ones flipped) centred on them; the pink-diamond bonus and spawn window live in `src/utils/runnerDiamond.ts` so they can be tuned without touching the game loop.

- Refleks (NeonBlitz) uses `MatchBackground` and page-scoped `--rf-*` tokens/`reflex-*` classes for menu, gameplay, results and ranking; random round accents select token classes, keeping presentation separate from game rules and shared leaderboard styling.

- Kelime Hafıza mounts under `.kpuzzle-page.memory-page`, which only overrides the `--pz-*` tokens to violet, and adds `memory-*` card classes (flip, tones, match/shake) in src/index.css; this reuses the puzzle surfaces instead of duplicating them. Play grid is 3 columns of wide cards and each word is sized from its measured width, so long words stay large on one line; the win puzzle regroups into 4×6.

- A `match-chip` variant must restyle `:hover` and `:focus` too (`button.match-chip:focus` outranks a plain class), otherwise the button changes look after a tap.

- Karma (HadiGamePage) mounts under `.kpuzzle-page.karma-page`, which only overrides the `--pz-*` tokens to pink, and takes tile colours from `karma-tone-*` classes in src/index.css; tile positions stay inline because the slide geometry depends on the 8px board padding and gap.

- Route/page loading states render `PageTransitionLoader` (a marker); the single `PageTransitionHost` in App draws the green lettered screen and keeps it mounted after the marker unmounts so it can slide out left. Never draw a per-page full-screen loader, or the exit animation and shared look are lost.
- ContactDialog uses the settings dialog shell (`settings-theme settings-dialog`) with `settings-contact-*` classes, so it matches the other settings windows.
- Text fields using the match font take `"Match Letters Field"` (same file with a raised ascent); browsers clip field text above the font ascent, which removes the marks on Ö, Ü, Ğ and İ.
- Friends page mounts under `.friends-page` with `MatchBackground` and takes its look from page-scoped `--fr-*` tokens and `friends-*` classes in src/index.css; the touch-overscroll guard stays on the inner scroll container.

- App images are bundled from `src/assets` or `public`, never hosted `/__l5e/` pointers; the Capacitor build serves local files only.
- Entry loading grid uses a `minmax(0, 1fr)` column and a width-sized letter animation; a height-driven square overflows right on tall phones.
- Text fields show focus by border colour only (global rule removes outer rings); an outer ring overlaps the themed surface around the field.
