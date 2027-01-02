import { renderDirectory } from './city-directory.js';
import { ORTHO, inThessaloniki, LANDMARKS, CITY_ARCHIVE, cityWebLink } from './orthophoto.js';
import { CanvasMap } from './canvas-map.js';
import { loadWind, loadRain, loadWaves } from './conditions.js';
import { VIEWS, readings, sharedLayers, sameView } from './monitor.js';
import { SENTINEL_CATALOG } from './sentinel.js';
import { CITIES, loadEarthquakes, loadNaturalEvents, loadISS, searchPlaces, getWeather } from './data.js';
import { createPresentation, presentationOptions, SATELLITE, NASA_IMAGERY, DESTINATIONS } from './presentation.js';
import { loadCameras, cameraFeed } from './cameras.js';
import { createCameraViewer } from './camera-ui.js';
import { loadTraffic, congestedRoads } from './traffic.js';
import { loadAircraft } from './aircraft.js';
import { loadPlaces } from './places.js';
import { addCameraLayers, addTrafficLayers, addAircraftLayers, addPlaceLayers, selectCamera } from './city-layers.js';
import { paintCameras, paintTraffic, paintAircraft, paintPlaces } from './city-canvas.js';
import { createCityMap, GLYPHS } from './city-map.js';
import { qualityKey, qualityOf } from './quality.js';

