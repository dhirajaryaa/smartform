<p>
  <img src="./public/logo.svg" width="56" height="56" alt="SmartForm logo" />
</p>

# SmartForm v2.0 – AI-Powered Smart Form Auto Filler

> Privacy-first AI form filler with multi-profile switching, built-in GrabMail temp email inbox, OpenRouter free models, and local BYOK endpoints.

**Version:** `2.0.0` · **Browsers:** Chrome (MV3) & Firefox (Gecko)

---

## 🎬 Demo

📺 [Watch Demo on YouTube](https://www.youtube.com/watch?v=Wan9QWfXF-Y&feature=youtu.be)

---

## ✨ What's New in v2.0

### 👤 Multi-Profile Management
* Create, edit, duplicate, and delete multiple local personas (e.g., Work, Personal, QA Testing)
* Switch active profiles in **1 click** from the popup header pill
* Built-in **Random Data** mode generates fresh, timezone-aware realistic details on every fill
* Non-destructive migration from v1.1 `local:userInfo` and `local:apiKey` storage

### 🤖 AI Providers (Free & Local BYOK)
* **OpenRouter Free:** Defaults to `openrouter/free`, includes a curated `:free` model list, live `:free` catalog refresh, custom model ID support, and automatic fallback for models without JSON mode
* **Custom / Local (OpenAI-compatible):** Connect **Ollama** (`http://localhost:11434/v1`), **LM Studio** (`http://localhost:1234/v1`), or any `/chat/completions` endpoint with an optional API key, `/models` discovery, and **Test connection**
* Per-provider settings stay saved separately when switching providers

### 📧 Built-In GrabMail Temp Email Inbox
* Persistent `@grabmail.io` address (random or custom username in Settings)
* **Auto-fill email** toggle inserts your GrabMail address directly into detected email fields without calling the AI
* Built-in **Mail** inbox tab with 5-second auto-refresh while open, manual refresh, message reader, and delete/clear controls
* Untrusted HTML emails are converted to sanitized Markdown before rendering (zero raw `innerHTML`)

### 🎨 Redesigned UI & In-Page Overlays
* **4-tab popup:** Home, Profiles, Mail, and Settings with a **dark-only** interface (theme toggle removed in v2.0)
* **Onboarding welcome page:** Opens automatically on fresh install and from Settings
* **Shadow DOM active form beam & toast stack:** Smooth border beam and status toasts isolated from host-page CSS with zero layout shift and `prefers-reduced-motion` support
* **Keyboard-friendly navigation:** Arrow keys, Home, and End switch popup tabs; visible focus states throughout

### 🛡️ Safety, Locks & Rate Limiting
* Never auto-submits forms; never fills hidden, disabled, readonly, already-filled, `password`, `file`, or payment/card fields
* Per-tab and per-form in-flight locks plus a 4-second refill cooldown prevent duplicate triggers
* Built-in client-side rate limiter (cooldown, sliding-window cap for cloud AI, `429` `Retry-After` backoff, and GrabMail poll backoff; bypassed for `localhost` endpoints)

---

## 🚀 How to Use

1. Click the **SmartForm** icon in your browser toolbar.
2. In **Settings**, choose **OpenRouter Free** (add your OpenRouter key) or **Custom / Local** (e.g., Ollama / LM Studio base URL + model ID), then click **Test connection**.
3. In **Profiles**, pick **Random Data** or customize your own profile details.
4. Open any web form, **right-click** on a field or page, and choose **Fill with SmartForm**.

> **Local Ollama tip:** If browser extension requests are blocked by CORS, start Ollama with `OLLAMA_ORIGINS=*`.

---

## ⚠️ Form & Google Forms Support

SmartForm detects native `input` (`text`, `email`, `tel`, `number`, `url`, `date`), `textarea`, `select`, `contenteditable`, and `[role="textbox"]` elements, as well as form-less SPAs and **Google Forms** (~80% support for short answer, paragraph, and aria-labeled questions). Complex custom widgets or multi-step validation may still need manual review.

---

## 🔒 Privacy First

* **No backend, no database, no analytics, and no telemetry**
* Profiles, provider configs, API keys, and GrabMail state live strictly in `browser.storage.local`
* Only the active profile and current form's empty field labels are sent to your chosen AI endpoint
* See [env.sample](./env.sample) for the `browser.storage.local` key layout (no `.env` variables required)

---

## 🛠 Tech Stack

* **WXT** (`wxt` + `@wxt-dev/module-react`)
* **React 19** & **TypeScript**
* **Tailwind CSS v4**
* **Pikaicons** (`@pikaicons/react`, `@pikaicons/core-free`)
* **OpenRouter**, **OpenAI-compatible Local/BYOK**, & **GrabMail API**

---

## 📦 Installation

### Install from Release

1. Download the release ZIP for your browser:
   * Chrome / Chromium: `smart-form-filler-2.0.0-chrome.zip`
   * Firefox: `smart-form-filler-2.0.0-firefox.zip`
2. Extract the archive.
3. For Chrome/Chromium: open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
4. For Firefox: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json` inside the extracted folder (or submit the Firefox ZIP to AMO for a signed install).

### Build from Source

```bash
bun install

# Development
bun run dev            # Dev mode (Chrome)
bun run dev:firefox    # Dev mode (Firefox)

# Type-check
bun run compile        # tsc --noEmit

# Production builds
bun run build          # Chrome MV3 -> dist/chrome-mv3
bun run build:firefox  # Firefox MV2 -> dist/firefox-mv2

# Release packages
bun run zip            # -> dist/smart-form-filler-2.0.0-chrome.zip
bun run zip:firefox    # -> dist/smart-form-filler-2.0.0-firefox.zip (+ sources zip)
```

*(Scripts also work with `pnpm`.)*

---

## 📄 License

MIT License
