// How a value came to be. Every layer says it next to its source and its time, so that
// an estimate is not taken for a measurement. No layer of this version is a simulation.
//
// The notes follow what each source says about itself: README.md, «Παρατήρηση, εκτίμηση, καταγραφή».
// A new layer needs one line in BASIS; without it the app says that the kind is not stated.
const KINDS = Object.freeze({
  observed: { el: ['παρατήρηση', 'μετρήθηκε ή φωτογραφήθηκε'], en: ['observation', 'measured or photographed'] },
  estimated: { el: ['εκτίμηση', 'υπολογίστηκε ή βγήκε από μοντέλο'], en: ['estimate', 'worked out, or the output of a model'] },
  recorded: { el: ['καταγραφή', 'γράφτηκε σε χάρτη ή κατάλογο'], en: ['record', 'entered in a map or a catalogue'] },
  unstated: { el: ['δεν δηλώνεται', 'η πηγή δεν λέει πώς προέκυψαν'], en: ['not stated', 'the source does not say how they came to be'] },
});

const MODEL = ['estimated', 'υπολογισμός μοντέλου, όχι μέτρηση σταθμού', 'worked out by a model, not measured by a station'];
const BASIS = Object.freeze({
  // The layers of app.js, by their id. After the hyphen: one point, when its source tells more.
  cameras: ['observed', 'πραγματική εικόνα, με την καθυστέρηση του παρόχου της', 'a real picture, with the delay of its host'],
  traffic: ['estimated', 'από οχήματα εν κινήσει, ανά τέταρτο της ώρας', 'from vehicles in motion, every quarter of an hour'],
  aircraft: ['observed', 'θέσεις που στέλνουν τα ίδια τα αεροσκάφη (ADS-B)', 'positions sent by the aircraft themselves (ADS-B)'],
  'aircraft-sent': ['observed', 'θέση που έστειλε το ίδιο το αεροσκάφος (ADS-B)', 'position sent by the aircraft itself (ADS-B)'],
  'aircraft-calculated': ['estimated', 'θέση υπολογισμένη από δέκτες ή ραντάρ, όχι από το αεροσκάφος', 'position worked out by receivers or radar, not sent by the aircraft'],
  'aircraft-unknown': ['unstated', 'η πηγή δεν λέει πώς βρέθηκε η θέση', 'the source does not say how the position was found'],
  places: ['recorded', 'στοιχεία από εθελοντές του OpenStreetMap', 'entered by OpenStreetMap volunteers'],
  quakes: ['observed', 'από σεισμογράφους· οι πρώτες λύσεις είναι αυτόματες', 'from seismographs; the first solutions are automatic'],
  'quakes-automatic': ['observed', 'αυτόματη λύση από σεισμογράφους, δεν την έχει ελέγξει άνθρωπος', 'automatic solution from seismographs, not reviewed by a human'],
  'quakes-reviewed': ['observed', 'από σεισμογράφους, ελεγμένη από άνθρωπο', 'from seismographs, reviewed by a human'],
  natural: ['recorded', 'κατάλογος της NASA· η θέση και η έκταση είναι ενδεικτικές', 'a NASA catalogue; position and extent are indicative'],
  wind: MODEL, rain: MODEL, waves: MODEL, weather: MODEL,
  iss: ['estimated', 'θέση υπολογισμένη από την τροχιά', 'position worked out from the orbit'],
  // What the map itself is made of.
  streets: ['recorded', 'δρόμοι, ονόματα και σχήματα κτιρίων από εθελοντές του OpenStreetMap', 'streets, names and building shapes entered by OpenStreetMap volunteers'],
  // github.com/openmaptiles/openmaptiles, building.sql: COALESCE(height, levels * 3.66, 5)
  heights: ['estimated', 'ύψη κτιρίων από τους ορόφους· όπου δεν υπάρχουν στοιχεία, 5 m', 'building heights from their floors; 5 m where nothing is known'],
  mosaic: ['observed', 'μωσαϊκό παλαιότερων δορυφορικών λήψεων, όχι σημερινή εικόνα', 'a mosaic of older satellite pictures, not of today'],
  scene: ['observed', 'μία δορυφορική λήψη, με την ημερομηνία της', 'one satellite picture, with its date'],
  archive: ['observed', 'δορυφορική λήψη αρχείου', 'an archive satellite picture'],
  aerial: ['observed', 'φωτογραφία αρχείου· η υπηρεσία δεν δίνει ημερομηνία λήψης', 'an archive photograph; the service gives no date for it'],
  sun: ['estimated', 'από την ώρα και τη θέση του Ήλιου', 'from the time and the position of the Sun'],
});

const describe = (kind, lang, note) => {
  const [word, meaning] = KINDS[kind][lang === 'en' ? 'en' : 'el'];
  return { kind, word, note: note ?? meaning };
};

/** { kind, word, note } of a layer, or of one of its points when `basis` says more about it. */
export function qualityOf(id, lang = 'el', basis = '') {
  const key = [`${id}-${basis}`, id].find(name => Object.hasOwn(BASIS, name));
  if (!key) return describe('unstated', lang);
  const [kind, el, en] = BASIS[key];
  return describe(kind, lang, lang === 'en' ? en : el);
}

/** What the three words mean, for the key above the list of sources. */
export const qualityKey = lang => ['observed', 'estimated', 'recorded'].map(kind => describe(kind, lang));
