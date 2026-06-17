/**
 * MapReach AI Lead Finder - Content Script
 * Runs on Google Maps pages to detect and extract business listings.
 */

(function () {
  'use strict';

  const SCAN_DEBOUNCE_MS = 600;
  const PERIODIC_RESCAN_MS = 2500;
  const INTERACTION_SCAN_THROTTLE_MS = 400;
  const PROCESSED_ATTR = 'data-mapreach-processed';

  let scanTimeout = null;
  let isScanning = false;
  let observer = null;
  let lastInteractionScan = 0;
  let currentSearchQuery = '';
  const seenIds = new Set();
  const observedTargets = new WeakSet();
  const scrollTargets = new WeakSet();

  // ─── Messaging ────────────────────────────────────────────────────────

  function sendToBackground(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch (err) {
      console.debug('[MapReach] Background message failed:', err.message);
    }
  }

  // ─── Text helpers ─────────────────────────────────────────────────────

  function getText(el) {
    return el?.textContent?.trim() || '';
  }

  // ─── URL cleaning ─────────────────────────────────────────────────────

  /**
   * Decode actual destination from Google proxy redirect URLs.
   * Google Maps wraps outgoing links: https://www.google.com/url?q=https://irahotels.com/
   * Also handles: /maps/rpc/... redirects and data-url attributes.
   * @param {string} url
   * @returns {string} The real destination URL
   */
  function cleanUrl(url) {
    if (!url) return '';
    try {
      const decoded = decodeURIComponent(url);

      // Pattern 1: google.com/url?q=<real_url>
      const googleUrlMatch = decoded.match(/google\.[a-z.]{2,6}\/url\?[^"]*[?&](q|url)=([^&"]+)/i);
      if (googleUrlMatch) {
        try {
          return decodeURIComponent(googleUrlMatch[2]);
        } catch { return googleUrlMatch[2]; }
      }

      // Pattern 2: using URL object
      const parsed = new URL(decoded);
      if (parsed.hostname.match(/google\.[a-z.]+$/) && (parsed.pathname === '/url' || parsed.pathname.startsWith('/url'))) {
        const q = parsed.searchParams.get('q') || parsed.searchParams.get('url');
        if (q) return q;
      }

      return decoded;
    } catch {
      // Simple regex fallback
      const m = url.match(/[?&](?:q|url)=([^&]+)/);
      if (m) {
        try { return decodeURIComponent(m[1]); } catch {}
      }
      return url;
    }
  }

  // ─── Search context ───────────────────────────────────────────────────

  /**
   * Extract what the user searched for from the current Maps URL.
   * e.g. /maps/search/hotels+in+Nashik → "hotels in Nashik"
   * e.g. /maps/place/IRA+By+Orchid → "IRA By Orchid"
   * @returns {string}
   */
  function extractSearchContext() {
    try {
      const url = decodeURIComponent(window.location.pathname + window.location.search);

      // /maps/search/<query>
      const searchMatch = url.match(/\/maps\/search\/([^/@]+)/);
      if (searchMatch) return searchMatch[1].replace(/\+/g, ' ').trim();

      // /maps/place/<name> (single place page)
      const placeMatch = url.match(/\/maps\/place\/([^/@]+)/);
      if (placeMatch) return placeMatch[1].replace(/\+/g, ' ').trim();

      // q= parameter in query string
      const qMatch = url.match(/[?&]q=([^&]+)/);
      if (qMatch) return qMatch[1].replace(/\+/g, ' ').trim();

      return '';
    } catch {
      return '';
    }
  }

  // ─── Price detection ──────────────────────────────────────────────────

  function isPriceText(text) {
    if (!text) return false;
    const t = text.trim();
    if (/^[₹$€£¥₩]\s*[\d,.]+/.test(t)) return true;
    if (/[\d,.]+\s*[₹$€£¥₩]/.test(t)) return true;
    if (/[\d,.]+\s*\/?\ *(night|mo|month|yr|year|hr|hour|day)/i.test(t)) return true;
    if (/^\([\d,.\s]+\)$/.test(t)) return true;
    if (/^[\d,.\s]+$/.test(t) && t.replace(/[,.\s]/g, '').length >= 2) return true;
    return false;
  }

  // ─── Category validation ──────────────────────────────────────────────

  const CATEGORY_BLOCKLIST = [
    'open', 'closed', 'closes soon', 'opens soon',
    'dine-in', 'takeaway', 'takeout', 'delivery', 'drive-through',
    'no dine-in', 'curbside pickup', 'in-store', 'online',
    'temporarily closed', 'permanently closed',
    'order online', 'reserve a table',
    'claim this business', 'own this business',
    'add a website', 'suggest an edit',
    'directions', 'website', 'save', 'share', 'photos',
    'overview', 'reviews', 'about', 'sponsored', 'ad', 'more info',
  ];

  function isValidCategory(text, businessName) {
    if (!text || text.length < 2 || text.length > 80) return false;
    const t = text.trim();
    const lower = t.toLowerCase();

    if (isPriceText(t)) return false;
    if (/^\d/.test(t)) return false;
    if (/^[\d,.()\s₹$€£¥₩]+$/.test(t)) return false;
    if (t === '·' || t === '•') return false;

    if (CATEGORY_BLOCKLIST.some((b) => lower === b || lower.startsWith(b + ' '))) return false;

    if (businessName) {
      const nameLower = businessName.toLowerCase().trim();
      if (lower === nameLower) return false;
      if (t.length > 10 && nameLower.includes(lower)) return false;
      if (t.length > 10 && lower.includes(nameLower)) return false;
    }

    const digitRatio = (t.match(/\d/g) || []).length / t.length;
    if (digitRatio > 0.5) return false;

    if (!/[a-zA-Z\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F]/.test(t)) return false;

    return true;
  }

  // ─── Parsing helpers ──────────────────────────────────────────────────

  function parseRating(text) {
    const match = text.match(/(\d+[.,]\d+|\d+)/);
    if (!match) return '';
    return match[1].replace(',', '.');
  }

  function parseReviewCount(text) {
    const match = text.match(/[\d,.\s]+/);
    if (!match) return 0;
    return parseInt(match[0].replace(/[^\d]/g, ''), 10) || 0;
  }

  // ─── Card discovery ───────────────────────────────────────────────────

  function isInsideResultsPanel(el) {
    return !!(
      el.closest('div[role="feed"]') ||
      el.closest('div[role="main"]') ||
      el.closest('div.m6QErb')
    );
  }

  function findListingCards() {
    const selectors = [
      'div[role="feed"] > div > div[jsaction]',
      'a[href*="/maps/place/"]',
      'div.Nv2PK',
      'div[jsaction*="mouseover:pane"]',
    ];

    const cards = new Set();

    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach((el) => {
        if (!isInsideResultsPanel(el)) return;
        const card = el.closest('a[href*="/maps/place/"]') || el;
        if (card && getText(card).length > 2) cards.add(card);
      });
    }

    // Also include the detail panel when viewing a single business
    const detailH1 = document.querySelector('div[role="main"] h1');
    if (detailH1) {
      const detailContainer =
        detailH1.closest('div[role="main"]') ||
        detailH1.parentElement?.parentElement;
      if (detailContainer) cards.add(detailContainer);
    }

    return Array.from(cards);
  }

  // ─── Name extraction ──────────────────────────────────────────────────

  function extractName(card) {
    const selectors = [
      'h1.DUwDvf',
      'h1',
      '.fontHeadlineSmall',
      '.qBF1Pd',
      '.DUwDvf',
      '[class*="fontHeadline"]',
      'div[role="heading"]',
    ];

    for (const sel of selectors) {
      const el = card.querySelector(sel);
      const text = getText(el);
      if (text && text.length > 1 && text.length < 200 && !isPriceText(text)) {
        return text;
      }
    }

    // Fallback: aria-label on place link
    const link = card.querySelector('a[href*="/maps/place/"]');
    if (link) {
      const ariaLabel = link.getAttribute('aria-label');
      if (ariaLabel) {
        const name = ariaLabel.split(',')[0].trim();
        if (name && !isPriceText(name)) return name;
      }
    }

    return '';
  }

  // ─── Category extraction ──────────────────────────────────────────────

  function extractCategory(card, businessName) {
    // Strategy 1: category button
    const catBtn = card.querySelector('button[jsaction*="category"]');
    if (catBtn) {
      const t = getText(catBtn);
      if (isValidCategory(t, businessName)) return t;
    }

    // Strategy 2: parse dot-separated spans inside .W4Efsd
    const blocks = card.querySelectorAll('.W4Efsd');
    for (const block of blocks) {
      const rawText = getText(block);
      const parts = rawText.split(/\s*[·•]\s*/);
      for (const part of parts) {
        const candidate = part.trim();
        if (isValidCategory(candidate, businessName)) return candidate;
      }
    }

    // Strategy 3: individual spans
    for (const sel of ['.W4Efsd span', '.fontBodyMedium span']) {
      const elements = card.querySelectorAll(sel);
      for (const el of elements) {
        const text = getText(el);
        if (text.includes('·')) continue;
        if (isValidCategory(text, businessName)) return text;
      }
    }

    return '';
  }

  // ─── Rating & reviews ─────────────────────────────────────────────────

  function extractRatingAndReviews(card) {
    let rating = '';
    let reviews = 0;

    // Primary: star aria-label
    const ratingEl = card.querySelector(
      '[role="img"][aria-label*="star"], [aria-label*="stars"], [aria-label*=" star"]'
    );
    if (ratingEl) {
      const label = ratingEl.getAttribute('aria-label') || '';
      rating = parseRating(label);
      const reviewMatch = label.match(/\(([^)]+)\)/);
      if (reviewMatch) reviews = parseReviewCount(reviewMatch[1]);
    }

    // Fallback: visible span patterns like "4.5" and "(3,361)"
    if (!rating) {
      card.querySelectorAll('span').forEach((span) => {
        const text = getText(span);
        if (/^\d[.,]\d$/.test(text)) rating = parseRating(text);
        if (/^\([\d,]+\)$/.test(text)) reviews = parseReviewCount(text);
      });
    }

    return { rating, reviews };
  }

  // ─── Address ──────────────────────────────────────────────────────────

  function extractAddress(card) {
    const selectors = [
      '[data-item-id="address"]',
      'button[data-item-id="address"]',
      '[aria-label*="Address"]',
      '[aria-label*="address"]',
    ];

    for (const sel of selectors) {
      const el = card.querySelector(sel);
      if (el) {
        const label = el.getAttribute('aria-label') || getText(el);
        return label.replace(/^Address:\s*/i, '').trim();
      }
    }

    return '';
  }

  // ─── Phone ────────────────────────────────────────────────────────────

  function extractPhone(card) {
    const selectors = [
      '[data-item-id*="phone"]',
      '[data-item-id="phone:tel"]',
      'button[data-item-id*="phone"]',
      '[aria-label*="Phone"]',
      '[aria-label*="phone"]',
    ];

    for (const sel of selectors) {
      const el = card.querySelector(sel);
      if (el) {
        const label = el.getAttribute('aria-label') || getText(el);
        const phone = label.replace(/^Phone:\s*/i, '').trim();
        if (phone.match(/[\d+()-]/)) return phone;
      }
    }

    // Regex fallback
    const text = card.textContent || '';
    const phoneMatch = text.match(/\+?[\d\s()-]{10,}/);
    return phoneMatch ? phoneMatch[0].trim() : '';
  }

  // ─── Website / link collection ────────────────────────────────────────

  /**
   * Collect all external links from a listing card.
   * Handles Google redirect URL wrappers transparently.
   */
  function collectExternalLinks(card) {
    const seen = new Set();
    const links = [];

    const addLink = (url, label) => {
      if (!url) return;
      const real = cleanUrl(url);
      if (!real.match(/^https?:\/\//i)) return;
      // Skip Google Maps URLs themselves
      if (real.match(/google\.[a-z.]+\/(maps|search|local)/i)) return;
      if (real.includes('/maps/place/') || real.includes('maps.google')) return;
      if (seen.has(real)) return;
      seen.add(real);
      links.push({ url: real, label: label || '' });
    };

    // ── Most specific selectors first ──

    // Official website button (detail panel) — highest priority
    card.querySelectorAll([
      'a[data-item-id="authority"]',
      'a[data-item-id*="url"]',
      'a[aria-label*="website" i]',
      'a[aria-label*="Website" i]',
      'a[data-tooltip*="website" i]',
      'button[data-item-id="authority"]',
    ].join(',')).forEach((el) => {
      const href = el.href || el.getAttribute('href') || '';
      const label = el.getAttribute('aria-label') || el.getAttribute('data-tooltip') || getText(el);
      addLink(href, label);
    });

    // Website text link — Google Maps shows the actual domain as clickable text
    // e.g. a chip that says "irahotels.com"
    card.querySelectorAll('a[href^="http"]').forEach((el) => {
      const href = el.href || el.getAttribute('href') || '';
      const label = el.getAttribute('aria-label') || getText(el);
      addLink(href, label);
    });

    // Also look for links inside action buttons with jsaction
    card.querySelectorAll('[jsaction*="website"], [jsaction*="authority"]').forEach((el) => {
      const href = el.getAttribute('href') || '';
      const label = el.getAttribute('aria-label') || getText(el);
      if (href) addLink(href, label);
    });

    return links;
  }

  /**
   * Check for explicit "Has a website" signals even when the link element
   * isn't directly accessible (e.g., behind a jsaction redirect).
   * Returns the guessed website domain or null.
   */
  function detectWebsiteFromText(card) {
    // Look for elements that show a domain name like "irahotels.com"
    const allText = card.textContent || '';

    // Regex to find domain-like text (e.g. "irahotels.com", "www.example.com")
    const domainRegex = /\b(?:www\.)?([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.(?:com|in|co\.in|net|org|io|biz|info|co|hotel|restaurant|shop|store|app))\b/gi;
    const matches = allText.match(domainRegex);

    if (matches) {
      for (const match of matches) {
        const lower = match.toLowerCase();
        // Skip known third-party and Google domains
        if (lower.includes('google') || lower.includes('goo.gl')) continue;
        if (lower.includes('maps.') || lower.includes('youtube') || lower.includes('facebook') || lower.includes('instagram')) continue;
        if (lower.includes('tripadvisor') || lower.includes('zomato') || lower.includes('swiggy') || lower.includes('makemytrip')) continue;
        if (lower.includes('booking.com') || lower.includes('agoda') || lower.includes('airbnb')) continue;
        // Return the first clean business domain found
        return `https://${lower}`;
      }
    }
    return null;
  }

  function extractWebsite(card) {
    const links = collectExternalLinks(card);

    // First try normal link-based detection
    if (typeof MapReachWebsites !== 'undefined') {
      const status = MapReachWebsites.resolveWebsiteStatus(links);
      if (status.websiteStatus === 'has_website') return status;

      // If no link found, try text-based domain detection in the card
      const guessedDomain = detectWebsiteFromText(card);
      if (guessedDomain) {
        // Verify it's not a third-party domain
        if (!MapReachWebsites.isThirdPartyUrl(guessedDomain)) {
          return {
            website: guessedDomain,
            websiteStatus: 'has_website',
            externalLinks: [],
            thirdPartyPlatforms: [],
          };
        }
      }

      return status;
    }

    // Fallback if module not loaded
    const firstLink = links[0];
    return {
      website: firstLink?.url || '',
      websiteStatus: firstLink ? 'has_website' : 'none',
      externalLinks: links,
      thirdPartyPlatforms: [],
    };
  }

  // ─── Bonus signals ────────────────────────────────────────────────────

  function detectUnclaimedProfile(card) {
    const claimSelectors = [
      'a[href*="claim"]',
      'a[href*="ownership"]',
      'button[jsaction*="claim"]',
      '[aria-label*="Claim this business"]',
      '[aria-label*="Own this business"]',
    ];
    for (const sel of claimSelectors) {
      if (card.querySelector(sel)) return true;
    }
    const fullText = (card.textContent || '').toLowerCase();
    return fullText.includes('claim this business') || fullText.includes('own this business');
  }

  function detectHasBusinessHours(card) {
    const hoursSelectors = [
      '[data-item-id*="oh"]',
      '[aria-label*="hours" i]',
      'button[data-item-id="oh"]',
      '[jsaction*="hours"]',
    ];
    for (const sel of hoursSelectors) {
      if (card.querySelector(sel)) return true;
    }
    const text = card.textContent || '';
    if (/\b(Open|Closed)\s*(24 hours|now|until|\u22c5)/i.test(text)) return true;
    if (/\b\d{1,2}:\d{2}\s*(AM|PM|am|pm)\b/.test(text)) return true;
    return false;
  }

  function detectHasPhotos(card) {
    const photoSelectors = [
      'img[src*="photo"]',
      'img[src*="streetview"]',
      '[aria-label*="Photo" i]',
      'button[jsaction*="photo"]',
    ];
    for (const sel of photoSelectors) {
      if (card.querySelector(sel)) return true;
    }
    return false;
  }

  // ─── Enrichment & assembly ────────────────────────────────────────────

  function enrichWithClientCategory(business) {
    if (typeof MapReachCategories === 'undefined') return business;
    const profile = MapReachCategories.classifyBusiness(business);
    business.clientType = profile.id;
    business.clientTypeLabel = profile.label;
    business.clientFitScore = profile.fitScore;
    business.clientPainPoint = profile.painPoint;
    business.searchIdeas = profile.searchIdeas || [];
    return business;
  }

  function extractBusinessFromCard(card) {
    const name = extractName(card);
    if (!name || name.length < 2) return null;

    const category = extractCategory(card, name);
    const { rating, reviews } = extractRatingAndReviews(card);
    const address = extractAddress(card);
    const phone = extractPhone(card);
    const websiteData = extractWebsite(card);

    const isUnclaimed = detectUnclaimedProfile(card);
    const hasBusinessHours = detectHasBusinessHours(card);
    const hasPhotos = detectHasPhotos(card);

    const business = {
      name,
      category,
      rating,
      reviews,
      address,
      phone,
      website: websiteData.website,
      websiteStatus: websiteData.websiteStatus,
      externalLinks: websiteData.externalLinks || [],
      thirdPartyPlatforms: websiteData.thirdPartyPlatforms || [],
      isUnclaimed,
      hasBusinessHours,
      hasPhotos,
      searchQuery: currentSearchQuery,
      scannedAt: new Date().toISOString(),
    };

    enrichWithClientCategory(business);
    business.id = MapReachScoring.generateBusinessId(business);
    business.leadScore = MapReachScoring.calculateLeadScore(business);
    business.isPotentialLead = MapReachWebsites.isPotentialLead(business);
    business.analysis = MapReachScoring.analyzeLeadQuality(business);
    business.opportunityScore = business.analysis.opportunityScore;

    return business;
  }

  // ─── Scan engine ──────────────────────────────────────────────────────

  function scanVisibleListings(isFreshScan = false) {
    if (isScanning) return;
    isScanning = true;

    try {
      currentSearchQuery = extractSearchContext();
      const cards = findListingCards();
      const newLeads = [];

      cards.forEach((card) => {
        const business = extractBusinessFromCard(card);
        if (!business) return;

        const processedBusinessId = card.getAttribute(PROCESSED_ATTR);
        if (!isFreshScan && processedBusinessId === business.id) return;

        card.setAttribute(PROCESSED_ATTR, business.id);

        if (!business.isPotentialLead) return;
        if (!isFreshScan && seenIds.has(business.id)) return;

        seenIds.add(business.id);
        newLeads.push(business);
      });

      if (newLeads.length > 0) {
        sendToBackground({
          type: isFreshScan ? 'FRESH_LEADS' : 'NEW_LEADS',
          leads: newLeads,
          url: window.location.href,
          searchQuery: currentSearchQuery,
        });
      } else if (isFreshScan) {
        // Even if no leads found, notify background this was a fresh scan
        sendToBackground({
          type: 'FRESH_LEADS',
          leads: [],
          url: window.location.href,
          searchQuery: currentSearchQuery,
        });
      }

      sendToBackground({
        type: 'SCAN_STATUS',
        count: seenIds.size,
        newCount: newLeads.length,
      });
    } catch (err) {
      console.error('[MapReach] Scan error:', err);
      sendToBackground({ type: 'SCAN_ERROR', error: err.message });
    } finally {
      isScanning = false;
    }
  }

  function scheduleScan() {
    if (scanTimeout) clearTimeout(scanTimeout);
    scanTimeout = setTimeout(() => scanVisibleListings(false), SCAN_DEBOUNCE_MS);
  }

  function scheduleInteractionScan() {
    const now = Date.now();
    if (now - lastInteractionScan < INTERACTION_SCAN_THROTTLE_MS) return;
    lastInteractionScan = now;
    scheduleScan();
  }

  function resetProcessedMarkers() {
    document.querySelectorAll(`[${PROCESSED_ATTR}]`).forEach((el) => {
      el.removeAttribute(PROCESSED_ATTR);
    });
  }

  // ─── Scroll / observer setup ──────────────────────────────────────────

  function findScrollContainers() {
    const targets = [
      document.querySelector('div[role="feed"]'),
      document.querySelector('div[role="main"]'),
      ...document.querySelectorAll('div.m6QErb, div[aria-label][tabindex], div[role="region"]'),
    ].filter(Boolean);

    return targets.filter((el) => {
      return el.scrollHeight > el.clientHeight + 80 || el.scrollWidth > el.clientWidth + 80;
    });
  }

  function bindScrollContainers() {
    findScrollContainers().forEach((target) => {
      if (scrollTargets.has(target)) return;
      scrollTargets.add(target);
      target.addEventListener('scroll', scheduleInteractionScan, { passive: true });
      target.addEventListener('wheel', scheduleInteractionScan, { passive: true });
      target.addEventListener('touchmove', scheduleInteractionScan, { passive: true });
    });
  }

  function observeMapsTargets() {
    if (!observer) return;
    const targets = [
      document.querySelector('div[role="feed"]'),
      document.querySelector('div[role="main"]'),
      document.body,
    ].filter(Boolean);

    targets.forEach((target) => {
      if (observedTargets.has(target)) return;
      observedTargets.add(target);
      observer.observe(target, {
        childList: true,
        subtree: true,
        characterData: target !== document.body,
        attributes: target !== document.body,
        attributeFilter: target !== document.body
          ? ['aria-label', 'href', 'data-item-id']
          : undefined,
      });
    });
  }

  function initObserver() {
    observer = new MutationObserver((mutations) => {
      let shouldScan = false;
      for (const mutation of mutations) {
        if (
          mutation.addedNodes.length > 0 ||
          mutation.removedNodes.length > 0 ||
          mutation.type === 'characterData' ||
          mutation.type === 'attributes'
        ) {
          shouldScan = true;
          break;
        }
      }
      if (shouldScan) scheduleScan();
    });

    observeMapsTargets();
    bindScrollContainers();

    document.addEventListener('scroll', scheduleInteractionScan, { passive: true, capture: true });
    document.addEventListener('wheel', scheduleInteractionScan, { passive: true, capture: true });
    document.addEventListener('touchmove', scheduleInteractionScan, { passive: true, capture: true });
    document.addEventListener('pointerup', scheduleInteractionScan, { passive: true, capture: true });
    document.addEventListener('keyup', scheduleInteractionScan, { passive: true, capture: true });

    // Detect URL/search changes — reset context on new searches
    let lastUrl = location.href;
    setInterval(() => {
      observeMapsTargets();
      bindScrollContainers();

      if (location.href !== lastUrl) {
        lastUrl = location.href;
        seenIds.clear();
        resetProcessedMarkers();
        currentSearchQuery = extractSearchContext();
      }

      if (!document.hidden) scheduleScan();
    }, PERIODIC_RESCAN_MS);
  }

  // ─── Message listener ─────────────────────────────────────────────────

  function initMessageListener() {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type === 'FORCE_SCAN') {
        // Fresh scan: clear all seen IDs and processed markers
        seenIds.clear();
        resetProcessedMarkers();
        scanVisibleListings(true);
        sendResponse({ success: true, count: seenIds.size });

      } else if (message.type === 'GET_PAGE_STATUS') {
        sendResponse({
          isMapsPage: true,
          url: window.location.href,
          scannedCount: seenIds.size,
          searchQuery: currentSearchQuery || extractSearchContext(),
        });
      }
      return true;
    });
  }

  // ─── Bootstrap ────────────────────────────────────────────────────────

  function init() {
    console.log('[MapReach] Content script loaded on Google Maps');
    currentSearchQuery = extractSearchContext();
    initObserver();
    initMessageListener();

    // Initial scans after page settles
    setTimeout(() => scanVisibleListings(false), 1500);
    setTimeout(() => scanVisibleListings(false), 3500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
