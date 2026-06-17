/**
 * MapReach AI Lead Finder - Export Utilities
 */

const MapReachExport = (() => {
  /**
   * Convert leads to CSV string.
   * @param {Object[]} leads
   * @returns {string}
   */
  function toCSV(leads) {
    const headers = [
      'Business Name',
      'Category',
      'Rating',
      'Reviews',
      'Phone Number',
      'Address',
      'Website Status',
      'Third-Party Platforms',
      'Lead Score',
      'Opportunity Score',
      'Quality Tier',
      'Notes',
      'Favorite',
      'Generated Message',
    ];

    const escapeCSV = (value) => {
      const str = String(value ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = leads.map((lead) =>
      [
        lead.name,
        lead.category,
        lead.rating,
        lead.reviews,
        lead.phone,
        lead.address,
        lead.websiteStatus,
        (lead.thirdPartyPlatforms || []).join('; '),
        lead.leadScore,
        lead.opportunityScore ?? lead.analysis?.opportunityScore ?? '',
        lead.analysis?.tier ?? '',
        lead.notes ?? '',
        lead.favorite ? 'Yes' : 'No',
        lead.message ?? '',
      ]
        .map(escapeCSV)
        .join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Convert leads to JSON string.
   * @param {Object[]} leads
   * @returns {string}
   */
  function toJSON(leads) {
    const exportData = leads.map((lead) => ({
      businessName: lead.name,
      category: lead.category,
      rating: lead.rating,
      reviews: lead.reviews,
      phoneNumber: lead.phone,
      address: lead.address,
      websiteStatus: lead.websiteStatus,
      thirdPartyPlatforms: lead.thirdPartyPlatforms || [],
      externalLinks: (lead.externalLinks || []).map((l) => l.url || l),
      website: lead.website,
      leadScore: lead.leadScore,
      opportunityScore: lead.opportunityScore ?? lead.analysis?.opportunityScore,
      qualityTier: lead.analysis?.tier,
      qualitySummary: lead.analysis?.summary,
      notes: lead.notes,
      favorite: lead.favorite,
      generatedMessage: lead.message,
      scannedAt: lead.scannedAt,
    }));

    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Trigger file download in popup context.
   * @param {string} content
   * @param {string} filename
   * @param {string} mimeType
   */
  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Export leads as CSV file.
   * @param {Object[]} leads
   */
  function exportCSV(leads) {
    const csv = toCSV(leads);
    const timestamp = new Date().toISOString().slice(0, 10);
    downloadFile(csv, `mapreach-leads-${timestamp}.csv`, 'text/csv;charset=utf-8');
  }

  /**
   * Export leads as JSON file.
   * @param {Object[]} leads
   */
  function exportJSON(leads) {
    const json = toJSON(leads);
    const timestamp = new Date().toISOString().slice(0, 10);
    downloadFile(json, `mapreach-leads-${timestamp}.json`, 'application/json');
  }

  /**
   * Format all leads with messages for clipboard.
   * @param {Object[]} leads
   * @returns {string}
   */
  function formatAllForClipboard(leads) {
    return leads
      .map((lead, i) => {
        const header = `--- Lead ${i + 1}: ${lead.name} (Score: ${lead.leadScore}) ---`;
        const details = [
          `Category: ${lead.category || 'N/A'}`,
          `Rating: ${lead.rating || 'N/A'} (${lead.reviews || 0} reviews)`,
          `Phone: ${lead.phone || 'N/A'}`,
          `Address: ${lead.address || 'N/A'}`,
          `Website: ${lead.websiteStatus}${(lead.thirdPartyPlatforms || []).length ? ' (' + lead.thirdPartyPlatforms.join(', ') + ')' : ''}`,
        ].join('\n');
        const message = lead.message || '';
        return `${header}\n${details}\n\n${message}`;
      })
      .join('\n\n' + '='.repeat(50) + '\n\n');
  }

  return {
    toCSV,
    toJSON,
    exportCSV,
    exportJSON,
    formatAllForClipboard,
  };
})();

if (typeof self !== 'undefined') {
  self.MapReachExport = MapReachExport;
}
