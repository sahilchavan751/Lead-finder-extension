/**
 * MapReach AI Lead Finder - Outreach Message Generator
 */

const MapReachMessages = (() => {
  function clean(value) {
    return String(value || '').trim();
  }

  function lower(value) {
    return clean(value).toLowerCase();
  }

  function getClientProfile(business) {
    if (typeof MapReachCategories !== 'undefined') {
      return MapReachCategories.classifyBusiness(business);
    }

    return {
      label: business.clientTypeLabel || 'local business',
      fitScore: business.clientFitScore || 62,
      painPoint: business.clientPainPoint || 'trust, clear services, calls, and customer inquiries',
    };
  }

  function getContext(business = {}) {
    const name = clean(business.name) || 'there';
    const category = clean(business.category);
    const categoryLower = lower(category) || 'local business';
    const rating = clean(business.rating);
    const reviews = parseInt(business.reviews, 10) || 0;
    const platforms = business.thirdPartyPlatforms || [];
    const thirdPartyOnly = business.websiteStatus === 'third_party_only' && platforms.length > 0;
    const platformList = platforms.join(' and ');
    const profile = getClientProfile(business);
    const isUnclaimed = business.isUnclaimed || false;
    const hasBusinessHours = business.hasBusinessHours !== false;
    const hasPhotos = business.hasPhotos !== false;

    const proofLine =
      rating && reviews > 0
        ? `Your ${rating}-star rating with ${reviews} reviews already gives people a reason to trust you.`
        : reviews > 0
          ? `Your ${reviews} reviews already give people a reason to trust you.`
          : 'Your Google Maps listing is already helping people discover you.';

    const gapLine = thirdPartyOnly
      ? `I noticed your listing points people to ${platformList}, but I could not find a dedicated website you fully own.`
      : 'I noticed there is no dedicated website linked to your Google Maps listing.';

    const unclaimedLine = isUnclaimed
      ? 'It also looks like your Google Maps profile has not been claimed yet, which means you may be missing out on managing reviews, updating info, and attracting more customers.'
      : '';

    const missingHoursLine = !hasBusinessHours
      ? 'I also noticed your business hours are not listed, which can make potential customers uncertain about when to visit.'
      : '';

    const typeLabel = profile.label || 'Local Business';
    const painPoint = profile.painPoint || 'trust, clear services, calls, and customer inquiries';

    return {
      name,
      category,
      categoryLower,
      proofLine,
      gapLine,
      unclaimedLine,
      missingHoursLine,
      typeLabel,
      painPoint,
      platformList,
      isUnclaimed,
      hasBusinessHours,
      hasPhotos,
    };
  }

  const TEMPLATES = [
    (ctx) => `Hi ${ctx.name},

Quick idea: your Google Maps listing is already doing the hard part - getting found.

${ctx.gapLine} That missing piece can quietly cost calls, bookings, and customers who want to check you properly before they choose.
${ctx.unclaimedLine ? '\n' + ctx.unclaimedLine + '\n' : ''}
I build fast, mobile-friendly websites for ${ctx.category ? ctx.categoryLower + ' businesses' : 'local businesses'} that make it easy to see services, trust the business, and contact in one tap.

Would you be open to seeing a simple website idea for ${ctx.name}?`,

    (ctx) => `Hello ${ctx.name},

I found you on Google Maps and spotted a clear online growth gap.

${ctx.proofLine} ${ctx.gapLine} A clean website would give those same people a stronger reason to call, visit, book, or message you.
${ctx.unclaimedLine ? '\n' + ctx.unclaimedLine + '\n' : ''}
For ${ctx.typeLabel.toLowerCase()} clients, the biggest wins usually come from ${ctx.painPoint}.

If helpful, I can share a quick homepage structure that would fit your business.`,

    (ctx) => `Hi ${ctx.name},

You are already visible on Google. The next step is making that visibility convert.

${ctx.gapLine} Most customers now check a business online before calling, and a good website can answer their questions before they ever speak to you.
${ctx.missingHoursLine ? '\n' + ctx.missingHoursLine + '\n' : ''}
I create simple, polished websites that turn Maps traffic into direct inquiries for local businesses.

Want me to send over a few ideas for what your website could include?`,

    (ctx) => `Dear ${ctx.name} Team,

Small observation from your Google Maps listing: people can find you, but they do not have a strong website to land on next.

${ctx.proofLine} A dedicated website can turn that trust into action with service details, photos, FAQs, directions, and a clear call button.
${ctx.unclaimedLine ? '\n' + ctx.unclaimedLine + '\n' : ''}
I help ${ctx.category ? ctx.categoryLower + ' businesses' : 'local businesses'} build conversion-focused websites without making the process complicated.

Would a quick 10-minute discussion this week be useful?`,

    (ctx) => `Hi ${ctx.name},

Your Maps profile caught my attention because it has the signals customers look for, but it is missing one important trust asset.

${ctx.gapLine}

A website does not need to be huge. It just needs to make a stranger feel confident enough to call, visit, or book with you.

I can help create a clean site for ${ctx.name} that works well on mobile and is built around real customer inquiries.

Should I share a simple plan?`,

    (ctx) => `Hello ${ctx.name},

There is a small leak in your customer journey right now.

Someone finds ${ctx.name} on Maps, gets interested, then looks for a website to confirm details. ${ctx.gapLine}

That is exactly where a sharp, fast website can help: services, proof, photos, location, and contact options all in one place.
${ctx.missingHoursLine ? '\n' + ctx.missingHoursLine + '\n' : ''}
I build these for ${ctx.typeLabel.toLowerCase()} businesses. Open to a quick idea?`,

    (ctx) => `Hi there,

I came across ${ctx.name}${ctx.category ? ` while looking at ${ctx.categoryLower} businesses` : ' on Google Maps'} and saw a straightforward opportunity.

${ctx.gapLine} A website could help you own your online presence instead of relying only on Maps or third-party pages.

I can build a modern, mobile-first site that helps customers understand what you offer and contact you faster.

Would you like me to send a short example layout?`,

    (ctx) => `Hi ${ctx.name},

Your business already has something many local businesses struggle with: visibility.

${ctx.proofLine} The opportunity is to give that attention a better destination. ${ctx.gapLine}

For a ${ctx.categoryLower}, a website can show services, pricing cues, photos, trust points, and a direct contact path.

I would be happy to suggest a lean website that could support more inquiries.`,

    (ctx) => `Hello ${ctx.name},

I will keep this short: I think ${ctx.name} could win more customers with a dedicated website.

${ctx.gapLine} When customers compare options, the business with clearer information often feels safer and more professional.
${ctx.unclaimedLine ? '\n' + ctx.unclaimedLine + '\n' : ''}
I help local businesses turn that first impression into calls, WhatsApp messages, bookings, and walk-ins.

Can I share a few practical improvements I noticed?`,

    (ctx) => `Hi ${ctx.name},

Your Google Maps listing is a great front door, but it should not be the whole online presence.

${ctx.gapLine} A website gives you a place you control, with your services, best photos, proof, offers, and contact options.

I build affordable sites for ${ctx.typeLabel.toLowerCase()} businesses where the focus is simple: make customers choose you faster.

Would you be open to a quick chat?`,

    (ctx) => `Dear ${ctx.name},

I noticed a chance to make your online presence feel more complete.

${ctx.proofLine} ${ctx.gapLine} That means interested customers may be stopping one step before contacting you.
${ctx.missingHoursLine ? '\n' + ctx.missingHoursLine + '\n' : ''}
A professional website can close that gap by answering the questions people usually have before they call.

I would love to show you what a compact, high-trust site for ${ctx.name} could look like.`,

    (ctx) => `Hi ${ctx.name},

Most local businesses do not need a fancy website. They need a page that makes a new customer say, "Yes, this looks reliable."

${ctx.gapLine}

For ${ctx.typeLabel.toLowerCase()}, the strongest website sections are usually built around ${ctx.painPoint}.

I can help you put that together in a clean, mobile-friendly way. Interested in seeing the idea?`,

    (ctx) => `Hello ${ctx.name},

I found your business on Maps and saw a quick win.

Customers already searching for you are high-intent. ${ctx.gapLine} A website can catch those customers while they are ready to decide.

I create focused websites for local businesses, with clear service sections, trust signals, and easy contact buttons.

Should I send a simple outline tailored to ${ctx.name}?`,

    (ctx) => `Hi ${ctx.name},

This is a quick note because your listing looks like it could convert better with one missing asset.

${ctx.gapLine} A dedicated website would make your business look more established and give customers a clear next step after Maps.
${ctx.unclaimedLine ? '\n' + ctx.unclaimedLine + '\n' : ''}
I help ${ctx.category ? ctx.categoryLower + ' businesses' : 'local businesses'} create websites that are fast, clear, and built to bring inquiries.

Would it be okay if I shared 2-3 website ideas for your business?`,

    // ─── New: Unclaimed profile focused template ──────────────
    (ctx) => ctx.isUnclaimed
      ? `Hi ${ctx.name},

I came across your Google Maps listing and noticed something important: your business profile appears to be unclaimed.

This means anyone can suggest edits to your listing — your hours, photos, even your business name — and you would not be able to control it.

${ctx.gapLine}

Claiming your profile is free and takes just a few minutes, and pairing it with a professional website would give you full control over how customers see your business online.

I help local businesses like yours set up a clean, mobile-friendly web presence. Would you be open to a quick conversation?`
      : `Hi ${ctx.name},

${ctx.proofLine}

${ctx.gapLine} A professional website would give you full control over how customers see your business online and help convert Maps visitors into calls and bookings.

I help ${ctx.typeLabel.toLowerCase()} businesses set up clean, effective web presences. Would you be open to a quick conversation?`,

    // ─── New: Multi-gap awareness template ────────────────────
    (ctx) => {
      const gaps = [];
      if (ctx.gapLine) gaps.push('no dedicated website');
      if (ctx.isUnclaimed) gaps.push('unclaimed Google profile');
      if (!ctx.hasBusinessHours) gaps.push('missing business hours');
      if (!ctx.hasPhotos) gaps.push('no professional photos');

      const gapList = gaps.length > 1
        ? gaps.slice(0, -1).join(', ') + ' and ' + gaps[gaps.length - 1]
        : gaps[0] || 'room for improvement';

      return `Hi ${ctx.name},

I reviewed your Google Maps presence and found a few areas where small changes could drive more customers to you: ${gapList}.

${ctx.proofLine} The foundation is already strong. Filling these gaps would make the difference between someone scrolling past and someone calling you.

I specialize in helping ${ctx.typeLabel.toLowerCase()} businesses build a complete, professional online presence.

Would you like me to put together a quick action plan for ${ctx.name}?`;
    },
  ];

  /**
   * Generate a personalized outreach message for a business.
   * @param {Object} business
   * @param {number} [variationIndex] - Optional specific template index
   * @returns {string}
   */
  function generateMessage(business, variationIndex) {
    const ctx = getContext(business);
    const index =
      variationIndex !== undefined
        ? variationIndex % TEMPLATES.length
        : hashString(ctx.name) % TEMPLATES.length;

    return TEMPLATES[index](ctx);
  }

  /**
   * Generate all message variations for a business.
   * @param {Object} business
   * @returns {string[]}
   */
  function generateAllVariations(business) {
    return TEMPLATES.map((_, i) => generateMessage(business, i));
  }

  /**
   * Simple string hash for consistent variation selection.
   * @param {string} str
   * @returns {number}
   */
  function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  return {
    generateMessage,
    generateAllVariations,
    TEMPLATE_COUNT: TEMPLATES.length,
  };
})();

if (typeof self !== 'undefined') {
  self.MapReachMessages = MapReachMessages;
}