const $ = (id) => document.getElementById(id);
const svg = (name, className = 'icon') => `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)');
const words = {
  el: {
    skip:'Μετάβαση στα εργαλεία', explorer:'WORLD EXPLORER', openWorld:'Ο κόσμος, λίγο πιο κοντά.', yourPerspective:'ΜΙΑ ΝΕΑ ΟΠΤΙΚΗ', onePlanet:'Ένας πλανήτης.\nΧιλιάδες ιστορίες.', introText:'Περιστρέψτε τη Γη. Ανακαλύψτε τι συμβαίνει.', exploreWorld:'ΕΞΕΡΕΥΝΗΣΗ', layers:'Επίπεδα', activity:'Συμβάντα', explore:'Προορισμοί', sources:'Πηγές', planetInMotion:'Ο πλανήτης σε κίνηση', chooseLayers:'Επιλέξτε όσα θέλετε να δείτε.', mapAppearance:'ΕΜΦΑΝΙΣΗ ΧΑΡΤΗ', grid:'Γεωγραφικό πλέγμα', labels:'Ονόματα στον παγκόσμιο χάρτη', globe:'Υδρόγειος', flatMap:'Επίπεδος', sourceNote:'Ανοιχτές πηγές, με ξεχωριστό χρόνο ενημέρωσης. Επιλέξτε ένα σημείο για λεπτομέρειες.', latestActivity:'Πρόσφατα συμβάντα', activityHint:'Από τα ενεργά επίπεδα. Πατήστε για μετάβαση.', somewhereNew:'Πού θα πάμε;', startExploring:'ΑΦΕΤΗΡΙΕΣ', loadingMap:'Ανοίγουμε τον κόσμο…', mapUnavailable:'Ο χάρτης δεν είναι διαθέσιμος', tryAgain:'Νέα προσπάθεια', dragToExplore:'Σύρετε για εξερεύνηση', earthquakePeriod:'Σεισμοί', lastHour:'Τελευταία ώρα', lastSixHours:'Τελευταίες 6 ώρες', lastDay:'Τελευταίες 24 ώρες', exploreMap:'Εξερεύνηση χάρτη', aboutTitle:'Μια ανοιχτή ματιά στον κόσμο.', aboutText:'Ανεξάρτητη εφαρμογή για την εξερεύνηση δημόσιων γεωγραφικών δεδομένων. Οι ενδείξεις εμφανίζουν την τελευταία διαθέσιμη ενημέρωση κάθε πηγής· δεν αποτελούν σύστημα προειδοποίησης.', aboutFootnote:'Αρχική ιδέα εξερεύνησης: nortonbreads.com/map. Το Lio Atlas έχει δικό του κώδικα και σχεδιασμό και δεν συνδέεται με το αρχικό site. Χωρίς λογαριασμό, διαφημίσεις ή εντοπισμό θέσης.', quakes:'Σεισμοί', natural:'Φυσικά φαινόμενα', iss:'Διαστημικός σταθμός', loading:'Σύνδεση…', updating:'Ενημέρωση…', waiting:'Αναμονή', disabled:'Ανενεργή πηγή', unavailable:'Μη διαθέσιμη', cached:'Προηγούμενη λήψη', retry:'Επανάληψη', ready:'πηγές συνδεδεμένες', noActive:'Δεν υπάρχουν ενεργές πηγές', noEvents:'Δεν υπάρχουν διαθέσιμα συμβάντα για τα επιλεγμένα επίπεδα και το χρονικό διάστημα.', items:'σημεία', justNow:'μόλις τώρα', source:'Πηγή', readSource:'Άνοιγμα πηγής', searchPlaceholder:'Πόλη ή περιοχή…', searching:'Αναζήτηση…', searchPrompt:'Γράψτε τουλάχιστον δύο χαρακτήρες.', noPlaces:'Δεν βρέθηκε περιοχή. Δοκιμάστε άλλη γραφή.', searchError:'Η αναζήτηση δεν είναι διαθέσιμη. Δοκιμάστε μια από τις αφετηρίες.', localSearch:'Τοπικός κατάλογος πόλεων. Η online αναζήτηση δεν είναι διαθέσιμη.', currentWeather:'Τρέχουσες συνθήκες μοντέλου', weatherLoading:'Φόρτωση καιρού…', weatherUnavailable:'Τα δεδομένα καιρού δεν είναι διαθέσιμα τώρα.', feelsLike:'Αίσθηση', wind:'Άνεμος', weatherModel:'Πρόγνωση μοντέλου · Open-Meteo', showAll:'Προβολή των πρώτων 75 σημείων. Όλα τα διαθέσιμα σημεία εμφανίζονται στον χάρτη.', copied:'Ο σύνδεσμος προβολής αντιγράφηκε.', copyLink:'Αντιγράψτε τον σύνδεσμο:', darkTheme:'Σκοτεινό θέμα', lightTheme:'Φωτεινό θέμα', search:'Αναζήτηση περιοχής', world:'Επιστροφή στον κόσμο', greece:'Μετάβαση στην Ελλάδα', north:'Βορράς επάνω', zoomIn:'Μεγέθυνση', zoomOut:'Σμίκρυνση', share:'Κοινοποίηση προβολής', close:'Κλείσιμο', about:'Σχετικά', refresh:'Ανανέωση', mapError:'Ελέγξτε τη σύνδεση και την υποστήριξη WebGL του browser. Η λίστα δεδομένων και η αναζήτηση παραμένουν διαθέσιμες.', mapTimeout:'Η υπηρεσία χαρτογράφησης καθυστερεί ή δεν είναι προσβάσιμη. Μπορείτε να εξερευνήσετε τα δεδομένα από το πλαίσιο.', mapCredits:'Χαρτογράφηση', lightMaps:'Natural Earth · OpenStreetMap', dataSources:'Πηγές δεδομένων', sourceIntro:'Κάθε πηγή λειτουργεί και ενημερώνεται ανεξάρτητα.', addSource:'ΠΡΟΣΘΗΚΗ ΔΙΚΗΣ ΣΑΣ ΠΗΓΗΣ', sourceName:'Όνομα πηγής', sourceURL:'Διεύθυνση HTTPS GeoJSON', sourceRequirements:'Δημόσιο GeoJSON με σημεία και άδεια πρόσβασης από browser (CORS). Για RSS ή μυστικά API keys χρειάζεται server.', addSourceButton:'Προσθήκη πηγής', received:'Λήψη', dataTime:'Χρόνος δεδομένων', noTimestamp:'Χωρίς χρονοσήμανση', clear:'Αίθριος', cloudy:'Νεφώσεις', fog:'Ομίχλη', rain:'Βροχή', snow:'Χιόνι', storm:'Καταιγίδα', condition:'Κωδικός καιρού', localCountry:'Ελλάδα'
  },
  en: {
    skip:'Skip to explorer tools', explorer:'WORLD EXPLORER', openWorld:'The world, a little closer.', yourPerspective:'A NEW PERSPECTIVE', onePlanet:'One planet.\nA thousand stories.', introText:'Turn the globe. Discover what is happening.', exploreWorld:'EXPLORER', layers:'Layers', activity:'Activity', explore:'Explore', sources:'Sources', planetInMotion:'A planet in motion', chooseLayers:'Choose the stories you want to see.', mapAppearance:'MAP APPEARANCE', grid:'Geographic grid', labels:'World map labels', globe:'Globe', flatMap:'Flat map', sourceNote:'Public sources, each with its own update time. Choose a point to see its story.', latestActivity:'Recent activity', activityHint:'From enabled layers. Select an item to fly there.', somewhereNew:'Where shall we go?', startExploring:'START EXPLORING', loadingMap:'Opening up the world…', mapUnavailable:'The map is unavailable', tryAgain:'Try again', dragToExplore:'Drag to explore', earthquakePeriod:'Earthquakes', lastHour:'Past hour', lastSixHours:'Past 6 hours', lastDay:'Past 24 hours', exploreMap:'Explore the map', aboutTitle:'An open view of the world.', aboutText:'An independent explorer for public geographic data. Each source shows its latest available update. This is not an emergency warning system.', aboutFootnote:'Exploration concept inspired by nortonbreads.com/map. Lio Atlas uses its own code and design and is not affiliated with that site. No account, advertisements or location tracking.', quakes:'Earthquakes', natural:'Natural events', iss:'Space station', loading:'Connecting…', updating:'Updating…', waiting:'Waiting', disabled:'Source disabled', unavailable:'Unavailable', cached:'Previous download', retry:'Retry', ready:'sources connected', noActive:'No sources enabled', noEvents:'No events available for the selected layers and time range.', items:'points', justNow:'just now', source:'Source', readSource:'View original source', searchPlaceholder:'City or region…', searching:'Searching…', searchPrompt:'Enter at least two characters.', noPlaces:'No places found. Try a different spelling.', searchError:'Search is unavailable. Try one of the destinations below.', localSearch:'Local city catalogue. Online search is unavailable.', currentWeather:'Current model conditions', weatherLoading:'Loading weather…', weatherUnavailable:'Weather data is currently unavailable.', feelsLike:'Feels like', wind:'Wind', weatherModel:'Model forecast · Open-Meteo', showAll:'Showing the first 75 points. All available points are shown on the map.', copied:'View link copied to clipboard.', copyLink:'Copy this link:', darkTheme:'Dark theme', lightTheme:'Light theme', search:'Search places', world:'Back to the world', greece:'Fly to Greece', north:'North up', zoomIn:'Zoom in', zoomOut:'Zoom out', share:'Share this view', close:'Close', about:'About', refresh:'Refresh', mapError:'Check your connection and browser WebGL support. The data list and search are still available.', mapTimeout:'The map service is slow or unreachable. You can still explore data in the panel.', mapCredits:'Mapping', lightMaps:'Natural Earth · OpenStreetMap', dataSources:'Data sources', sourceIntro:'Each source connects and updates independently.', addSource:'ADD YOUR OWN SOURCE', sourceName:'Source name', sourceURL:'HTTPS GeoJSON URL', sourceRequirements:'Public GeoJSON points with browser access enabled (CORS). RSS feeds and secret API keys need a server.', addSourceButton:'Add source', received:'Received', dataTime:'Data timestamp', noTimestamp:'No timestamp', clear:'Clear sky', cloudy:'Cloudy', fog:'Fog', rain:'Rain', snow:'Snow', storm:'Thunderstorm', condition:'Weather code', localCountry:'Greece'
  }
};
Object.assign(words.el, {
  baseMap:'Υπόβαθρο', mapStyle:'Χάρτης', satelliteStyle:'Δορυφόρος', lighting:'Φωτισμός',
  lightingDay:'Ημέρα', lightingNight:'Νύχτα', lightingLive:'Τρέχουσα ώρα', atmosphere:'Ατμόσφαιρα',
  quickDestinations:'Γρήγορες μεταβάσεις', greeceShort:'Ελλάδα', creteShort:'Κρήτη', athensShort:'Αθήνα', thessalonikiShort:'Θεσσαλονίκη',
  satelliteCaption:'Μωσαϊκό 2016/2017 · όχι ζωντανή εικόνα',
  globalCaption:'Παγκόσμια εικόνα από το αρχείο',
  globalImagerySource:'Παγκόσμιες εικόνες ημέρας / νύχτας',
  globalImageryDescription:'Blue Marble: ημερήσια Γη · Black Marble 2016: καταγεγραμμένα νυχτερινά φώτα',
  blueMarbleCredit:'Blue Marble 2004 · NASA Earth Observatory / Reto Stöckli · NordNordWest',
  blackMarbleCredit:'NASA Earth Observatory · νυχτερινό μωσαϊκό παρατηρήσεων του 2016',
  globalImageryFailed:'Η εικόνα NASA δεν άνοιξε. Δοκίμασε ξανά.',
  regionalNightCaption:'Υπολογισμένη σκίαση στα κοντινά',
  localCaption:'Τοπική εικόνα 2016–2017',
  localImages:'Αποθηκευμένες εικόνες',
  atticaShort:'Αττική', centralAthensShort:'Κέντρο Αθήνας',
  localFallback:'Εμφανίζεται η αποθηκευμένη εικόνα.',
  globalFallback:'Η εικόνα NASA έχει περιορισμένη λεπτομέρεια εδώ.',
  onlineImages:'Διαδικτυακά κοντινά',
  imageryReady:'Διαθέσιμη εικόνα',
  satelliteLoading:'Φόρτωση δορυφορικών εικόνων…',
  satelliteFailed:'Τα διαδικτυακά κοντινά δεν φορτώθηκαν.',
  satellitePartial:'Μερικά κοντινά δεν φορτώθηκαν.',
  satelliteResolution:'Φτάσατε τη λεπτομέρεια της εικόνας. Για δρόμους επιλέξτε Χάρτης.',
  liveLight:'Υπολογισμός μέρας / νύχτας', nightLight:'Νυχτερινός φωτισμός παρουσίασης',
  imagerySource:'Δορυφορικό υπόβαθρο', solarSource:'Ηλιακός φωτισμός',
  solarDescription:'Προσεγγιστικός γεωμετρικός υπολογισμός από UTC · χωρίς δεδομένα καιρού'
});
Object.assign(words.en, {
  baseMap:'Basemap', mapStyle:'Map', satelliteStyle:'Satellite', lighting:'Lighting',
  lightingDay:'Day', lightingNight:'Night', lightingLive:'Current time', atmosphere:'Atmosphere',
  quickDestinations:'Quick destinations', greeceShort:'Greece', creteShort:'Crete', athensShort:'Athens', thessalonikiShort:'Thessaloniki',
  satelliteCaption:'2016/2017 mosaic · not live imagery',
  globalCaption:'Bundled world image',
  globalImagerySource:'Global day / night imagery',
  globalImageryDescription:'Blue Marble: daytime Earth · Black Marble 2016: observed night lights',
  blueMarbleCredit:'Blue Marble 2004 · NASA Earth Observatory / Reto Stöckli · NordNordWest',
  blackMarbleCredit:'NASA Earth Observatory · composite of 2016 night observations',
  globalImageryFailed:'The NASA image could not load. Try again.',
  regionalNightCaption:'Calculated shading on close-ups',
  localCaption:'Offline image from 2016–2017',
  localImages:'Offline images',
  atticaShort:'Attica', centralAthensShort:'Central Athens',
  localFallback:'The saved image is shown.',
  globalFallback:'NASA imagery has limited detail here.',
  onlineImages:'Online close-ups',
  imageryReady:'Imagery available',
  satelliteLoading:'Loading satellite imagery…',
  satelliteFailed:'Online close-ups did not load.',
  satellitePartial:'Some close-ups did not load.',
  satelliteResolution:'Imagery detail limit reached. Select Map for streets.',
  liveLight:'Calculated day / night', nightLight:'Night lighting for presentation',
  imagerySource:'Satellite basemap', solarSource:'Sunlight',
  solarDescription:'Approximate geometric calculation from UTC · no weather data'
});
Object.assign(words.el,{
  watch:'ΠΑΡΑΚΟΛΟΥΘΗΣΗ',points:'σημεία',earthMode:'Πλανήτης',weatherMode:'Καιρός',seaMode:'Θάλασσα',
  windLayer:'Άνεμος στην Ελλάδα',rainLayer:'Υετός στην Ελλάδα',waveLayer:'Ύψος κύματος',
  watchEarth:'Σεισμοί και φυσικά φαινόμενα στον κόσμο',watchWeather:'Άνεμος και υετός · εκτιμήσεις μοντέλου για ελληνικές πόλεις',
  watchSea:'Κύματα στις ελληνικές θάλασσες · εκτιμήσεις μοντέλου',watchSpace:'Τελευταία θέση του Διεθνούς Διαστημικού Σταθμού',
  filterLayer:'Επίπεδο', allLayers:'Όλα τα ενεργά',cacheNote:'* Αποθηκευμένη τιμή',
  citySlow:'Η λήψη αργεί. Η φόρτωση συνεχίζεται…',cityRetrying:'Νέα προσπάθεια σύνδεσης…',
  cityTimeout:'Η αεροφωτογραφία καθυστερεί.',cityOffline:'Χωρίς σύνδεση. Θα δοκιμάσουμε ξανά όταν επανέλθει.',
  openOnline:'Άνοιγμα online ↗',cityWaiting:'Φόρτωση αεροφωτογραφίας…',cityMissing:'Η αεροφωτογραφία δεν φορτώθηκε',
  cityStored:'Αποθηκευμένη εικόνα Θεσσαλονίκης · Sentinel-2 · δημοσίευση 2019',cityZoomLimit:'Για λεπτομέρεια δρόμων απαιτείται σύνδεση.',
  aerial:'Αεροφωτογραφία',cityZoom:'Κοντινά',tower:'Λευκός Πύργος',square:'Αριστοτέλους',rotunda:'Ροτόντα',
  aerialInfo:'Θεσσαλονίκη · από τη γενική προβολή · ορθοφωτογραφία αρχείου · μη εμπορική χρήση',
  aerialCaption:'Αεροφωτογραφία αρχείου · LSO25 · 50 cm',
  aerialLoading:'Φόρτωση αεροφωτογραφίας Θεσσαλονίκης…',
  aerialFailed:'Η αεροφωτογραφία στο κέντρο δεν φορτώθηκε.',aerialSource:'Ελληνικό Κτηματολόγιο',
  aerialNotice:'Η σκίαση και οι επιγραφές προστίθενται στον χάρτη από το Lio Atlas.',
  recent:'Πρόσφατες λήψεις πόλεων', cloud:'Νέφωση σκηνής', recentWaiting:'Αναζήτηση λήψης Sentinel-2…',
  recentMissing:'Δεν φορτώθηκε πρόσφατη λήψη Sentinel-2.',
  recentEmpty:'Δεν βρέθηκε κατάλληλη λήψη Sentinel-2 στις τελευταίες 60 ημέρες με νέφωση έως 10%.',
  recentCatalog:'Δεν ήταν δυνατή η αναζήτηση στον κατάλογο Sentinel-2.',
  recentTiles:'Η εικόνα Sentinel-2 για το κέντρο της πόλης δεν φόρτωσε.',
  recentTimeout:'Η υπηρεσία Sentinel-2 άργησε να απαντήσει.',
  recentInfo:'Αθήνα και Θεσσαλονίκη · ζουμ 9+ · έως 60 ημέρες · νέφωση σκηνής έως 10%',
  worldShort:'Κόσμος', cleanView:'Καθαρή θέα', toolsBack:'Εργαλεία', labels:'Ονόματα στον χάρτη',
  localSearch:'Αποτελέσματα από τον τοπικό κατάλογο.', globalCaption:'Παγκόσμια εικόνα',
  noLights:'Τα νυχτερινά φώτα δεν άνοιξαν. Εμφανίζεται σκίαση.',
  limited:'Περιορισμένη ανάλυση εκτός σύνδεσης', nightLight:'Νυχτερινή όψη',
  mapAppearance:'ΠΡΟΒΟΛΗ',dragToExplore:'Σύρε για περιστροφή'
});
Object.assign(words.en,{
  watch:'MONITOR',points:'points',earthMode:'Earth',weatherMode:'Weather',seaMode:'Sea',
  windLayer:'Wind in Greece',rainLayer:'Precipitation in Greece',waveLayer:'Wave height',
  watchEarth:'Earthquakes and natural events around the world',watchWeather:'Wind and precipitation · model estimates for Greek cities',
  watchSea:'Waves in Greek waters · model estimates',watchSpace:'Last reported position of the International Space Station',
  filterLayer:'Layer',allLayers:'All active',cacheNote:'* Cached reading',
  citySlow:'Still loading aerial imagery…',cityRetrying:'Reconnecting to aerial imagery…',
  cityTimeout:'Aerial imagery is taking longer than expected.',cityOffline:'Offline. Will retry when the connection returns.',
  openOnline:'Open online ↗',cityWaiting:'Loading aerial imagery…',cityMissing:'Aerial imagery unavailable',
  cityStored:'Saved Thessaloniki image · Sentinel-2 · published in 2019',cityZoomLimit:'Street-level detail requires a connection.',
  aerial:'Aerial imagery',cityZoom:'Close-ups',tower:'White Tower',square:'Aristotelous',rotunda:'Rotunda',
  aerialInfo:'Thessaloniki · from city overview · archive orthophoto · non-commercial use',
  aerialCaption:'Archive aerial imagery · LSO25 · 50 cm',
  aerialLoading:'Loading Thessaloniki aerial imagery…',
  aerialFailed:'Aerial imagery did not load at the map centre.',aerialSource:'Hellenic Cadastre',
  aerialNotice:'Lio Atlas adds shading and labels to the map.',
  recent:'Recent city imagery', cloud:'Scene cloud cover', recentWaiting:'Looking for a Sentinel-2 scene…',
  recentMissing:'No recent Sentinel-2 scene loaded.',
  recentEmpty:'No suitable Sentinel-2 scene in the last 60 days with up to 10% cloud cover.',
  recentCatalog:'The Sentinel-2 catalogue could not be searched.',
  recentTiles:'Sentinel-2 imagery for the city centre could not be loaded.',
  recentTimeout:'The Sentinel-2 request timed out.',
  recentInfo:'Athens and Thessaloniki · zoom 9+ · last 60 days · up to 10% scene cloud cover',
  worldShort:'World',cleanView:'Clean view',toolsBack:'Show tools',labels:'Map labels',
  localSearch:'Results from the offline index.',globalCaption:'World imagery',
  noLights:'Night lights unavailable. Showing calculated shading.',
  limited:'Limited offline resolution',nightLight:'Night view',mapAppearance:'VIEW',dragToExplore:'Drag to rotate'
});
Object.assign(words.el,{
  streetWalk:'Περίπατος 3D',serverOnly:'Χρειάζεται τοπικό server',cityMode:'Θεσσαλονίκη ζωντανά',cityModeHint:'Κάμερες · Κίνηση · Πτήσεις',cityLive:'Δες την πόλη ζωντανά',
  cityGroup:'ΘΕΣΣΑΛΟΝΙΚΗ',worldGroup:'ΕΛΛΑΔΑ ΚΑΙ ΚΟΣΜΟΣ',watchCity:'Δημόσιες κάμερες, κίνηση στους δρόμους, αεροσκάφη και σημεία ενδιαφέροντος',
  camerasLayer:'Δημόσιες κάμερες',trafficLayer:'Κίνηση στους δρόμους',aircraftLayer:'Αεροσκάφη',placesLayer:'Σημεία ενδιαφέροντος',dataOf:'δεδομένα',article:'Βικιπαίδεια',
  camerasUnit:'κάμερες',trafficUnit:'τμήματα δρόμων',aircraftUnit:'αεροσκάφη',
  checkedOn:'ελέγχθηκαν',noRecentTraffic:'Καμία εκτίμηση την τελευταία ώρα',lastMeasurement:'τελευταία',allCameras:'Όλες οι κάμερες',cameraLoading:'Σύνδεση με την κάμερα…',
  trafficLegend:'Κίνηση',trafficLow:'Ομαλή',trafficMedium:'Μέτρια',trafficHigh:'Υψηλή',
  feed_video:'Ζωντανό βίντεο',feed_images:'Εικόνες ημέρας · νέα περίπου κάθε ώρα',feed_snapshot:'Εικόνα ανά λεπτό · βίντεο στη σελίδα τους',
  approximatePosition:'Η θέση στον χάρτη είναι κατά προσέγγιση.',cameraError:'Η κάμερα δεν απαντά τώρα. Δοκίμασε τη σελίδα της.',
  cameraWall:'Τοίχος καμερών',oneCamera:'Μία κάμερα',previousCamera:'Προηγούμενη κάμερα',nextCamera:'Επόμενη κάμερα',
  liveSources:'Ζωντανές πηγές',camerasShort:'Κάμερες',noAircraft:'κανένα τώρα',notAnswering:'η πηγή δεν απαντά',limitReached:'όριο κλήσεων της πηγής',licence:'Άδεια',cameraLicence:'οι όροι κάθε παρόχου · μόνο ενσωμάτωση, όχι εμπορική χρήση',weatherLicence:'CC BY 4.0 · δωρεάν για μη εμπορική χρήση',publicDomain:'κοινό κτήμα (public domain)',licenceUnstated:'δεν αναφέρεται ρητά από τον πάροχο',cameraList:'Κατάλογος καμερών (JSON)',
  buildingsOnMap:'Φαίνονται στον «Χάρτη»',buildingsNeedWebGL:'Χρειάζονται WebGL',
  buildings:'Κτίρια σε 3D',buildingHeights:'Ύψη κατ’ εκτίμηση',noSimulation:'Προσομοιώσεις δεν υπάρχουν σε αυτή την έκδοση.',cityTiles:'Δρόμοι, ονόματα και κτίρια πόλης',
  cameraPrivacy:'Η εικόνα έρχεται από τον πάροχο της κάμερας μόνο όταν την ανοίξεις.',
  noEvents:'Δεν υπάρχει κάτι να εμφανιστεί για τα επιλεγμένα επίπεδα.',
  aboutFootnote:'Ιδέες εξερεύνησης: nortonbreads.com/map και OSIRIS. Το Lio Atlas έχει δικό του κώδικα και σχεδιασμό και δεν συνδέεται με αυτά τα site. Χωρίς λογαριασμό, διαφημίσεις ή εντοπισμό θέσης.'
});
Object.assign(words.en,{
  streetWalk:'3D walk',serverOnly:'Local server needed',cityMode:'Thessaloniki live',cityModeHint:'Cameras · Traffic · Flights',cityLive:'See the city live',
  cityGroup:'THESSALONIKI',worldGroup:'GREECE AND THE WORLD',watchCity:'Public cameras, road traffic, aircraft and points of interest',
  camerasLayer:'Public cameras',trafficLayer:'Road traffic',aircraftLayer:'Aircraft',placesLayer:'Points of interest',dataOf:'data of',article:'Wikipedia',
  camerasUnit:'cameras',trafficUnit:'road sections',aircraftUnit:'aircraft',
  checkedOn:'checked',noRecentTraffic:'No estimate in the last hour',lastMeasurement:'latest',allCameras:'All cameras',cameraLoading:'Connecting to the camera…',
  trafficLegend:'Traffic',trafficLow:'Light',trafficMedium:'Moderate',trafficHigh:'Heavy',
  feed_video:'Live video',feed_images:'Pictures of the day · a new one about every hour',feed_snapshot:'Picture every minute · video on their page',
  approximatePosition:'The position on the map is approximate.',cameraError:'The camera is not answering. Try its own page.',
  cameraWall:'Camera wall',oneCamera:'One camera',previousCamera:'Previous camera',nextCamera:'Next camera',
  liveSources:'Live sources',camerasShort:'Cameras',noAircraft:'none right now',notAnswering:'the source is not answering',limitReached:'request limit of the source',licence:'Licence',cameraLicence:'the terms of each provider · embedding only, no commercial use',weatherLicence:'CC BY 4.0 · free for non-commercial use',publicDomain:'public domain',licenceUnstated:'not stated by the provider',cameraList:'Camera catalogue (JSON)',
  buildingsOnMap:'Shown on the “Map” view',buildingsNeedWebGL:'They need WebGL',
  buildings:'3D buildings',buildingHeights:'Estimated heights',noSimulation:'This version contains no simulations.',cityTiles:'City streets, names and buildings',
  cameraPrivacy:'The picture comes from the camera host, and only once you open it.',
  noEvents:'Nothing to show for the selected layers.',
  aboutFootnote:'Exploration ideas: nortonbreads.com/map and OSIRIS. Lio Atlas uses its own code and design and is not affiliated with those sites. No account, advertisements or location tracking.'
});
const portableWebURL='';
const labelsURL=new URL('./assets/country-labels.geojson',import.meta.url).href;
let countryNames={features:[]};
const regionalImages=[
  {
    "id": "greece",
    "url": "./assets/greece.webp",
    "bounds": [
      19,
      34.5,
      29.5,
      42.5
    ]
  },
  {
    "id": "thessaloniki",
    "url": "./assets/thessaloniki.webp",
    "bounds": [22.5726751, 40.4904055, 23.2344543, 40.745748]
  },
  {
    "id": "crete",
    "url": "./assets/crete.webp",
    "bounds": [
      23.4,
      34.8,
      26.4,
      35.75
    ]
  },
  {
    "id": "athens",
    "url": "./assets/athens.webp",
    "bounds": [
      23.35,
      37.72,
      24.15,
      38.25
    ]
  },
  {
    "id": "central-athens",
    "url": "./assets/central-athens.webp",
    "bounds": [
      23.65,
      37.94,
      23.81,
      38.05
    ]
  }
];
let clean=false;
let saved = {};
try { saved = JSON.parse(localStorage.getItem('lio-atlas-preferences') || '{}'); } catch { /* Storage is optional. */ }
if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
let language = saved.language === 'en' ? 'en' : 'el';
let dark = saved.dark !== false;
let labels = saved.labels !== false;
let grid = saved.grid === true;
let buildings = saved.buildings !== false;
let projection = saved.projection === 'mercator' ? 'mercator' : 'globe';
let hours = [1,6,24].includes(Number(saved.hours)) ? Number(saved.hours) : 24;
let appearance = presentationOptions({basemap:'satellite',...saved});
let presenter = null;
let appearanceState = { ...appearance, imageryStatus: 'idle', globalStatus: 'idle', regionalStatus: 'idle', localViews: [], solarTime: null };
let map = null;
let mapReady = false;
let cityMap = null;
let streetMap = ''; // '', 'wanted' or 'borrowed': see borrowStreetMap
const REGIONAL_ZOOM = 2.5;
const REGIONAL_PRELOAD_ZOOM = 2.2;
let regionalStarted = false;
let regionalReady = false;
let regionalFailed = false;
let showingRegional = false;
let activePopup = null;
let placeMarker = null;
let currentTab = 'layers';
let initialFeedsTimer=null,feedFrame=null;
let searchSequence = 0;
let weatherSequence = 0;
let searchTimer;
let toastTimer;
let startingView = {center:[20,30], zoom:1.28, bearing:0, pitch:0};
// city: belongs to the Thessaloniki group and draws its own layers (city-layers.js).
// live: has a reading time of its own, shown on the map. Places come from a dated file.
// maxAgeMs: an older reading is no longer shown, even if the source stops answering.
const feeds = new Map([
  ['cameras', {id:'cameras',city:true,live:true,labelKey:'camerasLayer',shortKey:'camerasShort',unitKey:'camerasUnit',provider:'SkylineWebcams · Windy · YouTube',url:new URL('./assets/cameras/thessaloniki.json',import.meta.url).href,color:'#7fe3ff',icon:'camera',loader:()=>loadCameras({lang:language}),draw:addCameraLayers,paint:paintCameras,enabled:false,licenceKey:'cameraLicence',refreshMs:3600000}],
  ['traffic', {id:'traffic',city:true,live:true,lines:true,labelKey:'trafficLayer',shortKey:'trafficLegend',unitKey:'trafficUnit',provider:'ΕΚΕΤΑ / ΙΜΕΤ',url:'https://data.nap.gov.gr/dataset/traffic-congestion',color:'#f6a821',icon:'car',loader:()=>loadTraffic({lang:language}),draw:addTrafficLayers,paint:paintTraffic,enabled:false,licence:'ODbL 1.0',refreshMs:300000,maxAgeMs:4500000}],
  ['aircraft', {id:'aircraft',city:true,live:true,labelKey:'aircraftLayer',unitKey:'aircraftUnit',provider:'adsb.lol',url:'https://www.adsb.lol/docs/open-data/api/',color:'#ffd45e',icon:'plane',loader:()=>loadAircraft({lang:language}),draw:addAircraftLayers,paint:paintAircraft,enabled:false,licence:'ODbL 1.0',refreshMs:30000,maxAgeMs:120000}],
  ['places', {id:'places',city:true,labelKey:'placesLayer',provider:'OpenStreetMap',url:'https://www.openstreetmap.org/copyright',color:'#ffcf8a',icon:'pin',loader:()=>loadPlaces({lang:language}),draw:addPlaceLayers,paint:paintPlaces,enabled:false,licence:'ODbL 1.0',dateKey:'dataOf',refreshMs:3600000}],
  ['quakes', {id:'quakes',labelKey:'quakes',provider:'USGS',url:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php',color:'#ca8250',icon:'pulse',loader:loadEarthquakes,enabled:true,licenceKey:'publicDomain'}],
  ['natural', {id:'natural',labelKey:'natural',provider:'NASA EONET',url:'https://eonet.gsfc.nasa.gov/',color:'#78985d',icon:'leaf',loader:loadNaturalEvents,enabled:true,licenceKey:'licenceUnstated'}],
  ['wind', {id:'wind',labelKey:'windLayer',provider:'Open-Meteo · DWD ICON',url:'https://open-meteo.com/en/docs',color:'#16b9ad',icon:'wind',loader:()=>loadWind({lang:language}),enabled:false,licenceKey:'weatherLicence',refreshMs:600000}],
  ['rain', {id:'rain',labelKey:'rainLayer',provider:'Open-Meteo · DWD ICON',url:'https://open-meteo.com/en/docs',color:'#5d9ff4',icon:'rain',loader:()=>loadRain({lang:language}),enabled:false,licenceKey:'weatherLicence',refreshMs:600000}],
  ['waves', {id:'waves',labelKey:'waveLayer',provider:'Open-Meteo · ECMWF WAM',url:'https://open-meteo.com/en/docs/marine-weather-api',color:'#259ad9',icon:'waves',loader:()=>loadWaves({lang:language}),enabled:false,licenceKey:'weatherLicence',refreshMs:600000}],
  ['iss', {id:'iss',labelKey:'iss',provider:'Where the ISS at?',url:'https://wheretheiss.at/',color:'#659bbb',icon:'satellite',loader:loadISS,enabled:false,licenceKey:'licenceUnstated',refreshMs:30000}]
]);
for (const feed of feeds.values()) {
  feed.enabled = saved.layers && typeof saved.layers[feed.id] === 'boolean' ? saved.layers[feed.id] : feed.enabled;
  Object.assign(feed, {status:'idle', features:[], fetchedAt:null, error:null, loading:false});
}
const t = (key) => words[language][key] || key;
const feedLabel = (feed) => feed.labelKey ? t(feed.labelKey) : feed.label;
// The kind of a value (quality.js): of a whole layer, or of one of its points.
const feedQuality = (feed,basis) => qualityOf(feed.custom?'':feed.id,language,basis);
const collection = (features=[]) => ({type:'FeatureCollection', features});
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const textNode = (tag, text, className) => {const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const kindTag = ({kind,word,note}) => {const tag=textNode('span',word,`quality ${kind}`);tag.title=note;return tag;};
const kindLine = (quality,tag='small',className='') => {const line=textNode(tag,'',className);line.append(kindTag(quality),' ',quality.note);return line;};
const safeURL = (value) => {try {const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;} catch{return null;}};
const makeLink = (text,url,className) => {const a=textNode('a',text,className);a.href=safeURL(url)||'#';a.target='_blank';a.rel='noopener noreferrer';return a;};
const agoFormat={el:new Intl.RelativeTimeFormat('el'),en:new Intl.RelativeTimeFormat('en-GB')};
function relativeTime(timestamp) {
  if (!finite(timestamp)) return t('noTimestamp');
  const minutes=Math.max(0,Math.floor((Date.now()-timestamp)/60000));
  if(minutes<1)return t('justNow');
  const [amount,unit]=minutes<60?[minutes,'minute']:minutes<2880?[Math.floor(minutes/60),'hour']:[Math.floor(minutes/1440),'day'];
  return agoFormat[language].format(-amount,unit);
}
// City readings are written in the city's own time, everything else in the visitor's.
const athensClock=new Intl.DateTimeFormat('el-GR',{timeZone:'Europe/Athens',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const athensSeconds=new Intl.DateTimeFormat('el-GR',{timeZone:'Europe/Athens',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const athensDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Athens'});
function stamp(timestamp,feed) {return finite(timestamp)?new Date(timestamp).toLocaleString(language==='el'?'el-GR':'en-GB',{dateStyle:'short',timeStyle:'short',timeZone:feed?.city?'Europe/Athens':undefined}):t('noTimestamp');}
const isStale=feed=>feed.status!=='success'||Date.now()-feed.fetchedAt>=(feed.refreshMs||300000);
// A line has no single position: its middle point stands for it in lists.
const anchorOf=({geometry:{type,coordinates}})=>(type==='LineString'?coordinates[coordinates.length>>1]:coordinates).slice(0,2);
const cameraViewer=createCameraViewer({t,onShow:showCameraOnMap,onClose:()=>showCameraOnMap(null)});
// Lists are rebuilt on every update. Keep the keyboard on the same control.
function rebuild(list,render) {
  const key=list.contains(document.activeElement)?document.activeElement.dataset.key:null;
  render();
  if(key)[...list.querySelectorAll('[data-key]')].find(node=>node.dataset.key===key)?.focus({preventScroll:true});
}
function persist() {
  try {localStorage.setItem('lio-atlas-preferences',JSON.stringify({language,dark,labels,grid,buildings,projection,hours,...appearance,...(streetMap==='borrowed'&&{basemap:'satellite'}),layers:Object.fromEntries([...feeds].map(([id,f])=>[id,f.enabled]))}));} catch {/* Private browsing may disable storage. */}
}
function readHash() {
  try {
    const p=new URLSearchParams(location.hash.slice(1));
    const numbers=(p.get('view')||'').split(',').map(Number);
    if(numbers.length>=3&&numbers.every(Number.isFinite)&&Math.abs(numbers[0])<=180&&Math.abs(numbers[1])<=85&&numbers[2]>=0&&numbers[2]<=19) startingView={center:[numbers[0],numbers[1]],zoom:numbers[2],bearing:numbers[3]||0,pitch:Math.min(60,Math.max(0,numbers[4]||0))};
    if(['globe','mercator'].includes(p.get('projection')))projection=p.get('projection');
    if(['map','satellite'].includes(p.get('basemap')))appearance.basemap=p.get('basemap');
    if(['day','night','live'].includes(p.get('lighting')))appearance.lighting=p.get('lighting');
    if(['0','1'].includes(p.get('atmosphere')))appearance.atmosphere=p.get('atmosphere')==='1';
    if(['0','1'].includes(p.get('recent')))appearance.recent=p.get('recent')==='1';
    if(['0','1'].includes(p.get('aerial')))appearance.aerial=p.get('aerial')==='1';
    const layers=p.get('layers')??new URLSearchParams(location.search||'').get('layers');
    if(layers!==null) {
      const {selected,live}=sharedLayers(layers,[...feeds.keys()]);
      if(live&&!p.has('lighting'))appearance.lighting='live';
      if(selected.size||layers==='')for(const [id,f] of feeds)f.enabled=selected.has(id);
    }
    appearanceState={...appearanceState,...appearance};
    if([1,6,24].includes(Number(p.get('hours'))))hours=Number(p.get('hours'));
  } catch {/* An invalid shared view does not block the app. */}
}
readHash();
function writeHash() {
  if(!mapReady)return;
  const c=map.getCenter().wrap();const p=new URLSearchParams();
  p.set('view',[c.lng.toFixed(5),c.lat.toFixed(5),map.getZoom().toFixed(2),map.getBearing().toFixed(1),map.getPitch().toFixed(1)].join(','));
  p.set('projection',projection);p.set('layers',[...feeds.values()].filter(f=>f.enabled&&!f.custom).map(f=>f.id).join(','));p.set('hours',hours);p.set('basemap',appearance.basemap);p.set('lighting',appearance.lighting);p.set('atmosphere',appearance.atmosphere?'1':'0');p.set('recent',appearance.recent?'1':'0');p.set('aerial',appearance.aerial?'1':'0');
  try {history.replaceState(null,'',`${location.pathname}${location.search}#${p}`);} catch {/* Read-only previews can disallow history changes. */}
}
function coordinates() {
  if(!mapReady)return;const c=map.getCenter().wrap();
  $('coordinates').textContent=`${Math.abs(c.lat).toFixed(2)}° ${c.lat>=0?'N':'S'} · ${Math.abs(c.lng).toFixed(2)}° ${c.lng>=0?'E':'W'}`;
}
function renderLanguage() {
  document.documentElement.lang=language;updateFocusControl();updateLocation();drawText();
  document.querySelectorAll('[data-i18n]').forEach(node=>{const key=node.dataset.i18n;if(key==='onePlanet'){node.replaceChildren(...t(key).split('\n').flatMap((line,i)=>i?[document.createElement('br'),document.createTextNode(line)]:[document.createTextNode(line)]));}else node.textContent=t(key);});
  $('language-button').textContent=language==='el'?'EN':'EL';$('language-button').setAttribute('aria-label',language==='el'?'Switch to English':'Αλλαγή στα ελληνικά');
  $('place-search').placeholder=t('searchPlaceholder');$('place-search').setAttribute('aria-label',t('search'));
  const controls={'theme-button':dark?'lightTheme':'darkTheme','search-tool':'search','home-tool':'world','greece-tool':'greece','north-tool':'north','zoom-in':'zoomIn','zoom-out':'zoomOut','share-tool':'share','close-panel':'close','about-button':'about','close-about':'close','refresh-feeds':'refresh'};
  for(const [id,key] of Object.entries(controls)){$(id).title=t(key);$(id).setAttribute('aria-label',t(key));}
  $('map').setAttribute('aria-label',language==='el'?'Διαδραστικός παγκόσμιος χάρτης':'Interactive world map');
  renderLayers();renderActivity();renderDestinations();renderFeedStatus();renderSources();renderAppearance();updateClock();syncCity();
  if(mapReady&&map.getLayer('world-place-labels'))map.setLayoutProperty('world-place-labels','text-field',['coalesce',['get',language==='el'?'name_el':'name'],['get','name']]);
  document.dispatchEvent(new CustomEvent('atlas-language',{detail:{language}}));
}
function applyTheme() {
  document.body.classList.toggle('dark',dark);$('theme-button').innerHTML=svg(dark?'sun':'moon');
  document.querySelector('meta[name=theme-color]').content=dark?'#111a1b':'#f6f7f3';
  if(!mapReady)return;
  const water=dark?'#1d333b':'#dceae6',land=dark?'#405049':'#e9ecdf',line=dark?'#779182':'#b4c3b4',ink=dark?'#bdc9bd':'#6d8171';
  for(const layer of map.getStyle().layers||[]) {
    if(layer.id.startsWith('atlas-'))continue;
    try {
      if(layer.type==='background')map.setPaintProperty(layer.id,'background-color',water);
      if(layer.type==='fill')map.setPaintProperty(layer.id,'fill-color',land);
      if(layer.type==='line'){map.setPaintProperty(layer.id,'line-color',line);map.setPaintProperty(layer.id,'line-width',.7);}
      if(layer.type==='symbol'){map.setPaintProperty(layer.id,'text-color',ink);map.setPaintProperty(layer.id,'text-halo-color',land);map.setPaintProperty(layer.id,'text-halo-width',1);map.setLayerZoomRange(layer.id,2,5);map.setLayoutProperty(layer.id,'visibility','none');}
      if(layer['source-layer']==='geolines')map.setLayoutProperty(layer.id,'visibility','none');
    } catch { /* A provider can add layers with different paint properties. */ }
  }
  if(map.getLayer('atlas-grid'))map.setPaintProperty('atlas-grid','line-color',dark?'#a6bdad':'#7d9d89');
  presenter?.setTheme({dark,projection,labels:false});drawText();syncCity();
}
// Up close in Thessaloniki the aerial photograph shows the real roofs: boxes would cover them.
const photoShown=()=>mapReady&&appearance.basemap==='satellite'&&appearance.aerial&&!['fallback','timeout'].includes(appearanceState.aerialStatus)
  &&map.getZoom()>=ORTHO.start&&inThessaloniki(map.getCenter());
