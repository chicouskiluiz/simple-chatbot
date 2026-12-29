# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-page chat UI that talks **directly from the browser** to an Ollama server on the local
network. There is no backend of our own and no API route — `output: "export"` in `next.config.ts`
means `next build` emits static HTML/JS into `out/`. Anything that needs a server is off the table.

## Commands

Next 16 requires Node >= 20.9, and Vite 8 (behind `npm test`) ^20.19 or >= 22.12; verified on 22.18.0
and 24.19.0. The machine's nvm `default` is
16.19.1, which is too old, so always switch first:

```bash
nvm use           # reads .nvmrc; or: export PATH="$HOME/.nvm/versions/node/v24.19.0/bin:$PATH"
npm run dev       # dev server on http://localhost:3000
npm run build     # static export into out/
npm run lint      # eslint (flat config, eslint-config-next)
npm test          # vitest, single run
npm run test:watch
npx tsc --noEmit  # type check
```

## Tests

Vitest, config in `vitest.config.mts` (`.mts` so Vite loads it as ESM). Tests live in
`src/__tests__/lib/`, a tree that mirrors the folders of `src/lib/` (`src/lib/ollama/client.ts` is
covered by `src/__tests__/lib/ollama/*.test.ts`), so code and tests are never mixed in one folder.
They import the code under test through the `@/lib/...` alias, not relative paths, and run in the
`node` environment — there is no jsdom and no component test, because the components are markup
plus `t()` and testing them would only mirror the JSX. Paths below are relative to that tree.

What is covered, and why it is worth covering:

- `ollama/stream.test.ts` — `streamChat` against a fabricated `ReadableStream`, no network. Exercises
  both parsing layers at once: NDJSON lines split across network chunks, and `<think>` tags split
  across chunks (down to one character per chunk). Both fail silently in production, which is what
  makes them worth pinning.
- `ollama/context.test.ts` — the `/api/ps` → `/api/show` fallback in `getContextWindow`, including
  the first source *throwing* rather than returning nothing. That case was a real bug once.
- `db/database.test.ts` — `deleteMessagesFrom`, `deleteChat` and `removeImage` over `fake-indexeddb`,
  since they are the code that destroys user data. `vi.useFakeTimers({ toFake: ["Date"] })` keeps `createdAt`
  deterministic; do not fake the timers themselves or Dexie hangs.
- `storage/store.test.ts` — the two invariants that break React rather than show a wrong value:
  `getSnapshot` returning a stable reference, and `getServerSnapshot` staying on the defaults; plus
  the one-time migration from `localStorage`.
