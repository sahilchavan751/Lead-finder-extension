/**
 * MapReach AI Lead Finder - Lead Scoring Module
 * Shared between content script and popup via script inclusion.
 */

const MapReachScoring = (() => {
  const SCORE_WEIGHTS = {
    NO_WEBSITE: 40,
    HIGH_RATING: 15,
    MANY_REVIEWS: 12,
    HAS_PHONE: 10,
    UNCLAIMED_PROFILE: 15,
    NO_BUSINESS_HOURS: 4,
    NO_PHOTOS: 4,
  };

  const MAX_SCORE = 100;
  const HIGH_RATING_THRESHOLD = 4.0;
  const REVIEW_COUNT_THRESHOLD = 50;

  /**
   * Calculate lead score based on business attributes.
   * @param {Object} business
   * @returns {number} Score 0-100
   */
  function calculateLeadScore(business) {
    let score = 0;

    const noDedicatedSite =
      typeof MapReachWebsites !== 'undefined'
        ? MapReachWebsites.lacksDedicatedWebsite(business)
        : !business.website || business.websiteStatus !== 'has_website';

    if (noDedicatedSite) {
      score += SCORE_WEIGHTS.NO_WEBSITE;
    }

    const rating = parseFloat(business.rating);
    if (!isNaN(rating) && rating > HIGH_RATING_THRESHOLD) {
      score += SCORE_WEIGHTS.HIGH_RATING;
    }

    const reviews = parseInt(business.reviews, 10);
    if (!isNaN(reviews) && reviews > REVIEW_COUNT_THRESHOLD) {
      score += SCORE_WEIGHTS.MANY_REVIEWS;
    }

    if (business.phone && business.phone.trim()) {
      score += SCORE_WEIGHTS.HAS_PHONE;
    }

    // Unclaimed profile = very high opportunity
    if (business.isUnclaimed) {
      score += SCORE_WEIGHTS.UNCLAIMED_PROFILE;
    }

    // Missing business hours = extra opportunity signal
    if (business.hasBusinessHours === false) {
      score += SCORE_WEIGHTS.NO_BUSINESS_HOURS;
    }

    // Missing photos
    if (business.hasPhotos === false) {
      score += SCORE_WEIGHTS.NO_PHOTOS;
    }

    return Math.min(score, MAX_SCORE);
  }

  /**
   * Build an opportunity gaps list — concrete service-selling angles.
   * @param {Object} business
   * @returns {Object[]} Array of { id, label, icon, description }
   */
  function buildOpportunityGaps(business) {
    const gaps = [];

    const noDedicatedSite =
      typeof MapReachWebsites !== 'undefined'
        ? MapReachWebsites.lacksDedicatedWebsite(business)
        : !business.website || business.websiteStatus !== 'has_website';

    if (noDedicatedSite) {
      gaps.push({
        id: 'no_website',
        label: 'No dedicated website',
        icon: '🌐',
        description: 'Business has no website — ideal candidate for web design services.',
      });
    }

    if (business.isUnclaimed) {
      gaps.push({
        id: 'unclaimed',
        label: 'Unclaimed Google profile',
        icon: '🔓',
        description: 'Profile is unclaimed on Google Maps — the owner may not manage their online presence at all.',
      });
    }

    if (business.hasBusinessHours === false) {
      gaps.push({
        id: 'no_hours',
        label: 'No business hours listed',
        icon: '🕐',
        description: 'Operating hours are missing — customers may skip this business for a competitor that shows hours.',
      });
    }

    if (business.hasPhotos === false) {
      gaps.push({
        id: 'no_photos',
        label: 'No professional photos',
        icon: '📷',
        description: 'No photos on the listing — first impressions suffer without visual proof.',
      });
    }

    if (!business.phone || !business.phone.trim()) {
      gaps.push({
        id: 'no_phone',
        label: 'No phone number',
        icon: '📞',
        description: 'Missing phone number — customers who want to call will bounce.',
      });
    }

    const rating = parseFloat(business.rating) || 0;
    if (rating > 0 && rating < 4.0) {
      gaps.push({
        id: 'low_rating',
        label: 'Reputation management needed',
        icon: '⭐',
        description: `Rating is ${business.rating} — could benefit from reputation management and review strategy.`,
      });
    }

    const thirdPartyOnly = business.websiteStatus === 'third_party_only';
    if (thirdPartyOnly) {
      const platforms = (business.thirdPartyPlatforms || []).join(', ');
      gaps.push({
        id: 'third_party_only',
        label: 'Relies on third-party platforms',
        icon: '🔗',
        description: `Only listed on ${platforms || 'third-party platforms'} — no control over branding or customer journey.`,
      });
    }

    return gaps;
  }

  /**
   * AI-style lead quality analysis based on score and attributes.
   * @param {Object} business
   * @returns {Object} Analysis with tier, summary, opportunity score, and gaps
   */
  function analyzeLeadQuality(business) {
    const score = business.leadScore ?? calculateLeadScore(business);
    const rating = parseFloat(business.rating) || 0;
    const reviews = parseInt(business.reviews, 10) || 0;
    const hasPhone = !!(business.phone && business.phone.trim());
    const noDedicatedSite =
      typeof MapReachWebsites !== 'undefined'
        ? MapReachWebsites.lacksDedicatedWebsite(business)
        : !business.website || business.websiteStatus !== 'has_website';

    const thirdPartyOnly = business.websiteStatus === 'third_party_only';
    const platforms = business.thirdPartyPlatforms || [];
    const categoryProfile =
      typeof MapReachCategories !== 'undefined'
        ? MapReachCategories.classifyBusiness(business)
        : {
            id: business.clientType || 'other_local',
            label: business.clientTypeLabel || 'Other Local Business',
            fitScore: business.clientFitScore || 62,
            painPoint: business.clientPainPoint || 'local credibility, clear services, calls, and customer trust',
          };

    let tier = 'low';
    let summary = '';
    let opportunityScore = score;

    if (score >= 85) {
      tier = 'hot';
      summary = thirdPartyOnly
        ? `Excellent prospect — strong Maps presence with only third-party links (${platforms.join(', ')}), no dedicated website.`
        : 'Excellent prospect — established business with strong reviews, no website, and contact info available.';
    } else if (score >= 65) {
      tier = 'warm';
      summary = thirdPartyOnly
        ? `Strong prospect — listed on ${platforms.join(', ') || 'third-party platforms'} but lacks a professional website.`
        : 'Strong prospect — good visibility on Maps with clear opportunity for a web presence.';
    } else if (score >= 50) {
      tier = 'moderate';
      summary = thirdPartyOnly
        ? 'Moderate prospect — relies on external platforms; could benefit from own website.'
        : 'Moderate prospect — missing website but may need additional qualification.';
    } else {
      tier = 'low';
      summary = 'Lower priority — limited signals or already has online presence.';
    }

    if (business.isUnclaimed) {
      summary += ' Profile appears unclaimed — very high conversion potential.';
    }

    const factors = [];
    if (business.isUnclaimed) factors.push('unclaimed profile');
    if (thirdPartyOnly) factors.push(`only ${platforms.join('/') || 'third-party'} links`);
    else if (noDedicatedSite) factors.push('no website');
    if (rating >= 4.5) factors.push('excellent rating');
    else if (rating >= 4.0) factors.push('good rating');
    if (reviews > 100) factors.push('high review volume');
    else if (reviews > 50) factors.push('solid review count');
    if (hasPhone) factors.push('phone available');
    if (business.hasBusinessHours === false) factors.push('no hours listed');
    if (business.hasPhotos === false) factors.push('no photos');
    if (categoryProfile.fitScore >= 85) factors.push(`${categoryProfile.label.toLowerCase()} buyer fit`);
    else if (categoryProfile.fitScore >= 75) factors.push(`${categoryProfile.label.toLowerCase()} fit`);

    if (factors.length > 0) {
      summary += ` Key signals: ${factors.join(', ')}.`;
    }

    // Business opportunity score blends lead score with engagement signals
    let opportunityBonus = 0;
    if (reviews > 100 && rating >= 4.0) opportunityBonus += 5;
    if (hasPhone && noDedicatedSite) opportunityBonus += 5;
    if (thirdPartyOnly) opportunityBonus += 3;
    if (business.isUnclaimed) opportunityBonus += 8;
    if (categoryProfile.fitScore >= 85) opportunityBonus += 8;
    else if (categoryProfile.fitScore >= 75) opportunityBonus += 5;
    opportunityScore = Math.min(MAX_SCORE, score + opportunityBonus);

    // Build opportunity gaps
    const opportunityGaps = buildOpportunityGaps(business);

    return {
      tier,
      summary,
      opportunityScore,
      score,
      clientType: categoryProfile.id,
      clientTypeLabel: categoryProfile.label,
      clientFitScore: categoryProfile.fitScore,
      recommendedAngle: `Lead with ${categoryProfile.painPoint}.`,
      opportunityGaps,
    };
  }

  /**
   * Determine if business is a potential lead (no website).
   * @param {Object} business
   * @returns {boolean}
   */
  function isPotentialLead(business) {
    if (typeof MapReachWebsites !== 'undefined') {
      return MapReachWebsites.isPotentialLead(business);
    }
    return business.websiteStatus !== 'has_website';
  }

  /**
   * Generate a unique ID for deduplication.
   * @param {Object} business
   * @returns {string}
   */
  function generateBusinessId(business) {
    const name = (business.name || '').toLowerCase().trim();
    const address = (business.address || '').toLowerCase().trim();
    return `${name}::${address}`;
  }

  return {
    calculateLeadScore,
    analyzeLeadQuality,
    buildOpportunityGaps,
    isPotentialLead,
    generateBusinessId,
    MAX_SCORE,
  };
})();

// Export for service worker (importScripts)
if (typeof self !== 'undefined' && typeof module === 'undefined') {
  self.MapReachScoring = MapReachScoring;
}
