# AUTOMATE_JOB_FILL_Extension

**AutoFillBot** (v1.0.1) is a privacy-first Chrome and Edge extension (Manifest V3) that extracts verified candidate details from PDF/DOCX resumes, detects job application form fields across modern ATS portals, fills empty fields non-destructively, continuously autosaves answers locally, and restores drafts if a portal session expires.

> **Safety guarantee:** AutoFillBot never auto-submits applications, never overwrites answers you have already entered, and strictly excludes passwords, OTPs, verification codes, CAPTCHAs, payment details, and legal consent checkboxes.

See [docs/NON_DESTRUCTIVE_AUTOFILL.md](docs/NON_DESTRUCTIVE_AUTOFILL.md) for the full architecture, safety rules, and compatibility boundaries.

---

## Features

- **Interactive Visual Analytics Dashboard**: Built-in `Analytics` console showing total applied, unique companies covered, active days & current streak, fields autofilled/saved, daily Bar/Trend chart with hover tooltips, hiring portal donut chart, company ranking, 12-week activity heatmap, weekday distribution, cross-filtering, searchable timeline log, and formula-safe CSV export. Duplicate entries for the same company are automatically hidden unless a different job is applied for that company.
- **Local Resume Parsing**: Extracts contact info, education, work experience, internships, projects, categorized skills, and certifications from `.pdf` (`pdfjs-dist`) and `.docx` (`mammoth`) files directly in your browser.
- **Non-Destructive Current-Step Autofill**: Fills only empty, visible, editable fields on the current step and preserves existing answers across repeated clicks and multi-step wizards.
- **Broad ATS & Form Compatibility**:
  - Dedicated adapters for **Google Forms**, **Microsoft Forms**, and **Jio Careers** (`careers.jio.com`).
  - Shared universal engine supporting **TurboHire** (`*.turbohire.co`, including Material-UI v4 `MuiBox` typography labels, body-level Autocomplete portals, and anti-autofill `autocomplete="new-password"` non-password inputs), **Workday**, **Greenhouse**, **Lever**, **Ashby**, **Taleo**, **BambooHR**, **SmartRecruiters**, **iCIMS**, **Jobvite**, **LinkedIn Jobs**, **Indeed**, **Naukri**, and open Shadow DOM forms.
- **Smart Dropdown & Combobox Matching**: Semantic matching for degrees, countries, Indian/US states, notice periods, experience ranges, gender, work authorization, relocation, and Yes/No options while skipping placeholders.
- **Continuous Self-Learning**: Learns new user-entered answers for future applications while strictly skipping autofilled values, sensitive fields, and consent declarations.
- **Draft Protection & Session Recovery**: Debounced autosaving to local storage/IndexedDB (`dexie`) with one-click restoration when a session expires.
- **Local-First Security & Privacy**: Candidate profile stays in extension storage with optional AES-256-GCM / PBKDF2 encryption, JSON backup export/import, and one-click wipe.
- **Optional AI Enhancement**: Bring-your-own API key support for resume enhancement and custom questions (encrypted locally; no data sent during standard autofill).

---

## Quick Start (Install from Source)

### Prerequisites
- **Node.js** 18+ and **npm**
- **Google Chrome**, **Microsoft Edge**, or another Chromium-based browser

### 1. Clone and install dependencies
```bash
git clone https://github.com/9mit/AUTOMATE_JOB_FILL_Extension.git
cd AUTOMATE_JOB_FILL_Extension
npm install
```

### 2. Build the extension
```bash
npm run build
```
This produces the unpacked production extension inside `dist/`.

> **Windows PowerShell note:** If script execution policy blocks `npm`, run `npm.cmd install` and `npm.cmd run build` instead.

