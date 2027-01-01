# goal.md — SmartForm v2.0 Product Goals & Roadmap

This document turns the project's raw feature ideas into clear, scoped goals, explicit **non-goals (what NOT to do)**, and verifiable acceptance criteria. Always cross-check [agent.md](file:///home/dhirajarya/Documents/Coding/smartform/agent.md) for codebase rules and constraints.

---

## Vision

Evolve **SmartForm** from a single-config context-menu form filler (v1.1.0) into a polished, safe, multi-profile AI form-filling extension (v2.0) with:
1. One-click **multi-profile management** from the popup
2. Optional **GrabMail temp mail** integration with auto-email insert and **5s OTP polling**
3. **OpenRouter free models** support
4. **BYOK custom endpoint & model** support (including local LLMs like Ollama / LM Studio)
5. **Rate limiting & anti-misuse** for both AI calls and mail polling
6. **Duplicate-click / in-flight lock** on Fill Form actions
7. **Complete UI redesign** (Popup, Shadow DOM Toast, Welcome page, and Active Form Beam animation)

---

## Phase 0 — Stabilize Current Codebase (Prerequisite)

Fix known v1.1 bugs before layering new features (see `agent.md` §5):

- [ ] Import `removeFormActiveStyle` in `src/entrypoints/content/index.ts` and wrap the fill lifecycle in `try / finally`.
- [ ] Parse LLM JSON safely once (strip markdown code fences, `try/catch`, validate object shape).
- [ ] Fix broken `ConfigFormValue` import and storage typing in `src/hooks/useFormData.tsx`.
- [ ] Register context menu safely inside `onInstalled` (or recreate cleanly without duplicate-ID warnings).
- [ ] Rename `modal` → `model` in `src/ai/providers.ts` and pass resolved config into `callAI(...)`.
- [ ] Propagate real, sanitized error messages from background to content/popup UI.
- [ ] Fix `contenteditable` / `[role="textbox"]` mismatch (either properly support in `getFieldContext` + `setFieldValue`, or exclude cleanly in `supportedField`).
- [ ] Fix duplicate `detectParentLabel(el)` in `src/utils/getFieldContext.ts`.
- [ ] Fix `ConfigForm` default provider state and provider-specific helper text.
- [ ] Remove dead files (`src/lib/gemini.ts`, `src/utils/getFieldMeta.ts`) once confirmed unused.
- [ ] Verify `pnpm compile` and `pnpm build` pass cleanly.

**Do NOT:** Mix unrelated feature rewrites into Phase 0 bug fixes.

---

## Feature 1 — Multi-Profile Management (Popup UI)

### What to Build
- Manage multiple user profiles locally in `browser.storage.local`:
  - **Create**, **edit**, **rename**, **duplicate**, and **delete** profiles.
  - **One-click select** active profile directly from the popup UI.
  - Show a clear active profile indicator/badge at the top of the popup.
- Each profile contains:
  - `id`, `name`, `updatedAt`
  - `userInfo` (free-text persona/details sent to AI)
  - Optional `tempEmail` (linked GrabMail address if assigned)
  - Optional visual tag (accent color or short icon/emoji)
- **Migration:** Automatically migrate legacy `local:userInfo` into a default profile on upgrade so no existing data is lost.
- Delete guard: Prevent deleting the last remaining profile (or fall back cleanly to an empty default state with confirmation).

### What NOT to Do
- No cloud sync, user accounts, or external backup services.
- No sending inactive profiles' data to AI providers — only send the currently active profile.

### Acceptance Criteria
- Switching active profile takes 1 click in the popup and immediately applies to the next Fill Form call.
- Profiles persist across browser restarts.
- Existing `local:userInfo` migrates cleanly into Profile 1.

---

## Feature 2 — Temp Mail (GrabMail) + Auto-Add Email + 5s OTP Polling

### What to Build
- Integrate **GrabMail** (`https://grabmail.io/api/v1`, keyless public domains — verify exact live response schema & domain list before coding):
  - List available domains: `GET /api/v1/domains` (with safe fallback)
  - Poll inbox: `GET /api/v1/mailbox?address=<email>&limit=20`
  - Read message: `GET /api/v1/message/{id}?mailbox=<email>`
  - Optional delete message: `DELETE /api/v1/message/{id}?mailbox=<email>`
  - *(Verify whether `host_permissions` needs anything beyond `<all_urls>` or if optional bearer token support for paid tiers is desired.)*
