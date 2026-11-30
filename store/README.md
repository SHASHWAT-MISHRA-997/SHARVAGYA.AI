# Microsoft Store package — SHARVAGYA.AI

SHARVAGYA.AI ships to the Microsoft Store as a **Progressive Web App (PWA)** wrapped in an
MSIX package. Everything the package needs from the app itself is already in place and tested:

| Requirement | Where | Status |
|---|---|---|
| Web app manifest (name, icons, shortcuts, screenshots, launch handler) | `frontend/public/manifest.json` | Edge reports 0 manifest errors, 0 installability errors |
| Service worker | `frontend/public/sw.js` | Registered for scope `/`. Caches **only** the offline page, never live data |
| Offline page | `frontend/public/offline.html` | Shown when the server cannot be reached; app recovers automatically |
| Maskable + standard icons | `frontend/public/icon-*.png`, `icon.svg` | 192, 512, maskable 512, Apple 180 |
| Windows tile images | `store/assets/` | StoreLogo, Square44x44 (+targetsize-256), Square150x150, Wide310x150, LargeTile, SplashScreen — 1x and 2x |
| Store listing images | `store/assets/listing-*`, `store/screenshots/` | App icon 300×300, box art 1080×1080, hero 1920×1080, 6 screenshots 1920×1080 |
| Privacy policy | `/privacy` page in the app | Covers account data, AI memory and the Groq AI provider |

## What still needs you (cannot be done from this machine)

1. **Public HTTPS hosting.** A Store PWA loads from a real domain (for example
   `https://app.sharvagya.ai`). `localhost` cannot be packaged. Deploy the Docker stack behind
   HTTPS first (see `PRODUCTION_DEPLOYMENT.md`).
2. **Google sign-in origin.** In Google Cloud Console → APIs & Services → Credentials → your
   OAuth client, add the production domain (and `http://localhost:8080` for local use) under
   *Authorized JavaScript origins*. Today Google rejects `http://localhost:8080`
   ("The given origin is not allowed for the given client ID").
3. **Partner Center account** at <https://partner.microsoft.com/dashboard> (your own Microsoft
   account; registration and any fee are shown there).

## Submission steps

1. Partner Center → **Apps and games → New product → MSIX or PWA app** → reserve the name
   **SHARVAGYA.AI**.
2. Open the product → **Product management → Product identity**. Copy *Package/Identity/Name*,
   *Package/Identity/Publisher* and *Package/Properties/PublisherDisplayName*.
3. Go to <https://www.pwabuilder.com>, enter the production HTTPS URL, then **Package for
   stores → Windows**. Paste the three identity values from step 2. Optionally upload the
   images from `store/assets/` to replace the generated ones. Download the package zip
   (`.msixbundle` + `.classic.appxbundle`).
4. Install the test package locally from the zip (PWABuilder includes the install script) and
   run the release checklist below on it.
5. Partner Center → **Start your submission**:
   - **Pricing and availability:** Free.
   - **Properties:** Category *Business* (secondary: *News & weather*); privacy policy URL
     `https://<your-domain>/privacy`; support URL `https://<your-domain>/support`.
   - **Age ratings:** complete the IARC questionnaire (no violence, user interaction via AI
     chat, shares no location).
   - **Packages:** upload both bundles from step 3.
   - **Store listings:** use the text below and the images in `store/`.
6. Submit for certification.

## Release checklist (run on the installed package before submitting)

- [ ] Sign up, sign in, sign out, forgot password → email → reset link works once only
- [ ] Google sign-in completes (after step 2 above)
- [ ] Dashboard, Events, Alerts, Analytics, Manage, About open with no error toasts
- [ ] "Open official source" and "Open in Google Maps" open the correct pages
- [ ] Language switch changes every page; Urdu and Arabic show right-to-left
- [ ] AI assistant answers with sources; remembers a fact after restart of the app
- [ ] Disconnect network → offline page; reconnect → app recovers
- [ ] Window resize from 360 px to full screen: no horizontal scroll, no overlap

## Store listing text

**Name:** SHARVAGYA.AI

**Short description (≤ 100 chars):**
Live global risk intelligence from verified official sources, with alerts and an honest AI.

**Description:**

SHARVAGYA.AI is a real-time risk monitor that only trusts verified, official sources.

Every event comes from an official feed: USGS earthquakes, GDACS disaster alerts,
NASA EONET natural events, UN News and the CISA list of exploited vulnerabilities.
Every link is checked against its real domain, so look-alike and phishing sites are filtered out.
Records without a verifiable source are marked clearly, never presented as fact.

Features:
• Live world map of verified events, refreshed automatically every few minutes
• Country Risk Index and convergence signals computed from recent verified events
• Alerts and saved watchlists for the places and event types you follow
• One-click links to the official source and the exact location in Google Maps
• Daily briefing of the last 24 hours, with every point linked to its official source
• Country profiles with a 3D globe, UNHCR displacement figures and NASA satellite fire detections
• Fact check: see what professional fact-checkers have published about a claim
• Telegram alerts for high and critical events, which you can pause or stop at any time
• AI assistant that cites its sources and says so when it does not know
• Assistant memory you control: view, delete or clear what it remembers at any time
• 27 languages, including 14 Indian languages, with right-to-left support
• Dark and light themes

SHARVAGYA.AI is free. It shows no ads and does not sell your data.

**Keywords:** risk intelligence, earthquake alerts, disaster monitoring, world events, OSINT,
crisis map, verified news

**Copyright:** © 2026 Shashwat Mishra

## Regenerating the images

- Screenshots: run the app (`docker compose up -d`), then capture pages at 1920×1080.
  The three used by the manifest live in `frontend/public/screenshots/`.
- Tile images are rendered from `frontend/public/icon.svg`; keep that file as the single
  source of the logo.
