This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npm run typecheck           # tsc --noEmit
npm run selftest            # 71 assertions on the scheduling engine
npm run design-guard        # design-consistency guard (see docs/DESIGN-SOWII.md)
npm run check               # all three of the above
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

There is no eslint config yet (deliberate — see README "已知取舍").
The gates are **typecheck + selftest + design-guard**. `design-guard` enforces the
sowii-aligned design rules (no raw hex in the content layer, no emoji/icon-fonts, no
imperative StatusBar, no legacy Card/Stat/Meter/ListRow) — see `docs/DESIGN-SOWII.md`.

## Navigation & Routing

- This project does **not** use Expo Router. It uses a hand-rolled stack navigator in `src/nav.tsx`
  (screen ids are the `"00"`–`"22"` keys in `App.tsx`, plus the `S` map in `src/config.ts`).
  Reason: the dev machine is Windows and needs zero native dependencies to boot; only 23 fixed
  screens are needed. Cost: no native iOS swipe-back gesture.
- Do not introduce `expo-router` without an explicit decision. If it is ever introduced,
  migrating means replacing the `stack` state in `App.tsx` and the `useNav()` calls in the screens.
- Any new screen must be registered in the `SCREENS` map in `App.tsx` and given a key in `src/config.ts`.

## Project-specific rules (non-negotiable)

- **Dependency direction is one-way**: `model ← library ← schedule ← data ← UI`.
  Never import upward. `model.ts` and `library.ts` must stay free of React Native imports.
- **All writes go through `commit()`** in `src/data.ts`. Never mutate `DB` and then hand-roll a
  re-render with `force` / `setState`. Subscription is broadcast via `src/store.ts`.
  v4 起 `commit()` 同时标记 `dirty`，真正上云由 `syncNow()` 在启动握手 / 切后台 /
  认领完成等关键点节流触发（`src/api.ts`，与 `timo-mp/utils/api.js` 同构）——
  网络调用永远不是本地写操作的前置条件。
- **No unshipped capability may appear in the UI.** Gate it behind `FEATURES` in `src/config.ts`
  and hide the entry point entirely when it is false. Apple rejects for buttons that do nothing.
- **Run `npm run typecheck` and `npm run selftest` before declaring any task done.**
  `npm run check` does both. The selftest pins the scheduling engine contract — if you change
  `schedule.ts` / `library.ts` / `model.ts`, the selftest must still pass or be intentionally updated.
- Icons are SVG vector nodes only. No icon fonts, no emoji.
- **Design language = 台账 (ledger), two palettes with strict territories:**
  - `C` (dark) — ONLY for full-bleed video screens: `00` / `01` / `02`. White text on dark moss.
  - `PAPER` (cream ledger) — every content screen (`03`–`21`). Dark ink on cream paper.
  - Never mix them in one screen. Dark background + dark ink is unreadable.
  - New content screens use `src/ledger.tsx` components (`PaperScreen`, `PaperTopBar`, `PaperRow`,
    `PaperButton`, `Polaroid`, `PhotoTile`, `NoteCard`, `DayDivider`, `ReplyRow`/`MineRow`, `Stamp`).
    The old `src/ui.tsx` pieces (`Card`/`Stat`/`Meter`/`ListRow`/`Glass`/`ConverseBar`) are legacy —
    `Glass`-family is only for the dark video layer.
  - `FloatingDock` takes a `tone` prop; it must match the current screen's palette.
  - Screens in the dark layer must call `StatusBar.setStyle('light')` themselves.
- Large character art on cream paper: always wrap it in a `Polaroid` / `PhotoTile`. The AI portraits
  have dark backgrounds and look like a smudge when placed directly on cream.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