- **Generate & Auto-Add Email:**
  - Generate a random/custom temp address (optionally tied to the active profile).
  - One-click Copy email button.
  - Optional toggle: auto-insert the active temp email into detected email inputs during form fill (without needing an LLM guess).
- **5-Second OTP Polling & Display:**
  - Poll the active temp mailbox every **5 seconds** while an active polling session is running.
  - Extract likely OTP / verification codes from subject and plain-text body (e.g., 4–8 digit codes near keywords like `OTP`, `code`, `verify`, `pin`, `passcode`), plus display sender, subject, timestamp, and snippet.
  - Show polling status (`Waiting…`, countdown to next check, `OTP found`, `Paused`, `Rate limited`) and a **one-click Copy OTP** button (+ optional insert into active OTP/code input).
  - **Auto-stop safety:** Automatically pause polling after a configurable timeout (e.g., 5–10 min) or once a new OTP arrives (with one-click Resume / Refresh Now).
- **Security:** Render email subjects/bodies as plain text only. Never inject raw email HTML into the DOM.

### What NOT to Do
- **Do NOT** poll forever in the background with an unbounded loop or bare `setInterval` inside a sleeping MV3 worker.
- **Do NOT** send email contents to the AI provider unless explicitly requested.
- **Do NOT** auto-click verification links or bypass CAPTCHAs.
- **Do NOT** silently hammer GrabMail on errors — honor backoff (see Feature 5).

### Acceptance Criteria
- User can generate a GrabMail address, copy/auto-fill it into a form email field, start OTP polling, receive an OTP checked every 5s, see it clearly in UI, and copy it in 1 click.
- Polling stops cleanly when paused, timed out, or disabled.
- Malformed/HTML emails cannot execute scripts or break popup layout.

---

## Feature 3 — OpenRouter Free Models