function syncCity() {
  const photo=photoShown(),reason=mapReady&&!cityMap?'buildingsNeedWebGL':photo?'buildingsOnMap':'';
  cityMap?.sync({basemap:appearance.basemap,photo,lighting:appearance.lighting,dark,language,labels,buildings});
  const note=t(reason||'buildingHeights');
  if(note===syncCity.note)return;
  syncCity.note=note;$('buildings-toggle').disabled=Boolean(reason);$('buildings-note').textContent=note;
}
function filteredFeatures(feed) {
  const age=feed.id==='quakes'?hours*3600000:feed.maxAgeMs;if(!age)return feed.features;
  const cutoff=Date.now()-age;return feed.features.filter(f=>finite(f.properties?.time)&&f.properties.time>=cutoff);
}
// What deserves a place in the list: flowing roads are drawn, not listed.
const listed=feed=>feed.id==='traffic'?congestedRoads(filteredFeatures(feed)):filteredFeatures(feed);

function sceneCaption(scene) {
  if(scene?.status==='ready') {
    const date=new Date(scene.date).toLocaleDateString(language==='el'?'el-GR':'en-GB',{timeZone:'UTC'});
    return 'Sentinel-2 · '+date+' · 10 m · '+t('cloud')+' '+scene.cloud.toFixed(1)+'%';
  }
  if(scene?.status==='loading')return t('recentWaiting');
  if(scene?.status==='fallback'){
    const captions={empty:'recentEmpty',catalog:'recentCatalog',tiles:'recentTiles',timeout:'recentTimeout'};
    return t(captions[scene.reason]||'recentMissing');
  }
  return t('recentInfo');
}
function renderAppearance() {
  const satellite=appearance.basemap==='satellite';
  const zoom=mapReady?map.getZoom():startingView.zoom;
  const {globalStatus,regionalStatus,scene}=appearanceState;
  const city=mapReady&&zoom>=ORTHO.start&&inThessaloniki(map.getCenter());
  const aerialOn=city&&satellite&&appearance.aerial;
  const ortho=aerialOn&&appearanceState.aerialStatus==='ready';
  const status=appearanceState.aerialStatus;
  const retryOrtho=aerialOn&&['timeout','fallback'].includes(status);
  const cityMessage=globalThis.navigator?.onLine===false?'cityOffline':
    ({retrying:'cityRetrying',slow:'citySlow',timeout:'cityTimeout',fallback:'cityMissing'})[status]||'cityWaiting';
  const loadingOrtho=aerialOn&&!ortho&&!retryOrtho;
  $('aerial-toggle').checked=appearance.aerial;
  $('aerial-row').hidden=!city||!satellite;
  $('ortho-credit').hidden=!satellite||!appearance.aerial||!appearanceState.aerialReceived;
  const showStatus=loadingOrtho||retryOrtho;
  $('city-status').hidden=!showStatus;
  $('city-retry').hidden=!retryOrtho;
  const message=showStatus?t(cityMessage):'';
  if($('city-message').textContent!==message)$('city-message').textContent=message;
  const webLink=showStatus?cityWebLink(portableWebURL,map.getCenter(),zoom,appearance.lighting):'';
  $('city-online').hidden=!webLink;
  if(webLink)$('city-online').href=webLink;
  const fresh=scene?.status==='ready'&&zoom>=9;
  const retryScene=!aerialOn&&satellite&&appearance.recent&&zoom>=9&&scene?.status==='fallback'&&scene.reason!=='empty';
  $('recent-toggle').checked=appearance.recent;
  $('recent-row').hidden=!satellite;
  const near=!map?.isCanvasGlobe&&zoom>=NASA_IMAGERY.regionalStart;
  const local=satellite&&near&&mapReady&&Boolean(presenter?.hasLocalCoverage?.());
  const online=near&&['ready','partial'].includes(regionalStatus);
  const archive=city&&local&&appearanceState.localViews?.includes('thessaloniki')&&!online&&!fresh;
  const showGlobal=!fresh&&globalStatus==='ready'&&(zoom<NASA_IMAGERY.regionalEnd||(!local&&regionalStatus!=='ready'));
  const showRegional=local||online||fresh;
  document.body.classList.toggle('satellite-mode',satellite);
  document.body.classList.toggle('air',satellite&&appearance.atmosphere&&projection==='globe'&&zoom<3.6);
  for(const [id,value] of [['map-style-button','map'],['satellite-style-button','satellite']]) {
    $(id).classList.toggle('active',appearance.basemap===value);
    $(id).setAttribute('aria-pressed',String(appearance.basemap===value));
  }
  const other=satellite?'mapStyle':city&&zoom>=ORTHO.start&&appearance.aerial?'aerial':'satelliteStyle',tool=$('basemap-tool');
  tool.title=t(other);tool.setAttribute('aria-label',`${t('baseMap')}: ${t(other)}`);
  tool.querySelector('use').setAttribute('href',satellite?'#i-map':'#i-satellite');
  $('lighting-mode').value=appearance.lighting;$('atmosphere-toggle').checked=appearance.atmosphere;
  const imagery=$('imagery-note');imagery.hidden=!satellite;imagery.replaceChildren();
  if(ortho){
    imagery.append(makeLink(t('aerialSource'),ORTHO.url),document.createElement('br'),document.createTextNode(t('aerialCaption')));
    if(appearance.lighting!=='day')imagery.append(document.createElement('br'),document.createTextNode(t('regionalNightCaption')));
  }else if(loadingOrtho){
    if(archive)imagery.append(makeLink(t('cityStored'),CITY_ARCHIVE.url),document.createElement('br'));
    imagery.append(document.createTextNode(t(cityMessage==='cityWaiting'?'aerialLoading':cityMessage)));
  }else if(satellite) {
    if(showGlobal) {
      if(appearance.lighting!=='night'||appearanceState.nightStatus!=='ready')imagery.append(makeLink('NASA Blue Marble 2004',NASA_IMAGERY.daySourceURL));
      if(appearance.lighting==='live'&&appearanceState.nightStatus==='ready')imagery.append(document.createTextNode(' / '));
      if(appearance.lighting!=='day'&&appearanceState.nightStatus==='ready')imagery.append(makeLink('NASA Black Marble 2016',NASA_IMAGERY.nightSourceURL));
      imagery.append(document.createTextNode(` — ${t('globalCaption')}`));
    }
    if(archive){
      imagery.append(makeLink(t('cityStored'),CITY_ARCHIVE.url));
      if(zoom>12)imagery.append(document.createElement('br'),document.createTextNode(t('cityZoomLimit')));
    }else if(showRegional&&!fresh) {
      if(showGlobal)imagery.append(document.createElement('br'));
      imagery.append(makeLink('EOxCloudless · EOX','https://cloudless.eox.at/'),document.createTextNode(` — ${t(local&&!online?'localCaption':'satelliteCaption')}`));
      if(appearance.lighting!=='day')imagery.append(document.createElement('br'),document.createTextNode(t('regionalNightCaption')));
    }
    if(scene && scene.status!=='idle' && !retryScene && zoom>=9){
      if(imagery.textContent)imagery.append(document.createElement('br'));
      imagery.append(fresh?makeLink(sceneCaption(scene),SENTINEL_CATALOG+'/items/'+encodeURIComponent(scene.id)):document.createTextNode(sceneCaption(scene)));
      if(fresh&&appearance.lighting!=='day')imagery.append(document.createElement('br'),document.createTextNode(t('regionalNightCaption')));
    }
    if(!fresh&&(globalStatus==='loading'||(near&&regionalStatus==='loading'))) {
      if(showGlobal||showRegional)imagery.append(document.createElement('br'));
      imagery.append(document.createTextNode(t('satelliteLoading')));
    }
    if(zoom>SATELLITE.maxzoom)imagery.append(document.createElement('br'),document.createTextNode(t('satelliteResolution')));
  }
  const light=$('lighting-note');light.hidden=appearance.lighting==='day';
  light.textContent=appearance.lighting==='night'?t('nightLight')
    : `${t('liveLight')} · ${new Date(appearanceState.solarTime||Date.now()).toISOString().slice(11,16)} UTC`;
  const noLights=appearance.lighting!=='day'&&satellite&&appearanceState.nightStatus==='error'&&showGlobal;
  if(noLights)light.textContent=t('noLights');
  if(!aerialOn&&!fresh&&local&&!online&&zoom>12.5&&zoom<=SATELLITE.maxzoom)imagery.append(document.createElement('br'),document.createTextNode(t('limited')));
  const globalFailed=!ortho&&!loadingOrtho&&!fresh&&globalStatus==='error'&&(satellite||appearanceState.imageryStatus==='error')&&(!near||!showRegional);
  const regionalFailed=!ortho&&!loadingOrtho&&!fresh&&satellite&&near&&['error','partial'].includes(regionalStatus);
  const failed=globalFailed||regionalFailed||retryScene||retryOrtho;
  $('imagery-error').hidden=!failed;
  let warning='';
  if(globalFailed)warning=t('globalImageryFailed');
  else if(regionalFailed) {
    warning=t(regionalStatus==='partial'?'satellitePartial':'satelliteFailed');
    if(local)warning+=' '+t('localFallback');
    else if(globalStatus==='ready')warning+=' '+t('globalFallback');
  }
  if(retryScene)warning=(warning?warning+' ':'')+sceneCaption(scene);
  if(retryOrtho)warning=t(cityMessage==='cityMissing'?'aerialFailed':cityMessage)+(warning?' '+warning:'');
  $('imagery-error-message').textContent=warning;
  $('retry-imagery').textContent=t('retry');
  $('appearance-status').hidden=!satellite&&appearance.lighting==='day'&&!failed;
}
function onAppearanceChange(next) {
  const preferences=presentationOptions(next);
  const changed=Object.keys(preferences).some(key=>preferences[key]!==appearance[key]);
  appearance=preferences;appearanceState=next;
  if(mapReady&&needsVectorDetail())loadRegionalGeography();
  renderAppearance();
  if(currentTab==='sources'||$('about-dialog').open)renderSources();
  // Tile events do not change preferences, the shared URL or label placement.
  if(changed){persist();writeHash();drawText()}
  syncCity();
  if(initialFeedsTimer!==null&&next.aerialStatus==='ready')startEnabledFeeds();
}
function setAppearance(next) {
  if(presenter)presenter.setOptions(next);
  else {appearance=presentationOptions({...appearance,...next});appearanceState={...appearanceState,...appearance};renderAppearance();persist();}
}
function flyToDestination(id) {
  const destination=DESTINATIONS[id];if(!destination)return;
  if(!mapReady){showToast(t('mapUnavailable'));return;}
  if(mobile.matches)closePanel();activePopup?.remove();placeMarker?.remove();
  weatherSequence++;$('weather-card').hidden=true;
  // MapLibre already stores camera padding. Fit against the unobscured
  // rectangle once, then fly with that same absolute padding.
  const [[west,south],[east,north]]=destination.bounds,padding=mapPadding(),el=$('workspace');
  const merc=deg=>Math.asinh(Math.tan(deg*Math.PI/180)),s=merc(south),n=merc(north);
  const width=Math.max(40,el.clientWidth-padding.left-padding.right-24);
  const height=Math.max(40,el.clientHeight-padding.top-padding.bottom-24);
  const center=[(west+east)/2,Math.atan(Math.sinh((s+n)/2))*180/Math.PI];
  const fit=Math.log2(.97*Math.min(width*360/(east-west),height*2*Math.PI/(n-s))/512);
  // A portrait overview should include the waterfront and most of the
  // urban area without stretching the country image over the top and bottom.
  const portrait=id==='thessaloniki'&&mobile.matches&&appearance.basemap==='satellite';
  const minZoom=portrait?Math.min(11.25,Math.log2(el.clientHeight/.39)):destination.minZoom;
  const zoom=Math.max(destination.minZoom??0,Math.min(destination.maxZoom,Math.max(fit,minZoom??0)));
  const city=id==='thessaloniki';
  if(city)presenter?.prepareCity();
  moveMap({center,zoom,bearing:0,pitch:0},city?850:1350);
}
// With reduced motion MapLibre turns flyTo into a jump and drops its padding.
function moveMap(view,duration) {
  const next={...view,padding:mapPadding()};
  if(reducedMotion)map.jumpTo(next);else map.flyTo({...next,duration,essential:false});
}
// From the gulf towards the upper town, so the city rises behind the waterfront.
function flyToCity() {
  if(mobile.matches)closePanel();activePopup?.remove();placeMarker?.remove();
  weatherSequence++;$('weather-card').hidden=true;
  if(!mapReady){showToast(t('mapUnavailable'));return;}
  cityMap?.prepare();
  map.stop(); // The end of an earlier move must not cancel the wish below.
  if(appearance.basemap==='satellite')streetMap='wanted';
  moveMap({center:mobile.matches?[22.9492,40.6348]:[22.9476,40.6328],zoom:mobile.matches?13.6:14.3,pitch:56,bearing:36},2600);
  borrowStreetMap(map.getZoom());
}
// Traffic and cameras read best on the 3D street map, so the live city opens on it
// even for a visitor who prefers imagery. The way up returns the imagery, one tap
// shows the aerial photograph, and the saved preference is untouched.
function borrowStreetMap(zoom) {
  if(streetMap==='wanted'&&zoom>=12){streetMap='borrowed';setAppearance({basemap:'map'});}
  else if(streetMap==='borrowed'&&zoom<11){streetMap='';setAppearance({basemap:'satellite'});}
}
function chooseBasemap(basemap) {streetMap='';setAppearance({basemap});}
const needsServer=feed=>['traffic','aircraft'].includes(feed.id)&&
  (location.protocol==='file:'||/(^|\.)githack\.com$/.test(location.hostname));
