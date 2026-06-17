/**
 * MapReach AI Lead Finder - Background Service Worker
 * Handles lead merging, storage, and cross-context messaging.
 */

importScripts(
  'lib/websites.js',
  'lib/categories.js',
  'lib/scoring.js',
  'lib/storage.js',
  'lib/messages.js'
);

/** @type {{ count: number, lastScan: string|null, isScanning: boolean }} */
let scanState = {
  count: 0,
  lastScan: null,
  isScanning: false,
};

/**
 * Enrich lead with message and analysis if missing.
 * @param {Object} lead
 * @returns {Object}
 */
function enrichLead(lead) {
  const enriched = { ...lead };

  if (!enriched.leadScore) {
    enriched.leadScore = MapReachScoring.calculateLeadScore(enriched);
  }

  if (!enriched.analysis) {
    enriched.analysis = MapReachScoring.analyzeLeadQuality(enriched);
    enriched.opportunityScore = enriched.analysis.opportunityScore;
  }

  if (typeof MapReachCategories !== 'undefined') {
    const profile = MapReachCategories.classifyBusiness(enriched);
    enriched.clientType = enriched.clientType || profile.id;
    enriched.clientTypeLabel = enriched.clientTypeLabel || profile.label;
    enriched.clientFitScore = enriched.clientFitScore || profile.fitScore;
    enriched.clientPainPoint = enriched.clientPainPoint || profile.painPoint;
  }

  if (!enriched.message) {
    enriched.message = MapReachMessages.generateMessage(enriched);
  }

  enriched.isPotentialLead = MapReachWebsites.isPotentialLead(enriched);

  return enriched;
}

/**
 * Handle incremental new leads — merges with existing stored leads.
 * @param {Object[]} leads
 */
async function handleNewLeads(leads) {
  const enriched = leads.map(enrichLead);
  const merged = await MapReachStorage.mergeLeads(enriched);

  scanState.count = merged.filter((l) => l.isPotentialLead).length;
  scanState.lastScan = new Date().toISOString();
  scanState.isScanning = false;

  chrome.runtime.sendMessage({
    type: 'LEADS_UPDATED',
    leads: merged,
    newCount: enriched.length,
    isFresh: false,
  }).catch(() => {});
}

/**
 * Handle fresh scan results — REPLACES all stored leads with new ones.
 * This is triggered by the Scan button click.
 * @param {Object[]} leads
 */
async function handleFreshLeads(leads) {
  const enriched = leads.map(enrichLead);

  // Completely replace — no merge with old data
  await MapReachStorage.saveLeads(enriched);

  scanState.count = enriched.filter((l) => l.isPotentialLead).length;
  scanState.lastScan = new Date().toISOString();
  scanState.isScanning = false;

  chrome.runtime.sendMessage({
    type: 'LEADS_UPDATED',
    leads: enriched,
    newCount: enriched.length,
    isFresh: true,
  }).catch(() => {});
}

/**
 * Message router for extension contexts.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'NEW_LEADS':
          scanState.isScanning = true;
          await handleNewLeads(message.leads);
          sendResponse({ success: true });
          break;

        case 'FRESH_LEADS':
          // From Scan button — replace all data
          scanState.isScanning = true;
          await handleFreshLeads(message.leads);
          sendResponse({ success: true });
          break;

        case 'SCAN_STATUS':
          sendResponse({ success: true, state: scanState });
          break;

        case 'SCAN_ERROR':
          scanState.isScanning = false;
          console.error('[MapReach] Scan error:', message.error);
          sendResponse({ success: false });
          break;

        case 'GET_LEADS':
          const leads = await MapReachStorage.getLeads();
          sendResponse({ leads });
          break;

        case 'SAVE_LEADS':
          await MapReachStorage.saveLeads(message.leads);
          sendResponse({ success: true });
          break;

        case 'GET_SCAN_STATE':
          sendResponse({ state: scanState });
          break;

        case 'UPDATE_LEAD':
          const updated = await MapReachStorage.updateLead(message.id, message.updates);
          sendResponse({ leads: updated });
          break;

        case 'CLEAR_LEADS':
          await MapReachStorage.clearLeads();
          scanState.count = 0;
          sendResponse({ success: true });
          break;

        case 'SAVE_SETTINGS':
          await MapReachStorage.saveSettings(message.settings);
          sendResponse({ success: true });
          break;

        case 'GET_SETTINGS':
          const settings = await MapReachStorage.getSettings();
          sendResponse({ settings });
          break;

        case 'REGENERATE_MESSAGE':
          const lead = message.lead;
          const variation = message.variationIndex;
          const newMessage = MapReachMessages.generateMessage(lead, variation);
          await MapReachStorage.updateLead(lead.id, {
            message: newMessage,
            messageVariation: variation,
          });
          sendResponse({ message: newMessage });
          break;

        case 'TRIGGER_SCAN':
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab?.id) {
            scanState.isScanning = true;
            chrome.tabs.sendMessage(tab.id, { type: 'FORCE_SCAN' }).catch(() => {
              scanState.isScanning = false;
            });
          }
          sendResponse({ success: true });
          break;

        default:
          sendResponse({ error: 'Unknown message type' });
      }
    } catch (err) {
      console.error('[MapReach] Background error:', err);
      sendResponse({ error: err.message });
    }
  })();

  return true; // Keep channel open for async response
});

/**
 * Initialize extension on install/update.
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await MapReachStorage.saveSettings(MapReachStorage.DEFAULT_SETTINGS);
    console.log('[MapReach] Extension installed successfully');
  }
});