### What to Build
- Add `openrouter` provider using the OpenAI-compatible API (`https://openrouter.ai/api/v1/chat/completions`).
- Provide a curated list of OpenRouter `:free` models (and optionally fetch available `:free` models from OpenRouter's models endpoint with static fallback + manual model override).
- Include standard optional headers (`HTTP-Referer`, `X-Title: SmartForm`).
- Handle free-tier quirks gracefully:
  - Some free models ignore/reject `response_format: { type: "json_object" }` or wrap JSON in markdown fences — fall back cleanly and parse with the safe JSON extractor.
  - Clear error messages for `401`, `402`/`404` (model removed), and `429` (rate limit).

### What NOT to Do
- Do NOT auto-switch to paid OpenRouter models behind the user's back.
- Do NOT hardcode a single brittle free model ID without letting the user switch/override it.

### Acceptance Criteria
- User can pick OpenRouter, enter their key, select a `:free` model (or enter one), and fill a form successfully.

---

## Feature 4 — BYOK: Custom Endpoint & Model (Local & Self-Hosted)

### What to Build
- Add a **Custom / Local (OpenAI-compatible)** provider mode with fields for:
  - **Base URL / Endpoint** (e.g., `http://localhost:11434/v1` for Ollama, `http://localhost:1234/v1` for LM Studio, vLLM, LiteLLM, etc.)
  - **Model ID** (free-text input, plus optional "Fetch Models" button via `GET {baseURL}/models`)
  - **API Key** (optional! Local servers like Ollama typically require no key)
- **Per-provider persistence:** Store config per provider (`groqai`, `gemini`, `openrouter`, `custom`) so switching providers never overwrites saved keys/endpoints.
- **Test Connection** button that sends a tiny lightweight check and reports latency / clear error (e.g., CORS, connection refused, wrong path, 401).
- Normalize trailing slashes cleanly when constructing `{baseURL}/chat/completions`.

### What NOT to Do
- Do NOT require a non-empty API key for the `custom` provider.
- Do NOT reject `http://localhost` or `http://127.0.0.1` URLs (only validate URL format strictly).
- Do NOT route user requests through any developer-owned proxy server.

### Acceptance Criteria
- A user running Ollama/LM Studio locally can configure endpoint + model with an empty API key, click Test Connection, and fill a form with zero external cloud calls.
- Switching between Groq, Gemini, OpenRouter, and Custom preserves each provider's key/model/endpoint.

---

## Feature 5 — Rate Limiting & Anti-Misuse (AI Gateway & Mail)

### What to Build
- Implement a centralized, client-side rate limiter in the background service layer covering both **AI Gateway** and **Temp Mail**:
  - **AI requests:**
    - Minimum cooldown between requests (e.g., default `3s`, configurable if helpful).
    - Sliding-window cap (e.g., default `10 requests/min`, soft daily warning/cap optional).
    - Honor HTTP `429` + `Retry-After` header with exponential backoff and clear countdown shown in UI.
    - Note: allow a slightly relaxed/optional bypass option for `localhost` custom endpoints only if appropriate (default safe).
  - **Temp Mail (GrabMail) requests:**
    - Enforce minimum `5s` gap between polls (prevent manual spam clicks too; e.g., manual refresh still respects a short cooldown).
    - Deduplicate concurrent/overlapping mail requests for the same mailbox.
    - Exponential backoff on `429` / `5xx` / network failure (e.g., 5s → 10s → 20s → 40s, capped, auto-pause after consecutive failures).
- Show clear user-facing feedback (`"Rate limited — try again in 8s"`) in popup and toast.

### What NOT to Do
- Do NOT build retry storms or auto-retry failed requests indefinitely.
- Do NOT attempt to evade upstream API rate limits (no proxy rotation, no spoofing, no key cycling).
- Do NOT swallow `429` responses behind generic `"Fail to call LLM"` messages.

### Acceptance Criteria
- Bursting AI fill triggers or manual mail refreshes gets cleanly throttled with remaining wait time displayed.
- HTTP `429` responses trigger backoff and surface a readable countdown message.

---

## Feature 6 — Duplicate-Click / In-Flight Lock ("Fill Form")

> Raw requirement: *"mitple time click not go same file if mutple time click fill form button"* — prevent duplicate triggers, repeated AI calls, or re-filling the exact same form while a request is already in progress.

### What to Build
- **Popup "Fill Form" button:**
  - Add a primary **"Fill Form"** action button right in the popup (in addition to the context menu).
  - Disable immediately on click and show a clear loading state while in flight.
  - Debounce rapid double-clicks.
- **Background + Content script in-flight lock:**
  - Track active fill jobs keyed by `tabId` + form signature (e.g., form element ref / URL + field snapshot hash).
  - Ignore duplicate `get-form-fields` or `process-field-data` requests for the same active job while running (return `{ status: "busy" }` and optionally show an `"Already filling this form..."` info toast).
  - Prevent accidental duplicate fills of the same unchanged payload within a short cooldown window unless the user explicitly asks to retry/refill.
  - Always release the lock in `finally` (and on timeout / tab close / navigation) so the button never deadlocks.
- **File inputs safety:** Keep `input[type="file"]` strictly ignored in `supportedField.ts` so nothing ever touches or re-uploads files.

### What NOT to Do
- Do NOT leave the UI stuck in `"Filling…"` if the tab closes, reloads, or the LLM times out.
- Do NOT block filling a form in Tab B just because Tab A is currently filling (lock must be scoped per tab/form).

### Acceptance Criteria
- Rapidly clicking "Fill Form" 5 times fires **exactly 1** AI request and fills fields **once**.
- If the request errors or times out, the lock clears immediately and the user can retry.
- Different tabs can still fill independently (subject to global AI rate limit).

---

## Feature 7 — Full UI Redesign (Popup, Toast, Welcome Page, Active Form Beam)

### Approach
- Before coding UI, invoke/consult available design skills and define cohesive design tokens (palette, spacing, radii, typography, dark/light surfaces, focus rings, motion timing).
- Keep the popup crisp, fast, and uncluttered (fixed comfortable width ~`380px–420px`, clean height, scrollable sections without awkward `min-h-screen` overflow).

### Surfaces to Redesign
1. **Popup UI (`src/entrypoints/popup/`)**
   - Header: Brand mark, active profile pill (one-click switch), quick status dot (provider ready / missing key / rate-limited).
   - Primary action: Prominent **"Fill Form"** button with loading/locked/cooldown states.
   - Clean tab/navigation structure (e.g., **Fill / Profiles / Mail / Settings**):
     - **Profiles:** List, one-click activate, add/edit/duplicate/delete.
     - **Mail (GrabMail):** Generate/assign temp email, copy, auto-fill toggle, 5s polling control + countdown, latest OTP card with one-click copy.
     - **Settings:** Provider selector (Groq, Gemini, OpenRouter Free, Custom/Local), per-provider API key/model/endpoint, Test Connection, Rate limit summary, link to Welcome guide & author links.
2. **In-Page Toast UI (`src/entrypoints/content/toast.ts`)**
   - Render inside a **Shadow DOM** container (immune to host-page CSS resets).
   - Support variants: `success`, `error`, `info`, `loading`, `warning` (rate limit).
   - Add icon, subtle auto-dismiss progress bar, close button, dedup identical consecutive messages, and max stack cap (e.g., 3).
   - Accessible (`role="status"` / `aria-live="polite"`).
3. **Welcome / Onboarding Page (`src/entrypoints/welcome/`)**
   - Unlisted WXT HTML page opened automatically **only on fresh install** (`details.reason === "install"`).
   - Concise step-by-step setup: (1) Choose AI provider (Cloud or Local BYOK), (2) Create first profile, (3) Optional GrabMail temp mail tip, (4) How to trigger SmartForm (popup button or right-click).
   - Link back to it from Settings ("Help / Setup Guide").
4. **Active Form Beam Animation (`src/utils/formStyle.ts`)**
   - Replace the layout-shifting `border: 4px solid #007bff; padding: 6px;` with a sleek **animated border beam overlay** rendered inside a Shadow DOM container anchored via `form.getBoundingClientRect()`:
     - `position: fixed`, `pointer-events: none`, high `z-index`, zero layout shift on the host form.
     - Smooth traveling gradient beam around the form border while the AI call is active, plus optional tiny status pill (`"SmartForm filling…"`).
     - Tracks scroll/resize smoothly (`rAF` + `ResizeObserver` / scroll listener) and cleans up all listeners & nodes in `finally`.
     - Respects `prefers-reduced-motion` (shows calm static glowing border instead).

### What NOT to Do
- Do NOT inject global CSS rules onto target websites.
- Do NOT mutate host form `border`, `padding`, `margin`, or `border-radius`.
- Do NOT open the welcome page on every extension update or browser restart.
- Do NOT bloat the popup with unnecessary dependencies or heavy animations that slow opening.

### Acceptance Criteria
- Popup, Toast, Welcome page, and Active Form Beam share one cohesive visual identity.
- Host-page layout does not jump by a single pixel when the beam animation starts or stops.
- Beam and toast render cleanly on both light and dark websites (including Google Forms).

---

## Global Non-Goals (Out of Scope for v2.0)

- No backend server, hosted AI proxy, or paid SaaS layer.
- No cloud sync, authentication, or team sharing.
- No automatic form submission.
- No automated file uploads (`input[type="file"]`).
- No CAPTCHA solving or anti-bot bypassing.
- No telemetry, usage analytics, or third-party tracking scripts.
- No filling password fields or payment/credit-card forms automatically.

---

## Recommended Implementation Order

1. **Phase 0:** Stabilize existing bugs & cleanup (`agent.md` §5).
2. **Feature 6:** In-flight lock & popup Fill Form trigger foundation (prevents duplicate calls while testing everything else).
3. **Feature 3 & 4:** Unified provider config (per-provider storage, `model` fix, OpenRouter Free, Custom/BYOK + Test Connection).
4. **Feature 5:** Centralized rate limiter (AI gateway + mail + `429` handling).
5. **Feature 1:** Multi-profile storage, migration, and CRUD logic.
6. **Feature 2:** GrabMail client, OTP parser, 5s bounded polling & auto-fill email toggle.
7. **Feature 7:** Full UI redesign (design tokens → Welcome page → Popup UI → Shadow DOM Toast → Active Form Beam animation).
8. **Verification:** `pnpm compile`, `pnpm build`, `pnpm build:firefox`, manual Chrome/Firefox smoke tests across native HTML forms, Google Forms, and a local Ollama/LM Studio endpoint.

---

## Open Decisions to Confirm When Building

1. **GrabMail tier/domains:** Confirm keyless public domain usage on `grabmail.io` vs. optional API key field for custom/paid GrabMail accounts.
2. **OTP auto-fill behavior:** Auto-copy + show prominently in UI only, or also offer a toggle to auto-insert into detected OTP fields?
3. **Duplicate-click note:** Confirm whether *"not go same file"* solely means preventing duplicate Fill Form triggers/requests (current scope) — automated `input[type="file"]` handling stays out of scope.
4. **Default OpenRouter free model(s):** Confirm preferred default `:free` model IDs at implementation time (since OpenRouter rotates free catalog entries).
5. **Default rate limits:** Confirm default AI cooldown/RPM (proposed: 3s cooldown, 10 req/min; mail poll: 5s min interval, 10 min auto-pause).
6. **UI aesthetic direction:** Preferred theme (e.g., sleek dark default, light/system toggle, accent color palette) before running the Feature 7 redesign.
