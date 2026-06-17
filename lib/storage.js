/**
 * MapReach AI Lead Finder - Chrome Storage API Wrapper
 */

const MapReachStorage = (() => {
  const KEYS = {
    LEADS: 'mapreach_leads',
    SETTINGS: 'mapreach_settings',
    MESSAGES: 'mapreach_messages',
  };

  const DEFAULT_SETTINGS = {
    minRating: 0,
    minLeadScore: 0,
    categoryFilter: '',
    clientTypeFilter: '',
    showFavoritesOnly: false,
    sortBy: 'highest_score',
    autoScan: true,
  };

  /**
   * Get all stored leads.
   * @returns {Promise<Object[]>}
   */
  async function getLeads() {
    const result = await chrome.storage.local.get(KEYS.LEADS);
    return result[KEYS.LEADS] || [];
  }

  /**
   * Save leads array to storage.
   * @param {Object[]} leads
   */
  async function saveLeads(leads) {
    await chrome.storage.local.set({ [KEYS.LEADS]: leads });
  }

  /**
   * Merge new leads with existing, avoiding duplicates.
   * @param {Object[]} newLeads
   * @returns {Promise<Object[]>} Updated leads array
   */
  async function mergeLeads(newLeads) {
    const existing = await getLeads();
    const leadMap = new Map();

    existing.forEach((lead) => {
      leadMap.set(lead.id, lead);
    });

    newLeads.forEach((lead) => {
      const existingLead = leadMap.get(lead.id);
      if (existingLead) {
        // Preserve user-edited fields
        leadMap.set(lead.id, {
          ...lead,
          notes: existingLead.notes ?? lead.notes,
          favorite: existingLead.favorite ?? lead.favorite,
          message: existingLead.message ?? lead.message,
          messageVariation: existingLead.messageVariation ?? lead.messageVariation,
        });
      } else {
        leadMap.set(lead.id, lead);
      }
    });

    const merged = Array.from(leadMap.values());
    await saveLeads(merged);
    return merged;
  }

  /**
   * Update a single lead by ID.
   * @param {string} id
   * @param {Object} updates
   */
  async function updateLead(id, updates) {
    const leads = await getLeads();
    const index = leads.findIndex((l) => l.id === id);
    if (index !== -1) {
      leads[index] = { ...leads[index], ...updates };
      await saveLeads(leads);
    }
    return leads;
  }

  /**
   * Clear all leads.
   */
  async function clearLeads() {
    await chrome.storage.local.set({ [KEYS.LEADS]: [] });
  }

  /**
   * Get user settings.
   * @returns {Promise<Object>}
   */
  async function getSettings() {
    const result = await chrome.storage.local.get(KEYS.SETTINGS);
    return { ...DEFAULT_SETTINGS, ...(result[KEYS.SETTINGS] || {}) };
  }

  /**
   * Save user settings.
   * @param {Object} settings
   */
  async function saveSettings(settings) {
    const current = await getSettings();
    await chrome.storage.local.set({
      [KEYS.SETTINGS]: { ...current, ...settings },
    });
  }

  /**
   * Get cached outreach messages.
   * @returns {Promise<Object>}
   */
  async function getMessages() {
    const result = await chrome.storage.local.get(KEYS.MESSAGES);
    return result[KEYS.MESSAGES] || {};
  }

  /**
   * Save outreach message for a lead.
   * @param {string} leadId
   * @param {string} message
   */
  async function saveMessage(leadId, message) {
    const messages = await getMessages();
    messages[leadId] = message;
    await chrome.storage.local.set({ [KEYS.MESSAGES]: messages });
  }

  return {
    KEYS,
    getLeads,
    saveLeads,
    mergeLeads,
    updateLead,
    clearLeads,
    getSettings,
    saveSettings,
    getMessages,
    saveMessage,
    DEFAULT_SETTINGS,
  };
})();

if (typeof self !== 'undefined') {
  self.MapReachStorage = MapReachStorage;
}