- `backup/backup.test.ts` — the round trip (a `Blob`'s bytes and type included), replace rather than
  merge, rollback when a row fails, and every rejection code.
- `storage/erase.test.ts` — `eraseLocalData` deletes every database of the origin, not only the
  app's, and `cookieExpirations` covers every path prefix and parent domain (none for an IP).
- `i18n/translate.test.ts` — interpolation, plus a check that every locale uses the same `{placeholders}` as
  `pt`. TypeScript already guarantees the keys match; it cannot guarantee the placeholders do.
- `ui/stats.test.ts` — `src/lib/ui/stats.ts` holds the pure math behind the stats tooltip (extracted from
  the component precisely so it could be tested): token accounting, division-by-zero guards, and
  locale-dependent formatting.
- `ui/gallery.test.ts` — the order the viewer steps through (own images, then generations, across
  messages) and the stop at both ends.
- `comfyui/client.test.ts` — `generateImages` against a fake `fetch` and a `FakeWebSocket`
  (`comfyui/fakeSocket.ts`): events arriving before the answer to `POST /prompt`, progress, errors,
  abort, and the fall back to polling when the socket never opens or drops. The socket is the part
  that fails silently, so it is the part worth pinning.
- `comfyui/workflow.test.ts` — the fixed graph: every link points at a node that exists, and the few
  inputs that change per image land where the server reads them.
- `comfyui/customWorkflow.test.ts` — the uploaded workflow: every rejection code (the editor's
  format above all), the mapping guess on the stock SDXL graph and on the built-in Chroma one, a
  negative that leads back to the positive text staying unmapped, `SaveImage` sent as
  `PreviewImage`, and the stored graph left untouched. A wrong guess fails silently, as an image that
  ignores the prompt, which is what makes it worth pinning.
- `settings/imageSettings.test.ts` and `settings/appSettings.test.ts` — the migration of the keys
  saved before ComfyUI existed, and the field-by-field normalization of nested groups.
- `ui/progress.test.ts` — the percentage and ETA math (`src/lib/ui/progress.ts`), pure so it needs no
  clock: the baseline rule (taken again when a second sampler starts back at step 1), the guards
  for a step that does not advance, and 100% only at the end.
- `chat/groups.test.ts` — `groupChatsByProfile`: order inside and between groups, "no profile" last,
  and a deleted profile's chats falling out of the group instead of vanishing.
- `image/backend.test.ts` — `createImageBackend` picks the right client and applies the shared
  complementary prompt and batch size.
- `image/prompt.test.ts` — joining the complement, and a chat's image prompts replacing the global
  ones field by field, with blank meaning "use the global".
- `image/jobs.test.ts` — the job queue behind asynchronous generation: one job at a time on a
  shared GPU, a cancelled running job still holding its lanes until it stops, the next description
  running while the previous image draws, the lookahead, review holding no lane, mixed modes,
  notices, and the stable snapshot.

`deleteMessagesFrom` cuts on `createdAt`, and its range is inclusive at the lower bound, so messages
sharing a timestamp are deleted together. Real turns are seconds apart, so this only shows up in
tests that write without advancing the clock — `db/database.test.ts` pins the behaviour.

## Git

Never run a git command that changes anything — no `commit`, `add`, `push`, `checkout`, `branch`,
`merge`, `rebase`, `stash`, `reset`, `restore` or tag — unless the repository's owner asks for it in
so many words. Committing is their call and they make it themselves; finishing a task is not an
occasion to offer, suggest or ask about it. Leave the work uncommitted and say what changed.

Read-only inspection (`status`, `diff`, `log`, `show`) is fine whenever it helps answer something.

When asked to open a pull request, do not put a "Test plan" section with checkboxes in its
description.

## CI

Three workflows live in `.github/workflows/`:

- `lint.yml` runs `npm run lint` and `tests.yml` runs `npm test`, both on every pull request and on
  pushes to `main`. They take the Node version from `.nvmrc`, install with `npm ci` and cache npm.
  Each was checked on a clean copy of the project (no `node_modules`, `.next` or `out`).
- `delete-merged-branch.yml` deletes a pull request's head branch once it is merged. It skips a PR
  from a fork, whose branch is not ours to delete, and the default branch. A branch that is already
  gone or protected only produces a warning.

The branch name reaches the delete step through an environment variable, never interpolated into
the script: a branch is named by whoever opens the PR, so `${{ ... }}` inside `run:` would be a
script injection.

Neither the type check nor the build runs in CI. On a clean copy `tsc` reports
`Cannot find name 'LayoutProps'`, a type Next generates into an ignored folder, so a type-check job
would first need that generation step.

## README

`README.md` is what a person reads to run and use the project, and it goes stale silently: the
whole of image generation shipped without a line about it, and a sentence saying messages carry no
buttons outlived the buttons. So **review it in the same change** whenever you:

- add, remove or reshape a feature, a setting or a screen;
- change a command, a requirement, a port, a default or an environment variable the user must set;
- move, rename or delete a file or folder the README names (the project layout, the paths in the
  language and test sections), which every refactor can do;
- change where data is stored or what leaves the machine.

Fix or delete the text that became wrong instead of adding a new paragraph beside it, and keep it
written for a user: the reasons behind a decision belong here, in this file, not in the README. A
change that touches none of the above needs no README edit, but say that you checked.

## Comments

Do not write comments. Name things well and let the code read on its own; if a comment would only
restate what the line already says, delete the comment. This applies to JSDoc blocks too — types
and signatures are the documentation.

Write one only when the code cannot carry the information by itself: a non-obvious constraint, a
workaround whose reason is invisible, or a decision a reader would otherwise undo. Even then,
prefer putting the explanation in this file, where it stays discoverable.

Any comment that does survive must be written **in English**, regardless of the language used in
the conversation.

## Lint

`npm run lint` runs the React Compiler rules that ship with Next 16. They reject `setState` called
synchronously in an effect body and impure calls (`Date.now()`, `Math.random()`) during render — so
prefer deriving state during render, remounting via `key`, or `useSyncExternalStore` over the
"sync state in an effect" pattern. `src/lib/settings/appSettings.ts` is the reference example.

## Architecture

`src/lib/` is organised by domain, one folder per subject, with no tests inside it:

| Folder | Holds |
|---|---|
| `ollama/` | `client.ts`, the only code that talks to Ollama |
| `forge/` | `client.ts`, the only code that talks to Forge, plus the image parameters it sends |
| `comfyui/` | `client.ts`, the only code that talks to ComfyUI (queue, WebSocket, history); `workflow.ts`, the built-in Chroma graph; `customWorkflow.ts`, the parsing, mapping and applying of an uploaded one |
| `image/` | `backend.ts`, the `ImageBackend` interface and `createImageBackend`; `prompt.ts`, `withComplement` and `overrideImagePrompts`; `jobs.ts`, the queue of asynchronous jobs; `draw.ts` and `scene.ts`, the generate-and-store and describe-the-scene steps both modes share |
| `db/` | `database.ts`, the Dexie schema and every mutation |
| `chat/` | `chatOptions.ts` (generation parameters) and `messages.ts` (the pure rules about messages) |
| `profiles/` | `profileConfig.ts` (the shared config shape) and `profileFile.ts` (export and import) |
| `settings/` | `appSettings.ts` (the global settings store), `imageSettings.ts` and `sceneSettings.ts` |
| `i18n/` | `translate.ts` (locale and `useT`), `errors.ts` (`useDescribeError`) and `locales/` |
| `storage/` | `store.ts`, the IndexedDB + `useSyncExternalStore` factory, `useStoresReady.ts`, `uuid.ts` (`newId`) and `erase.ts` (`eraseLocalData`) |
| `backup/` | `backup.ts`, the export and import of the whole database |
| `ui/` | pure helpers behind components: `scroll.ts`, `stats.ts`, `zoom.ts`, `gallery.ts` |

A new file goes in the folder of its subject. Inside `src/lib/` modules import each other with
relative paths; components and tests use the `@/lib/...` alias. A file is not named after its
folder (`ollama/client.ts`, not `ollama/ollama.ts`).

- `src/lib/ollama/client.ts` — the only code that talks to Ollama. `streamChat` reads the NDJSON stream
  from `/api/chat` line by line. `ThinkTagSplitter` pulls `<think>…</think>` out of the content as
  it arrives (tags can be split across chunks, so a partial tail stays buffered); models that
  expose the `thinking` capability send it in its own field instead, and both paths feed the same
  `StreamDelta`.
- `src/lib/db/database.ts` — Dexie/IndexedDB schema (`chats`, `messages`) plus all mutations. `systemPrompt`,
  `model` and `options` live **on the chat row**, which is what makes them per-conversation. `Message.stats`
  holds the timings from the stream's final chunk; it is optional because messages written before
  it existed — and answers stopped mid-stream — have none, so every reader must handle its absence.
- `src/lib/storage/store.ts` — `createStore`, the IndexedDB (`settings` table, `db.version(3)`) +
  `useSyncExternalStore` pattern shared by settings and locale. IndexedDB is async, so a store serves
  its defaults until `load()` resolves and then notifies; `page.tsx` renders nothing until
  `useStoresReady` says every store loaded, so no component acts on defaults (a fetch to the default
  `baseUrl`, a flash of the wrong language). `load()` also migrates the old `localStorage` key once:
  it copies it into the table, then removes it, and an existing row wins over a leftover legacy key.
  `getServerSnapshot` must keep returning the defaults, otherwise the static HTML and the hydrated
  client disagree; `getSnapshot` must return a stable reference or React re-renders forever.

- `src/lib/backup/backup.ts` — the dump behind **Settings → Backup**. It is generic on purpose: it
  walks `db.tables`, never naming one, so a new table or field is covered with no change here, and
  the settings are in it because they live in a table. `Blob` does not survive `JSON.stringify` (it
  becomes `{}`), so `encode`/`decode` swap any `Blob`, at any depth, for `{ $blob, type }` in base64.
  The envelope carries `kind`, `version` and `dbVersion`; a file from a newer `dbVersion`, or naming
  a table this build lacks, is rejected before anything is touched. Import is one `rw` transaction
  that clears every table and `bulkAdd`s the rows, so a failure rolls back and the old data stays.
  The UI reloads the page afterwards, because the stores hold an in-memory snapshot. Errors are
  `BackupErrorCode` values, mapped to `backup.err*` keys like the profile import.
- `src/lib/storage/erase.ts` — **Settings → Erase local data**, the section after Backup. It clears
  web storage and cookies, then Cache Storage and service workers, then closes `db` and deletes every
  database `indexedDB.databases()` lists (plus `db.name`, for browsers without that call), and the
  UI reloads. IndexedDB goes last because `db.close()` turns Dexie's auto-open off, so nothing may
  touch `db` afterwards. JavaScript cannot list a cookie's path or domain, so `cookieExpirations`
  expires each name on every path prefix and parent domain; `HttpOnly` cookies are out of reach,
  and the app sets none. `caches` and `navigator.serviceWorker` are secure-context only, so they
  are checked before use. A delete blocked by the app open in another tab waits until that tab
  closes.
- `src/lib/settings/appSettings.ts` — `baseUrl`, default model and default system prompt. An empty
  `defaultSystemPrompt` means "use the translated `prompt.default`", which is what keeps a new
  chat's prompt in the current language.
- `src/lib/i18n/translate.ts` + `src/lib/i18n/locales/` — translations. `pt.ts` is the contract: its keys define
  `MessageKey`, and `en.ts` is typed as `Messages`, so a missing key fails the build. Adding a
  language means adding a dictionary and an entry in `LOCALES`. On first visit the locale comes
  from `navigator.languages`; after that it lives in `localStorage`.
- `src/app/page.tsx` — owns chat selection and the model list. `ChatView` is keyed by chat id, so
  switching chats remounts it and the unmount cleanup aborts any in-flight generation.
- `src/components/ChatView.tsx` — send/stream/stop/regenerate/revert. Streaming text lives in
  component state and is only written to Dexie once the stream ends (including on abort, so a
  stopped answer is kept).
- `src/lib/chat/chatOptions.ts` — the per-chat generation parameters, their ranges and their clamping.
  Pure and testable; `ollama/client.ts` owns the wire format and converts to the snake_case names the API
  expects. `Chat.options` is optional, so chats created before the feature fall back to
  `DEFAULT_CHAT_OPTIONS` through `withOptions` — the same pattern as `Message.stats`. Adding it did
  **not** need a Dexie version bump, because only indexes live in the schema string and `options` is
  not indexed.
- `src/lib/chat/messages.ts` — `isLastAnswer`, `countAfter` and `isUnansweredQuestion` decide which
  per-message buttons show up. They are pure so the rules can be tested without rendering:
  regenerate belongs to the last answer, revert to any answer that still has messages after it, and
  resend to a question that is the last message in the chat. A stopped generation leaves a user
  message with no answer, and then regenerate and revert both apply to the answer above it while the
  orphan question gets resend — revert is still what removes the orphan instead of answering it.

The answer action row is, in order: regenerate, edit, revert, scene image, delete, stats. Edit and
delete apply to **any** answer, unlike regenerate (last answer only) and revert (needs messages
after it). Scene image applies to any text answer, never to an image answer (see Image generation).

The question action row is, in order: resend, edit — nothing else. Edit applies to **any** question;
resend only to one that ends the chat, which is the shape a failed or aborted generation leaves
behind. Resend re-runs the history as it stands: it stores nothing new and deletes nothing, so it is
neither `handleSend` (which appends a message) nor `handleRegenerate` (which deletes one first).
Editing a question does **not** re-run it — edit then resend if that is what you want.

`MessageEditor` is the textarea shared by both roles; the bubble owns the `editing` flag and decides
the label, since editing a question and editing an answer read differently.

Editing swaps the rendered markdown for a textarea and writes through `updateMessage`, so it must
not touch `createdAt` — that field is what `deleteMessagesFrom` cuts on, and moving it would break
regenerate and revert for every message around it. `db/database.test.ts` pins that, and pins that `thinking`
and `stats` survive an edit: `stats` describes the generation that happened, not the current text,
so an edited answer keeps a token count that no longer matches what is on screen. That is deliberate
— throwing the timings away would destroy more than it fixes.

Deleting a single answer can leave two `user` messages adjacent in the payload, and that is fine:
verified against the real server (Ollama 0.32.14), a payload with two consecutive `user` turns
returns 200 and the model answers both. The trailing-assistant rejection described below is not a
symmetric rule — it is specifically about the **end** of the list, and only about `assistant`.

The composer's action button has three states: stop while streaming, **Continue** when the field is
empty and the chat already has messages, and send otherwise. Continue appends another answer — it
does not replace the last one (that is regenerate). An empty chat keeps the disabled send button,
since there is nothing to continue from.

Continue appends `prompt.continue` to the payload as a `user` message that is **never stored**, so
it stays out of the chat and out of IndexedDB. It carries its weight twice:

- Without it the model mostly repeats its last answer, because the history ends on its own turn and
  nothing asks it to move on.
- Ollama rejects a payload whose last messages are two or more `assistant` turns —
  `Cannot have 2 or more assistant messages at the end of the list.`, HTTP 400. Continuing twice in
  a row builds exactly that, so the trailing `user` message is what keeps the request valid.

Both were reproduced against the real server before the fix, and the three-answer chain was verified
after it.

### Profiles

A profile is a reusable `{ model, systemPrompt, options, imagePrompts }` — what a chat needs to be
configured — under a name. It exists because the alternative was keeping system prompts in a file outside the
app and redoing the chat settings by hand for every new conversation.

Applying a profile **copies** its values into the new chat; the chat is not linked to it. Editing a
profile later therefore leaves existing chats untouched, which is the only behaviour compatible with
`systemPrompt`/`model`/`options`/`imagePrompts` living on the chat row, and with chat settings staying editable
per conversation.

`Chat.profileId` records which profile the chat was created from, and it exists **only to group the
sidebar**: it is not a claim that the chat still matches the profile, which the user can break by
editing either side. It is optional and not indexed (no Dexie bump); chats written before it, and
chats created with "Padrão", have none. `groupChatsByProfile` (`chat/groups.ts`) treats an id that
no longer resolves to a profile as no profile, so `deleteProfile` leaves the chats alone. Groups
come out ordered by their most recent chat, "Sem perfil" last, and start collapsed; the open set is
plain component state, not persisted.

`ChatConfig` in `src/lib/profiles/profileConfig.ts` is the shared shape, and `ChatConfigFields` the shared form —
chat settings and the profile editor render the same fields, so a new generation parameter is added
once. The scene section renders it too, with no image prompts, so it is generic over `ModelConfig`
(`ChatConfig` without them) and `ImagePromptFields` is a separate component, used by the two
dialogs. The `scope` prop only swaps the labels that must read differently ("Modelo deste chat" vs
"Modelo do perfil").

Profiles live in their own Dexie store, added as `db.version(2).stores({ profiles: "id, updatedAt" })`
— a **new table** does need a version bump, unlike `Chat.options`, which was a non-indexed field on
an existing table. Dexie's schema is incremental, so version 2 names only the new store and the v1
tables carry over. Verified against a real v1 database in the browser: it upgraded in place with its
chats and messages intact.

Two entry points, on purpose: the profile manager in the sidebar creates one from scratch, and
"Salvar como perfil" in chat settings captures a conversation already tuned — that second path is
the one that answers the original complaint. `NewChatDialog` then offers the saved profiles plus
"Padrão", which keeps the old behaviour (default model and `settings.defaultSystemPrompt`, falling
back to the translated `prompt.default`).

`duplicateProfile` copies the **stored row** by spread, not through `ChatConfig`, so a field added to
`Profile` later is duplicated with no change there. Only `id`, `name` and the two dates are new.

A profile keeps whatever model it was saved with, and models come and go on the server, so
`shouldWarnMissingModel` marks a profile whose model the server no longer lists. It is a warning,
not a block: the chat is still created, and chat settings can already show a model that is not in
the list. An **empty** model list means the list has not loaded — Ollama unreachable, or the request
still in flight — and must stay quiet, otherwise every profile is accused of a missing model when
the real problem is the connection. That is exactly what it looked like on screen before the guard
existed.

An empty `systemPrompt` in a profile means empty — unlike `settings.defaultSystemPrompt`, where
empty means "use the translated default". A profile is an explicit choice, so honouring it literally
is what makes "a profile with no system prompt" expressible at all.

`imagePrompts` (`{ complementaryPrompt, negativePrompt }`) is the exception: a blank field means "use
the global setting", field by field, and a filled one **replaces** the global one rather than adding
to it. So a profile cannot say "send no negative" while the global one is filled. `ChatView` applies
`overrideImagePrompts` to the global `ImageSettings` once, at the top, and everything below (both
image flows, the review dialog) uses the result; read the `globalImage` prop anywhere else and the
chat's prompts are ignored. There is one negative per profile, written into both generators'
settings, because a profile does not know which one is in use. The field is optional and not indexed
on both rows, so no Dexie bump, and optional in the profile file, so its version stays 1.

#### Export and import

A profile exports as one JSON file, and the import accepts several files at once — one profile per
file. The point is surviving a lost IndexedDB: the app is reached over the LAN, and the origin
changes with the machine's IP, which takes the whole database with it.

The file carries a `kind`/`version` envelope on purpose. Without it, "is this JSON a profile?" would
have to be guessed from the shape, and any JSON with a `name` would pass. `id`, `createdAt` and
`updatedAt` are deliberately **left out**: they are database identity, not configuration, and
re-importing a file must create a new profile rather than silently overwrite one.

`parseProfileFile` in `src/lib/profiles/profileFile.ts` draws the line between two kinds of wrong, and the
distinction is the whole design:

- **Wrong shape** — not JSON, no `kind`, an unknown `version`, or a field holding the wrong *type*
  (`temperature: "quente"`, a numeric option arriving as `null`, an unknown `think` level) — rejects
  the file, and the dialog reports it by filename with the reason.
- **Wrong range** — a number that is simply out of bounds (`temperature: 9`, `numCtx: 10`) — is
  clamped by `normalizeOptions`, exactly as the dialog clamps what the user types, and the profile
  is imported. Discarding a whole profile, system prompt included, over one out-of-range slider
  would lose far more than it protects.

Unknown option keys are dropped rather than rejected, so a file from a future version that added a
parameter still imports.

Errors are `ImportErrorCode` values, not sentences — same rule as `OllamaError`, since the parser
has no access to React. `ProfilesDialog` maps them to `profile.err*` keys.

### Sticking to the bottom

`ChatView` keeps the transcript pinned to the bottom while an answer streams. The rule that decides
whether the pin is still on lives in `src/lib/ui/scroll.ts` (`nextPinned`) so it can be tested without a
browser, and it is deliberately **not** "is the viewport near the bottom?".

That was the original rule and it breaks in long chats. Measured against the running app (a mock
Ollama streaming markdown with a fenced block and a table into a 40-message chat): while an answer
streams, 105 of 224 scroll events land more than 80px from the bottom **with nothing but the
auto-scroll moving the view** — the content grows in jumps bigger than the gap one frame of sticking
can close. Deciding the pin from the distance alone drops it on every one of those frames, and a
dropped pin never recovers: no pin means no sticking, no sticking means no scroll event, and no
scroll event means nothing is left to turn it back on. Three sends in a row were reproduced that
way, each ending more than 10000px behind the bottom having emitted zero scroll events.

So `nextPinned` releases the pin only on an **upward** move that does not land at the bottom.
Growth, the clamp that follows shrinking content, and the sub-pixel drift a reflow leaves behind
either move the view down or land at the bottom, so none of them can release it; a real scroll up
does. Landing at the bottom always re-pins, which is how the user rejoins a stream by scrolling down.

Sticking runs from two places: a `useEffect` on `[messages, stream]`, which fires before paint on
every chunk, and a `ResizeObserver` on both the scroller and its content, which catches the height
changes no render announces — markdown settling, a reasoning block opening, and the composer growing
as the user types, which changes the scroller's `clientHeight` without re-rendering `ChatView` at
all. Use `scrollTo({ behavior: "instant" })` rather than assigning `scrollTop`, so an inherited
`scroll-behavior` can never turn the jump into an animation.

Starting a generation re-pins unconditionally (`run` sets `pinnedRef` before the first chunk).
Sending, continuing, regenerating and resending are all deliberate requests for new text at the
bottom, so they bring the view back even if the user had scrolled away — otherwise a pin released
earlier would swallow the answer the user just asked for.

The jump-to-latest button (a `ChevronDown` over the transcript) shows exactly while the pin is released
(`!pinnedRef.current`), not by distance: during a stream the gap is often over the threshold while
the pin is still on, and a distance rule would make the button flicker. Clicking it re-pins.

Scroll anchoring was investigated first and cleared: an isolated harness held the pin with
`overflow-anchor` both `auto` and `none`, so do not reach for that CSS here.

### Chat settings

The header carries the chat title, the model name as plain text, and one button that opens
`ChatSettingsDialog` — model, system prompt and the generation parameters in one place. The button
uses `SlidersHorizontal`, deliberately **not** the gear: the gear is the global settings in the
sidebar, and sharing the icon would conflate two different scopes.

`temperature`, `top_k`, `top_p` and `min_p` are sliders. `num_ctx` and `num_predict` are number
inputs instead, because a step coarse enough to cover 1024–131072 would destroy the precision that
matters for those two. `num_predict` accepts -1 (no limit) and is capped by `num_ctx`; lowering
`num_ctx` pulls `num_predict` down with it, in the dialog and again in `normalizeOptions` on save.

`think` is sent **outside** `options`, alongside `model` and `messages`. All five values plus
`false` were verified against Ollama 0.32.14. The model's `thinking` capability is deliberately not
checked — the levels are offered unconditionally, so a model without support will surface whatever
error Ollama returns.

The `num_ctx` we send is now the authority on the context window, so `stats.contextWindow` comes
straight from the chat's own options and the per-answer `/api/ps` round trip is gone. Verified:
asking for `num_ctx` 4096 makes `/api/ps` report 4096. **`getContextWindow` is therefore no longer
on the answer path**, though it and its tests are still here.

The generation options fail *silently* when misspelled — Ollama ignores option keys it does not
know, so a typo in `top_k` would simply do nothing. That is why the snake_case mapping is asserted
in `ollama/stream.test.ts` rather than trusted, and why `num_predict: 5` was checked against the
real server to confirm it comes back as `eval_count: 5`.

### Image generation

Ollama does not generate images, so another server does, and there are two to choose from: Stable
Diffusion WebUI **Forge** and **ComfyUI**, both reached from the browser like Ollama is. Each has
its own client (`forge/client.ts`, `comfyui/client.ts`) that mirrors `ollama/client.ts`: the error
class (`ForgeError`, `ComfyError`) carries a `code` and never user-facing text, and
`useDescribeError` maps it. The UI does not know which one is in use: `createImageBackend`
(`image/backend.ts`) turns `settings.image` into an `ImageBackend` with `generate`, `unload` and
`unloadAfterImage`, and `ChatView.render` only calls that. A new generator means a new client, a new
branch in the factory and a new block in `ImageSettings`, nothing else in the chat.

Forge must start with `--api --cors-allow-origins=<this app's origin>`, the same two-gate story as
`OLLAMA_ORIGINS`; its address defaults to `http://127.0.0.1:7860`.

The image button in the composer sends the typed text to the generator instead of the chat model.
It stores two messages: the user's prompt with `imagePrompt: true`, and an assistant message with
`content: ""` and `images: Blob[]`, one blob per image of the batch. Both fields are optional and
not indexed, so no Dexie version bump; messages written before them have neither.

- Images are stored as `Blob`, not base64, to keep IndexedDB small. `MessageImages` turns them into
  data URLs asynchronously (`FileReader`) rather than object URLs: an object URL created in render
  or an effect and revoked in cleanup breaks under StrictMode, and `setState` inside an effect body
  is rejected by the lint rules.
- Clicking an image opens `ImageViewer`: a full-screen overlay, rendered through a portal into
  `document.body`, with the image fitted to the viewport. The wheel zooms around the cursor, drag
  pans, double-click resets and Esc closes (`src/lib/ui/zoom.ts` holds the math). The wheel listener is
  attached natively with `{ passive: false }`, because React's `onWheel` is passive and could not
  `preventDefault`, so the chat behind would scroll while zooming; the portal keeps the wheel from
  chaining into the chat's scroller. There is deliberately no click-to-close on the backdrop: the
  image fills the whole stage, so a click is almost always a drag or a pan.
- The viewer belongs to `ImageGallery`, which wraps `ChatView` and holds every image of the chat in
  display order (`chatImages` in `ui/gallery.ts`: a message's own `images`, then its
  `imageGenerations`). The arrow keys and the side buttons step through them across messages and
  stop at both ends instead of wrapping. The open image is stored as an **index**, not a `Blob`:
  `useLiveQuery` hands back new `Blob` objects on every requery (a job finishing elsewhere in the
  chat), so a stored reference would stop matching and close the viewer. The viewer is keyed by
  the index, so each image starts fitted.
- A scene image's description (its `content`) is hidden behind a `Collapsible`, the same
  closed-by-default block the reasoning uses, so what was sent to Forge is one click away without
  crowding the picture. `Collapsible` owns its open state; the bubble no longer does.
- `unloadAfterImage` (one per generator, off by default) calls Forge's `unload-checkpoint`, or
  ComfyUI's `/free`, after an image is stored, which frees the VRAM and the RAM the models were
  offloaded to. Neither has such a setting of its own. It is a trade: the next image reloads
  everything (about a minute with Forge on the dev machine), so it is off unless the memory is
  needed. It runs only after a successful image, not on failure or abort, because unloading while a
  job may still be running is not something to do blindly, and it is best-effort like the Ollama
  unload. Verified against a mock Forge that logs request order: `txt2img` then `unload-checkpoint`
  when on, `txt2img` alone when off.
- `textHistory` removes image answers from the payload sent to Ollama. The prompt that asked for
  the image stays, so the model still sees that it was asked.
- `imagePrompt` is what routes regenerate and resend. Regenerating an image answer re-calls Forge
  with the question above it; resending an unanswered `imagePrompt` message does the same instead
  of sending it to the chat model. Image answers have no edit button.
- An image answer's `content` is the prompt Forge received when it was not the user's own text: a
  scene image stores the description there, so it shows under the picture and regenerate redraws
  from it without asking the chat model again. For a plain image prompt `content` stays empty and
  the prompt is the `imagePrompt` message above it.
- Ollama and the image generator usually share the GPU, so the chat model is unloaded before every
  image: `unloadModel` posts `keep_alive: 0` to `/api/generate`, which is the supported way (a short
  timeout is not needed). It is best-effort and failures are swallowed, since the image should still
  be attempted. The next chat message pays the reload.
- That unload is controlled by `settings.image.unloadOllamaBeforeImage` (**on** by default, a
  checkbox in the image section of the settings dialog). Every unload call in `ChatView` goes
  through `unloadModels`, which does nothing when it is off. Turn it off when Ollama runs on another
  machine (a Mac on the LAN, say) or when memory fits both models, so the chat model stays resident
  and the next message skips the reload. It is a different setting from `unloadAfterImage`, which
  frees the image generator, not Ollama.
- The scene button asks a model to describe the current scene, then unloads it in a `finally` (so a
  failed or stopped description still frees the GPU) and passes the text to the generator. The conversation
  goes in as a single user message (`sceneTranscript`, newest turns kept within a character budget)
  rather than as chat history, otherwise the model continues the story instead of describing it.
  Only `delta.content` is used; the reasoning is discarded.
- Everything about that call lives in `settings.scene` (`src/lib/settings/sceneSettings.ts`), edited in its
  own section of the settings dialog so the best combination can be found by trial: model, prompt,
  the full `ChatOptions` set (including reasoning effort), whether the chat's system prompt is sent
  as context, and the transcript character budget. It is global, not per chat, for the same reason
  as the image settings. Empty `model` means the chat's model and empty `systemPrompt` means the
  translated `prompt.scene`, the same convention as `defaultSystemPrompt`; "Restore defaults"
  resets the section. The fields are `ChatConfigFields` with `scope="scene"`, so a new generation
  parameter still gets added once. Both models (the scene one and the chat's) are unloaded before
  Forge, since either may be resident, unless `unloadOllamaBeforeImage` is off.
- The default is `think: "high"`, because reasoning makes the model follow the format rules in
  `prompt.scene` more closely, and `numPredict` stays uncapped: reasoning tokens count against it,
  and a cap that cuts the model off while it is still thinking leaves an empty description.
  Measured with Qwen3.5 9B, the same scene took 25 s with high reasoning against 3 s without. A
  different `numCtx` than the chat's makes Ollama reload the model, which costs time.
- **Review description** (`settings.scene.reviewDescription`, off by default): after the description is
  written, `sceneReviews` (`image/review.ts`, a module-level queue like `image/jobs.ts`) asks
  `SceneReviewDialog`, mounted by the `ChatView` of the job's chat, to show it. The dialog shows the
  prompt **with the complement already applied** and lets the user edit it, describe again
  (`regenerate` re-runs the describe-and-unload step) or cancel, which is an `AbortError` like any
  stop. Because the approved text already carries the complement, the image is drawn with
  `complementaryPrompt` blanked, so the user's edits are literal; `withComplement` also skips a
  complement the prompt already ends with, so regenerating a stored description does not repeat it.
  In async mode the job sits in the `reviewing` phase until answered; it holds the whole queue only
  on a shared GPU (see Asynchronous generation), otherwise it holds no lane. The
  composer's plain image prompt is not reviewed, only scene descriptions.
- `settings/appSettings.ts` normalizes nested groups (`image`, `scene`) field by field on read, so a
  field added later is filled from the defaults instead of the whole saved group being replaced. It
  also **migrates** the keys saved before ComfyUI existed (`forgeUrl`, `unloadForgeAfterImage`,
  `imageParams`, with its `complementaryPrompt`) into `image.forge` and `image.complementaryPrompt`,
  through `normalizeImageSettings`; the old keys disappear from `localStorage` on the next save.
  `image.*` wins over a legacy key when both exist.
- Verified against the real Ollama with a mock Forge that asks `/api/ps` at the moment it is
  called: the model is loaded before the click and `[]` when Forge is reached, for both the scene
  button and the composer button (with `unloadOllamaBeforeImage` on, the default).
- The settings dialog is grouped into three sections under one title: chat (language, Ollama
  address, default model, default system prompt), image generation (the generator, then its address,
  unload toggle, size and, for Forge, steps and cfg; then the batch size, the complementary prompt
  and the negative prompt) and scene description. A new setting goes into the section whose
  feature it belongs to, not at the end of the form. The image section shows the block of the
  generator that is selected, and what is shared (batch size, complement) sits in the same place
  for both.
- `settings.image.complementaryPrompt` (empty by default) is **shared**: `createImageBackend` appends
  it with `withComplement` to the prompt of every image, typed or described, whichever generator is
  chosen, which is why it is applied there and not inside a client. It is joined with a comma, or
  with a space when the prompt already ends in punctuation (a scene description ends in a full
  stop). It is never stored on the message: a scene image keeps only the description in `content`,
  so regenerate applies whatever complement is current.
- The **negative prompt** is per generator, because the right text differs: Forge's default is a
  generic one, ComfyUI's is the negative of the validated Chroma workflow, kept word for word
  (including its "extra limps"). Base models such as Chroma depend on it: the same prompt, steps and
  cfg came out sharp with it and blurry without it. Forge ignores it at cfg 1, so distilled models
  are unaffected. An **empty** string is kept and sent as empty, because clearing the field is how
  to turn it off; only a missing or non-string value falls back to the default.
- Forge's width, height, steps and cfg live in `settings.image.forge.params` (global, not per chat),
  clamped by `normalizeImageParams`: out-of-range numbers are clamped and sizes snap to a multiple
  of 8, never rejected. They are global because the checkpoint is too: it is whichever one Forge has
  loaded, chosen in Forge, so the right values follow the model, not the chat. `DEFAULT_IMAGE_PARAMS`
  (1024x1024, 25 steps, cfg 7) suits SDXL; Flux.2 Klein wants about 4 steps and cfg 1, and cfg 7 on
  it is wrong. 1024x1024 is also too large for SD 1.5.
- **Batch size** (`settings.image.batchSize`, 1 to 8) is shared and returns that many images in one
  message. Forge sends it as `batch_size` and keeps at most that many images of the answer, because
  some servers append a grid. ComfyUI puts it in the latent (`EmptySD3LatentImage.batch_size`), so
  the whole batch is computed together and a large size with a large batch can run out of VRAM; that
  is the reason for the hint under the field.
- Verified in the browser against a mock Forge (generate, spinner, render, regenerate hits Forge and
  not `/api/chat`). **Not verified against a real Forge from the app**: the request body follows the
  documented `/sdapi/v1/txt2img` fields, and `forge/client.test.ts` pins them.

#### ComfyUI

- The **built-in** workflow is fixed in code (`comfyui/workflow.ts`, `buildWorkflow`) and is what
  runs while `settings.image.comfyui.workflow` is `null`, the default: the graph is the Chroma1-HD
  GGUF workflow validated by hand in the ComfyUI editor, with the same node ids (753 for the model
  loader, 748/749 for the prompts, 718 for the seed, and so on), so it can be compared with the
  editor. Steps, cfg, sampler, scheduler and the model file names are constants there, on purpose,
  because they belong to the model. The ids are strings, and links are `[nodeId, outputIndex]`.
- An **uploaded** workflow (`comfyui/customWorkflow.ts`) must be in the **API format**
  (`id → { class_type, inputs }`, from *Workflow → Export (API)*). The plain *Save* writes the **UI
  format** (`nodes` and `links`, with widget values by position), which `POST /prompt` does not take;
  converting it was ruled out as too fragile (positional widgets, hidden `control_after_generate`
  values, reroutes, primitives, subgraphs, bypassed nodes), so `parseApiWorkflow` detects it and
  rejects it with its own `uiFormat` code that tells the user which export to use. Errors are
  `WorkflowFileErrorCode` values mapped to `comfyWorkflow.err*` keys, the same rule as the profile
  import.
- The uploaded graph is stored as is, with a **mapping**: for each per-image field (prompt,
  negative, seed, width, height, batch size) the `{ node, input }` the app overwrites, plus the
  `output` node whose images are returned (`null` = every image). `guessMapping` proposes it on
  upload by following the first sampler's `positive`/`negative` links back to a text input, skipping
  `clip`/`model`/`vae` links; a negative that leads back to the same text as the positive (Flux's
  `ConditioningZeroOut`) is left unmapped instead of mapped to the prompt. Seed is the first `seed`
  or `noise_seed`, size and batch the first node with numeric `width`, `height` and `batch_size`.
  The user corrects it in `ComfyWorkflowField`. An unmapped field keeps the file's value, which is
  why the settings for those fields then have no effect; an unmapped seed is warned about because
  ComfyUI answers an identical job from its cache.
- `applyWorkflow` clones the graph, writes the mapped values, and sends every `SaveImage` as a
  `PreviewImage` with only its `images` input, for the same `output`-folder reason as below.
  `normalizeCustomWorkflow` re-validates the stored workflow on read and drops mapping entries that
  point at a node that is gone or at a value of the wrong type, so a hand-edited backup cannot make
  the client write into nowhere. The workflow lives in the `settings` table, so the backup covers it
  with no change.
- Not verified against a real ComfyUI with an uploaded workflow: covered by the unit tests only.
- Per image only the prompt, the negative prompt, the seed, the size and the batch size change. The
  seed is drawn by `randomSeed` (53 bits, so it is a safe integer) for every generation, because the
  editor's "randomize" is a browser-side behaviour that the server never performs.
- The output node is `PreviewImage`, not `SaveImage`: the result lands in ComfyUI's temp folder and
  not in `output`, which would otherwise fill up with images the app already keeps. Checked: after
  several generations `output` held only an image generated by hand, and `temp` held the app's.
- CORS: without `--enable-cors-header` the server answers **403** to a cross-site request (its
  `origin_only_middleware`, read in `server.py`), and with it, it answers the origin it was given.
  The flag takes **one** origin, so `http://localhost:3000` works and `http://127.0.0.1:3000` does
  not. The user's `run_nvidia_gpu.bat` already carries it.
- **WebSocket, with the history as the source of truth.** The client opens `/ws?clientId=…` first
  and queues the prompt with the same `client_id`, so the server sends this job's events to it. The
  events are buffered as they arrive, because they can come before the answer to `POST /prompt` is
  read. `progress` (`{ value, max, prompt_id, node }`, one per sampler step) feeds the percentage and
  the ETA, which `createProgressTracker` in `ui/progress.ts` computes: the baseline is the first
  event and not the start of the job, so the model loading time never inflates the estimate, and
  there is no estimate until a second step arrives. A step lower than the previous one means another
  sampler started (refiner, hires fix in an uploaded workflow), and the baseline is taken again.
  The newer `progress_state` event carries the same numbers for every node at once and is not
  used. `execution_success` (or, on older servers, `executing` with `node: null`) ends the wait,
  `execution_error` fails with the server's message and `execution_interrupted` counts as an abort.
  The images are then read from `/history/{id}` and fetched from `/view`; the events never carry
  them. Binary frames (previews) are ignored. If the socket cannot be opened in 3 s, errors, or
  drops mid-run, the client polls `/history` every second instead, so the image still arrives,
  without the counter.
- **Abort** interrupts the job (`POST /interrupt` with the `prompt_id`) and removes it from the queue
  (`POST /queue`), because the job may be running or still pending and the client does not know
  which. Checked against the real server: after stopping at step 4, `/queue` held no running and no
  pending job.
- A **rejected workflow** comes back as HTTP 400 with `node_errors`; the client turns it into a
  `rejected` error whose message names each node and what is wrong, which is how a missing model
  file or custom node shows up.
- `inspect` is the pre-flight behind the **Test** button: `/system_stats` for the version, then
  `/object_info/{class}` for every class of the workflow in use, built-in or uploaded (an unknown
  class answers `{}` with status 200, not 404). Every string input whose spec is a list of options
  is checked against it, in both spec shapes (`[[...options]]` and the newer
  `["COMBO", { options }]`), so it names the missing nodes, model files and any other unavailable
  choice before an image is queued, with no list of loaders to maintain.
- Needs, for the built-in workflow: the **ComfyUI-GGUF** custom node (stock ComfyUI does not list
  `.gguf`), the GGUF in `models/unet`, the T5 in `models/text_encoders` and the VAE in `models/vae`.
- Verified against the real ComfyUI 0.48.0 on the dev machine, from the app: the Test button
  (connected, nothing missing), a batch of two 512x512 images with the step counter going up to
  30/30, stopping at step 4, and the unload option, which took the VRAM from about 10.1 GB to about
  1.5 GB, the idle level. The counter was replaced by the percentage and ETA afterwards, and that
  version is covered by `ui/progress.test.ts` only, not run against the real server. The scene button
  was not run through ComfyUI, but it goes through the same `render`.

#### Asynchronous generation

`settings.image.asyncGeneration` (off by default) chooses between two flows, and both stay in the
code: off is the one described above (chat blocked, the image is a message of its own at the end).
On, an image is **attached** instead:

- A scene image is saved on the answer it came from, in `Message.imageGenerations`
  (`{ id, prompt, images, createdAt }`, a list, so one answer can hold several). The new field is
  deliberately not `images`: `isImageAnswer` is `images.length > 0` and hides the text of the
  message, which would hide the answer the picture belongs to. No Dexie bump, nothing indexed.
- An image from the composer button is one `assistant` message with `imageOnly: true` and the
  prompt in `content`, created **when it is asked**, so its `createdAt` is its place in the chat
  whenever the picture arrives. `textHistory` sends it to the model as a `user` turn (the model
  still sees it was asked), and `isLastAnswer` ignores it, so regenerating the text answer before
  it still works and deletes it with the rest.
- Pending state is **memory only**, in the queue of `image/jobs.ts` (module level,
  `useSyncExternalStore`), never a flag in the database, so a reload cannot leave a row stuck on
  "generating": an `imageOnly` message with no picture and no job shows the prompt and a generate
  button.
- A job's two steps run in **lanes**: `text` (the Ollama description) and `image` (the generator).
  Each lane has one holder at a time, granted in the order asked, and a job calls
  `lane(name, task)` around each step, which also sets the `describing`/`drawing` phase. That is
  what lets the next scene be described while the previous image draws — the description used to
  sit idle behind the whole previous job. A prompt job only uses `image`.
- **Shared GPU** (`JobSpec.sharedGpu`, taken from `unloadOllamaBeforeImage` when queued): the job
  holds both lanes for its whole run, review included, so jobs run one at a time exactly as before.
  Describing while drawing only pays off when Ollama and the generator do not share VRAM (the
  owner's setup: Ollama on a Mac, ComfyUI on the PC's GPU); on one GPU it would reload the chat
  model on top of the image model. Lanes are granted atomically and a blocked waiter reserves its
  lanes for later ones, so jobs of both modes can be mixed (the setting toggled with a full queue)
  without deadlock.
- **Lookahead** (`createJobQueue({ lookahead })`, 1): a job's first description waits while that
  many described jobs are waiting for the generator. A description runs from the messages as they
  are when it runs, so describing far ahead would make an edit made meanwhile be ignored; one ahead
  already hides the description behind the drawing. A job in review does not count, and a
  re-description asked from the review dialog is not limited (it still waits for `text`). The
  `waiting` phase is a described job waiting for `image`.
- Cancelling a running job aborts it and removes it from the list at once, but a lane it holds is
  only freed once it has stopped. Each job has its own `AbortController`, so Stop in the composer
  only concerns the chat stream, and leaving the chat does not abort a job (`ChatView` unmount only
  aborts the stream).
- A job reads what it needs **when it runs**, from the database: the scene description is made from
  the messages up to the answer as they are then, and a prompt job uses the current `content`. That
  is what makes *generate again* after an edit use the edited text. Settings, the model names and the
  translated prompts are captured when it is queued.
- The result is written by id inside one `rw` transaction (`saveGeneration`), and only if the
  message still exists, so a message deleted meanwhile is not brought back and two jobs finishing on
  the same answer do not overwrite each other. Deleting a message, a generation, a chat, or cutting
  the chat with regenerate or revert cancels the jobs they make pointless (`messageCreatedAt` is
  what the cut is compared with).
- Never unload an Ollama model while a chat answer is streaming (`isChatStreaming`): with chat and
  images in parallel the unload would cut the answer being written. The unload is skipped then.
- The status of a job lives inside the message (a placeholder with the aspect ratio of the
  generator's size, so the picture arriving does not shove the text being read) and in the queue
  popover beside the chat title, which also keeps finished and failed notices until dismissed. The
  notices are per chat, so one that finishes while another chat is open shows up when this one is.
  A job and a notice carry the `messageId`, and clicking one scrolls to that message
  (`ui/jumpToMessage.ts`, which finds it by the `data-message-id` on the wrapper `ChatView` puts
  around each bubble) and flashes a ring on it; a message deleted meanwhile is simply not found.
- Regenerating a generation is only offered while the setting is on, because it needs the queue;
  removing one is always available. An old-style image answer keeps its old buttons in both modes.
- A single image of a batch is removed with the trash button on the image itself, shown only when
  the group holds more than one (otherwise the group's or the message's own delete already does
  it). `removeImage` cuts by **index** inside one `rw` transaction, because the `Blob` objects are
  new on every read and cannot be matched by identity. Removing the last image takes its container
  with it — the generation, or the old-style image answer, which would otherwise render as an
  empty text answer — and the jobs tied to what disappeared are cancelled, like the group delete.
- Not verified against a real Forge or ComfyUI from the app: covered by the unit tests only.

### Icons

`lucide-react`, imported per icon (`import { RotateCcw } from "lucide-react"`) so tree shaking keeps
only what is used — a build check confirms unused icons never reach `out/`. Never use Unicode glyphs
(`↻ ✕ ▸`) for UI affordances: they were the previous approach and rendered thin and misaligned,
because their weight and metrics come from whatever font the OS resolves.

Sizes in use: 15px for the per-answer actions, 16px for buttons with a label or a solid background,
14px for the sidebar and the reasoning chevron.

Anything persisted stays in the language it was written in: a chat keeps the system prompt and the
title it was created with. Only UI chrome follows the locale. A chat with no title yet stores `""`
and renders `chat.untitled`, so an untouched chat still follows the current language.

`src/lib/ollama/client.ts` has no access to React, so it throws `OllamaError` with a `code`; the UI turns
that into text via `useDescribeError`. Never put user-facing English or Portuguese in that file.

### Context window

`getContextWindow` exists because three different numbers in the Ollama API look like "the context
size" and two of them are wrong for this purpose:

- `/api/ps` → `context_length` — **the one to use.** The context of the instance currently loaded.
  Right after an answer the model is still loaded, which is when we ask.
- `/api/show` → `parameters` → `num_ctx` — the Modelfile value. Fallback for when the model has
  already been unloaded.
- `/api/tags` and `/api/show` → `model_info` → `<family>.context_length` — the **architecture**
  ceiling, not what is allocated. On this setup it reads 262144 while the model actually runs with
  16384, so using it would make the usage percentage 16x too optimistic. Never use it here.

Each source may be missing (older Ollama has no `/api/ps`, a Modelfile may omit `num_ctx`), so a
failing one must fall through to the next rather than reject the whole lookup.

## Ollama connectivity

The browser makes a cross-origin request to the Ollama host, so the server must allow this origin
via `OLLAMA_ORIGINS` (and `OLLAMA_HOST=0.0.0.0` to be reachable at all). The default `baseUrl` is
`http://localhost:11434`. When a request fails with `Failed to fetch`, that is almost always CORS
or the host being down — `describeError` in `src/components/SettingsDialog.tsx` says so to the user.

Browsers block requests from an `https://` page to an `http://` Ollama (mixed content), so this app
is meant to be served over `http://`. `file://` does not work: the export references its assets by
absolute path (`/_next/...`).

Reaching the app from another machine trips two independent gates, and only the second one is CORS:

- `next dev` refuses to serve its own `/_next/*` assets to a host other than `localhost`, which
  looks like "some files fail to load" while the HTML itself arrives. `allowedDevOrigins` in
  `next.config.ts` lists the allowed hosts — a wildcard like `192.168.1.*` works and survives DHCP
  — and **the dev server has to be restarted**, since the check reads the config at startup.
- The page's origin changes with the host, so `OLLAMA_ORIGINS` must list that origin too.

For anything beyond a quick check, serve the static build (`npm run build && npm run preview`)
instead of exposing the dev server: no dev-asset gate, no HMR socket, and it is what `output:
"export"` is for.

### Secure context

Serving over plain `http://` to another machine costs the page its **secure context**, which
`localhost` gets for free. Secure-context-only APIs are then simply `undefined`, so the failure is
a `TypeError` at the call site rather than anything resembling a permission error, and it never
reproduces on the dev machine.

`crypto.randomUUID` was the first casualty — every chat and message id comes from it, so creating
a chat threw `crypto.randomUUID is not a function`. `newId` in `src/lib/db/database.ts` now falls back to
`crypto.getRandomValues`, which carries no such restriction, and assembles a v4 uuid by hand;
`db/database.test.ts` pins the fallback with `randomUUID` removed, since it never runs otherwise.

Before reaching for another browser API, check whether it is secure-context-only. `crypto.subtle`,
`navigator.clipboard`, service workers and `navigator.geolocation` all are. `navigator.languages`,
used by `src/lib/i18n/translate.ts`, is not.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
