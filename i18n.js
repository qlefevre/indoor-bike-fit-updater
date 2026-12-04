/* i18n.js — translations for index.html (plain script, exposes window.I18N) */
(function (root) {
  'use strict';

  var MESSAGES = {
    fr: {
      title: 'Indoor Bike FIT Updater',
      subtitle: 'Ajoute la distance et une vitesse simulée à ton activité de vélo d’appartement Garmin (.fit), pour Strava.',
      drop: 'Glisse ton fichier .fit ici ou clique pour le choisir',
      privacy: 'Tout est traité dans ton navigateur : le fichier n’est envoyé nulle part.',
      fileInfo: 'Activité',
      date: 'Date',
      activeTime: 'Temps actif',
      elapsedTime: 'Temps total',
      records: 'Points',
      avgCadence: 'Cadence moyenne',
      currentDistance: 'Distance actuelle',
      settings: 'Correction',
      distanceLabel: 'Distance parcourue (km)',
      modeCadence: 'Vitesse proportionnelle à la cadence',
      modeCadenceHelp: 'Décoché : vitesse constante.',
      speedSensor: 'Déclarer un capteur de vitesse (simulé)',
      preview: 'Aperçu',
      avgSpeed: 'Vitesse moyenne',
      maxSpeed: 'Vitesse max',
      distance: 'Distance',
      perRev: 'm/tour',
      development: 'Développement',
      download: 'Télécharger le fichier corrigé',
      suffix: '_corrige',
      done: 'Fichier « {name} » généré.',
      errNotFit: 'Ce fichier n’est pas un fichier FIT valide.',
      errTruncated: 'Le fichier FIT est tronqué ou corrompu.',
      errNoRecords: 'Aucun point d’enregistrement dans ce fichier.',
      errNoCadence: 'Aucune donnée de cadence : décoche « vitesse proportionnelle à la cadence ».',
      errNoActiveTime: 'Aucun temps actif trouvé dans ce fichier.',
      errBadDistance: 'Saisis une distance supérieure à 0.',
      errGeneric: 'Erreur : {msg}',
      howTo: 'Comment faire ?',
      step1: 'Sur Garmin Connect, ouvre l’activité, clique sur ⚙ puis « Exporter l’original » (.zip contenant le .fit).',
      step2: 'Dépose le .fit ici, saisis la distance affichée par ton vélo puis télécharge le fichier corrigé.',
      step3: 'Sur Strava : supprime l’activité d’origine, puis « Importer une activité » → « Fichier ».'
    },
    en: {
      title: 'Indoor Bike FIT Updater',
      subtitle: 'Add distance and a simulated speed to your Garmin indoor cycling activity (.fit), for Strava.',
      drop: 'Drop your .fit file here or click to choose it',
      privacy: 'Everything is processed in your browser: the file is never uploaded.',
      fileInfo: 'Activity',
      date: 'Date',
      activeTime: 'Moving time',
      elapsedTime: 'Elapsed time',
      records: 'Records',
      avgCadence: 'Average cadence',
      currentDistance: 'Current distance',
      settings: 'Correction',
      distanceLabel: 'Distance ridden (km)',
      modeCadence: 'Speed proportional to cadence',
      modeCadenceHelp: 'Unchecked: constant speed.',
      speedSensor: 'Declare a (simulated) speed sensor',
      preview: 'Preview',
      avgSpeed: 'Average speed',
      maxSpeed: 'Max speed',
      distance: 'Distance',
      perRev: 'm/rev',
      development: 'Development',
      download: 'Download the corrected file',
      suffix: '_corrected',
      done: 'File “{name}” generated.',
      errNotFit: 'This is not a valid FIT file.',
      errTruncated: 'The FIT file is truncated or corrupted.',
      errNoRecords: 'No record message in this file.',
      errNoCadence: 'No cadence data: uncheck “speed proportional to cadence”.',
      errNoActiveTime: 'No active time found in this file.',
      errBadDistance: 'Enter a distance greater than 0.',
      errGeneric: 'Error: {msg}',
      howTo: 'How to',
      step1: 'In Garmin Connect, open the activity, click ⚙ then “Export Original” (.zip containing the .fit).',
      step2: 'Drop the .fit here, enter the distance shown by your bike, then download the corrected file.',
      step3: 'On Strava: delete the original activity, then “Upload activity” → “File”.'
    },
    de: {
      title: 'Indoor Bike FIT Updater',
      subtitle: 'Füge deiner Garmin-Indoor-Cycling-Aktivität (.fit) Distanz und eine simulierte Geschwindigkeit hinzu – für Strava.',
      drop: 'Ziehe deine .fit-Datei hierher oder klicke zum Auswählen',
      privacy: 'Alles wird in deinem Browser verarbeitet: Die Datei wird nirgendwohin hochgeladen.',
      fileInfo: 'Aktivität',
      date: 'Datum',
      activeTime: 'Bewegungszeit',
      elapsedTime: 'Gesamtzeit',
      records: 'Datenpunkte',
      avgCadence: 'Ø Trittfrequenz',
      currentDistance: 'Aktuelle Distanz',
      settings: 'Korrektur',
      distanceLabel: 'Gefahrene Distanz (km)',
      modeCadence: 'Geschwindigkeit proportional zur Trittfrequenz',
      modeCadenceHelp: 'Deaktiviert: konstante Geschwindigkeit.',
      speedSensor: 'Einen (simulierten) Geschwindigkeitssensor angeben',
      preview: 'Vorschau',
      avgSpeed: 'Ø Geschwindigkeit',
      maxSpeed: 'Max. Geschwindigkeit',
      distance: 'Distanz',
      perRev: 'm/U',
      development: 'Entfaltung',
      download: 'Korrigierte Datei herunterladen',
      suffix: '_korrigiert',
      done: 'Datei „{name}“ erstellt.',
      errNotFit: 'Dies ist keine gültige FIT-Datei.',
      errTruncated: 'Die FIT-Datei ist abgeschnitten oder beschädigt.',
      errNoRecords: 'Keine Datenpunkte in dieser Datei.',
      errNoCadence: 'Keine Trittfrequenzdaten: Deaktiviere „Geschwindigkeit proportional zur Trittfrequenz“.',
      errNoActiveTime: 'Keine aktive Zeit in dieser Datei gefunden.',
      errBadDistance: 'Gib eine Distanz größer als 0 ein.',
      errGeneric: 'Fehler: {msg}',
      howTo: 'So geht’s',
      step1: 'Öffne die Aktivität in Garmin Connect, klicke auf ⚙ und dann „Original exportieren“ (.zip mit der .fit-Datei).',
      step2: 'Lege die .fit-Datei hier ab, gib die vom Rad angezeigte Distanz ein und lade die korrigierte Datei herunter.',
      step3: 'Auf Strava: Lösche die ursprüngliche Aktivität, dann „Aktivität hochladen“ → „Datei“.'
    },
    es: {
      title: 'Indoor Bike FIT Updater',
      subtitle: 'Añade la distancia y una velocidad simulada a tu actividad de rodillo/bici estática Garmin (.fit), para Strava.',
      drop: 'Arrastra tu archivo .fit aquí o haz clic para elegirlo',
      privacy: 'Todo se procesa en tu navegador: el archivo no se envía a ningún sitio.',
      fileInfo: 'Actividad',
      date: 'Fecha',
      activeTime: 'Tiempo en movimiento',
      elapsedTime: 'Tiempo total',
      records: 'Puntos',
      avgCadence: 'Cadencia media',
      currentDistance: 'Distancia actual',
      settings: 'Corrección',
      distanceLabel: 'Distancia recorrida (km)',
      modeCadence: 'Velocidad proporcional a la cadencia',
      modeCadenceHelp: 'Sin marcar: velocidad constante.',
      speedSensor: 'Declarar un sensor de velocidad (simulado)',
      preview: 'Vista previa',
      avgSpeed: 'Velocidad media',
      maxSpeed: 'Velocidad máx.',
      distance: 'Distancia',
      perRev: 'm/vuelta',
      development: 'Desarrollo',
      download: 'Descargar el archivo corregido',
      suffix: '_corregido',
      done: 'Archivo «{name}» generado.',
      errNotFit: 'Este archivo no es un archivo FIT válido.',
      errTruncated: 'El archivo FIT está truncado o dañado.',
      errNoRecords: 'No hay puntos de registro en este archivo.',
      errNoCadence: 'Sin datos de cadencia: desmarca «velocidad proporcional a la cadencia».',
      errNoActiveTime: 'No se ha encontrado tiempo activo en este archivo.',
      errBadDistance: 'Introduce una distancia mayor que 0.',
      errGeneric: 'Error: {msg}',
      howTo: 'Cómo hacerlo',
      step1: 'En Garmin Connect, abre la actividad, haz clic en ⚙ y luego en «Exportar original» (.zip con el .fit).',
      step2: 'Suelta el .fit aquí, introduce la distancia que indica tu bici y descarga el archivo corregido.',
      step3: 'En Strava: elimina la actividad original y luego «Subir actividad» → «Archivo».'
    }
  };

  var LANGS = { fr: 'Français', en: 'English', de: 'Deutsch', es: 'Español' };
  var STORAGE_KEY = 'ibfu.lang';
  var current = 'en';

  function detect() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved && MESSAGES[saved]) return saved;
    } catch (e) { /* storage unavailable (file://, privacy mode) */ }
    var prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i]).slice(0, 2).toLowerCase();
      if (MESSAGES[code]) return code;
    }
    return 'en';
  }

  function t(key, params) {
    var s = (MESSAGES[current] && MESSAGES[current][key]) || MESSAGES.en[key] || key;
    if (params) Object.keys(params).forEach(function (k) { s = s.split('{' + k + '}').join(params[k]); });
    return s;
  }

  function apply() {
    document.documentElement.lang = current;
    document.title = t('title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
  }

  function setLang(lang) {
    if (!MESSAGES[lang]) return;
    current = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ }
    apply();
  }

  current = detect();
  root.I18N = { t: t, apply: apply, setLang: setLang, langs: LANGS, get lang() { return current; } };
})(typeof self !== 'undefined' ? self : this);
