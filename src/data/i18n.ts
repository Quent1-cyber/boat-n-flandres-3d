import type { Ambiance, Locale, PhotoMode, SceneConfig } from '../types/scene';

export const LOCALE_STORAGE_KEY = 'boatnflandres-locale';

export function getInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    // Ignore storage access errors (private browsing / sandboxed iframes)
  }
  return 'fr';
}

export function persistLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }
}

export interface UiStrings {
  pageTitle: string;
  boatSubtitle: string;
  airbnbCta: string;
  overviewButton: string;
  overviewAria: string;
  overviewShortcutHint: string;
  ambianceLabels: Record<Ambiance, { full: string; short: string; aria: string }>;
  photoModeBadge: Record<PhotoMode, string>;
  card: {
    closeAria: string;
    instructionsTitle: string;
    openLightboxAria: string;
    prevPhotoAria: string;
    nextPhotoAria: string;
    photosCount: (count: number) => string;
  };
  lightbox: {
    closeAria: string;
    prevAria: string;
    nextAria: string;
    goToPhotoAria: (index: number) => string;
    counter: (current: number, total: number) => string;
  };
  controlsHint: string;
  languageSwitchAria: string;
  hotspotNavAria: string;
}

export const UI_STRINGS: Record<Locale, UiStrings> = {
  fr: {
    pageTitle: "Boat'n Flandres — Guide d'accueil 3D",
    boatSubtitle: 'Houseboat amarré au port de plaisance',
    airbnbCta: 'Annonce Airbnb',
    overviewButton: "Vue d'ensemble",
    overviewAria: "Revenir à la vue d'ensemble (touche R)",
    overviewShortcutHint: 'R',
    ambianceLabels: {
      day: { full: 'Jour', short: 'Jour', aria: 'Ambiance Jour' },
      sunset: { full: 'Crépuscule', short: 'Crép.', aria: 'Ambiance Crépuscule' },
      night: { full: 'Nuit', short: 'Nuit', aria: 'Ambiance Nuit' },
      snow: { full: 'Neige', short: 'Neige', aria: 'Ambiance Neige' },
    },
    photoModeBadge: {
      jour: 'Jour',
      crepuscule: 'Crépuscule',
      nuit: 'Nuit',
      hiver: 'Hiver',
    },
    card: {
      closeAria: 'Fermer la fiche',
      instructionsTitle: 'Infos & consignes pratiques',
      openLightboxAria: 'Afficher la photo en plein écran',
      prevPhotoAria: 'Photo précédente',
      nextPhotoAria: 'Photo suivante',
      photosCount: (count) => `${count} photo${count > 1 ? 's' : ''}`,
    },
    lightbox: {
      closeAria: 'Fermer la galerie plein écran',
      prevAria: 'Image précédente',
      nextAria: 'Image suivante',
      goToPhotoAria: (index) => `Afficher la photo ${index}`,
      counter: (current, total) => `${current} / ${total}`,
    },
    controlsHint: 'Glisser pour tourner · Molette pour zoomer · R pour la vue globale',
    languageSwitchAria: 'Changer la langue',
    hotspotNavAria: 'Accès rapide aux zones du houseboat',
  },
  en: {
    pageTitle: "Boat'n Flandres — Interactive 3D Welcome Guide",
    boatSubtitle: 'Houseboat moored in the marina',
    airbnbCta: 'Airbnb Listing',
    overviewButton: 'Overview',
    overviewAria: 'Return to overview camera (press R)',
    overviewShortcutHint: 'R',
    ambianceLabels: {
      day: { full: 'Day', short: 'Day', aria: 'Day lighting' },
      sunset: { full: 'Twilight', short: 'Dusk', aria: 'Twilight lighting' },
      night: { full: 'Night', short: 'Night', aria: 'Night lighting' },
      snow: { full: 'Snow', short: 'Snow', aria: 'Snow lighting' },
    },
    photoModeBadge: {
      jour: 'Day',
      crepuscule: 'Twilight',
      nuit: 'Night',
      hiver: 'Winter',
    },
    card: {
      closeAria: 'Close panel',
      instructionsTitle: 'Practical tips & house guide',
      openLightboxAria: 'View photo in fullscreen',
      prevPhotoAria: 'Previous photo',
      nextPhotoAria: 'Next photo',
      photosCount: (count) => `${count} photo${count > 1 ? 's' : ''}`,
    },
    lightbox: {
      closeAria: 'Close fullscreen gallery',
      prevAria: 'Previous image',
      nextAria: 'Next image',
      goToPhotoAria: (index) => `View photo ${index}`,
      counter: (current, total) => `${current} / ${total}`,
    },
    controlsHint: 'Drag to orbit · Scroll to zoom · Press R for overview',
    languageSwitchAria: 'Switch language',
    hotspotNavAria: 'Quick jump to houseboat areas',
  },
};

