/**
 * MapReach AI Lead Finder - Website Classification
 * Distinguishes dedicated business websites from third-party platform links.
 */

const MapReachWebsites = (() => {
  /**
   * Extract actual destination URL from Google redirection proxy links.
   * e.g., https://www.google.com/url?q=https://irahotels.com/&sa=...
   * @param {string} url
   * @returns {string}
   */
  function cleanRedirectUrl(url) {
    if (!url) return '';
    try {
      // Decode URL if it contains %3A%2F%2F or similar
      const decodedUrl = decodeURIComponent(url);
      const parsed = new URL(decodedUrl);
      
      // Check if it's a google redirect URL
      if (parsed.hostname.match(/\bgoogle\.[a-z.]{2,6}$/) && parsed.pathname.includes('/url')) {
        const q = parsed.searchParams.get('q') || parsed.searchParams.get('url');
        if (q) {
          return q;
        }
      }
    } catch (e) {
      // Fallback: check query parameters using regex if URL parsing fails
      const match = url.match(/[?&](q|url)=([^&]+)/);
      if (match) {
        try {
          return decodeURIComponent(match[2]);
        } catch {}
      }
    }
    return url;
  }

  /** Platforms that are NOT a business's own website */
  const THIRD_PARTY_DOMAINS = [
    // Food delivery — India
    'swiggy.com',
    'zomato.com',
    'dunzo.com',
    'blinkit.com',
    'zeptonow.com',
    'zepto.com',
    'bigbasket.com',
    'eatfit.in',
    'dotpe.in',
    'thriveco.in',
    // Food delivery — Global
    'ubereats.com',
    'doordash.com',
    'grubhub.com',
    'deliveroo.com',
    'justeat.',
    'foodpanda.',
    'talabat.com',
    'careem.com',
    'seamless.com',
    'postmates.com',
    'wolt.com',
    'glovoapp.com',
    // Reservations & booking
    'opentable.com',
    'resy.com',
    'bookatable.com',
    'fresha.com',
    'booksy.com',
    'calendly.com',
    'acuityscheduling.com',
    // Ordering / POS landing pages (not a real site)
    'toasttab.com',
    'chownow.com',
    'menufy.com',
    'gloriafood.com',
    'upserve.com',
    // Link aggregators
    'linktr.ee',
    'linktree.com',
    'bio.link',
    'taplink.cc',
    'campsite.bio',
    'lnk.bio',
    'beacons.ai',
    'stan.store',
    // Messaging shortcuts
    'wa.me',
    'api.whatsapp.com',
    't.me',
    'm.me',
    // Maps & review platforms (not own website)
    'yelp.com',
    'tripadvisor.com',
    'foursquare.com',
    'trustpilot.com',
    'google.com',
    'goo.gl',
    'maps.google',
    'g.page',
    'business.site',
    // Social media
    'facebook.com',
    'fb.com',
    'instagram.com',
    'twitter.com',
    'x.com',
    'youtube.com',
    'youtu.be',
    'linkedin.com',
    'tiktok.com',
    'pinterest.com',
    'snapchat.com',
    // Marketplaces (seller pages, not own site)
    'amazon.in',
    'amazon.com',
    'flipkart.com',
    'meesho.com',
    'etsy.com',
    'ebay.com',
    // Google-hosted single pages
    'sites.google.com',
    'googleusercontent.com',
  ];

  /** Friendly display names for known platforms */
  const PLATFORM_NAMES = {
    'swiggy.com': 'Swiggy',
    'zomato.com': 'Zomato',
    'dunzo.com': 'Dunzo',
    'ubereats.com': 'Uber Eats',
    'doordash.com': 'DoorDash',
    'grubhub.com': 'Grubhub',
    'deliveroo.com': 'Deliveroo',
    'foodpanda.': 'Foodpanda',
    'talabat.com': 'Talabat',
    'opentable.com': 'OpenTable',
    'fresha.com': 'Fresha',
    'linktr.ee': 'Linktree',
    'facebook.com': 'Facebook',
    'instagram.com': 'Instagram',
    'wa.me': 'WhatsApp',
    'api.whatsapp.com': 'WhatsApp',
  };

  /**
   * Extract hostname from a URL string.
   * @param {string} url
   * @returns {string}
   */
  function getHostname(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return url.toLowerCase();
    }
  }

  /**
   * Check if URL belongs to a third-party platform (not own website).
   * @param {string} url
   * @returns {boolean}
   */
  function isThirdPartyUrl(url) {
    if (!url) return false;
    const cleaned = cleanRedirectUrl(url);
    const lower = cleaned.toLowerCase();
    const host = getHostname(cleaned);
    return THIRD_PARTY_DOMAINS.some(
      (domain) => host.includes(domain) || lower.includes(domain)
    );
  }

  /**
   * Check if URL is a dedicated business website.
   * @param {string} url
   * @returns {boolean}
   */
  function isDedicatedWebsite(url) {
    if (!url || !url.startsWith('http')) return false;
    const cleaned = cleanRedirectUrl(url);
    return !isThirdPartyUrl(cleaned);
  }

  /**
   * Classify a URL.
   * @param {string} url
   * @returns {'dedicated'|'third_party'|'invalid'}
   */
  function classifyUrl(url) {
    const cleaned = cleanRedirectUrl(url);
    if (!cleaned || !cleaned.match(/^https?:\/\//i)) return 'invalid';
    if (isThirdPartyUrl(cleaned)) return 'third_party';
    return 'dedicated';
  }

  /**
   * Get friendly platform name from URL.
   * @param {string} url
   * @returns {string}
   */
  function getPlatformName(url) {
    const cleaned = cleanRedirectUrl(url);
    const host = getHostname(cleaned);
    for (const [domain, name] of Object.entries(PLATFORM_NAMES)) {
      if (host.includes(domain) || cleaned.toLowerCase().includes(domain)) {
        return name;
      }
    }
    // Capitalize hostname as fallback
    const parts = host.split('.');
    return parts.length >= 2 ? parts[parts.length - 2] : host;
  }

  /**
   * Determine website status from collected links.
   * @param {Array<{url: string, label?: string}>} links
   * @returns {Object}
   */
  function resolveWebsiteStatus(links) {
    let dedicated = null;
    const thirdParty = [];

    for (const link of links) {
      const url = cleanRedirectUrl(link.url || '');
      const type = classifyUrl(url);

      if (type === 'dedicated') {
        dedicated = url;
        break;
      }
      if (type === 'third_party') {
        thirdParty.push({
          url,
          platform: getPlatformName(url),
          label: link.label || '',
        });
      }
    }

    if (dedicated) {
      return {
        website: dedicated,
        websiteStatus: 'has_website',
        externalLinks: [],
        thirdPartyPlatforms: [],
      };
    }

    if (thirdParty.length > 0) {
      const platforms = [...new Set(thirdParty.map((t) => t.platform))];
      return {
        website: thirdParty[0].url,
        websiteStatus: 'third_party_only',
        externalLinks: thirdParty,
        thirdPartyPlatforms: platforms,
      };
    }

    return {
      website: '',
      websiteStatus: 'none',
      externalLinks: [],
      thirdPartyPlatforms: [],
    };
  }

  /**
   * Human-readable website status label.
   * @param {Object} business
   * @returns {string}
   */
  function getStatusLabel(business) {
    switch (business.websiteStatus) {
      case 'has_website':
        return 'Has Site';
      case 'third_party_only': {
        const platforms = business.thirdPartyPlatforms || [];
        if (platforms.length > 0) {
          return `Third-party (${platforms.slice(0, 2).join(', ')}${platforms.length > 2 ? '…' : ''})`;
        }
        return 'Third-party only';
      }
      default:
        return 'No Site';
    }
  }

  /**
   * Whether business counts as a potential lead (no dedicated website).
   * @param {Object} business
   * @returns {boolean}
   */
  function isPotentialLead(business) {
    return (
      business.websiteStatus === 'none' ||
      business.websiteStatus === 'third_party_only' ||
      (!business.website && business.websiteStatus !== 'has_website')
    );
  }

  /**
   * Whether business lacks a dedicated website (for scoring).
   * @param {Object} business
   * @returns {boolean}
   */
  function lacksDedicatedWebsite(business) {
    return isPotentialLead(business);
  }

  return {
    THIRD_PARTY_DOMAINS,
    cleanRedirectUrl,
    isThirdPartyUrl,
    isDedicatedWebsite,
    classifyUrl,
    getPlatformName,
    resolveWebsiteStatus,
    getStatusLabel,
    isPotentialLead,
    lacksDedicatedWebsite,
  };
})();

if (typeof self !== 'undefined') {
  self.MapReachWebsites = MapReachWebsites;
}
