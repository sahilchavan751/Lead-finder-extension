/**
 * MapReach AI Lead Finder - Popup Controller
 */

(function () {
  'use strict';

  // State
  let allLeads = [];
  let filteredLeads = [];
  let selectedLeadId = null;
  let settings = { ...MapReachStorage.DEFAULT_SETTINGS };
  let isScanning = false;

  // DOM References
  const $ = (sel) => document.querySelector(sel);

  const els = {
    statusDot: $('#statusDot'),
    statusText: $('#statusText'),
    leadCount: $('#leadCount'),
    progressContainer: $('#progressContainer'),
    progressText: $('#progressText'),
    searchInput: $('#searchInput'),
    sortSelect: $('#sortSelect'),
    categoryFilter: $('#categoryFilter'),
    clientTypeFilter: $('#clientTypeFilter'),
    minRatingFilter: $('#minRatingFilter'),
    minScoreFilter: $('#minScoreFilter'),
    favoritesOnly: $('#favoritesOnly'),
    searchIdeaSelect: $('#searchIdeaSelect'),
    leadsBody: $('#leadsBody'),
    detailPanel: $('#detailPanel'),
    detailName: $('#detailName'),
    detailMeta: $('#detailMeta'),
    tierBadge: $('#tierBadge'),
    opportunityScore: $('#opportunityScore'),
    analysisSummary: $('#analysisSummary'),
    opportunityGaps: $('#opportunityGaps'),
    notesInput: $('#notesInput'),
    messageOutput: $('#messageOutput'),
    variationSelect: $('#variationSelect'),
    btnScan: $('#btnScan'),
    btnCopyAll: $('#btnCopyAll'),
    btnExportCSV: $('#btnExportCSV'),
    btnExportJSON: $('#btnExportJSON'),
    btnClear: $('#btnClear'),
    btnOpenSearch: $('#btnOpenSearch'),
    btnCloseDetail: $('#btnCloseDetail'),
    btnRegenerate: $('#btnRegenerate'),
    btnCopyMessage: $('#btnCopyMessage'),
    searchContext: $('#searchContext'),
  };

  // ─── Category blocklist (mirrors content.js logic for retroactive cleanup) ──

  const CATEGORY_BLOCKLIST_LOWER = [
    'open', 'closed', 'closes soon', 'opens soon',
    'dine-in', 'takeaway', 'takeout', 'delivery', 'drive-through',
    'no dine-in', 'curbside pickup',
    'in-store', 'online',
    'temporarily closed', 'permanently closed',
    'order online', 'reserve a table',
    'claim this business', 'own this business',
    'add a website', 'suggest an edit',
    'directions', 'website', 'save', 'share', 'photos',
    'overview', 'reviews', 'about',
    'sponsored', 'ad', 'more info',
  ];

  /**
   * Retroactively clean a category value from stored leads.
   * Returns empty string if the category is invalid.
   * @param {string} category
   * @param {string} businessName
   * @returns {string}
   */
  function sanitizeCategory(category, businessName) {
    if (!category || typeof category !== 'string') return '';
    const t = category.trim();
    const lower = t.toLowerCase();

    // Reject pure numbers / prices
    if (/^[\d,.()\s₹$€£¥₩]+$/.test(t)) return '';
    if (/^[₹$€£¥₩]\s*[\d,.]+/.test(t)) return '';
    if (/^\([\d,.\s]+\)$/.test(t)) return '';
    if (/^\d/.test(t) && t.length < 6) return '';

    // Reject blocklisted words
    if (CATEGORY_BLOCKLIST_LOWER.some((b) => lower === b)) return '';

    // Reject if it substantially matches the business name
    if (businessName) {
      const nameLower = businessName.toLowerCase().trim();
      if (lower === nameLower) return '';
      if (t.length > 10 && nameLower.includes(lower)) return '';
      if (t.length > 10 && lower.includes(nameLower)) return '';
    }

    // Must contain at least one letter
    if (!/[a-zA-Z\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F]/.test(t)) return '';

    // Reject high digit ratio
    const digitRatio = (t.match(/\d/g) || []).length / t.length;
    if (digitRatio > 0.5) return '';

    return t;
  }

  /**
   * Clean up previously stored leads with bad categories.
   * @param {Object[]} leads
   * @returns {Object[]}
   */
  function retroCleanLeads(leads) {
    let changed = false;
    const cleaned = leads.map((lead) => {
      const cleanCat = sanitizeCategory(lead.category, lead.name);
      if (cleanCat !== lead.category) {
        changed = true;
        return { ...lead, category: cleanCat };
      }
      return lead;
    });

    // Persist cleaned leads if anything changed
    if (changed) {
      sendMessage({ type: 'SAVE_LEADS', leads: cleaned }).catch(() => {});
    }

    return cleaned;
  }

  // ─── Utilities ────────────────────────────────────────────────────────

  /**
   * Show toast notification.
   * @param {string} message
   */
  function showToast(message) {
    let toast = document.querySelector('.toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  /**
   * Send message to background script.
   * @param {Object} message
   * @returns {Promise<any>}
   */
  function sendMessage(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ error: chrome.runtime.lastError.message });
        } else {
          resolve(response);
        }
      });
    });
  }

  /**
   * Copy text to clipboard.
   * @param {string} text
   */
  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard!');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast('Copied to clipboard!');
    }
  }

  /**
   * Update scan status UI.
   * @param {string} status
   * @param {boolean} scanning
   */
  function setStatus(status, scanning = false) {
    els.statusText.textContent = status;
    els.statusDot.className = 'status-dot' + (scanning ? ' scanning' : '');
    els.progressContainer.hidden = !scanning;
    isScanning = scanning;
  }

  /**
   * Get website status label for display.
   * @param {Object} lead
   * @returns {string}
   */
  function getWebsiteStatusLabel(lead) {
    return MapReachWebsites.getStatusLabel(lead);
  }

  /**
   * Get CSS class for website status badge.
   * @param {Object} lead
   * @returns {string}
   */
  function getWebsiteStatusClass(lead) {
    switch (lead.websiteStatus) {
      case 'has_website':
        return 'website-has';
      case 'third_party_only':
        return 'website-third-party';
      default:
        return 'website-none';
    }
  }

  /**
   * Get score badge CSS class based on score value.
   * @param {number} score
   * @returns {string}
   */
  function getScoreClass(score) {
    if (score >= 85) return 'score-hot';
    if (score >= 65) return 'score-warm';
    if (score >= 50) return 'score-moderate';
    return 'score-low';
  }

  /**
   * Classify a lead into a website-development client type.
   * @param {Object} lead
   * @returns {Object}
   */
  function ensureClientCategory(lead) {
    if (!lead) {
      return {
        id: 'other_local',
        label: 'Other Local Business',
        fitScore: 62,
        painPoint: 'local credibility, clear services, calls, and customer trust',
      };
    }

    if (typeof MapReachCategories !== 'undefined') {
      const profile = MapReachCategories.classifyBusiness(lead);
      lead.clientType = lead.clientType || profile.id;
      lead.clientTypeLabel = lead.clientTypeLabel || profile.label;
      lead.clientFitScore = lead.clientFitScore || profile.fitScore;
      lead.clientPainPoint = lead.clientPainPoint || profile.painPoint;
      return profile;
    }

    return {
      id: lead.clientType || 'other_local',
      label: lead.clientTypeLabel || 'Other Local Business',
      fitScore: lead.clientFitScore || 62,
      painPoint: lead.clientPainPoint || 'local credibility, clear services, calls, and customer trust',
    };
  }

  // ─── Sorting & Filtering ──────────────────────────────────────────────

  /**
   * Sort leads based on current sort setting.
   * @param {Object[]} leads
   * @returns {Object[]}
   */
  function sortLeads(leads) {
    const sorted = [...leads];

    switch (settings.sortBy) {
      case 'highest_score':
        sorted.sort((a, b) => (b.leadScore || 0) - (a.leadScore || 0));
        break;
      case 'lowest_score':
        sorted.sort((a, b) => (a.leadScore || 0) - (b.leadScore || 0));
        break;
      case 'most_reviews':
        sorted.sort((a, b) => (b.reviews || 0) - (a.reviews || 0));
        break;
      case 'best_rating':
        sorted.sort((a, b) => parseFloat(b.rating || 0) - parseFloat(a.rating || 0));
        break;
    }

    return sorted;
  }

  /**
   * Filter leads based on search and filter settings.
   * @param {Object[]} leads
   * @returns {Object[]}
   */
  function filterLeads(leads) {
    const query = els.searchInput.value.toLowerCase().trim();
    const minRating = parseFloat(settings.minRating) || 0;
    const minScore = parseInt(settings.minLeadScore, 10) || 0;
    const category = settings.categoryFilter?.toLowerCase() || '';
    const clientType = settings.clientTypeFilter || '';

    return leads.filter((lead) => {
      if (!lead.isPotentialLead && lead.websiteStatus === 'has_website') return false;

      if (settings.showFavoritesOnly && !lead.favorite) return false;

      if (query) {
        const searchable = [lead.name, lead.category, lead.address, lead.phone]
          .join(' ')
          .toLowerCase();
        if (!searchable.includes(query)) return false;
      }

      if (category && !(lead.category || '').toLowerCase().includes(category)) {
        return false;
      }

      if (clientType && ensureClientCategory(lead).id !== clientType) {
        return false;
      }

      const rating = parseFloat(lead.rating) || 0;
      if (rating < minRating) return false;

      if ((lead.leadScore || 0) < minScore) return false;

      return true;
    });
  }

  /**
   * Populate category filter dropdown from leads.
   */
  function updateCategoryFilter() {
    const categories = new Set();
    allLeads.forEach((lead) => {
      if (lead.category) categories.add(lead.category);
    });

    const current = els.categoryFilter.value;
    els.categoryFilter.innerHTML = '<option value="">All Categories</option>';

    Array.from(categories)
      .sort()
      .forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        els.categoryFilter.appendChild(opt);
      });

    els.categoryFilter.value = current;
  }

  // ─── Rendering ────────────────────────────────────────────────────────

  /**
   * Render leads table.
   */
  function renderTable() {
    filteredLeads = sortLeads(filterLeads(allLeads));
    els.leadCount.textContent = allLeads.filter((l) => l.isPotentialLead !== false).length;

    if (filteredLeads.length === 0) {
      els.leadsBody.innerHTML = `
        <tr class="empty-row">
          <td colspan="9">
            <div class="empty-state">
              <div class="empty-icon">🔍</div>
              <p>No matching leads</p>
              <p class="empty-hint">Try adjusting filters or scan Google Maps for businesses without websites.</p>
            </div>
          </td>
        </tr>`;
      return;
    }

    els.leadsBody.innerHTML = filteredLeads
      .map(
        (lead) => `
      <tr data-id="${lead.id}" class="${lead.id === selectedLeadId ? 'selected' : ''}">
        <td class="col-fav">
          <button class="fav-btn ${lead.favorite ? 'active' : ''}" data-action="favorite" data-id="${lead.id}" title="Toggle favorite">
            ${lead.favorite ? '★' : '☆'}
          </button>
        </td>
        <td>
          <span class="business-name" title="${escapeHtml(lead.name)}">${escapeHtml(lead.name)}</span>
          ${lead.isUnclaimed ? '<span class="unclaimed-badge" title="Profile not claimed on Google">🔓 Unclaimed</span>' : ''}
        </td>
        <td>${escapeHtml(lead.category || '—')}</td>
        <td>${lead.rating || '—'}</td>
        <td>${lead.reviews || 0}</td>
        <td>${escapeHtml(lead.phone || '—')}</td>
        <td><span class="website-status ${getWebsiteStatusClass(lead)}" title="${escapeHtml((lead.thirdPartyPlatforms || []).join(', '))}">
          ${escapeHtml(getWebsiteStatusLabel(lead))}
        </span></td>
        <td><span class="score-badge ${getScoreClass(lead.leadScore)}">${lead.leadScore}</span></td>
        <td><button class="btn btn-ghost btn-sm btn-view" data-action="view" data-id="${lead.id}">View</button></td>
      </tr>`
      )
      .join('');
  }

  /**
   * Escape HTML for safe rendering.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  /**
   * Render opportunity gaps in the detail panel.
   * @param {Object[]} gaps
   */
  function renderOpportunityGaps(gaps) {
    if (!els.opportunityGaps) return;

    if (!gaps || gaps.length === 0) {
      els.opportunityGaps.innerHTML = '';
      return;
    }

    els.opportunityGaps.innerHTML = `
      <div class="opportunity-gaps-title">Opportunity Gaps (${gaps.length})</div>
      ${gaps
        .map(
          (gap) => `
        <div class="gap-item">
          <span class="gap-icon">${gap.icon || '○'}</span>
          <div class="gap-content">
            <div class="gap-label">${escapeHtml(gap.label)}</div>
            <div class="gap-description">${escapeHtml(gap.description)}</div>
          </div>
        </div>`
        )
        .join('')}
    `;
  }

  /**
   * Show lead detail panel.
   * @param {string} id
   */
  function showLeadDetail(id) {
    const lead = allLeads.find((l) => l.id === id);
    if (!lead) return;

    selectedLeadId = id;
    els.detailPanel.hidden = false;

    els.detailName.textContent = lead.name;
    els.detailMeta.innerHTML = [
      lead.category && `<span class="meta-chip">${escapeHtml(lead.category)}</span>`,
      lead.rating && `<span class="meta-chip">★ ${lead.rating} (${lead.reviews || 0} reviews)</span>`,
      lead.phone && `<span class="meta-chip">📞 ${escapeHtml(lead.phone)}</span>`,
      lead.address && `<span class="meta-chip">📍 ${escapeHtml(lead.address)}</span>`,
      `<span class="meta-chip">${escapeHtml(getWebsiteStatusLabel(lead))}</span>`,
      (lead.thirdPartyPlatforms || []).length > 0 &&
        `<span class="meta-chip">🔗 ${escapeHtml(lead.thirdPartyPlatforms.join(', '))}</span>`,
      `<span class="meta-chip">Score: ${lead.leadScore}</span>`,
      lead.isUnclaimed && `<span class="meta-chip unclaimed-badge">🔓 Unclaimed Profile</span>`,
    ]
      .filter(Boolean)
      .join('');

    const analysis = lead.analysis || MapReachScoring.analyzeLeadQuality(lead);
    const tier = analysis.tier || 'moderate';
    els.tierBadge.textContent = tier;
    els.tierBadge.className = `tier-badge tier-${tier}`;
    els.opportunityScore.innerHTML = `<strong>${analysis.opportunityScore || lead.leadScore}</strong>`;
    els.analysisSummary.textContent = analysis.summary;

    // Render opportunity gaps
    const gaps = analysis.opportunityGaps || MapReachScoring.buildOpportunityGaps(lead);
    renderOpportunityGaps(gaps);

    els.notesInput.value = lead.notes || '';

    if (!lead.message) {
      lead.message = MapReachMessages.generateMessage(lead);
    }
    els.messageOutput.value = lead.message;

    // Populate variation selector
    els.variationSelect.innerHTML = '';
    for (let i = 0; i < MapReachMessages.TEMPLATE_COUNT; i++) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `Variation ${i + 1}`;
      els.variationSelect.appendChild(opt);
    }
    if (lead.messageVariation !== undefined) {
      els.variationSelect.value = lead.messageVariation;
    }

    renderTable();
  }

  /**
   * Hide detail panel.
   */
  function hideDetail() {
    selectedLeadId = null;
    els.detailPanel.hidden = true;
    renderTable();
  }

  // ─── Data Loading ─────────────────────────────────────────────────────

  /**
   * Load leads from storage.
   */
  async function loadLeads() {
    const response = await sendMessage({ type: 'GET_LEADS' });
    if (response?.leads) {
      // Retroactively clean bad categories from previously stored leads
      allLeads = retroCleanLeads(response.leads);
      updateCategoryFilter();
      renderTable();
    }
  }

  /**
   * Load user settings.
   */
  async function loadSettings() {
    const response = await sendMessage({ type: 'GET_SETTINGS' });
    if (response?.settings) {
      settings = response.settings;
      els.sortSelect.value = settings.sortBy || 'highest_score';
      els.minRatingFilter.value = String(settings.minRating || 0);
      els.minScoreFilter.value = String(settings.minLeadScore || 0);
      els.favoritesOnly.checked = settings.showFavoritesOnly || false;
      if (els.clientTypeFilter) {
        els.clientTypeFilter.value = settings.clientTypeFilter || '';
      }
    }
  }

  /**
   * Persist current filter settings.
   */
  async function saveSettings() {
    settings.sortBy = els.sortSelect.value;
    settings.minRating = parseFloat(els.minRatingFilter.value) || 0;
    settings.minLeadScore = parseInt(els.minScoreFilter.value, 10) || 0;
    settings.categoryFilter = els.categoryFilter.value;
    settings.showFavoritesOnly = els.favoritesOnly.checked;
    settings.clientTypeFilter = els.clientTypeFilter.value;

    await sendMessage({ type: 'SAVE_SETTINGS', settings });
  }

  /**
   * Update a lead in storage.
   * @param {string} id
   * @param {Object} updates
   */
  async function updateLead(id, updates) {
    const response = await sendMessage({ type: 'UPDATE_LEAD', id, updates });
    if (response?.leads) {
      allLeads = response.leads;
      renderTable();
    }
  }

  /**
   * Initialize variation selector options.
   */
  function initVariationSelect() {
    els.variationSelect.innerHTML = '';
    for (let i = 0; i < MapReachMessages.TEMPLATE_COUNT; i++) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `Variation ${i + 1}`;
      els.variationSelect.appendChild(opt);
    }
  }

  /**
   * Initialize client type filter options.
   */
  function initClientTypeFilter() {
    if (typeof MapReachCategories === 'undefined') return;
    els.clientTypeFilter.innerHTML = '<option value="">All Client Types</option>';
    MapReachCategories.getAllTypes().forEach((type) => {
      const opt = document.createElement('option');
      opt.value = type.id;
      opt.textContent = type.label;
      els.clientTypeFilter.appendChild(opt);
    });
  }

  /**
   * Initialize search suggestions options.
   */
  function initSearchIdeas() {
    if (typeof MapReachCategories === 'undefined') return;
    els.searchIdeaSelect.innerHTML = '<option value="">Website client search ideas</option>';
    const ideas = MapReachCategories.getSearchIdeas();
    ideas.forEach((idea) => {
      const opt = document.createElement('option');
      opt.value = idea.query;
      opt.textContent = `${idea.query} (${idea.typeLabel})`;
      els.searchIdeaSelect.appendChild(opt);
    });
  }

  // ─── Event Binding ────────────────────────────────────────────────────

  /**
   * Bind all event listeners.
   */
  function bindEvents() {
    // Scan button — clears all previous leads, shows only fresh results
    els.btnScan.addEventListener('click', async () => {
      // 1. Immediately clear the UI so the user sees a clean slate
      allLeads = [];
      hideDetail();
      renderTable();
      updateCategoryFilter();
      els.leadCount.textContent = '0';

      // 2. Show scanning state
      setStatus('Scanning current view...', true);
      els.btnScan.disabled = true;

      // 3. Trigger the fresh scan in the content script
      //    content.js will clear seenIds and send FRESH_LEADS which replaces storage
      const response = await sendMessage({ type: 'TRIGGER_SCAN' });

      // 4. Wait for content script to scan and background to save, then load
      setTimeout(async () => {
        await loadLeads();
        els.btnScan.disabled = false;
        const count = allLeads.length;
        if (count > 0) {
          setStatus(`Found ${count} lead(s) in current view`);
          showToast(`✓ ${count} fresh lead(s) loaded`);
        } else {
          setStatus('No leads found — try scrolling the results list');
        }
      }, 3000);
    });

    // Search & filters
    els.searchInput.addEventListener('input', () => renderTable());

    els.sortSelect.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.categoryFilter.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.minRatingFilter.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.minScoreFilter.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.favoritesOnly.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.clientTypeFilter.addEventListener('change', async () => {
      await saveSettings();
      renderTable();
    });

    els.btnOpenSearch.addEventListener('click', () => {
      const query = els.searchIdeaSelect.value;
      const url = query
        ? `https://www.google.com/maps/search/${encodeURIComponent(query)}`
        : 'https://www.google.com/maps';
      chrome.tabs.create({ url });
    });

    // Table interactions (event delegation)
    els.leadsBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      e.stopPropagation();
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'favorite') {
        const lead = allLeads.find((l) => l.id === id);
        if (lead) {
          updateLead(id, { favorite: !lead.favorite });
        }
      } else if (action === 'view') {
        showLeadDetail(id);
      }
    });

    els.leadsBody.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-id]');
      if (row && !e.target.closest('[data-action]')) {
        showLeadDetail(row.dataset.id);
      }
    });

    // Detail panel
    els.btnCloseDetail.addEventListener('click', hideDetail);

    els.notesInput.addEventListener(
      'blur',
      () => {
        if (selectedLeadId) {
          updateLead(selectedLeadId, { notes: els.notesInput.value });
        }
      }
    );

    els.variationSelect.addEventListener('change', async () => {
      if (!selectedLeadId) return;
      const lead = allLeads.find((l) => l.id === selectedLeadId);
      if (!lead) return;

      const variation = parseInt(els.variationSelect.value, 10);
      const message = MapReachMessages.generateMessage(lead, variation);
      els.messageOutput.value = message;
      await updateLead(selectedLeadId, { message, messageVariation: variation });
    });

    els.btnRegenerate.addEventListener('click', async () => {
      if (!selectedLeadId) return;
      const lead = allLeads.find((l) => l.id === selectedLeadId);
      if (!lead) return;

      const randomVariation = Math.floor(Math.random() * MapReachMessages.TEMPLATE_COUNT);
      const message = MapReachMessages.generateMessage(lead, randomVariation);
      els.messageOutput.value = message;
      els.variationSelect.value = randomVariation;
      await updateLead(selectedLeadId, { message, messageVariation: randomVariation });
      showToast('New message generated');
    });

    els.btnCopyMessage.addEventListener('click', () => {
      copyToClipboard(els.messageOutput.value);
    });

    // Export & bulk actions
    els.btnCopyAll.addEventListener('click', () => {
      if (filteredLeads.length === 0) {
        showToast('No leads to copy');
        return;
      }
      const text = MapReachExport.formatAllForClipboard(filteredLeads);
      copyToClipboard(text);
    });

    els.btnExportCSV.addEventListener('click', () => {
      if (filteredLeads.length === 0) {
        showToast('No leads to export');
        return;
      }
      MapReachExport.exportCSV(filteredLeads);
      showToast('CSV exported');
    });

    els.btnExportJSON.addEventListener('click', () => {
      if (filteredLeads.length === 0) {
        showToast('No leads to export');
        return;
      }
      MapReachExport.exportJSON(filteredLeads);
      showToast('JSON exported');
    });

    els.btnClear.addEventListener('click', async () => {
      if (!confirm('Clear all saved leads? This cannot be undone.')) return;
      await sendMessage({ type: 'CLEAR_LEADS' });
      allLeads = [];
      hideDetail();
      renderTable();
      showToast('Leads cleared');
    });

    // Listen for background updates (incremental scroll results)
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === 'LEADS_UPDATED') {
        const cleaned = retroCleanLeads(message.leads || []);

        if (message.isFresh) {
          // Fresh scan: completely replace — no old data
          allLeads = cleaned;
          hideDetail();
          els.btnScan.disabled = false;
        } else {
          // Incremental scroll: merge new unique leads into existing list
          const existingIds = new Set(allLeads.map((l) => l.id));
          const incoming = cleaned.filter((l) => !existingIds.has(l.id));
          allLeads = [...allLeads, ...incoming];
        }

        updateCategoryFilter();
        renderTable();

        const count = allLeads.filter((l) => l.isPotentialLead !== false).length;
        els.leadCount.textContent = count;

        if (message.isFresh) {
          setStatus(count > 0 ? `Found ${count} lead(s) in current view` : 'No leads found — scroll results to load more');
          if (count > 0) showToast(`✓ ${count} fresh lead(s) loaded`);
        } else if (message.newCount > 0) {
          setStatus(`+${message.newCount} new lead(s) while scrolling`);
        }
      }
    });
  }

  // ─── Init ─────────────────────────────────────────────────────────────

  /**
   * Check if current tab is Google Maps and extract search context.
   */
  async function checkMapsTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url || '';
      const isMaps = url.includes('google.com/maps') || url.includes('maps.google.com');

      if (!isMaps) {
        setStatus('Open Google Maps to scan');
        els.statusDot.classList.add('error');
        if (els.searchContext) els.searchContext.textContent = '';
        return;
      }

      // Extract search query from Maps URL
      let searchQuery = '';
      try {
        const decoded = decodeURIComponent(url);
        const searchMatch = decoded.match(/\/maps\/search\/([^/@]+)/);
        if (searchMatch) searchQuery = searchMatch[1].replace(/\+/g, ' ').trim();

        if (!searchQuery) {
          const qMatch = decoded.match(/[?&]q=([^&]+)/);
          if (qMatch) searchQuery = qMatch[1].replace(/\+/g, ' ').trim();
        }
      } catch {}

      if (searchQuery && els.searchContext) {
        els.searchContext.textContent = `📍 ${searchQuery}`;
        els.searchContext.title = `Showing leads from: ${searchQuery}`;
      } else if (els.searchContext) {
        els.searchContext.textContent = '';
      }

      setStatus('Ready — click Scan for fresh results');
    } catch {
      setStatus('Ready');
    }
  }

  /**
   * Initialize popup.
   */
  async function init() {
    initVariationSelect();
    initClientTypeFilter();
    initSearchIdeas();
    bindEvents();
    await loadSettings();
    await loadLeads();
    await checkMapsTab();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
