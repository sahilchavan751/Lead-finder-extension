# MapReach AI Lead Finder

A Chrome Extension (Manifest V3) that helps web development agencies find local businesses on Google Maps that do not have a website, score them as potential leads, and generate personalized outreach messages.

## Features

- **Google Maps Integration** — Automatically detects business listings visible in search results
- **Lead Detection** — Identifies businesses without a dedicated website (including Swiggy/Zomato-only listings) and scores them (0–100)
- **Lead Dashboard** — Sortable table with search, filters, and favorites
- **Outreach Generator** — 5 message variations with one-click copy
- **Export** — CSV and JSON export with all lead data and messages
- **AI-Style Analysis** — Lead quality tier and opportunity score
- **Persistent Storage** — Leads, messages, and settings saved via Chrome Storage API

## Lead Score Formula

| Criteria | Points |
|----------|--------|
| No dedicated website (includes Swiggy/Zomato-only) | +50 |
| Rating above 4.0 | +20 |
| More than 50 reviews | +15 |
| Phone number available | +15 |

**Maximum score: 100**

## Installation (Chrome Developer Mode)

1. **Download or clone** this project folder to your computer.

2. **Open Chrome** and navigate to:
   ```
   chrome://extensions/
   ```

3. **Enable Developer mode** using the toggle in the top-right corner.

4. **Click "Load unpacked"** and select the `mapreach-ai-lead-finder` folder (the folder containing `manifest.json`).

5. The **MapReach AI Lead Finder** icon should appear in your Chrome toolbar.

## How to Use

1. **Open Google Maps** — Go to [google.com/maps](https://www.google.com/maps).

2. **Search for local businesses** — e.g., "plumbers in Austin TX" or "restaurants near me".

3. **Scroll through results** — The extension automatically scans visible listings as you scroll. New businesses are detected via MutationObserver.

4. **Open the extension popup** — Click the MapReach icon in the toolbar to view your lead dashboard.

5. **Manual scan** — Click the **Scan** button to force a re-scan of the current page.

6. **Review leads** — Click any lead to see AI-style analysis, add notes, and view/edit outreach messages.

7. **Copy or export** — Use **Copy Message**, **Copy All**, **CSV**, or **JSON** buttons to export your data.

## Project Structure

```
mapreach-ai-lead-finder/
├── manifest.json          # Extension manifest (MV3)
├── popup.html             # Popup UI
├── popup.css              # Dark mode SaaS-style styles
├── popup.js               # Dashboard controller
├── content.js             # Google Maps scraper
├── background.js          # Service worker
├── icons/                 # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── lib/
    ├── scoring.js         # Lead score & quality analysis
    ├── messages.js        # Outreach message templates
    ├── storage.js         # Chrome Storage API wrapper
    └── export.js          # CSV/JSON export utilities
```

## Filters & Sorting

- **Sort by:** Highest Score, Lowest Score, Most Reviews, Best Rating
- **Filter by:** Category, Minimum Rating, Minimum Lead Score, Favorites only
- **Search:** Business name, category, address, or phone

## Legal & Ethical Use

This extension is designed as an **assistive research tool only**:

- Does **not** automate sending emails, SMS, WhatsApp messages, or Google reviews
- Only collects information **visible to you** on Google Maps
- Assists with lead discovery and message **drafting** only

Always comply with applicable privacy laws, anti-spam regulations (CAN-SPAM, GDPR, etc.), and Google's Terms of Service when conducting outreach.

## Third-Party Links (Swiggy, Zomato, etc.)

Businesses that only link to **food delivery**, **booking**, or **social media** platforms are treated as **not having a dedicated website** and will appear as leads with status **Third-party (Swiggy, Zomato…)**.

Supported third-party platforms include Swiggy, Zomato, Uber Eats, DoorDash, Zomato, Linktree, WhatsApp links, Facebook/Instagram pages, and many more. Only businesses with their **own domain** (e.g. `mybusiness.com`) are excluded.

After updating the extension, click **Clear** then **Scan** again to re-classify previously scanned businesses.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Swiggy/Zomato business not showing | Reload the extension at `chrome://extensions`, clear leads, and re-scan. Open the business detail panel if links aren't visible in the list view. |
| No leads detected | Ensure you're on google.com/maps with search results visible. Scroll through the results panel. |
| Extension not scanning | Click **Scan** manually. Refresh the Maps page and re-open the popup. |
| Missing phone/address | Google Maps may not display all fields in list view. Click a business for the detail panel, then scan again. |
| Duplicate leads | The extension deduplicates by name + address. Clear leads and re-scan if needed. |

## Permissions Explained

| Permission | Purpose |
|------------|---------|
| `storage` | Save leads, messages, and settings locally |
| `activeTab` | Interact with the current Google Maps tab |
| `scripting` | Inject content script when needed |
| `host_permissions` (google.com/maps) | Read visible Maps listing data only |

## Version

**1.0.0** — Initial release
