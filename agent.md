# agent.md — SmartForm Engineering Guide

This file gives coding agents full context on **SmartForm v2.0** — its architecture, storage schema, safety guards, design tokens, installed skills, and strict DO/DO NOT rules. Keep this in sync with the codebase and cross-check [goal.md](file:///home/dhirajarya/Documents/Coding/smartform/goal.md) for product context.

---

## 1. Project Overview

**SmartForm** (`smart-form-filler` v2.0.0) is a privacy-first browser extension (Chrome MV3 & Firefox Gecko, built with **WXT**) that detects fields on active web forms (including form-less SPAs and ~80% of Google Forms) and fills them using AI models configured by the user.

### Core Principles
- **Privacy-first:** No backend, no database, no tracking, no analytics, no remote logging, and no `.env` secrets required.
- **Local storage only:** Profiles, provider configs, API keys, preferences, GrabMail state, and rate-limit timestamps live strictly in `browser.storage.local` (via WXT `storage` using the `local:` prefix).
- **User stays in control:** Never auto-submit forms. Never touch `hidden`, `disabled`, `readonly`, already-filled, `password`, `file`, or payment/card inputs.
- **Cross-browser:** Targets Chromium (MV3) and Firefox (MV2/Gecko).

---

## 2. Tech Stack & Commands

| Layer | Technology |
| --- | --- |
| Extension framework | `wxt` `^0.20.6` (`@wxt-dev/module-react`) |
| UI | React `^19.2.3`, Tailwind CSS `^4.1.18` (`@tailwindcss/postcss`), `@fontsource-variable/roboto` |
| Icons | `@pikaicons/react` `^0.1.0`, `@pikaicons/core-free` `^0.2.1` |
| Language | TypeScript `^5.9.3` |
| Package manager | `bun` (`bun.lock`; scripts also work with `pnpm`) |

### Scripts (`package.json`)
```bash
bun install            # Install dependencies
bun run dev            # Dev mode (Chrome)
bun run dev:firefox    # Dev mode (Firefox)
bun run compile        # Type-check: tsc --noEmit
bun run build          # Production build (Chrome MV3) -> dist/chrome-mv3
bun run build:firefox  # Production build (Firefox MV2) -> dist/firefox-mv2
bun run zip            # Package extension ZIP (Chrome)
bun run zip:firefox    # Package extension ZIP (Firefox)
```

### WXT Configuration (`wxt.config.ts`)
- `srcDir: "src"`, `outDir: "dist"`, alias `@` → `src/` (always use `@/` imports inside `src/`).
- Permissions: `storage`, `tabs`, `contextMenus`, `scripting`, `activeTab` (no `notifications` permission).
- Host permissions: `<all_urls>`.
- Gecko config: ID `smartform@dhirajarya.dev`, `data_collection_permissions.required: ["personalCommunications"]`.
- Background worker is managed automatically by WXT via `defineBackground`.
- [env.sample](file:///home/dhirajarya/Documents/Coding/smartform/env.sample) documents the `local:*` storage layout (no environment variables are required to build or run).

---

## 3. Repository Structure

```text
smartform/
├── public/
│   ├── logo.svg                    # Brand mark SVG
│   └── icon/{16,32,48,96,128}.png  # Extension icons
├── .agents/skills/                 # Project-local agent skills (tracked in skills-lock.json)
├── env.sample                      # Storage key documentation (no .env needed)
├── src/
│   ├── ai/
│   │   ├── adapter.ts              # callAI(prompt, config) & testProviderConnection(config)
│   │   ├── custom.ts               # OpenAI-compatible BYOK/local client + /models + connection test
│   │   ├── openrouter.ts           # OpenRouter Free client (json_object fallback + error mapping)
│   │   ├── providers.ts            # Provider metadata, curated :free list, live catalog fetch, URL/error utils
│   │   └── types.ts                # ProviderName ('openrouter'|'custom'), ResolvedAIConfig, SmartAIResponse, etc.
│   ├── assets/
│   │   └── style.css               # Tailwind v4, Roboto Variable, light/dark/system CSS tokens, popup shell
│   ├── components/
│   │   ├── FillTab.tsx             # Home tab: active profile summary, email quick strip, AI engine card
│   │   ├── Links.tsx               # Author social links nav (GitHub, LinkedIn, X, Website)
│   │   ├── Logo.tsx                # Inline SVG brand mark component
│   │   ├── MailTab.tsx             # GrabMail inbox tab: persistent address, auto-fill toggle, reader, delete/clear
│   │   ├── MarkdownBody.tsx        # Safe React renderer for parsed Markdown tokens (no dangerouslySetInnerHTML)
│   │   ├── ProfilesTab.tsx         # Multi-profile CRUD, duplicate/delete, accent dots, temp-mail toggle
│   │   └── SettingsTab.tsx         # Provider switcher, per-provider key/model/endpoint, test, custom GrabMail name, theme
│   ├── entrypoints/
│   │   ├── background/
│   │   │   └── index.ts            # Service worker: migration, context menu, tab locks, AI & GrabMail RPC router
│   │   ├── content/
│   │   │   ├── index.ts            # Content script: field detection, email auto-fill, in-flight lock, beam & toast
│   │   │   └── toast.ts            # Shadow DOM toast stack (5 variants, progress bar, dedup, max 3, theme-synced)
│   │   ├── popup/
│   │   │   ├── App.tsx             # 4-tab popup shell, header 1-click profile switcher, theme cycle, status dot
│   │   │   ├── index.html          # Popup HTML shell
│   │   │   └── main.tsx            # React root
│   │   └── welcome/
│   │       ├── App.tsx             # Onboarding page (opened only on fresh install)
│   │       ├── index.html          # Welcome HTML shell
│   │       └── main.tsx            # React root
│   ├── hooks/
│   │   ├── useFormData.tsx         # Central popup state hook synced live with browser.storage.local watchers
│   │   └── useGrabMail.ts          # GrabMail actions + 5s auto-refresh loop (active only while Mail tab is open)
│   ├── lib/
│   │   ├── getActiveForm.ts        # Picks focused form / largest form / <main> / body fallback for SPAs
│   │   ├── grabmail.ts             # GrabMail REST client (domains, mailbox dedup, read, delete)
│   │   ├── http.ts                 # Shared AbortController timeouts (aiChat 25s, aiMetadata 12s, mail 10s)
│   │   ├── rateLimiter.ts          # Sliding-window AI limiter, localhost bypass, 429 Retry-After, mail backoff
│   │   ├── setFieldValue.ts        # Native setter for input/textarea, option matcher for select, InputEvent for contenteditable
│   │   └── storage.ts              # Typed storage schema, defaults, v1.1->v2.0 migration, resolveActiveFillEmail
│   └── utils/
│       ├── formStyle.ts            # Shadow DOM animated border beam overlay (zero layout shift, Scroll/ResizeObserver)
│       ├── getEditableField.ts     # Queries input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]
│       ├── getFieldContext.ts      # Extracts { label, type, options?, isEmailField? } incl. Google Forms aria/listitem
│       ├── getSupportedField.ts    # Filters visible, enabled, non-readonly, non-sensitive, empty fields
│       ├── json.ts                 # parseLLMFieldPayload (strips fences, extracts outermost JSON object safely)
│       ├── markdown.ts             # Untrusted email HTML -> safe Markdown -> AST tokens + URL sanitization
│       ├── prompt.ts               # buildSmartFormPrompt (ACTIVE_PROFILE vs RANDOM_BY_TIMEZONE + locale hints)
│       └── validation.ts           # Input limits, HTML/script markup checks, URL/key/model/email validators
├── agent.md
├── goal.md
├── skills-lock.json
├── tsconfig.json
└── wxt.config.ts
```

*(Legacy v1.1 files `src/ai/gemini.ts`, `src/ai/groq.ts`, `src/components/ConfigForm.tsx`, `src/lib/gemini.ts`, and `src/utils/getFieldMeta.ts` have been removed.)*

---

## 4. Runtime Architecture & Message Flow

```mermaid
flowchart LR
    U["User (Right-click editable / page)"] --> CM["Context Menu: smartform-auto-filler"]
    CM --> BG["Background Worker (background/index.ts)"]
    BG -->|"tabs.sendMessage: get-form-fields"| CS["Content Script (content/index.ts)"]
    CS -->|"getActiveForm -> getEditableField -> supportedField -> getFieldContext"| FC["Indexed Fields (fl_0, fl_1, ...)"]
    CS -->|"Direct email fill if emailToFill & isEmailField"| DOM["Target Page DOM"]
    CS -->|"Shadow DOM Beam + Loading Toast"| DOM
    CS -->|"runtime.sendMessage: process-field-data"| BG
    BG -->|"Tab lock -> Validation -> Rate limiter -> buildSmartFormPrompt"| AI["callAI (OpenRouter / Custom)"]
    AI -->|"JSON string { fl_0: value }"| BG
    BG -->|"status: done / busy / rate_limited / error"| CS
    CS -->|"parseLLMFieldPayload -> sanitizePlainText -> setFieldValue"| DOM
    CS -->|"finally: dismiss toast, unlock WeakSet, remove beam"| DOM
    P["Popup UI (popup/App.tsx)"] -->|"storage.watch + runtime messages"| ST["browser.storage.local"]
    P -->|"grabmail-* (5s auto-poll when Mail tab open)"| BG
```

### Trigger Note
- Filling is currently triggered via the context menu item **`"Fill with SmartForm"`** (`contexts: ['editable', 'page']`).
- The popup Home tab (`FillTab.tsx`) displays status/profile/email/model controls and does not currently have a button triggering `get-form-fields`; however, `content/index.ts` already handles `respondImmediately` and returns structured statuses (`started`, `busy`, `no-form`, `cooldown`, `rate_limited`, `error`, `done`).

### Background RPC Actions (`src/entrypoints/background/index.ts`)
| Action | Purpose |
| --- | --- |
| `process-field-data` | Acquires per-tab lock, validates active provider config, checks rate limit, builds prompt, calls AI, writes `lastFillSummary` |
| `test-provider-connection` | Validates inputs and runs `testProviderConnection` (OpenRouter `/key`, Custom `/models` with `/chat/completions` fallback) |
| `fetch-openrouter-free-models` | Fetches live `:free` / zero-priced catalog from OpenRouter and caches in `local:openrouterFreeModels` |
| `fetch-custom-models` | Calls `{baseUrl}/models` on the configured custom/local endpoint |
| `get-rate-limit-status` | Returns `RateLimitSnapshot` + whether a given `tabId` is locked |
| `grabmail-fetch-domains` | Fetches domains from `grabmail.io/api/v1/domains` |
| `grabmail-poll-now` | Rate-limited poll of `grabmail.io/api/v1/mailbox`, deduplicates in-flight requests, hydrates up to 3 new messages |
| `grabmail-read-message` | Loads single message body, converts HTML to safe Markdown, marks seen |
| `grabmail-delete-message` | Deletes one message via GrabMail API and updates local state |
| `grabmail-clear-inbox` | Deletes up to 10 messages sequentially (stops on `429`) and clears local list |

---

## 5. Storage Schema (`browser.storage.local`)

All keys are centralized in `STORAGE_KEYS` (`src/lib/storage.ts`). `ensureStorageMigrated()` performs a concurrency-safe, non-destructive migration from v1.1 (`schemaVersion: 2`):

| Key | Type | Notes |
| --- | --- | --- |
| `local:schemaVersion` | `number` | Currently `2` |
| `local:installDate` | `string` | ISO string set on fresh install |
| `local:provider` | `'openrouter' \| 'custom'` | Defaults to `'openrouter'` |
| `local:providerConfigs` | `Record<ProviderName, { apiKey, model, baseUrl? }>` | Saved separately per provider (OpenRouter default `openrouter/free`; Custom default `http://localhost:11434/v1`) |
| `local:openrouterFreeModels` | `{ fetchedAt, models }` | Cached OpenRouter `:free` model catalog |
| `local:profiles` | `UserProfile[]` | Max 15 (`INPUT_LIMITS.maxProfiles`). Always includes built-in `prof_random` (`mode: 'random'`, non-deletable) and at least one custom profile |
| `local:activeProfileId` | `string` | Currently active profile ID |
| `local:preferences` | `{ theme, autoFillTempEmail }` | `theme`: `'system' \| 'light' \| 'dark'` |
| `local:mailState` | `GrabMailState` | Persistent `@grabmail.io` address, poll status, backoff timestamps, rate-limit headers, cached messages |
| `local:rateLimitState` | `PersistedRateLimitState` | AI request timestamps, `aiRetryUntil`, `mailLastRequestAt`, `mailLastMailbox`, `mailRetryUntil` |
| `local:lastFillSummary` | `LastFillSummary` | `{ timestamp, tabHost, filledCount, profileName, provider }` |
| `local:apiKey` *(legacy)* | `string` | Migrated once into `providerConfigs.openrouter.apiKey` only if prefix is `sk-or-` |
| `local:userInfo` *(legacy)* | `string` | Migrated once into `prof_default` if no profiles exist |

### Email Resolution Priority (`resolveActiveFillEmail`)
1. **Random profile (`mode: 'random'`):** Uses `grabMailAddress` only if `preferences.autoFillTempEmail` is `true`, otherwise empty (AI invents one).
2. **Custom profile with `useTempEmail: true`:** Uses `grabMailAddress`.
3. **Custom profile otherwise:** Uses `profile.tempEmail` → first email extracted from `profile.userInfo` → fallback to `grabMailAddress`.

---

## 6. AI, Timeouts, Locks & Rate Limiting

### Providers (`src/ai/`)
- **`openrouter`**: `https://openrouter.ai/api/v1`, requires API key (`sk-or-` prefix validated in `utils/validation.ts`), sends `HTTP-Referer` & `X-Title: SmartForm`, falls back automatically if a free model rejects `response_format: { type: "json_object" }`, maps `400/401/402/404/429` to actionable messages.
- **`custom`**: OpenAI-compatible BYOK/local endpoint (`normalizeOpenAICompatibleBaseUrl` strips trailing `/chat/completions` and `/models`). API key is **optional** (for Ollama/LM Studio). Falls back if `response_format` is unsupported.

### Shared Timeouts (`src/lib/http.ts`)
- `API_TIMEOUT_MS.aiChat`: `25s`
- `API_TIMEOUT_MS.aiMetadata`: `12s`
- `API_TIMEOUT_MS.mail`: `10s`

### Rate Limiter (`src/lib/rateLimiter.ts`)
Constants are internal (not user-configurable):
- **Cloud AI:** `4s` minimum cooldown, `10 req/min` sliding window, honors `429` `Retry-After` (bounded `3s–120s`).
- **Local AI (`localhost`, `127.0.0.1`, `::1`, `.local`):** Rate limiter bypassed.
- **GrabMail:** `5s` min auto-poll gap, `3s` min manual refresh gap, in-flight poll dedup in `src/lib/grabmail.ts`, exponential backoff (`5s → 10s → 20s → 40s`, capped `120s` with `Retry-After`).

### Duplicate-Click & Refill Locks
- **Content script (`content/index.ts`):** `inFlightForms` (`WeakSet<HTMLElement>`) blocks concurrent fills on the same form; `recentSignatures` map enforces `4s` refill cooldown per path + form + field signature.
- **Background (`background/index.ts`):** `activeTabLocks` (`Map<tabId, TabFillLock>`, stale timeout `45s`) released in `finally`, on `tabs.onRemoved`, and on `tabs.onUpdated` (`status === 'loading'`).

---

## 7. Security, UI System & Notable Caveats

### Safety & Sanitization
- **Input validation (`src/utils/validation.ts`):** Enforces lengths, blocks HTML/script/control chars on profile names/data/emails/URLs/keys/model IDs/GrabMail local parts.
- **Email rendering (`src/utils/markdown.ts` + `src/components/MarkdownBody.tsx`):** Strips `<script>`, `<style>`, images/tracking pixels, and arbitrary tags; converts safe HTML structure to Markdown and AST tokens rendered strictly with React elements. Only `http://` and `https://` links are preserved (`rel="noopener noreferrer"`).
- **LLM output (`src/utils/json.ts`):** Strips code fences, extracts the outermost balanced JSON object, coerces primitives to strings, then passes every filled value through `sanitizePlainText`.
- **Sensitive fields (`src/utils/getSupportedField.ts`):** Skips `password`, `file`, `hidden`, `submit`, `button`, `checkbox`, `radio`, `color`, card/CVV/password autocomplete tokens and matching name/id patterns.

### Design System & Overlays
- **Popup shell:** `400px × 580px` (`max-height: 590px`), 4 tabs (`Home`, `Profiles`, `Mail`, `Settings`), CSS custom properties (`--sf-*`) in `src/assets/style.css` supporting `system`, `light`, and `dark` themes (`data-theme` attribute).
- **Font:** `Roboto Variable` (`@fontsource-variable/roboto`), `tabular-nums`, cobalt accent `#2563eb` (light text `#1d4ed8`, dark text `#8fb7ff`).
- **Shadow DOM Overlays:**
  - `src/entrypoints/content/toast.ts` (`#__smartform_toast_host__`): 5 types (`success`, `error`, `info`, `loading`, `warning`), dedup, max stack 3, close button, progress drain bar, theme-synced, `prefers-reduced-motion` aware.
  - `src/utils/formStyle.ts` (`#__smartform_beam_host_*`): Fixed `pointer-events: none` rotating conic-gradient border beam + pill anchored via `getBoundingClientRect()`, `ResizeObserver`, and `rAF` scroll/resize listeners. Zero layout shift on host forms.

### Current Caveats (Things Agents Should Know)
1. **Unchecked `JSON.parse(response.rawBody)` on HTTP `200`:** Both `src/ai/openrouter.ts` and `src/ai/custom.ts` parse `response.rawBody` without a `try/catch` (if a gateway returns HTML/plain text with status `200`, it throws into the generic background catch).
2. **GrabMail domain & alias locked during hydration:** `ensureStorageMigrated()` and `getMailState()` in `src/lib/storage.ts` currently pin `domain: 'grabmail.io'`, `availableDomains: ['grabmail.io']`, and `useAliasForAutofill: false`. Update those hydration lines intentionally if re-enabling multi-domain or stealth alias selection.
3. **Mail auto-refresh lifecycle:** GrabMail polls every `5s` **only while the popup's Mail tab is mounted** (`useGrabMail` `autoRefresh: activeTab === 'mail'`). There is no background alarm polling while the popup is closed.
4. **No popup "Fill Form" button yet:** Triggering fill from the popup UI would be an addition on top of `FillTab.tsx` (content script already supports it).
5. **No dedicated OTP extractor UI:** `MailTab.tsx` displays the full safe Markdown email reader; automatic OTP regex extraction/copy badge is not yet implemented.
6. **Unused dependency check:** `react-hot-toast` is still listed in `package.json` even though popup/content currently use inline notices and the Shadow DOM toast.

---

## 8. Installed Project Skills (`.agents/skills/`)

Consult the relevant skill `SKILL.md` before doing UI, copy, accessibility, or comment cleanup work:
- **UI & Design:** `frontend-design`, `design-taste-frontend`, `ui-ux-pro-max`
- **Quality & Hygiene:** `antislop`, `antislop-ui`, `antislop-human`, `antislop-copywriting`, `antislop-layoutmobile`, `antislop-code`, `antislop-pixel`

*(Tracked in [skills-lock.json](file:///home/dhirajarya/Documents/Coding/smartform/skills-lock.json).)*

---

## 9. Rules for Agents (DO / DO NOT)

### DO
- Read the target files and this guide before editing; keep changes strictly scoped.
- Keep all credentials, profiles, and cached mail metadata in `browser.storage.local` via `src/lib/storage.ts`.
- Use `@/` path aliases and `src/utils/validation.ts` for any user-editable input.
- Wrap all network calls in `withRequestTimeout` (`src/lib/http.ts`) and keep `try / finally` around locks, loading states, toasts, and beams.
- Mount any host-page UI inside a Shadow DOM root with `all: initial` and `pointer-events: none` (except interactive buttons).
- Honor `prefers-reduced-motion` and keep `data-theme` (`system`/`light`/`dark`) working across popup, welcome, toast, and beam.
- Render untrusted email/LLM text only via React escaping, `textContent`, or `utils/markdown.ts` + `MarkdownBody.tsx`.
- Keep changes compatible with both Chrome MV3 and Firefox MV2.
- Verify with `bun run compile` and `bun run build` (plus `bun run build:firefox` when touching manifest/background/permissions).

### DO NOT
- **Do NOT auto-submit forms** or click submit buttons.
- **Do NOT fill sensitive/unsupported fields:** `hidden`, `disabled`, `readonly`, `password`, `file`, or payment/card inputs.
- **Do NOT introduce a backend, telemetry, analytics, or `.env` secret requirements.**
- **Do NOT log API keys, auth headers, or private user profile data.**
- **Do NOT inject global CSS** or mutate host form `border`, `padding`, `margin`, or `border-radius`.
- **Do NOT use `innerHTML` or `dangerouslySetInnerHTML`** on email or AI content.
- **Do NOT run unbounded polling loops** inside the MV3 service worker.
- **Do NOT bypass provider rate limits** or auto-switch users from `:free` OpenRouter models to paid models.
- **Do NOT block `http://localhost` / `http://127.0.0.1` / `.local`** endpoints in custom BYOK validation.
- **Do NOT open `/welcome.html` on extension updates** — only when `details.reason === 'install'`.
- **Do NOT break v1.1 → v2.0 storage migration** or allow deleting the built-in `prof_random` / last remaining profile.

---

## 10. Pre-Finish Checklist

- [ ] Changes stay scoped to the request and follow `src/lib/storage.ts` / `src/utils/validation.ts` patterns.
- [ ] Locks, toasts, and beam overlays are always released in `finally`.
- [ ] No secrets/PII logged, no `innerHTML` / `dangerouslySetInnerHTML`, no new global CSS leaks.
- [ ] `bun run compile` passes with zero errors.
- [ ] `bun run build` succeeds (and `bun run build:firefox` if manifest/background/permissions changed).
- [ ] Both light and dark themes (and `prefers-reduced-motion`) remain clean for UI edits.