interface HotspotTranslation {
  title: string;
  shortTitle: string;
  description: string;
  instructions: string[];
  captions: Record<string, string>;
}

const HOTSPOT_TRANSLATIONS_EN: Record<string, HotspotTranslation> = {
  exterieur: {
    title: 'Exterior & Bow Terrace',
    shortTitle: 'Exterior',
    description:
      'Contemporary light-wood-clad houseboat on twin catamaran pontoons, moored peacefully along a wooden floating jetty in the marina. Its wooden bow deck with stainless steel railings opens straight into the living room through wide sliding glass doors.',
    instructions: [
      'Step aboard level from the wooden floating pontoon on the port side directly onto the bow terrace.',
      'Warm evening exterior lighting with recessed spots under the bow roof overhang and a side LED strip.',
      'Please keep the stainless steel bow safety chains hooked when young children are on deck.',
    ],
    captions: {
      '/images/exterieur/trois-quarts-tribord.avif':
        'Starboard three-quarter view of the houseboat on twin catamaran pontoons reflecting in the canal',
      '/images/exterieur/houseboat-nuit.avif':
        'Nighttime ambiance along the jetty with warm side LED eave lighting and bow overhang spots',
      '/images/exterieur/facade-avant-sejour.avif':
        'Bow facade with open sliding glass doors into the living room and white fenders',
      '/images/exterieur/proue-ponton-canal.avif':
        'Wooden bow deck, stainless steel railings, and floating pontoon at the water edge',
      '/images/exterieur/quai-babord-marina.avif':
        'Port-side boarding along the wooden pontoon showing panoramic glass bays and round portholes',
      '/images/exterieur/terrasse-proue-baie.avif':
        'Bow terrace overlooking the marina beside the sliding living room entrance',
      '/images/exterieur/poupe-escalier-rooftop.avif':
        'Stern deck with the exterior staircase leading up to the rooftop and pontoon access',
      '/images/exterieur/vue-port-plaisance.avif':
        "Boat'n Flandres moored in the calm marina basin",
    },
  },
  rooftop: {
    title: 'Panoramic Rooftop',
    shortTitle: 'Rooftop',
    description:
      'Private rooftop terrace surfaced in artificial turf and enclosed by stainless steel guardrails, reached via the wooden-step exterior staircase on the stern deck. Enjoy unobstructed 360° views across the marina, boats, and moored barges.',
    instructions: [
      'Access via the exterior staircase on the rear (stern) deck while holding the stainless handrail.',
      'Panoramic views across the entire marina basin and tree-lined canal banks.',
      'For safety, please avoid going onto the rooftop during icy weather or strong winds.',
    ],
    captions: {
      '/images/rooftop/terrasse-rooftop-gazon.avif':
        'Spacious artificial-turf rooftop terrace lined with stainless steel railings overlooking the basin',
      '/images/rooftop/vue-panoramique-peniches.avif':
        'Panoramic rooftop view over moored barges and green canal banks',
      '/images/rooftop/vue-port-plaisance.avif':
        'Marina view over moored pleasure boats from the stainless steel railing',
      '/images/rooftop/acces-escalier-rooftop.avif':
        'Exterior wooden-step staircase connecting the stern deck to the rooftop',
    },
  },
  'sejour-cinema': {
    title: 'Panoramic Lounge & Cinema',
    shortTitle: 'Lounge & Cinema',
    description:
      'Bright open-plan living area wrapped on three sides by floor-to-ceiling glass bays overlooking the water. Furnished with a cream corduroy sofa with terracotta cushions, nesting glass coffee tables, a woven white pouf, and a tripod projection screen with blackout curtains and venetian blinds for movie nights.',
    instructions: [
      'For cinema mode, draw the dark grey blackout curtains on the bow doors and lower the side venetian blinds.',
      'Set up the tripod projection screen facing the corduroy sofa.',
      'Warm linear LED ceiling strips provide soft evening lighting.',
    ],
    captions: {
      '/images/sejour-cinema/sejour-panoramique-canal.avif':
        'Wide view of the sun-filled lounge framed by panoramic glass bays on both sides',
      '/images/sejour-cinema/soiree-cinema-ecran-projection.avif':
        'Evening cinema setup with blackout curtains drawn, blinds lowered, and tripod screen',
      '/images/sejour-cinema/ecran-projection-baie-vitree.avif':
        'Tripod projection screen positioned in front of the starboard marina-view glass bay',
      '/images/sejour-cinema/canape-velours-cotele-baies.avif':
        'Cream corduroy sofa and nesting glass coffee tables beside the panoramic windows',
      '/images/sejour-cinema/vue-proue-terrasse-canal.avif':
        'View from the lounge looking out through the bow sliding doors onto the deck and canal',
      '/images/sejour-cinema/salon-cuisine-espace-repas.avif':
        'Open living space connecting the lounge, equipped kitchenette, and dining corner',
      '/images/sejour-cinema/entree-baies-coulissantes.avif':
        'Entrance through the wide sliding glass doors opening onto the lounge',
      '/images/sejour-cinema/detail-coussins-canape.avif':
        'Detail of the cream corduroy upholstery, soft throw, and terracotta cushions',
    },
  },
  'espace-repas': {
    title: 'Marina-View Dining Area',
    shortTitle: 'Dining Area',
    description:
      'Inviting starboard dining corner featuring a round wood-top tulip table and four transparent chairs with wooden legs, set with matte black tableware and stemmed glasses. Nestled between a round porthole and the panoramic glass bay, with reversible air conditioning overhead.',
    instructions: [
      'The wall-mounted reversible air conditioner above the table quickly heats or cools the main living space.',
      'An auxiliary electric radiator beside the glass bay adds extra warmth on crisp days.',
      'Please close the sliding glass doors while running heating or air conditioning.',
    ],
    captions: {
      '/images/espace-repas/table-repas-hublot-baies.avif':
        'Round dining table and transparent chairs between the starboard porthole and glass bay',
      '/images/espace-repas/coin-repas-vue-marina.avif':
        'Panoramic marina view from the dining area and woven floor pouf',
      '/images/espace-repas/table-ronde-climatisation.avif':
        'Dining corner with wall-mounted reversible AC unit and corridor to the cabins',
      '/images/espace-repas/espace-repas-cuisine-ouverte.webp':
        'Seamless connection between the set dining table and open kitchenette',
      '/images/espace-repas/table-dressee-perspective.avif':
        'Table laid for four guests looking toward the bow terrace and kitchenette',
      '/images/espace-repas/table-hublot-chaises.avif':
        'Round black porthole above the dining table and four designer chairs',
      '/images/espace-repas/detail-vaisselle-noire-marina.avif':
        'Matte black dinnerware, wine glasses, and peaceful marina view',
    },
  },
  cuisine: {
    title: 'Equipped Kitchenette',
    shortTitle: 'Kitchen',
    description:
      'Sleek port-side kitchenette with matte anthracite cabinetry, a solid light-wood countertop lit by under-cabinet LEDs, and a round porthole centered above the black sink. Equipped with a 2-zone induction cooktop, capsule coffee machine, and upper/lower storage.',
    instructions: [
      '2-zone induction hob: operate with the touch controls and let the glass cool before wiping.',
      'Krups capsule coffee machine sits on the countertop to the right of the cooktop.',
      'Use the under-cabinet LED switch for bright task lighting while cooking at night.',
    ],
    captions: {
      '/images/cuisine/cuisine-equipee-hublot.avif':
        'Matte anthracite kitchenette, wooden worktop, and central round porthole',
      '/images/cuisine/evier-noir-hublot-plan-bois.avif':
        'Black sink with gooseneck faucet, amber accent lamp, and porthole view',
      '/images/cuisine/plaque-induction-cafetiere.avif':
        '2-zone induction hob, capsule coffee maker, and under-cabinet LED lighting',
    },
  },
  'salle-de-bain': {
    title: 'Bathroom & Shower',
    shortTitle: 'Bathroom',
    description:
      'Modern starboard bathroom featuring a glass corner shower lined with dark veined marble-effect panels and subtle LED accent lighting, a white floating vanity with backlit mirror, an anthracite heated towel rail, and a marine WC beneath a frosted porthole.',
    instructions: [
      'Marine toilet: please flush toilet paper only in modest amounts (no wipes or sanitary items).',
      'Wall-mounted anthracite electric towel warmer with switch beside the door.',
      'The frosted porthole ensures full privacy while letting in natural daylight.',
    ],
    captions: {
      '/images/salle-de-bain/douche-marbre-hublot.avif':
        'Dark veined marble-effect glass shower, white floating vanity, and frosted porthole',
      '/images/salle-de-bain/salle-de-bain-vue-ensemble.avif':
        'Full view of the bathroom with corner shower, backlit mirror, and marine WC',
      '/images/salle-de-bain/entree-douche-led-couloir.avif':
        'Subtle blue LED shower ambiance seen from the rear corridor',
      '/images/salle-de-bain/seche-serviettes-wc.avif':
        'Anthracite heated towel rail, wood-effect flooring, and WC corner',
    },
  },
  cabines: {
    title: 'The 2 Double Cabins',
    shortTitle: 'Cabins',
    description:
      'Two private aft bedrooms, each featuring a comfortable double bed, an opening round porthole, and its own electric heater. Cabin 1 ("Bonjour", port side) offers under-bed storage drawers and wooden wall hangers; Cabin 2 ("Let\'s Stay in Bed", starboard side) opens directly onto the stern deck via a glazed door and includes a bedside mini-projector.',
    instructions: [
      'Cabin 1 (port side): double bed with storage drawer, pontoon-view porthole, electric heater, and wooden coat hooks.',
      'Cabin 2 (starboard side): double bed, marina-view porthole, bedside shelf mini-projector, and glazed door to the stern deck.',
      'Fresh bath towels are folded on each bed ready for your arrival.',
    ],
    captions: {
      '/images/cabines/cabine-2-acces-pont-arriere.avif':
        'Starboard Cabin 2 with double bed, round porthole, and glazed door to the stern deck',
      '/images/cabines/cabine-2-terrasse-arriere.avif':
        'Direct step-out from Cabin 2 onto the wooden stern deck overlooking the marina',
      '/images/cabines/cabine-2-lit-double-hublot.avif':
        'Cabin 2 ("Let\'s Stay in Bed") with wooden bedside shelf and mini-projector',
      '/images/cabines/cabine-2-hublot-marina.avif':
        'Marina boats framed through Cabin 2\'s round anthracite porthole',
      '/images/cabines/cabine-1-vue-ensemble.avif':
        'Port Cabin 1 ("Bonjour") with double bed, under-bed storage, wooden hangers, and heater',
      '/images/cabines/cabine-1-lit-double-hublot.avif':
        'Cozy ambiance in Cabin 1 with linear ceiling LED and round porthole',
      '/images/cabines/cabine-1-hublot-ponton.avif':
        'Opening round porthole in Cabin 1 looking onto the wooden pontoon and green bank',
    },
  },
};

export function getLocalizedSceneConfig(baseConfig: SceneConfig, locale: Locale): SceneConfig {
  if (locale === 'fr') return baseConfig;

  return {
    ...baseConfig,
    boat: {
      ...baseConfig.boat,
      subtitle: UI_STRINGS.en.boatSubtitle,
      location: 'Flanders, Northern France',
    },
    hotspots: baseConfig.hotspots.map((hotspot) => {
      const tr = HOTSPOT_TRANSLATIONS_EN[hotspot.id];
      if (!tr) return hotspot;
      return {
        ...hotspot,
        title: tr.title,
        shortTitle: tr.shortTitle,
        description: tr.description,
        instructions: tr.instructions,
        images: hotspot.images.map((img) => ({
          ...img,
          caption: tr.captions[img.url] ?? img.caption,
        })),
      };
    }),
  };
}