### 3. Load into Chrome / Edge
1. Open `chrome://extensions/` (or `edge://extensions/`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the generated `dist/` folder inside this repository.
5. Pin **AutoFillBot** to your toolbar.

### 4. Optional: Package store archives
```bash
npm run package
```
Generates verified Chrome and Firefox distribution ZIP files under `release/`.

---

## How to Use

1. **Set up your profile**:
   - Open the AutoFillBot popup and click **Open dashboard** (onboarding opens automatically on first install).
   - Upload your PDF or DOCX resume to auto-populate your profile, then review and save your details.
   - Complete the **Questions** wizard with common screening answers (expected CTC, notice period, relocation, work authorization, etc.).
2. **Autofill an application**:
   - Navigate to a supported job portal or enable the current domain via the **Enabled / Disabled** toggle in the popup.
   - Click **Fill Form** to populate empty fields on the current step immediately, or **Review & fill** to inspect and select fields first.
   - Review the filled answers and attach your resume manually if the portal requires a file upload.
   - Advance to the next step yourself and trigger autofill again for the new step.
3. **Keyboard shortcuts & context menu**:
   - `Alt+Shift+F` — Trigger fast autofill on the current step.
   - `Alt+Shift+A` — Toggle the floating on-page assistant widget.
   - Right-click any editable field — **AutoFill Form with AutoFillBot**.

---

## Supported Portals

| Portal Family | Support Details |
| --- | --- |
| TurboHire (`*.turbohire.co`) | Recognized automatically across `/`, `/dashboardv2`, and `/job/...`; supports MUI v4 typography labels, body-level Autocomplete portals, `data_testid` selectors, and benign `autocomplete="new-password"` fields |
| Jio Careers (`careers.jio.com`) | Dedicated adapter with session-timeout recovery and `__VIEWSTATE` preservation |
| Google Forms & Microsoft Forms | Dedicated adapters for native and ARIA radio/checkbox/text inputs |
| Workday, Greenhouse, Lever, Ashby | Shared engine with ATS label/container heuristics and modal scoping |
| Taleo, BambooHR, SmartRecruiters, iCIMS, Jobvite, SuccessFactors | Shared engine with native and accessible control support |
| Custom React / Angular / Vue / Shadow DOM portals | Enable per site in the extension popup |

*Note: Closed shadow roots, CAPTCHAs, login/OTP gates, and browser-protected pages (`chrome://`) remain manual.*

---

## Development

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build popup, dashboard, background service worker, content script, and verify Chromium UTF-8 compliance |
| `npm run package` | Build versioned Chrome/Firefox ZIP archives in `release/` |

### Project Structure

```text
AUTOMATE_JOB_FILL_Extension/
├── docs/
│   └── NON_DESTRUCTIVE_AUTOFILL.md   # Architecture, safety rules, and compatibility notes
├── public/
│   ├── icons/                        # Extension icons (16, 48, 128 px)
│   └── images/                       # Static UI imagery
├── scripts/
│   ├── build.js                      # Multi-target Vite MV3 bundler + UTF-8 check
│   ├── chromiumUtf8.js               # Chromium UTF-8 validation utility
│   ├── generate-icons.js             # PNG icon generator
│   └── package.js                    # Release ZIP packager
├── src/
│   ├── background/index.ts           # MV3 service worker, badge, shortcuts, context menus
│   ├── content/                      # In-page Shadow DOM assistant & autosave script
│   ├── dashboard/                    # Full-page React 19 dashboard and tabs
│   ├── popup/                        # Toolbar popup UI
│   ├── services/
│   │   ├── adapters/                 # Portal adapters (Generic, Jio, Google, Microsoft)
│   │   ├── ai/                       # Optional encrypted BYOK AI enhancement client
│   │   ├── analytics/                # Deduplicated application analytics & CSV export
│   │   ├── autofill/                 # Safety, detection, matching, filling, self-learning
│   │   ├── draft/                    # Draft manager & session expiry detection
│   │   ├── parser/                   # Local PDF/DOCX resume extraction
│   │   ├── review/                   # Pre-submission review engine
│   │   ├── crypto.ts                 # Web Crypto AES-256-GCM / PBKDF2
│   │   ├── db.ts                     # Dexie IndexedDB & chrome.storage sync
│   │   ├── extensionMessaging.ts     # In-place content-script recovery messaging
│   │   └── urlIdentity.ts            # Canonical application URL identity
│   └── types/                        # Shared TypeScript interfaces
├── dashboard.html
├── manifest.json
├── package.json
├── popup.html
└── vite.config.ts
```

---

## Privacy & Security

- **Local-first storage**: Resume data and profiles live in your browser's local extension storage and IndexedDB.
- **Credential exclusion**: Inputs with `type="password"` (even if later toggled to `text` via "Show password"), `autocomplete="current-password"`, `one-time-code`, payment card tokens, OTP/verification codes, and ambiguous `new-password` fields are blocked from detection, filling, draft saving, and self-learning.
- **No auto-submit**: Legal declarations/consents are skipped and submission buttons are never clicked automatically.
- **Updating safely**: When updating an existing installation, run `npm run build` and click **Reload** on the extension card in `chrome://extensions/`.

---

## Troubleshooting

- **Extension says Disabled on a job site**: Open the popup and toggle the site switch to **Enabled**, or check if the site is a recognized job portal.
- **Changes not taking effect after pulling updates**: Rebuild with `npm run build`, reload AutoFillBot in `chrome://extensions/`, and refresh the job application tab.
- **Nothing fills on a login/OTP modal**: Passwords, OTPs, and verification codes are intentionally excluded for security.
- **File upload fields stay empty**: Browsers restrict extensions from silently attaching local files from a filename alone; attach your resume manually.

---

## License

MIT — feel free to use, modify, and contribute improvements via pull requests.