function stateText(feed) {
  if(!feed.enabled)return t('disabled');
  if(needsServer(feed))return t('serverOnly');
  // Aircraft refresh every few seconds: keep the numbers steady instead of flashing.
  if(feed.loading&&!(feed.id==='aircraft'&&feed.status==='success'))return feed.features.length?t('updating'):t('loading');
  if(feed.status==='error')return feed.features.length?`${t('cached')} · ${t('unavailable')}`:t('unavailable');
  if(feed.status!=='success')return t('waiting');
  if(feed.id==='traffic'&&!feed.features.length)return `${t('noRecentTraffic')} · ${t('lastMeasurement')} ${stamp(feed.newest,feed)}`;
  const amount=`${filteredFeatures(feed).length.toLocaleString(language==='el'?'el-GR':'en-GB')} ${t(feed.unitKey||'items')}`;
  if(feed.checkedAt)return `${amount} · ${t(feed.dateKey||'checkedOn')} ${new Date(feed.checkedAt).toLocaleDateString(language==='el'?'el-GR':'en-GB')}`;
  return feed.newest?`${amount} · ${athensClock.format(feed.newest)}, ${relativeTime(feed.newest)}`:`${amount} · ${relativeTime(feed.fetchedAt)}`;
}
/** [tone, text] for the live line on the map: 'ok', 'wait' or 'warn'. */
function liveState(feed) {
  if(needsServer(feed))return ['warn',t('serverOnly')];
  if(feed.id==='aircraft'&&feed.fetchedAt&&Date.now()-feed.fetchedAt>60000)return ['warn',t('cached')+' · '+relativeTime(feed.fetchedAt)];
  const shown=filteredFeatures(feed).length,failed=feed.status==='error',problem=t(feed.limited?'limitReached':'notAnswering');
  if(!feed.fetchedAt)return failed?['warn',problem]:['wait',t('loading')];
  const reading=feed.id==='traffic'?feed.newest:feed.fetchedAt,today=athensDay.format(reading)===athensDay.format(Date.now());
  const time=today?(feed.id==='aircraft'?athensSeconds:athensClock).format(reading):stamp(reading,feed);
  if(failed)return ['warn',shown?`${problem} · ${t('lastMeasurement')} ${time}`:problem];
  if(feed.id==='cameras')return ['ok',`${shown} · ${t('checkedOn')} ${new Date(feed.checkedAt).toLocaleDateString(language==='el'?'el-GR':'en-GB')}`];
  if(feed.id==='aircraft')return ['ok',shown?`${shown} · ${time}`:`${t('noAircraft')} · ${time}`];
  if(!shown)return ['warn',`${t('noRecentTraffic')} · ${t('lastMeasurement')} ${time}`];
  const late=Date.now()-reading>=1800000;
  return [late?'warn':'ok',late?`${time} · ${relativeTime(reading)}`:time];
}
// Who measures, when, and what is missing: on the map itself, not only in the panel.
function renderLiveStatus() {
  const near=mapReady&&map.getZoom()>=5;
  const lines=clean?[]:[...feeds.values()].filter(f=>f.enabled&&(f.live?near:f.status==='error'));
  const list=$('live-status');list.hidden=!lines.length;list.setAttribute('aria-label',t('liveSources'));
  rebuild(list,()=>list.replaceChildren(...lines.map(feed=>{
    const [tone,text]=feed.live?liveState(feed):['warn',t('notAnswering')],row=document.createElement('button');
    row.type='button';row.className=`live-source ${tone}`;row.dataset.key=`live-${feed.id}`;
    row.append(textNode('b',feed.shortKey?t(feed.shortKey):feedLabel(feed)),' ',textNode('span',feed.provider,'live-provider'),' ');
    // The kind describes what is on the map: with nothing there, there is nothing to describe.
    if(filteredFeatures(feed).length)row.append(kindTag(feedQuality(feed)),' ');
    row.append(textNode('span',text,'live-when'));
    row.addEventListener('click',()=>{openPanel('sources');$('builtin-source-list').querySelector(`[data-key="refresh-${feed.id}"]`)?.closest('.source-status-card').scrollIntoView({block:'nearest'});});
    return row;
  })));
}
function renderWatch() {
  renderLiveStatus();
  const all=[...feeds.values()], view=sameView(all);
  const title={city:'watchCity',earth:'watchEarth',weather:'watchWeather',sea:'watchSea',space:'watchSpace'}[view];
  // Places do not change: they are on the map, but they are not something to monitor.
  const count=all.filter(f=>f.enabled&&f.id!=='places').reduce((sum,f)=>sum+listed(f).length,0);
  $('quake-filter').hidden=!feeds.get('quakes').enabled;
  $('traffic-legend').hidden=!feeds.get('traffic').enabled||!filteredFeatures(feeds.get('traffic')).length;
  const cameras=feeds.get('cameras'),places=feeds.get('places'),empty=feed=>!feed.enabled||!feed.features.length;
  $('open-wall').hidden=$('list-cameras').hidden=empty(cameras);$('list-places').hidden=empty(places);
  $('city-actions').hidden=empty(cameras)&&empty(places);
  $('camera-count').textContent=String(cameras.features.length);$('place-count').textContent=String(places.features.length);
  $('watch-count').textContent=String(count);
  const cached=all.some(f=>f.enabled&&f.status==='error'&&f.features.length);
  $('watch-caption').textContent=[title?t(title):'',cached?t('cacheNote'):''].filter(Boolean).join(' · ');
  $('watch-caption').hidden=!$('watch-caption').textContent;
  for(const b of document.querySelectorAll('[data-watch]'))b.setAttribute('aria-pressed',String(b.dataset.watch===view));
}
async function watchView(key){
  if(!Object.hasOwn(VIEWS,key))return;
  activePopup?.remove();activePopup=null;
  const refresh=[];
  for(const f of feeds.values()){
    if(f.custom)continue;
    f.enabled=VIEWS[key].includes(f.id);
    updateMapSource(f);
    if(f.enabled&&isStale(f))refresh.push(f.id);
  }
  if(key!=='city')cameraViewer.close({restoreFocus:false});
  $('activity-filter').value='';
  updateDataUI();drawText();persist();writeHash();updateClock();
  if(key==='city')flyToCity();
  else if(key==='weather'||key==='sea')flyToDestination('greece');
  else if(key==='earth')$('home-tool').click();
  else if(mobile.matches)closePanel();
  await Promise.allSettled(refresh.map(id=>refreshSource(id)));
  if(key==='space' && sameView([...feeds.values()])==='space'){
    const feed=feeds.get('iss');
    if(feed.status==='success'&&feed.features[0])focusFeature(feed,feed.features[0]);
    else if(feed.status==='error')showToast(t('unavailable'));
  }
}
function renderLayers() {renderWatch();rebuild($('layer-list'),renderLayerList);}
function renderLayerList() {
  const list=$('layer-list');list.replaceChildren();
  let group=null;
  for(const feed of feeds.values()) {
    if(group!==Boolean(feed.city)){group=Boolean(feed.city);list.append(textNode('h3',t(group?'cityGroup':'worldGroup'),'eyebrow layer-group'));}
    const block=document.createElement('div');block.className='layer-block';
    const row=document.createElement('label');row.className='layer-row';
    const icon=document.createElement('span');icon.className=`layer-icon ${feed.id}`;icon.innerHTML=svg(feed.icon||'pin');
    if(feed.custom){icon.style.color=feed.color;icon.style.background='var(--accent-soft)';}
    const label=document.createElement('span');label.className='layer-label';const provider=textNode('span',feed.provider,'layer-provider');provider.append(' ',kindTag(feedQuality(feed)));label.append(textNode('span',feedLabel(feed),'layer-title'),provider);
    const input=document.createElement('input');input.type='checkbox';input.checked=feed.enabled;input.dataset.key=feed.id;input.setAttribute('role','switch');input.setAttribute('aria-label',feedLabel(feed));input.addEventListener('change',()=>toggleFeed(feed.id,input.checked));
    const toggle=document.createElement('span');toggle.className='switch';toggle.setAttribute('aria-hidden','true');row.append(icon,label,input,toggle);
    const meta=document.createElement('div');meta.className=`layer-meta ${feed.status}`;const dot=document.createElement('span');dot.className='mini-dot';meta.append(dot,textNode('span',stateText(feed)));
    if(feed.status==='error'&&feed.enabled&&!needsServer(feed)){const button=textNode('button',t('retry'),'retry-button');button.type='button';button.dataset.key=`retry-${feed.id}`;button.addEventListener('click',()=>refreshSource(feed.id));meta.append(button);}
    block.append(row,meta);list.append(block);
  }
  $('active-count').textContent=[...feeds.values()].filter(f=>f.enabled).length;
}
function renderFeedStatus() {
  const enabled=[...feeds.values()].filter(f=>f.enabled);const connected=enabled.filter(f=>f.status==='success').length;const loading=enabled.some(f=>f.loading);const failed=enabled.some(f=>f.status==='error');
  $('feed-summary').textContent=!enabled.length?t('noActive'):loading?t('updating'):`${connected}/${enabled.length} ${t('ready')}`;
  $('feed-status-dot').className=`status-dot ${failed?'warning':connected?'ready':''}`;
}
function renderSources() {renderDirectory($('city-directory'),language);rebuild($('builtin-source-list'),renderSourceList);}
function renderSourceList() {
  const list=$('builtin-source-list'),key=textNode('p','','quality-key');
  key.append(...qualityKey(language).map(entry=>kindLine(entry,'span')),textNode('span',t('noSimulation')));list.replaceChildren(key);
  for(const feed of feeds.values()) {
    if(feed.custom)continue;
    const card=document.createElement('div');card.className='source-status-card';const heading=document.createElement('div');heading.className='source-status-heading';heading.append(textNode('strong',feed.provider));
    const refresh=textNode('button',t('refresh'));refresh.type='button';refresh.disabled=feed.loading||needsServer(feed);refresh.dataset.key=`refresh-${feed.id}`;refresh.addEventListener('click',()=>refreshSource(feed.id));heading.append(refresh);card.append(heading,textNode('small',stateText(feed),feed.status==='error'?'source-status-error':''),makeLink(feed.id==='cameras'?t('cameraList'):feed.url,feed.url));
    card.append(kindLine(feedQuality(feed)),textNode('small',`${t('licence')}: ${feed.licence||t(feed.licenceKey)}`));
    if(feed.fetchedAt)card.append(textNode('small',`${t('received')}: ${stamp(feed.fetchedAt,feed)}`));
    if(feed.id==='cameras')card.append(textNode('small',t('cameraPrivacy')));
    if(feed.error)card.append(textNode('small',String(feed.error),'source-status-error'));list.append(card);
  }
  const streetCard=document.createElement('div');streetCard.className='source-status-card';
  streetCard.append(textNode('strong',`OpenFreeMap · ${t('cityTiles')}`),kindLine(qualityOf('streets',language)),kindLine(qualityOf('heights',language)),textNode('small','© OpenMapTiles · © OpenStreetMap contributors'),makeLink('https://openfreemap.org','https://openfreemap.org/'));
  list.append(streetCard);
  const imageryAvailability=status=>appearance.basemap!=='satellite'?t('disabled'):t(status==='ready'?'imageryReady':status==='loading'?'loading':status==='error'?'unavailable':status==='partial'?'satellitePartial':'waiting');
  const nasaCard=document.createElement('div');nasaCard.className='source-status-card';
  nasaCard.append(textNode('strong',`NASA · ${t('globalImagerySource')}`),kindLine(qualityOf('mosaic',language)),textNode('small',t('globalImageryDescription')),
    textNode('small',imageryAvailability(appearanceState.globalStatus)),
    makeLink('Blue Marble · NASA / Reto Stöckli / NordNordWest',NASA_IMAGERY.daySourceURL),
    makeLink('Black Marble 2016 · NASA Earth Observatory',NASA_IMAGERY.nightSourceURL));
  list.append(nasaCard);
  const imageryCard=document.createElement('div');imageryCard.className='source-status-card';
  const regionLabels={greece:'greeceShort',crete:'creteShort',athens:'atticaShort','central-athens':'centralAthensShort'};
  const regions=(appearanceState.localViews||[]).filter(id=>Object.hasOwn(regionLabels,id)).map(id=>t(regionLabels[id]));
  imageryCard.append(textNode('strong',`EOxCloudless · ${t('imagerySource')}`),kindLine(qualityOf('mosaic',language)),textNode('small',t('satelliteCaption')),
    textNode('small',`${t('onlineImages')} · ${imageryAvailability(appearanceState.regionalStatus)}`),
    ...(regions.length?[textNode('small',`${t('localImages')} · ${regions.join(', ')}`)]:[]),
    textNode('small','EOX IT Services GmbH · Contains modified Copernicus Sentinel data 2016 & 2017'),
    makeLink('EOX Maps · CC BY 4.0','https://cloudless.eox.at/license-non-commercial'));
  list.append(imageryCard);
  const recentCard=document.createElement('div');recentCard.className='source-status-card';
  const scene=appearanceState.scene;
  recentCard.append(textNode('strong','Copernicus Sentinel-2 L2A'),kindLine(qualityOf('scene',language)),textNode('small',t('recentInfo')),
    makeLink('Microsoft Planetary Computer','https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a'));
  if(!appearance.recent||appearance.basemap!=='satellite')recentCard.append(textNode('small',t('disabled')));
  else if(scene?.status==='ready')recentCard.append(makeLink(sceneCaption(scene),SENTINEL_CATALOG+'/items/'+encodeURIComponent(scene.id)));
  else if(scene?.status && scene.status!=='idle')recentCard.append(textNode('small',sceneCaption(scene)));
  list.append(recentCard);
  const cityCard=document.createElement('div');cityCard.className='source-status-card';
  cityCard.append(textNode('strong',t('cityStored')),kindLine(qualityOf('archive',language)),textNode('small',CITY_ARCHIVE.credit),makeLink('Copernicus · LiFO',CITY_ARCHIVE.url));
  list.append(cityCard);
  const aerialCard=document.createElement('div');aerialCard.className='source-status-card';
  aerialCard.append(textNode('strong',t('aerialSource')+' · LSO25'),kindLine(qualityOf('aerial',language)),textNode('small',t('aerialInfo')),
    textNode('small',ORTHO.credit),textNode('small',t('aerialNotice')),
    makeLink('Greece_Basemap_v2 · ArcGIS',ORTHO.url),makeLink(t('aerialSource'),ORTHO.terms));
  list.append(aerialCard);
  const solarCard=document.createElement('div');solarCard.className='source-status-card';
  solarCard.append(textNode('strong',t('solarSource')),kindLine(qualityOf('sun',language)),textNode('small',t('solarDescription')),
    makeLink('NOAA · Solar equations','https://gml.noaa.gov/grad/solcalc/solareqns.PDF'));
  list.append(solarCard);
  const detail=$('source-details');detail.replaceChildren();
  for(const feed of feeds.values()) {
    const item=document.createElement('div');item.className='source-item';const text=document.createElement('div');text.append(textNode('strong',feed.provider),textNode('small',`${feedLabel(feed)} · ${stateText(feed)}`));item.append(text,makeLink(`${t('source')} ↗`,feed.url));detail.append(item);
  }
  const item=document.createElement('div');item.className='source-item';const text=document.createElement('div');text.append(textNode('strong',t('mapCredits')),textNode('small',t('lightMaps')));item.append(text,makeLink('Credits ↗','https://www.openstreetmap.org/copyright'));detail.append(item);
  for(const [name,description,url] of [
    ['Sentinel-2 · '+t('thessalonikiShort'),CITY_ARCHIVE.credit,CITY_ARCHIVE.url],
    [t('aerialSource'),ORTHO.credit+' · '+t('aerialNotice'),ORTHO.url],
    ['OpenFreeMap',`${t('cityTiles')} · © OpenMapTiles · © OpenStreetMap contributors`,'https://openfreemap.org/'],
    ['NASA Blue Marble',t('blueMarbleCredit'),NASA_IMAGERY.daySourceURL],
    ['NASA Black Marble 2016',t('blackMarbleCredit'),NASA_IMAGERY.nightSourceURL],
    ['NOAA · '+t('solarSource'),t('solarDescription'),'https://gml.noaa.gov/grad/solcalc/solareqns.PDF']
  ]) {
    const credit=document.createElement('div');credit.className='source-item';
    const creditText=document.createElement('div');creditText.append(textNode('strong',name),textNode('small',description));
    credit.append(creditText,makeLink(`${t('source')} ↗`,url));detail.append(credit);
  }
  const satelliteCredit=document.createElement('div');satelliteCredit.className='source-item';
  const satelliteText=document.createElement('div');satelliteText.append(textNode('strong','EOxCloudless by EOX IT Services GmbH'),textNode('small','Contains modified Copernicus Sentinel data 2016 & 2017'));
  satelliteCredit.append(satelliteText,makeLink('CC BY 4.0 ↗','https://cloudless.eox.at/license-non-commercial'));detail.append(satelliteCredit);
}
function renderActivity() {rebuild($('activity-list'),renderActivityList);}
function activityDetail(feed,p) {
  if(p.kind==='camera')return `${t('feed_'+cameraFeed(p.camera))} · ${p.camera.operator.name}`;
  if(['aircraft','place'].includes(p.kind)&&p.detail)return p.detail;
  return `${feed.provider} · ${relativeTime(p.time)}`;
}
function renderActivityList() {
  const list=$('activity-list');list.replaceChildren();
  const filter=$('activity-filter'), active=[...feeds.values()].filter(f=>f.enabled);
  const choice=active.some(f=>f.id===filter.value)?filter.value:'';
  filter.replaceChildren();
  for(const f of [null,...active]){
    const option=textNode('option',f?feedLabel(f)+' · '+listed(f).length:t('allLayers'));
    option.value=f?.id||'';filter.append(option);
  }
  filter.value=choice;
  // A list of cameras, roads or places is not a list of recent events.
  const only=feeds.get(choice);
  $('activity-panel').querySelector('h2').textContent=only?.city?feedLabel(only):t('latestActivity');
  const entries=active.filter(f=>!choice||f.id===choice).flatMap(feed=>listed(feed).map(feature=>({feed,feature})));
  // The city sources keep their own order: cameras, worst roads first, aircraft, best known places.
  entries.sort((a,b)=>Number(Boolean(b.feed.city))-Number(Boolean(a.feed.city))||(a.feed.city?0:(b.feature.properties?.time||0)-(a.feature.properties?.time||0)));
  if(!entries.length){list.append(textNode('div',t('noEvents'),'empty-state'));return;}
  const limit=choice==='places'?entries.length:75;
  for(const {feed,feature} of entries.slice(0,limit)) {
    const p=feature.properties||{};const button=document.createElement('button');button.type='button';button.className='activity-item';button.dataset.key=p.id||`${feed.id}-${p.title}-${p.time}`;
    const badge=document.createElement('span');badge.className='event-marker';badge.style.color=feed.color;if(finite(p.magnitude))badge.textContent=p.magnitude.toFixed(1);else badge.innerHTML=svg(feed.icon||'pin');
    const content=document.createElement('span');content.className='activity-content';content.append(textNode('span',p.title||feedLabel(feed),'activity-title'),textNode('span',activityDetail(feed,p),'activity-detail'));const arrow=document.createElement('span');arrow.innerHTML=svg('chevron');button.append(badge,content,arrow);button.addEventListener('click',()=>{if(mobile.matches)closePanel();focusFeature(feed,feature);});list.append(button);
  }
  if(entries.length>limit)list.append(textNode('p',t('showAll'),'activity-more'));
}
function notifySources() {document.dispatchEvent(new CustomEvent('atlas-sources-updated'));window.dispatchEvent(new CustomEvent('atlas:sources-changed',{detail:sourceStatus()}));}
function updateDataUI() {
  drawText();renderLayers();renderFeedStatus();
  if(currentTab==='activity')renderActivity();
  if(currentTab==='sources'||$('about-dialog').open)renderSources();
  updateLocation();notifySources();
}
function scheduleFeedUI(){
  if(feedFrame!==null)return;
  feedFrame=requestAnimationFrame(()=>{feedFrame=null;updateDataUI()});
}
function toggleFeed(id,enabled) {const f=feeds.get(id);if(!f)return;f.enabled=enabled;if(id==='cameras'&&!enabled)cameraViewer.close({restoreFocus:false});persist();renderLayers();renderActivity();renderFeedStatus();renderSources();updateMapSource(f);drawText();updateLocation();updateClock();if(enabled&&isStale(f))refreshSource(id);writeHash();notifySources();}
export function setSourceEnabled(id,enabled) {toggleFeed(id,Boolean(enabled));}
export function sourceStatus() {return Object.fromEntries([...feeds].map(([id,f])=>[id,{status:f.loading?'loading':f.status,quality:feedQuality(f).kind,error:f.error,fetchedAt:f.fetchedAt,count:f.features.length,enabled:f.enabled}]));}
export async function refreshSource(id) {
  const feed=feeds.get(id);if(!feed||feed.loading)return;
  if(needsServer(feed)){feed.status='error';feed.lastAttempt=Date.now();scheduleFeedUI();return;}
  feed.loading=true;feed.error=null;feed.lastAttempt=Date.now();scheduleFeedUI();
  try {
    const result=await feed.loader();
    if(!feeds.has(id))return;
    if(!result||!Array.isArray(result.features))throw new Error('Invalid GeoJSON response');
    const position=c=>Array.isArray(c)&&c.length>=2&&c.slice(0,2).every(finite);
    feed.features=result.features.filter(({geometry:g}={})=>feed.lines?g?.type==='LineString'&&g.coordinates?.length>1&&g.coordinates.every(position):g?.type==='Point'&&position(g.coordinates));
    feed.fetchedAt=finite(result.fetchedAt)?result.fetchedAt:Date.now();feed.newest=result.newest;feed.checkedAt=result.checkedAt;feed.status='success';feed.error=null;
    if(id==='cameras')cameraViewer.update(feed.features.map(f=>f.properties.camera),language);
  } catch(error) {if(!feeds.has(id))return;feed.status='error';feed.error=error?.message||String(error);feed.limited=error?.status===429;}
  finally {if(feeds.has(id)){feed.loading=false;updateMapSource(feed);followPopup(feed);scheduleFeedUI();}}
}
export function registerSource(config,loader) {
  if(!config?.id||feeds.has(config.id)||typeof loader!=='function')return false;
  const feed={id:config.id,label:config.label||config.name||config.id,provider:config.provider||'GeoJSON',url:config.url||config.sourceUrl,color:config.color||'#6b9eb2',icon:'pin',loader,enabled:config.enabled!==false,refreshMs:Math.max(300000,Number(config.refreshMs)||300000),custom:true,status:'idle',features:[],fetchedAt:null,error:null,loading:false};feeds.set(feed.id,feed);if(mapReady)addFeedLayer(feed);updateDataUI();if(feed.enabled)void refreshSource(feed.id);return true;
}
export function removeSource(id) {const feed=feeds.get(id);if(!feed?.custom)return false;if(mapReady){for(const suffix of ['-halo','-dots'])if(map.getLayer(`atlas-${id}${suffix}`))map.removeLayer(`atlas-${id}${suffix}`);if(map.getSource(`atlas-${id}`))map.removeSource(`atlas-${id}`);}feeds.delete(id);updateDataUI();return true;}
function addFeedLayer(feed) {
  if(!mapReady||map.getSource(`atlas-${feed.id}`))return;
  const source=`atlas-${feed.id}`;map.addSource(source,{type:'geojson',data:collection()});
  if(feed.draw){
    const canvas=map.getCanvas(),painted=map instanceof CanvasMap,target=painted?`${source}-canvas`:feed.draw(map,source);
    if(painted)map.addLayer({id:target,type:'canvas',source,layout:{},draw:feed.paint});
    map.on('click',target,e=>{
      // One click, one answer: what is drawn on top. The Canvas renderer already reports only that.
      const order=['atlas-traffic-hit','atlas-places-pins','atlas-aircraft-planes','atlas-cameras-pins'];
      const above=order.slice(order.indexOf(target)+1).filter(id=>map.getLayer(id));
      if(!painted&&above.length&&map.queryRenderedFeatures(e.point,{layers:above}).length)return;
      const feature=feed.features.find(f=>f.properties.id===e.features?.[0]?.properties.id);if(!feature)return;
      if(feed.id==='cameras')cameraViewer.open(feature.properties.camera.id);else showPopup(feed,feature,feed.lines?[e.lngLat.lng,e.lngLat.lat]:undefined);
    });
    map.on('mousemove',target,e=>{canvas.style.cursor='pointer';canvas.title=e.features?.[0]?.properties.title||'';});
    map.on('mouseleave',target,()=>{canvas.style.cursor='';canvas.title='';});
    updateMapSource(feed);return;
  }
  const radius=feed.id==='quakes'?['interpolate',['linear'],['coalesce',['get','magnitude'],0],0,3,3,4,5,7,7,11,9,16]:feed.id==='iss'?7:feed.id==='wind'?8:feed.id==='rain'?4:5;
  map.addLayer({id:`${source}-halo`,type:'circle',source,paint:{'circle-radius':feed.id==='iss'?14:['+',radius,4],'circle-color':feed.color,'circle-opacity':.14,'circle-pitch-alignment':'map'}});
  map.addLayer({id:`${source}-dots`,type:'circle',source,paint:{'circle-radius':radius,'circle-color':feed.color,'circle-opacity':.94,'circle-stroke-width':1.4,'circle-stroke-color':dark?'#202f2b':'#fffef7','circle-pitch-alignment':'map'}});
  map.on('click',`${source}-dots`,e=>{if(e.features?.[0])showPopup(feed,e.features[0]);});map.on('mouseenter',`${source}-dots`,()=>{map.getCanvas().style.cursor='pointer';});map.on('mouseleave',`${source}-dots`,()=>{map.getCanvas().style.cursor='';});updateMapSource(feed);
}
function updateMapSource(feed) {if(!mapReady)return;if(!map.getSource(`atlas-${feed.id}`))addFeedLayer(feed);const source=map.getSource(`atlas-${feed.id}`);source?.setData(collection(feed.enabled&&!clean?filteredFeatures(feed):[]));}
function makeGrid() {const features=[];for(let lng=-180;lng<180;lng+=30)features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:Array.from({length:85},(_,i)=>[lng,-84+i*2])}});for(let lat=-60;lat<=60;lat+=30)features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:Array.from({length:181},(_,i)=>[-180+i*2,lat])}});return collection(features);}
function showPopup(feed,feature,at=anchorOf(feature)) {
  if(!mapReady)return;activePopup?.remove();
  const content=popupContent(feed,feature);
  activePopup=map instanceof CanvasMap?map.pin(at,content):new window.maplibregl.Popup({maxWidth:'290px',offset:12,closeButton:true}).setLngLat(at).setDOMContent(content).addTo(map);
  activePopup.shows={feed:feed.id,id:feature.properties?.id};
}
// Aircraft move while their card is open: keep it on the newest reported position.
function followPopup(feed) {
  if(feed.id!=='aircraft'||activePopup?.shows?.feed!==feed.id||!activePopup.isOpen())return;
  const feature=filteredFeatures(feed).find(f=>f.properties.id===activePopup.shows.id);
  if(feature)activePopup.setLngLat(anchorOf(feature)).setDOMContent(popupContent(feed,feature));else {activePopup.remove();activePopup=null;}
}
function popupContent(feed,feature) {
  const p=feature.properties||{};const content=document.createElement('div');
  content.append(textNode('div',feed.provider,'popup-source'),textNode('h3',p.title||feedLabel(feed),'popup-title'));
  if(p.detail||p.description)content.append(textNode('p',p.detail||p.description,'popup-detail'));
  if(feed.id==='wind'||feed.id==='rain'){
    const sibling=feeds.get(feed.id==='rain'?'wind':'rain');
    const paired=sibling.enabled&&sibling.features.find(f=>f.geometry.coordinates.every((v,i)=>Math.abs(v-feature.geometry.coordinates[i])<.0001));
    if(paired)content.append(textNode('p',paired.properties.title+(sibling.status==='error'?' · '+t('cached'):''),'popup-detail'));
  }
  content.append(kindLine(feedQuality(feed,p.basis),'p','popup-detail'));
  if(finite(Number(p.time))&&p.time!==null)content.append(textNode('p',`${t('dataTime')}: ${stamp(Number(p.time),feed)}`,'popup-detail'));
  else if(feed.checkedAt)content.append(textNode('p',`${t('dataTime')}: ${new Date(feed.checkedAt).toLocaleDateString(language==='el'?'el-GR':'en-GB')}`,'popup-detail'));
  if(feed.status==='error')content.append(textNode('p',`${t('cached')} · ${t('unavailable')}`,'popup-detail'));
  if(safeURL(p.article))content.append(makeLink(`${t('article')} ↗`,p.article,'popup-link'),' ');
  if(safeURL(p.url))content.append(makeLink(`${t('readSource')} ↗`,p.url,'popup-link'));
  return content;
}
function focusFeature(feed,feature) {
  // The viewer works without a map, so a camera opens even if no map could start.
  if(feed.id==='cameras'){cameraViewer.open(feature.properties.camera.id);return;}
  if(!mapReady){showToast(t('mapUnavailable'));return;}
  const near={iss:3,traffic:15.5,aircraft:10,places:16.2}[feed.id]||5;
  moveMap({center:anchorOf(feature),zoom:Math.max(map.getZoom(),near)},1700);showPopup(feed,feature);
}
// Turn the map to what the camera sees, so the picture and the city match.
function showCameraOnMap(camera) {
  if(!mapReady)return;
  selectCamera(map,'atlas-cameras',camera?`camera-${camera.id}`:'');
  if(!camera)return;
  activePopup?.remove();activePopup=null;
  moveMap({center:[camera.lon,camera.lat],zoom:Math.max(map.getZoom(),15.3),pitch:56,bearing:camera.heading??map.getBearing()},1900);
}
// Fit the visible limb, accounting for the globe perspective and the UI.
function overviewZoom() {
  const p=mapPadding(), el=$('workspace');
  const h=Math.max(320,el.clientHeight),w=el.clientWidth;
  const r=(clean ? .48 : .475)*Math.max(160,Math.min(w-p.left-p.right,h-p.top-p.bottom));
  const d=1.5*h,R=r*(r/d+Math.hypot(1,r/d));
  return Math.max(0,Math.min(2.64,Math.log2(R*2*Math.PI*Math.cos(Math.PI/6)/512)));
}
function mapPadding() {
  if(clean)return {top:8,bottom:29,left:10,right:10};
  const viewer=cameraViewer.isOpen()&&!cameraViewer.isWall()?$('camera-viewer'):null;
  if(mobile.matches)return {top:70,bottom:viewer?viewer.offsetHeight+14:108,left:12,right:48};
  return {top:14,bottom:88,left:$('workspace').clientWidth<=1050?346:368,right:80+(viewer?viewer.offsetWidth+10:0)};
}
function setProjection(value) {projection=value;if(mapReady){map.setProjection({type:value});if(value==='globe')map.setPitch(0);presenter?.setTheme({projection});}projectionButtons();renderAppearance();drawText();persist();writeHash();}
function projectionButtons() {$('globe-button').classList.toggle('active',projection==='globe');$('flat-button').classList.toggle('active',projection==='mercator');$('globe-button').setAttribute('aria-pressed',String(projection==='globe'));$('flat-button').setAttribute('aria-pressed',String(projection==='mercator'));}
function mapFailure(message) {$('map-loading').hidden=true;$('map-error').hidden=false;$('map-error-message').textContent=message||t('mapError');}
function worldStyle() {
  return {
    version:8,
    name:'Lio Atlas · Natural Earth',
    glyphs:GLYPHS,
    sources:{
      'world-land':{type:'geojson',data:new URL('./assets/countries.geojson',import.meta.url).href,attribution:'<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>'},
      'world-labels':{type:'geojson',data:labelsURL}
    },
    layers:[
      {id:'world-ocean',type:'background',paint:{'background-color':'#dceae6'}},
      {id:'world-land-fill',type:'fill',source:'world-land',paint:{'fill-color':'#e9ecdf','fill-opacity':1,'fill-opacity-transition':{duration:0}}},
      {id:'world-borders',type:'line',source:'world-land',paint:{'line-color':'#b4c3b4','line-width':0.7,'line-opacity':.5,'line-opacity-transition':{duration:0}}},
      {id:'world-place-labels',type:'symbol',source:'world-labels',minzoom:2,maxzoom:5,layout:{visibility:'none','text-field':['coalesce',['get',language==='el'?'name_el':'name'],['get','name']],'text-font':['Noto Sans Regular'],'text-size':12,'text-max-width':8},paint:{'text-color':'#536b5e','text-halo-color':'#e9ecdf','text-halo-width':1}}
    ]
  };
}
function applyGeographyDetail() {
  if(!mapReady||!regionalStarted)return;
  const detailed=regionalReady&&!regionalFailed&&map.getZoom()>=REGIONAL_ZOOM;
  if(detailed===showingRegional)return;
  showingRegional=detailed;
  // Swap both pairs without a crossfade: coarse land must not remain in fine bays.
  // Opacity zero keeps the overview tiles warm for zooming back out or recovery.
  map.setPaintProperty('world-land-fill','fill-opacity',detailed?0:1);
  map.setPaintProperty('world-borders','line-opacity',detailed?0:.5);
  if(map.getLayer('world-regional-fill'))map.setPaintProperty('world-regional-fill','fill-opacity',detailed?1:0);
  if(map.getLayer('world-regional-borders'))map.setPaintProperty('world-regional-borders','line-opacity',detailed?.5:0);
}
function loadRegionalGeography() {
  if(regionalStarted)return;
  regionalStarted=true;
  // GeoJSON metadata alone is not enough: wait for successful visible tiles.
  map.on('sourcedata',event=>{
    if(event.sourceId==='world-regional'&&event.tile?.state==='loaded'&&!regionalFailed&&map.isSourceLoaded('world-regional')) {
      regionalReady=true;applyGeographyDetail();
    }
  });
  map.on('error',event=>{
    if(event.sourceId==='world-regional') {regionalFailed=true;applyGeographyDetail();}
  });
  try {
    map.addSource('world-regional',{type:'geojson',data:new URL('./assets/countries-regional.geojson',import.meta.url).href,tolerance:.1,attribution:'<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>'});
    // Keep late vector layers from painting over the bundled satellite canvas.
    const before=map.getLayer(SATELLITE.id)?SATELLITE.id:'atlas-streets';
    const visibility=appearance.basemap==='satellite'&&appearanceState.globalStatus==='ready'?'none':'visible';
    map.addLayer({id:'world-regional-fill',type:'fill',source:'world-regional',minzoom:REGIONAL_PRELOAD_ZOOM,layout:{visibility},paint:{'fill-color':dark?'#405049':'#e9ecdf','fill-opacity':0,'fill-opacity-transition':{duration:0}}},before);
    map.addLayer({id:'world-regional-borders',type:'line',source:'world-regional',minzoom:REGIONAL_PRELOAD_ZOOM,layout:{visibility},paint:{'line-color':dark?'#779182':'#b4c3b4','line-width':.7,'line-opacity':0,'line-opacity-transition':{duration:0}}},before);
  } catch {regionalFailed=true;applyGeographyDetail();}
}
function needsVectorDetail(){
  return map.getZoom()>=REGIONAL_PRELOAD_ZOOM&&
    (appearance.basemap==='map'||appearanceState.globalStatus==='error');
}
function updateMapDetail() {
  if(!mapReady)return;
  document.body.classList.toggle('map-closeup',map.getZoom()>=REGIONAL_ZOOM);
  if(needsVectorDetail())loadRegionalGeography();
  applyGeographyDetail();syncCity();
  // Rebuild captions at zoom boundaries, not at every intermediate pixel.
  const z=map.getZoom(),level=[2.8,3.6,3.75,4.2,5.45,6.25,9.1,12.5,ORTHO.start,14].filter(v=>z>=v).length;
  borrowStreetMap(z);
  if(updateMapDetail.level!==level){updateMapDetail.level=level;renderAppearance()}
}
function startMap(software=false) {
  const options={container:'map',style:worldStyle(),center:startingView.center,zoom:startingView.zoom,
    bearing:startingView.bearing,pitch:startingView.pitch,minZoom:0,maxZoom:19,attributionControl:false,
    renderWorldCopies:false,fadeDuration:reducedMotion?0:250};
  const credits=['<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',NASA_IMAGERY.attribution,SATELLITE.attribution];
  const canvas=software||!window.maplibregl||new URLSearchParams(location.search||'').get('renderer')==='canvas';
  let loadTimeout;
  const fallback=()=>{
    clearTimeout(loadTimeout);
    if(mapReady)return;
    if(canvas){mapFailure(t('mapError'));return;}
    try {map?.remove();} catch { /* WebGL may have failed during setup. */ }
    map=null;
    startMap(true);
  };
  try {
    map=canvas?new CanvasMap(options):new window.maplibregl.Map(options);
    // MapLibre 5.6.1 lets a refreshed tile be drawn although it never loaded: every frame then fails until its
    // picture arrives. Hiding the layer for one frame drops the failed tiles and keeps the loaded ones in memory.
    if(!canvas)map.refreshTiles=id=>{
      map.setLayoutProperty(id,'visibility','none');
      map.once('render',()=>{if(map.getLayer(id))map.setLayoutProperty(id,'visibility','visible');});
    };
    if(canvas){
      map.addCredits([...credits,'Natural Earth','Copernicus Sentinel-2 · Microsoft Planetary Computer']);
      $('north-tool').hidden=true;
    }else map.addControl(new window.maplibregl.AttributionControl({compact:true,customAttribution:credits}),'bottom-right');
    const instance=map;
    loadTimeout=setTimeout(()=>{if(!mapReady&&map===instance)fallback()},18000);
    map.on('load',()=>{
      if(instance!==map||mapReady)return;
      mapReady=true;clearTimeout(loadTimeout);$('map-loading').hidden=true;$('map-error').hidden=true;map.setProjection({type:projection});map.jumpTo({...startingView,padding:mapPadding()});
      map.addSource('atlas-streets',{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19,attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'});
      map.addLayer({id:'atlas-streets',type:'raster',source:'atlas-streets',minzoom:4,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],4,0,5,1],'raster-fade-duration':reducedMotion?0:200}},'world-place-labels');
      map.addSource('atlas-grid',{type:'geojson',data:makeGrid()});map.addLayer({id:'atlas-grid',type:'line',source:'atlas-grid',layout:{visibility:grid?'visible':'none'},paint:{'line-color':'#7d9d89','line-width':.5,'line-opacity':.35,'line-dasharray':[2,4]}});
      presenter=createPresentation(map,{regional:regionalImages,initial:appearance,onChange:onAppearanceChange});
      presenter.setVisible(!document.hidden);
      addFeedLayer(feeds.get('traffic'));
      // City buildings are inserted here: over the roads, under every point.
      map.addLayer({id:'atlas-above-roads',type:'background',layout:{visibility:'none'}});
      cityMap=canvas?null:createCityMap(map,{under:'world-place-labels',above:'atlas-above-roads'});
      applyTheme();for(const feed of [...feeds.values()].filter(f=>!f.city))addFeedLayer(feed);
      for(const id of ['places','aircraft','cameras'])addFeedLayer(feeds.get(id));
      coordinates();updateMapDetail();updateLocation();attachTextLayer();
      // The credits open with the map and fold into their button at the first move.
      if(!canvas)map.once('movestart',()=>{const credits=document.querySelector('#map .maplibregl-ctrl-attrib');credits?.classList.remove('maplibregl-compact-show');credits?.removeAttribute('open');});
    });
    map.on('move',coordinates);map.on('moveend',()=>{if(streetMap==='wanted')streetMap='';writeHash();renderAppearance();updateLocation();syncCity();});map.on('zoom',updateMapDetail);
    map.on('error',e=>{if(!canvas&&map===instance&&!mapReady&&e?.error?.message?.includes('WebGL'))fallback();});
  } catch(error) {
    console.warn('Atlas map initialization',error);
    fallback();
  }
}
function changeTab(name) {if(name!==currentTab)document.querySelector('.panel-body').scrollTop=0;currentTab=name;if(name==='sources')renderSources();if(name==='activity')renderActivity();document.querySelectorAll('.tab').forEach(button=>{const active=button.dataset.tab===name;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});document.querySelectorAll('.tab-panel').forEach(panel=>{panel.hidden=panel.id!==`${name}-panel`;});}
function openPanel(tab=currentTab) {if(clean)toggleFocus(false);changeTab(tab);$('panel').classList.add('open');$('panel').inert=false;$('open-panel').setAttribute('aria-expanded','true');}
function closePanel() {$('panel').classList.remove('open');$('open-panel').setAttribute('aria-expanded','false');if(mobile.matches){$('panel').inert=true;$('open-panel').focus({preventScroll:true});}}
function syncMobile() {$('panel').inert=mobile.matches&&!$('panel').classList.contains('open');if(mapReady){map.resize();const adjust=map.getZoom()<2.8&&projection==='globe';map.jumpTo({padding:mapPadding(),...(adjust?{zoom:overviewZoom()}:{})});}}
function showToast(message,link) {clearTimeout(toastTimer);const box=$('toast');box.replaceChildren(document.createTextNode(message));if(link){const input=document.createElement('input');input.value=link;input.readOnly=true;input.setAttribute('aria-label','View URL');box.append(input);setTimeout(()=>{input.focus();input.select();},0);}box.hidden=false;toastTimer=setTimeout(()=>{box.hidden=true;},link?18000:4000);}
async function shareView() {writeHash();try{await navigator.clipboard.writeText(location.href);showToast(t('copied'));}catch{showToast(t('copyLink'),location.href);}}
function showAbout() {renderSources();if(typeof $('about-dialog').showModal==='function')$('about-dialog').showModal();else showToast(t('aboutText'));}
function renderDestinations() {
  const desired=[['thessaloniki','Θεσσαλονίκη','Thessaloniki','Ελλάδα','Greece',40.6401,22.9444],['athens','Αθήνα','Athens','Ελλάδα','Greece',37.9838,23.7275],['tirana','Τίρανα','Tirana','Αλβανία','Albania',41.3275,19.8187],['tokyo','Τόκιο','Tokyo','Ιαπωνία','Japan',35.6762,139.6503]];
  const list=$('destination-list');list.replaceChildren();desired.forEach((v,i)=>{const place={id:v[0],name:language==='el'?v[1]:v[2],country:language==='el'?v[3]:v[4],latitude:v[5],longitude:v[6]};const button=document.createElement('button');button.type='button';button.className='destination-button';const number=textNode('span',String(i+1).padStart(2,'0'),'destination-number');const title=document.createElement('span');title.append(textNode('strong',place.name),textNode('small',place.country));const arrow=document.createElement('span');arrow.innerHTML=svg('arrow');button.append(number,title,arrow);button.addEventListener('click',()=>selectPlace(place));list.append(button);});
}
async function performSearch() {
  clearTimeout(searchTimer);const query=$('place-search').value.trim();const sequence=++searchSequence;$('search-results').replaceChildren();
  if(query.length<2){$('search-status').textContent=query?t('searchPrompt'):'';return;}
  $('search-status').textContent=t('searching');
  try {const response=await searchPlaces(query,language);if(sequence!==searchSequence)return;const places=Array.isArray(response)?response:response.results||[];$('search-status').textContent=places.length?(response.fallback?t('localSearch'):''):t('noPlaces');for(const place of places.slice(0,8)){const button=document.createElement('button');button.type='button';button.className='search-result';const icon=document.createElement('span');icon.innerHTML=svg('pin');const body=document.createElement('span');body.append(textNode('strong',place.name),textNode('small',[place.admin1,place.country].filter(Boolean).join(' · ')));button.append(icon,body);button.addEventListener('click',()=>selectPlace(place));$('search-results').append(button);}}
  catch {if(sequence===searchSequence)$('search-status').textContent=t('searchError');}
}
function weatherDescription(code) {if(code===0)return t('clear');if(code<=3)return t('cloudy');if(code===45||code===48)return t('fog');if(code>=95)return t('storm');if((code>=71&&code<=77)||code===85||code===86)return t('snow');if(code>=51&&code<=82)return t('rain');return `${t('condition')}: ${code}`;}
async function selectPlace(place) {
  if(place.destination)return flyToDestination(place.destination);
  if(mobile.matches)closePanel();
  if(mapReady){activePopup?.remove();placeMarker?.remove();moveMap({center:[place.longitude,place.latitude],zoom:appearance.basemap==='satellite'&&place.countryCode==='GR'&&appearanceState.regionalStatus!=='ready'?(place.id==='athens'||place.id==='piraeus'?12:9):13,pitch:0,bearing:0},1450);placeMarker=map instanceof CanvasMap?map.pin([place.longitude,place.latitude]):new window.maplibregl.Marker({color:dark?'#a9d8bd':'#245d4d'}).setLngLat([place.longitude,place.latitude]).addTo(map);}
  else showToast(t('mapUnavailable'));
  const card=$('weather-card');card.hidden=false;card.replaceChildren(textNode('p',place.name,'weather-heading'),textNode('p',t('weatherLoading'),'weather-description'));const sequence=++weatherSequence;
  try {const result=await getWeather(place.latitude,place.longitude);if(sequence!==weatherSequence)return;card.replaceChildren(textNode('p',`${place.name} · ${t('currentWeather')}`,'weather-heading'),textNode('div',`${Math.round(result.temperature)}°`,'weather-temperature'),textNode('p',`${weatherDescription(result.weatherCode)} · ${t('feelsLike')} ${Math.round(result.apparentTemperature)}°`,'weather-description'));const meta=document.createElement('div');meta.className='weather-meta';meta.append(document.createTextNode(`${t('wind')}: ${Math.round(result.windSpeed)} km/h`),document.createElement('br'),document.createTextNode(`${stamp(result.time)} · `),makeLink('Open-Meteo',result.sourceUrl||'https://open-meteo.com/'));card.append(kindLine(qualityOf('weather',language),'p','weather-meta'),meta);}
  catch {if(sequence===weatherSequence)card.replaceChildren(textNode('p',place.name,'weather-heading'),textNode('p',t('weatherUnavailable'),'weather-description'));}
}
function updateFocusControl(){
  const label=t(clean?'toolsBack':'cleanView');
  $('focus-label').textContent=label;
  $('focus-tool').title=label+' (F)';
  $('focus-tool').setAttribute('aria-label',label);
  $('focus-tool').setAttribute('aria-pressed',String(clean));
}
function toggleFocus(enabled){
  if(clean===enabled)return;
  clean=enabled;document.body.classList.toggle('clean-view',clean);
  if(clean)cameraViewer.close({restoreFocus:false});
  updateFocusControl();
  if(mobile.matches)closePanel();
  if(!mapReady)return;
  const atOverview=map.getZoom()<2.8&&projection==='globe';
  const next={padding:mapPadding(),duration:reducedMotion?0:450,essential:false};
  if(atOverview&&Math.abs(map.getZoom()-overviewZoom())<.65)next.zoom=overviewZoom();
  if(clean)activePopup?.remove();
  map.setLayoutProperty('atlas-grid','visibility',grid&&!clean?'visible':'none');
  for(const entry of feeds.values())updateMapSource(entry);
  drawText();
  map.easeTo(next);
}
function updateLocation(){
  if(!mapReady)return;
  const z=map.getZoom(),c=map.getCenter().wrap();
  const contains=(id)=>{
    const [[w,s],[e,n]]=DESTINATIONS[id].bounds;
    return c.lng>=w&&c.lng<=e&&c.lat>=s&&c.lat<=n;
  };
  // Match a city before its containing country, including a manual pan.
  const city=['athens','thessaloniki'].find(key=>z>=(DESTINATIONS[key].minZoom??8.5)&&contains(key));
  const id=z<2.8?'world':city||(z>=5.6&&contains('crete')?'crete':contains('greece')?'greece':'');
  for(const item of ['world',...Object.keys(DESTINATIONS)]){
    $('quick-'+item).setAttribute('aria-pressed',String(item===id));
  }
  const local=city==='thessaloniki';
  $('city-places').hidden=!local;
  for(const button of document.querySelectorAll('[data-place]')){
    const [lon,lat]=LANDMARKS[button.dataset.place];
    button.setAttribute('aria-pressed',String(local&&z>=15&&Math.hypot((c.lng-lon)*.76,c.lat-lat)<.0006));
  }
  const walk=$('street-enter');
  walk.hidden=!local;
  if(local){
    const place=document.querySelector('[data-place][aria-pressed=true]')?.dataset.place||'tower';
    walk.href='./street.html?site='+place+'&lang='+language;
  }
  const location=$('view-location');
  location.hidden=!id||id==='world'||local;
  $('city-live').hidden=!local||[...feeds.values()].some(f=>f.live&&f.enabled);renderLiveStatus();
  location.textContent=location.hidden?'':(id==='greece'?'':t('greeceShort')+'   /   ')+t(id+'Short');
}
// The label overlay uses the local country and city gazetteer. No glyph
// downloads are needed, including Greek place names.
let textMap,ctxNames;
function attachTextLayer(){
  fetch(labelsURL).then(response=>response.json()).then(data=>{
    if(Array.isArray(data.features)){countryNames=data;drawText()}
  }).catch(()=>{/* City labels remain available. */});
  textMap=$('atlas-text');
  ctxNames=textMap.getContext?.('2d');
  if(!ctxNames)return;
  for(const key of ['move','moveend','resize','projectiontransition'])map.on(key,drawText);
  drawText();
}
const shownFeatures=id=>{const feed=feeds.get(id);return feed.enabled?filteredFeatures(feed):[];};
function drawText(){
  if(!ctxNames||!mapReady)return;
  const z=map.getZoom(),tr=map.transform;
  const isCity=z>=5.05,night=appearance.lighting!=='day',sat=appearance.basemap==='satellite';
  const weather=!clean&&z>=4?readings(feeds):[];
  // Close up, the vector city map brings its own street and district names.
  const places=labels&&z>=2.72&&z<12&&!(isCity&&!sat&&z>=7);
  // Names of places: the best known ones first, all of them close up, and none that a camera already shows.
  const cameras=z>=12.5?shownFeatures('cameras'):[],named=z>=15.5?17:13;
  const spots=z>=14?shownFeatures('places').filter(({properties:p})=>p.from<=Math.min(named,Math.floor(z))&&!cameras.some(c=>c.properties.title===p.title)):[];
  const tags=clean?[]:[...cameras,...(z>=8?shownFeatures('aircraft'):[]),...spots];
  if(clean||(!places&&!weather.length&&!tags.length)){
    textMap.hidden=true;return;
  }
  const w=tr.width,h=tr.height,dpr=Math.min(2,window.devicePixelRatio||1);
  if(!w||!h)return;
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(textMap.width!==width||textMap.height!==height){textMap.width=width;textMap.height=height}
  textMap.hidden=false;
  const ctx=ctxNames;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  const light=sat||night||dark;
  ctx.font=(isCity?'600 13px':'500 12px')+' "Segoe UI",Arial,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=light?3.5:3;
  ctx.strokeStyle=light?'rgba(5,18,32,.88)':'rgba(246,247,243,.94)';
  ctx.fillStyle=light?'#f4fcff':'#24443f';
  const coords=map.getCenter().wrap();
  const padding=mapPadding(),c=tr.centerPoint,boxes=[],pins=[];
  const candidates=[];
  function add(name,lng,lat,priority,rise=17){
    if(Math.abs(coords.lat-lat)>110)return;
    const ll=map instanceof CanvasMap?{lng,lat}:new window.maplibregl.LngLat(lng,lat);
    if(tr.isGlobeRendering&&tr.isLocationOccluded(ll))return;
    const p=map.project(ll);
    if(!Number.isFinite(p.x+p.y)||p.x<0||p.y<0||p.x>w||p.y>h)return;
    const rank=(p.x-c.x)**2+(p.y-c.y)**2-priority;
    candidates.push({name,x:p.x,y:p.y,rank,rise,reading:priority>=1e7});
    if(priority>=3e7)pins.push({name,x:p.x,y:p.y});
  }
  for(const {properties:p,geometry:g} of tags)add(p.title,...g.coordinates,p.kind==='camera'?(p.live?4e7:3e7):p.kind==='place'?1e7+p.fame*1e4:2e7,p.kind==='camera'?29:p.kind==='place'?26:22);
  for(const reading of weather){
    const [lon,lat]=reading.coords;
    add(reading.parts.join(' · '),lon,lat,1e7+1000*reading.priority);
  }
  if(places&&isCity){
    for(const v of CITIES){
      if(v.destination||v.id==='piraeus'&&z<8)continue;
      add(language==='el'?v.name:v.aliases[0],v.longitude,v.latitude,['athens','thessaloniki','heraklion'].includes(v.id)?1e6:0);
    }
  }else if(places){
    for(const {properties:p} of countryNames.features){
      add(language==='el'&&p.name_el?p.name_el:p.name,p.labelLng,p.labelLat,p.iso==='GRC'?1e6:0);
    }
  }
  for(const {name,x,y,rise,reading} of candidates.sort((a,b)=>a.rank-b.rank)){
    const half=ctx.measureText(name).width*.5+7;
    if(x-half<(!mobile.matches?padding.left-10:2)||x+half>w-5)continue;
    // Above the point; for a camera also below it, when a neighbour is in the way.
    const ty=(rise>17?[y-rise,y+rise]:[y-(isCity||reading?rise:0)]).find(at=>at>=14&&at<=h-35
      &&!boxes.some(b=>Math.abs(x-b.x)<b.half+half&&Math.abs(at-b.ty)<(reading?24:isCity?33:24))
      &&!pins.some(pin=>pin.name!==name&&Math.abs(x-pin.x)<half+14&&Math.abs(at-pin.y)<24));
    if(ty===undefined)continue;
    boxes.push({x,ty,half});
    if(reading){
      ctx.save();
      ctx.fillStyle='rgba(4,21,34,.91)';
      ctx.beginPath();ctx.roundRect(x-half,ty-10,half*2,20,6);ctx.fill();
      ctx.fillStyle='#b4f7ed';ctx.fillText(name,x,ty);ctx.restore();
      continue;
    }
    ctx.strokeText(name,x,ty);ctx.fillText(name,x,ty);
    if(isCity){ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.stroke();ctx.fill()}
  }
}

