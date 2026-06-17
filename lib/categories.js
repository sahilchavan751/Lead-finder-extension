/**
 * MapReach AI Lead Finder - Client Category Intelligence
 * Groups Google Maps categories into web-development prospect types.
 */

const MapReachCategories = (() => {
  const CLIENT_TYPES = [
    {
      id: 'food_hospitality',
      label: 'Food & Hospitality',
      fitScore: 92,
      painPoint: 'menus, bookings, delivery links, gallery, and direct calls',
      keywords: [
        'restaurant',
        'cafe',
        'coffee',
        'bakery',
        'sweet',
        'dessert',
        'ice cream',
        'pizza',
        'biryani',
        'dhaba',
        'bar',
        'pub',
        'caterer',
        'cloud kitchen',
        'hotel',
        'resort',
      ],
      searchIdeas: [
        'restaurants near me',
        'cafes near me',
        'bakeries near me',
        'caterers near me',
        'cloud kitchens near me',
      ],
    },
    {
      id: 'beauty_wellness',
      label: 'Beauty & Wellness',
      fitScore: 90,
      painPoint: 'service menus, booking requests, before-after photos, and reviews',
      keywords: [
        'salon',
        'spa',
        'barber',
        'beauty parlour',
        'makeup',
        'nail',
        'massage',
        'wellness',
        'gym',
        'fitness',
        'yoga',
        'pilates',
      ],
      searchIdeas: [
        'salons near me',
        'spas near me',
        'barbers near me',
        'gyms near me',
        'yoga classes near me',
      ],
    },
    {
      id: 'health_clinics',
      label: 'Health Clinics',
      fitScore: 88,
      painPoint: 'trust pages, appointment calls, treatments, location, and doctor profiles',
      keywords: [
        'clinic',
        'dentist',
        'dental',
        'dermatologist',
        'physiotherapy',
        'physio',
        'doctor',
        'pediatrician',
        'eye clinic',
        'optometrist',
        'diagnostic',
        'veterinary',
        'vet',
      ],
      searchIdeas: [
        'dentists near me',
        'clinics near me',
        'physiotherapists near me',
        'dermatologists near me',
        'veterinary clinics near me',
      ],
    },
    {
      id: 'home_services',
      label: 'Home Services',
      fitScore: 86,
      painPoint: 'urgent call leads, quote forms, service areas, and proof of work',
      keywords: [
        'plumber',
        'electrician',
        'carpenter',
        'painter',
        'pest control',
        'cleaning',
        'repair',
        'ac repair',
        'appliance',
        'contractor',
        'interior designer',
        'roofer',
        'landscaper',
      ],
      searchIdeas: [
        'plumbers near me',
        'electricians near me',
        'pest control near me',
        'cleaning services near me',
        'interior designers near me',
      ],
    },
    {
      id: 'education_training',
      label: 'Education & Training',
      fitScore: 82,
      painPoint: 'course pages, admissions inquiries, schedules, and parent trust',
      keywords: [
        'school',
        'preschool',
        'tuition',
        'coaching',
        'academy',
        'institute',
        'training',
        'music class',
        'dance class',
        'language',
        'computer class',
      ],
      searchIdeas: [
        'tuition classes near me',
        'coaching institutes near me',
        'preschools near me',
        'music classes near me',
        'dance academies near me',
      ],
    },
    {
      id: 'automotive',
      label: 'Automotive',
      fitScore: 80,
      painPoint: 'service packages, quote requests, calls, maps directions, and photo proof',
      keywords: [
        'car wash',
        'mechanic',
        'garage',
        'auto repair',
        'bike service',
        'car service',
        'detailing',
        'tyre',
        'tire',
        'wheel alignment',
      ],
      searchIdeas: [
        'car wash near me',
        'car repair near me',
        'bike service near me',
        'auto garages near me',
        'car detailing near me',
      ],
    },
    {
      id: 'events_creative',
      label: 'Events & Creative',
      fitScore: 84,
      painPoint: 'portfolio galleries, packages, inquiry forms, and seasonal demand',
      keywords: [
        'photographer',
        'videographer',
        'event planner',
        'wedding planner',
        'decorator',
        'dj',
        'banquet',
        'party planner',
        'caterer',
      ],
      searchIdeas: [
        'photographers near me',
        'event planners near me',
        'wedding planners near me',
        'banquet halls near me',
        'decorators near me',
      ],
    },
    {
      id: 'professional_services',
      label: 'Professional Services',
      fitScore: 78,
      painPoint: 'credibility, service pages, lead forms, consultations, and case results',
      keywords: [
        'lawyer',
        'advocate',
        'accountant',
        'chartered accountant',
        'ca ',
        'architect',
        'consultant',
        'insurance',
        'real estate',
        'property dealer',
        'financial planner',
      ],
      searchIdeas: [
        'lawyers near me',
        'chartered accountants near me',
        'architects near me',
        'real estate agents near me',
        'insurance agents near me',
      ],
    },
    {
      id: 'retail_specialty',
      label: 'Retail & Specialty',
      fitScore: 74,
      painPoint: 'product catalogues, store visits, WhatsApp orders, and local SEO',
      keywords: [
        'boutique',
        'jewelry',
        'jewellery',
        'florist',
        'furniture',
        'pet shop',
        'hardware',
        'optical',
        'pharmacy',
        'gift shop',
        'electronics',
        'tiles',
      ],
      searchIdeas: [
        'boutiques near me',
        'jewellery stores near me',
        'florists near me',
        'furniture stores near me',
        'pet shops near me',
      ],
    },
    {
      id: 'travel_property',
      label: 'Travel & Property',
      fitScore: 76,
      painPoint: 'booking inquiries, room/gallery pages, itineraries, and trust signals',
      keywords: [
        'travel agency',
        'tour operator',
        'hotel',
        'hostel',
        'homestay',
        'guest house',
        'pg',
        'paying guest',
        'real estate',
        'property',
      ],
      searchIdeas: [
        'travel agencies near me',
        'tour operators near me',
        'homestays near me',
        'guest houses near me',
        'real estate agencies near me',
      ],
    },
  ];

  const DEFAULT_TYPE = {
    id: 'other_local',
    label: 'Other Local Business',
    fitScore: 62,
    painPoint: 'local credibility, clear services, calls, and customer trust',
    keywords: [],
    searchIdeas: [
      'local businesses near me',
      'new businesses near me',
      'high rated businesses near me',
    ],
  };

  function normalize(value) {
    return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /**
   * Classify a Maps business into a website-development client type.
   * @param {Object|string} business
   * @returns {Object}
   */
  function classifyBusiness(business) {
    const text =
      typeof business === 'string'
        ? normalize(business)
        : normalize([business.name, business.category, business.address].join(' '));

    let bestType = DEFAULT_TYPE;
    let bestHits = 0;

    for (const type of CLIENT_TYPES) {
      const hits = type.keywords.reduce((count, keyword) => {
        return text.includes(normalize(keyword)) ? count + 1 : count;
      }, 0);

      if (hits > bestHits || (hits === bestHits && hits > 0 && type.fitScore > bestType.fitScore)) {
        bestType = type;
        bestHits = hits;
      }
    }

    return {
      id: bestType.id,
      label: bestType.label,
      fitScore: bestType.fitScore,
      painPoint: bestType.painPoint,
      matchedSignals: bestHits,
      searchIdeas: bestType.searchIdeas,
    };
  }

  function getTypeById(id) {
    return CLIENT_TYPES.find((type) => type.id === id) || DEFAULT_TYPE;
  }

  function getAllTypes() {
    return [...CLIENT_TYPES, DEFAULT_TYPE];
  }

  function getSearchIdeas() {
    return CLIENT_TYPES.flatMap((type) =>
      type.searchIdeas.map((query) => ({
        typeId: type.id,
        typeLabel: type.label,
        query,
      }))
    );
  }

  return {
    CLIENT_TYPES,
    DEFAULT_TYPE,
    classifyBusiness,
    getTypeById,
    getAllTypes,
    getSearchIdeas,
  };
})();

if (typeof self !== 'undefined') {
  self.MapReachCategories = MapReachCategories;
}