function attachControls() {
  // On a phone an open camera covers the lower edge: map credits move up with it.
  new ResizeObserver(()=>$('workspace').style.setProperty('--sheet',`${mobile.matches?$('camera-viewer').offsetHeight:0}px`)).observe($('camera-viewer'));
  for(const b of document.querySelectorAll('[data-watch]'))b.addEventListener('click',()=>watchView(b.dataset.watch));
  $('watch-events').addEventListener('click',()=>{$('activity-filter').value='';renderActivity();openPanel('activity');});
  $('activity-filter').addEventListener('change',renderActivity);
  document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();$('home-tool').click()});
  document.querySelectorAll('.tab').forEach(button=>{button.addEventListener('click',()=>changeTab(button.dataset.tab));button.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...document.querySelectorAll('.tab')];let i=tabs.indexOf(button);i=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;changeTab(tabs[i].dataset.tab);tabs[i].focus();});});
  $('language-button').addEventListener('click',()=>{language=language==='el'?'en':'el';renderLanguage();persist();
    for(const id of ['cameras','traffic','aircraft','places','wind','rain','waves'])if(feeds.get(id).enabled)void refreshSource(id);});
  $('theme-button').addEventListener('click',()=>{dark=!dark;applyTheme();renderLanguage();persist();});
  $('about-button').addEventListener('click',showAbout);$('sources-button').addEventListener('click',()=>openPanel('sources'));$('close-about').addEventListener('click',()=>$('about-dialog').close());$('about-dialog').addEventListener('click',e=>{if(e.target===$('about-dialog')){const b=$('about-dialog').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('about-dialog').close();}});
  $('globe-button').addEventListener('click',()=>setProjection('globe'));$('flat-button').addEventListener('click',()=>setProjection('mercator'));
  $('grid-toggle').checked=grid;$('grid-toggle').addEventListener('change',e=>{grid=e.target.checked;if(mapReady)map.setLayoutProperty('atlas-grid','visibility',grid?'visible':'none');persist();});
  $('buildings-toggle').checked=buildings;$('buildings-toggle').addEventListener('change',e=>{buildings=e.target.checked;syncCity();persist();});
  $('city-live').addEventListener('click',()=>watchView('city'));
  $('open-wall').addEventListener('click',()=>{if(mobile.matches)closePanel();cameraViewer.openWall();});
  // The list may not have been drawn yet: first its choices, then the choice.
  for(const [button,id] of [['list-cameras','cameras'],['list-places','places']])$(button).addEventListener('click',()=>{renderActivity();$('activity-filter').value=id;renderActivity();openPanel('activity');});
  $('labels-toggle').checked=labels;$('labels-toggle').addEventListener('change',e=>{labels=e.target.checked;applyTheme();persist();});
  $('time-filter').value=String(hours);$('time-filter').addEventListener('change',e=>{hours=Number(e.target.value);updateMapSource(feeds.get('quakes'));renderActivity();renderWatch();persist();writeHash();});
  $('home-tool').addEventListener('click',()=>{if(mapReady){if(mobile.matches)closePanel();if(projection!=='globe')setProjection('globe');placeMarker?.remove();activePopup?.remove();weatherSequence++;$('weather-card').hidden=true;moveMap({center:[20,30],zoom:overviewZoom(),bearing:0,pitch:0},1350);}});
  $('quick-world').addEventListener('click',()=>$('home-tool').click());
  $('focus-tool').addEventListener('click',()=>toggleFocus(!clean));
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||$('about-dialog').open||
      ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
    if(e.code==='KeyF'){e.preventDefault();toggleFocus(!clean)}
    if(e.key==='Escape'&&clean)toggleFocus(false);
  });
  $('greece-tool').addEventListener('click',()=>flyToDestination('greece'));
  document.querySelectorAll('[data-destination]').forEach(button=>button.addEventListener('click',()=>flyToDestination(button.dataset.destination)));
  for(const button of document.querySelectorAll('[data-place]')){
    button.addEventListener('click',()=>{
      if(!mapReady)return;
      if(mobile.matches)closePanel();
      activePopup?.remove();placeMarker?.remove();weatherSequence++;$('weather-card').hidden=true;
      streetMap='';
      if(appearance.basemap!=='satellite'||!appearance.aerial)setAppearance({basemap:'satellite',aerial:true});
      presenter?.prepareCity();
      moveMap({center:LANDMARKS[button.dataset.place],zoom:mobile.matches?17:17.65,bearing:0,pitch:0},600);
    });
  }
  $('basemap-tool').addEventListener('click',()=>chooseBasemap(appearance.basemap==='satellite'?'map':'satellite'));
  $('map-style-button').addEventListener('click',()=>chooseBasemap('map'));
  $('satellite-style-button').addEventListener('click',()=>chooseBasemap('satellite'));
  $('lighting-mode').addEventListener('change',e=>setAppearance({lighting:e.target.value}));
  $('aerial-toggle').addEventListener('change',e=>setAppearance({aerial:e.target.checked}));
  $('recent-toggle').addEventListener('change',e=>setAppearance({recent:e.target.checked}));
  $('atmosphere-toggle').addEventListener('change',e=>setAppearance({atmosphere:e.target.checked}));
  $('city-retry').addEventListener('click',()=>presenter?.retryImagery());
  $('retry-imagery').addEventListener('click',()=>presenter?.retryImagery());
  $('north-tool').addEventListener('click',()=>mapReady&&map.easeTo({bearing:0,pitch:0,duration:reducedMotion?0:500}));
  $('zoom-in').addEventListener('click',()=>mapReady&&map.zoomIn({duration:reducedMotion?0:250}));$('zoom-out').addEventListener('click',()=>mapReady&&map.zoomOut({duration:reducedMotion?0:250}));
  $('search-tool').addEventListener('click',()=>{openPanel('explore');$('place-search').focus();});$('share-tool').addEventListener('click',shareView);$('reload-map').addEventListener('click',()=>location.reload());
  $('refresh-feeds').addEventListener('click',()=>{void Promise.allSettled([...feeds.values()].filter(f=>f.enabled).map(f=>refreshSource(f.id)));});
  $('open-panel').addEventListener('click',()=>{openPanel();$('close-panel').focus();});$('close-panel').addEventListener('click',closePanel);mobile.addEventListener('change',syncMobile);
  $('search-form').addEventListener('submit',e=>{e.preventDefault();performSearch();});$('place-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(performSearch,450);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobile.matches&&$('panel').classList.contains('open'))closePanel();if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!$('about-dialog').open){e.preventDefault();openPanel('explore');$('place-search').focus();}});
}
function updateClock() {
  if(currentTab==='sources')renderDirectory($('city-directory'),language);
  // City readings make sense in local time, the globe in UTC.
  const city=[...feeds.values()].some(f=>f.city&&f.enabled);
  $('clock').textContent=city?`${athensClock.format(new Date())} ${t('thessalonikiShort')}`:`${new Date().toISOString().slice(11,16)} UTC`;
}
attachControls();applyTheme();renderLanguage();projectionButtons();changeTab('layers');syncMobile();updateClock();
if(!new URLSearchParams(location.hash.slice(1)).has('view'))startingView.zoom=overviewZoom();
if(window.maplibregl||document.readyState==='complete')startMap();else window.addEventListener('load',()=>startMap(),{once:true});
// Shared city links can start six feeds at once. Give the first aerial
// requests a head start, but never let a stalled tile hold back the feeds.
function startEnabledFeeds(){
  clearTimeout(initialFeedsTimer);initialFeedsTimer=null;
  for(const f of feeds.values())if(f.enabled&&!f.custom&&!f.lastAttempt)void refreshSource(f.id);
}
const [initialLng,initialLat]=startingView.center;
if(appearance.basemap==='satellite'&&appearance.aerial&&startingView.zoom>=ORTHO.start&&
   inThessaloniki({lng:initialLng,lat:initialLat})&&appearanceState.aerialStatus!=='ready'){
  initialFeedsTimer=setTimeout(startEnabledFeeds,2000);
}else startEnabledFeeds();
function refreshVisibleSources(){
  if(document.hidden)return;updateClock();for(const f of feeds.values()){if(!f.enabled||f.loading||needsServer(f))continue;if(Date.now()-(f.lastAttempt||f.fetchedAt||0)>=(f.refreshMs||300000)-500)void refreshSource(f.id);}renderLayers();renderFeedStatus();
}
const REFRESH_TICK=15000;
let refreshTimer=setInterval(refreshVisibleSources,REFRESH_TICK);
window.addEventListener('pagehide',()=>{clearInterval(refreshTimer);refreshTimer=null;presenter?.setVisible(false);});
window.addEventListener('pageshow',()=>{presenter?.setVisible(!document.hidden);if(refreshTimer===null){refreshVisibleSources();refreshTimer=setInterval(refreshVisibleSources,REFRESH_TICK);}});
window.addEventListener('online',()=>{presenter?.reconnect();renderAppearance()});
window.addEventListener('offline',renderAppearance);
document.addEventListener('visibilitychange',()=>{presenter?.setVisible(!document.hidden);if(!document.hidden)refreshVisibleSources();});
