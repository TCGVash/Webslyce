/**
 * Slyce PRO Web — Bilingual Dictionary & State (English default + Spanish switcher).
 */

export const WEB_LANG_STORAGE_KEY = 'slyce_web_lang_v1';

export function getWebLang() {
  if (window.__slyceWebLang === 'es' || window.__slyceWebLang === 'en') {
    return window.__slyceWebLang;
  }
  try {
    const saved = localStorage.getItem(WEB_LANG_STORAGE_KEY);
    if (saved === 'es' || saved === 'en') {
      window.__slyceWebLang = saved;
      return saved;
    }
  } catch (_) {}
  window.__slyceWebLang = 'en';
  return 'en';
}

export function setWebLang(nextLang) {
  const normalized = nextLang === 'es' ? 'es' : 'en';
  window.__slyceWebLang = normalized;
  try {
    localStorage.setItem(WEB_LANG_STORAGE_KEY, normalized);
  } catch (_) {}
  document.documentElement.lang = normalized;
  return normalized;
}

const PIECE_NAMES_BY_ID = {
  t_pdi: { en: 'Left Front Door', es: 'Puerta Delantera Izquierda' },
  t_pde: { en: 'Right Front Door', es: 'Puerta Delantera Derecha' },
  t_pti: { en: 'Left Rear Door', es: 'Puerta Trasera Izquierda' },
  t_pte: { en: 'Right Rear Door', es: 'Puerta Trasera Derecha' },
  t_cti: { en: 'Left Rear Quarter', es: 'Cuarto Trasero Izquierdo' },
  t_cte: { en: 'Right Rear Quarter', es: 'Cuarto Trasero Derecho' },
  t_vt: { en: 'Rear Glass (Backglass)', es: 'Vidrio Trasero (Medallón)' },
  t_fp: { en: 'Windshield Sun Strip', es: 'Franja Parabrisas' },
  t_pi: { en: 'Full Windshield', es: 'Parabrisas Completo' },
  p_capo: { en: 'Wrapped Hood PPF', es: 'Capó Envuelto PPF' },
  p_parachoque: { en: 'Front Bumper PPF', es: 'Frente Parachoques PPF' },
  p_faros: { en: 'Headlights PPF', es: 'Faros Delanteros PPF' },
};

const CATEGORY_TRANSLATIONS = {
  'Puertas Delanteras': { en: 'Front Doors', es: 'Puertas Delanteras' },
  'Puertas Traseras': { en: 'Rear Doors', es: 'Puertas Traseras' },
  'Cuartos Traseros': { en: 'Rear Quarters', es: 'Cuartos Traseros' },
  'Vidrio Trasero': { en: 'Rear Glass', es: 'Vidrio Trasero' },
  'Franja Parabrisas': { en: 'Sun Strip', es: 'Franja Parabrisas' },
  'Parabrisas': { en: 'Windshield', es: 'Parabrisas' },
  'Capó y Frente': { en: 'Hood & Front', es: 'Capó y Frente' },
  'Parachoques': { en: 'Bumpers', es: 'Parachoques' },
  'Faros y Luces': { en: 'Headlights & Lights', es: 'Faros y Luces' },
};

export function translateDemoPieceName(piece, lang = getWebLang()) {
  const baseId = String(piece?.id || '').split('__')[0];
  const mapped = PIECE_NAMES_BY_ID[baseId];
  let name = mapped ? (lang === 'es' ? mapped.es : mapped.en) : String(piece?.name || 'Pattern');
  if (piece?.partIndex && piece?.partTotal) {
    const partLabel = lang === 'es' ? 'Parte' : 'Part';
    name = `${name} (${partLabel} ${piece.partIndex}/${piece.partTotal})`;
  }
  return name;
}

export function translateDemoCategory(rawCat, lang = getWebLang()) {
  const key = String(rawCat || '').trim();
  const mapped = CATEGORY_TRANSLATIONS[key];
  if (mapped) return lang === 'es' ? mapped.es : mapped.en;
  return key || (lang === 'es' ? 'General' : 'Patterns');
}

export function translateDemoMeta(meta, lang = getWebLang()) {
  if (!meta) return { year: '2026', make: 'Mazda', model: 'CX-30 4D SUV', version: 'Standard' };
  const isEs = lang === 'es';
  const model = isEs
    ? String(meta.model || 'CX-30 4P SUV')
    : String(meta.model || 'CX-30 4P SUV').replace(/\b(\d+)P\b/g, '$1D').replace(/\bSed[aá]n\b/gi, 'Sedan');
  const version = isEs
    ? String(meta.version || 'Estándar')
    : (String(meta.version || '') === 'Estándar' ? 'Standard' : String(meta.version || 'Standard'));
  return { ...meta, model, version };
}

export const WEB_COPY = {
  en: {
    pageTitle: 'Slyce PRO — Precision CAM Pattern Software for PPF & Window Tint',
    metaDescription: 'Commercial CAD/CAM cutting software for automotive PPF & Window Tint workshops. Auto-Nesting, G0/G1 Blade Path simulation, and direct plotter output.',
    nav: {
      ctaMenu: 'Menu',
      ctaTrial: '7-Day Free Trial',
      ctaSubscribe: 'Plans & Pricing',
      drawerLinks: {
        home: 'Overview',
        simulator: 'Live CAM Simulator',
        architecture: 'Desktop Interface',
        workflow: 'Workflow',
        plans: 'Plans ($80 USD)',
        faq: 'FAQ',
      },
      drawerCaption: 'Automotive CAM Cutting Software · Windows 10/11 (x64)',
      modePpf: 'PPF Cut',
      modeTint: 'Window Tint',
      langSwitchTitle: 'Switch website language to Español',
    },
    hero: {
      eyebrow: 'AUTONOMOUS CAM ENGINE · PPF & WINDOW TINT',
      headlineLine1: 'Precision cutting.',
      headlineLine2: 'Zero film wasted.',
      lead: 'Select any vehicle, auto-nest patterns inside your exact roll width, preview G0/G1 blade order, and send straight to your plotter over USB COM, Wi-Fi/LAN, or Windows Spool.',
      ctaPrimary: 'Start 7-Day Free Trial',
      ctaSecondary: 'Launch Live Simulator',
      trust1: '35,000+ Vehicle Vault',
      trust2: 'HP-GL / GP-GL Direct Output',
      trust3: 'No Credit Card Trial',
      miniLabel: 'LIVE WORKBENCH CAPTURE',
      miniCta: 'Inspect Desktop App',
      cursorCanvas: 'CUT',
    },
    simulator: {
      eyebrow: '01 · LIVE WORKBENCH DEMO',
      titleLine1: 'Precision cutting',
      titleLine2: 'every single day.',
      subtitle: 'Use the real cutting table in centimeters: select or marquee-box patterns, move, rotate, split kits, test NFP Auto-Nesting, and simulate the complete plotter cut.',
      railPpf: 'PPF',
      railTint: 'Tint',
      yearLabel: 'Year',
      makeLabel: 'Make',
      modelLabel: 'Model',
      editionLabel: 'Edition',
      btnFullKit: 'Full Kit',
      btnAutoNest: 'Auto-Nesting',
      btnRotLeft: '-90°',
      btnRotRight: '+90°',
      btnRot180: '180°',
      btnCamPreview: 'Show Blade Path',
      rollPrefix: 'Roll ',
      unitBadgeCm: 'Centimeters (cm)',
      noPiece: 'None selected',
      angleLabel: 'Angle:',
      marginLabel: 'Margin:',
      btnFitView: 'Fit Roll',
      piecesWord: 'Pieces:',
      onBedSuffix: 'on bed',
      rollWord: 'Roll:',
      usableWord: 'Usable:',
      lengthWord: 'Length:',
      efficiencyWord: 'Efficiency:',
      linearCutWord: 'Linear cut:',
      withinArea: 'Within usable area',
      alertBoth: 'Alert: {ov} overlapping & {rv} touching top roller',
      alertRoller: 'Alert: {rv} pattern(s) invade top margin ({m} cm)',
      alertOverlap: 'Notice: {ov} overlapping patterns — run Auto-Nesting',
      alertExceeds: 'Exceeds roll width ({y} > {rw} cm)',
      btnCutNow: 'SEND TO CUT',
      btnCutStop: 'STOP SIMULATION',
      piecesHeader: 'VEHICLE PATTERNS',
      patternSingular: 'pattern',
      patternPlural: 'patterns',
      partWord: 'Part',
      kitShort: 'Kit',
      pcsShort: 'pcs',
      cutoutWord: 'Cutout',
      totalForPrefix: 'Total for',
      piecesNoun: 'pieces',
      canvasInvade: 'INVADES TOP MARGIN',
      canvasOverlap: 'OVERLAPPING PIECE',
      originReturn: 'Return to Origin',
      simStarting: 'Moving carriage to pattern #1:',
      simDone: 'Simulation complete ({n} contours traced)',
      simMoving: 'G0 rapid jump to pattern #{num}: {label}',
      simCutting: 'Cutting ({num}/{total}): {label} · {pct}%',
      simOrigin: 'Returning cutter head to origin (0, 0)',
      noteCta: 'Want all 35,000+ vehicle patterns running on your shop plotter?',
      noteLink: 'Download 7-Day Trial',
      tipSelect: 'Select / Drag',
      tipPan: 'Hand / Pan Bed',
      tipUndo: 'Undo (Ctrl+Z)',
      tipRedo: 'Redo (Ctrl+Y)',
      tipOrigin: 'Pull to Origin',
      tipMirrorH: 'Horizontal Mirror',
      tipMirrorV: 'Vertical Mirror',
      tipUngroup: 'Split multi-contour kit',
      tipDuplicate: 'Duplicate selected',
      tipDelete: 'Remove pattern',
      tipClear: 'Clear table',
      tipAddPiece: 'Add pattern to table',
    },
    gallery: {
      eyebrow: 'DESKTOP SOFTWARE ARCHITECTURE',
      titleLine1: 'Built for production bays,',
      titleLine2: 'not slow web editors.',
      subtitle: 'Native Windows application with instant local cache, encrypted vector vault, plotter calibration presets, and real-time material metrics.',
      modalClose: 'Close Preview',
    },
    workflow: {
      eyebrow: '4-STEP SHOP WORKFLOW',
      titleLine1: 'From parked car to weeded film',
      titleLine2: 'in under three minutes.',
      subtitle: 'Engineered to remove repetitive manual prep between your plotter station and bay installers.',
    },
    plans: {
      eyebrow: 'TRANSPARENT USD PRICING',
      titleLine1: 'One complete All-Access suite.',
      titleLine2: 'Choose your billing cycle.',
      subtitle: 'Every subscription unlocks Exterior PPF, Interior PPF, Window Tint, Auto-Nesting, and cloud OTA drops—with 1 month free on 6-month billing and 2 months free on annual.',
      cycleHint6: '1 Month Free ($80 savings)',
      cycleHint12: '2 Months Free ($160 savings)',
      trialTitle: 'Need to test on your own plotter first?',
      trialCopy: 'Install Slyce PRO on Windows 10/11 and activate your complimentary 7-day full-access trial directly inside Account -> Start 7-Day Trial. Zero credit card needed.',
      trialBtn: 'Request Windows Installer (7-Day Free Trial)',
    },
    faq: {
      eyebrow: 'TECHNICAL & LICENSING FAQ',
      titleLine1: 'Questions shops ask',
      titleLine2: 'before switching plotters.',
    },
    footer: {
      tagline: 'Automotive CAM pattern & plotter control software engineered for high-output PPF and Window Tint studios.',
      colNav: 'Navigation',
      colLegal: 'Legal & Compliance',
      colSupport: 'Direct Support',
      termsLink: 'Terms & EULA',
      privacyLink: 'Privacy Policy',
      cloudLink: 'Shop Cloud Portal',
      copyright: '© 2026 Slyce LLC · Slyce PRO. All rights reserved.',
    },
    modals: {
      trialEyebrow: 'OFFICIAL 7-DAY FREE TRIAL',
      trialTitle: 'Download Slyce PRO for Windows',
      trialSub: 'Enter your shop details to receive a private temporary download link by email and register your 7-day trial eligibility.',
      subEyebrow: 'SUBSCRIPTION ORDER REGISTRATION',
      subTitle: 'Activate Slyce PRO License',
      subSub: 'Complete your workshop profile to register your subscription order ($80 / $400 / $800 USD) via Zelle / Direct Payment.',
      labelShop: 'Workshop / Business Name *',
      labelManager: 'Owner / Manager Name *',
      labelEmail: 'Shop Email Address *',
      labelPhone: 'Phone / WhatsApp *',
      labelCity: 'City & State / Country *',
      labelAddress: 'Street Address (Optional)',
      termsAgreePrefix: 'I accept the',
      termsAgreeLink: 'Terms of License (EULA) & Privacy Policy',
      submitTrial: 'Send Download Link by Email',
      submitSub: 'Register Subscription Order',
      submitting: 'Processing...',
      cancelBtn: 'Cancel',
      successTrialTitle: 'Check Your Email!',
      successDownloadBtn: 'Check Your Email Inbox',
      successSubTitle: 'Order Registered!',
      successSubNote: 'Send payment reference via Zelle / Direct Support to activate your SLY-... license key:',
      legalTitleTerms: 'Terms & End User License Agreement',
      legalTitlePrivacy: 'Privacy & Data Handling Policy',
      legalTabTerms: 'Terms & EULA',
      legalTabPrivacy: 'Privacy Policy',
      legalClose: 'Close',
      cursorInspect: 'INSPECT',
      cursorDrag: 'DRAG',
    },
  },
  es: {
    pageTitle: 'Slyce PRO — Software CAM de Corte Automotriz para PPF y Polarizado',
    metaDescription: 'Software comercial CAD/CAM para talleres de Polarizado Automotriz y PPF. Auto-Nesting inteligente, trayectoria G0/G1 y corte directo al plotter.',
    nav: {
      ctaMenu: 'Menú',
      ctaTrial: 'Prueba Gratis 7 Días',
      ctaSubscribe: 'Planes y Precios',
      drawerLinks: {
        home: 'Inicio',
        simulator: 'Simulador CAM en Vivo',
        architecture: 'Interfaz de Escritorio',
        workflow: 'Flujo de Trabajo',
        plans: 'Planes ($80 USD)',
        faq: 'Preguntas Frecuentes',
      },
      drawerCaption: 'Software CAM de Corte Automotriz · Windows 10/11 (x64)',
      modePpf: 'Corte PPF',
      modeTint: 'Polarizado',
      langSwitchTitle: 'Cambiar idioma del sitio a English',
    },
    hero: {
      eyebrow: 'MOTOR CAM AUTÓNOMO · PPF Y POLARIZADO',
      headlineLine1: 'Corte de precisión.',
      headlineLine2: 'Cero rollo perdido.',
      lead: 'Elige cualquier vehículo, acomoda las piezas automáticamente dentro del ancho real de tu bobina, verifica la ruta G0/G1 y corta directo por USB COM, Wi-Fi/LAN o cola de Windows.',
      ctaPrimary: 'Iniciar Prueba Gratis 7 Días',
      ctaSecondary: 'Probar Simulador CAM',
      trust1: 'Bóveda +35,000 Vehículos',
      trust2: 'Salida Directa HP-GL / GP-GL',
      trust3: 'Prueba Sin Tarjeta',
      miniLabel: 'CAPTURA REAL DE MESA',
      miniCta: 'Inspeccionar Interfaz',
      cursorCanvas: 'CORTAR',
    },
    simulator: {
      eyebrow: '01 · PRUEBA EL ESTUDIO REAL',
      titleLine1: 'Así cortas todos',
      titleLine2: 'los días.',
      subtitle: 'Usa la mesa real del programa en centímetros: selecciona o encierra piezas, mueve, rota, desagrupa, prueba el Auto-Nesting y simula el corte completo.',
      railPpf: 'PPF',
      railTint: 'Polarizado',
      yearLabel: 'Año',
      makeLabel: 'Marca',
      modelLabel: 'Modelo',
      editionLabel: 'Edición',
      btnFullKit: 'Kit Completo',
      btnAutoNest: 'Auto-Nesting',
      btnRotLeft: '-90°',
      btnRotRight: '+90°',
      btnRot180: '180°',
      btnCamPreview: 'Ver Trayectoria Cuchilla',
      rollPrefix: 'Rollo ',
      unitBadgeCm: 'Centímetros (cm)',
      noPiece: 'Ninguna pieza',
      angleLabel: 'Ángulo:',
      marginLabel: 'Margen:',
      btnFitView: 'Ajustar Rollo',
      piecesWord: 'Piezas:',
      onBedSuffix: 'en mesa',
      rollWord: 'Rollo:',
      usableWord: 'Área Útil:',
      lengthWord: 'Largo:',
      efficiencyWord: 'Eficiencia:',
      linearCutWord: 'Corte lineal:',
      withinArea: 'Dentro del área útil',
      alertBoth: 'Alerta: {ov} encimadas y {rv} pisando rodillo',
      alertRoller: 'Alerta: {rv} pieza(s) invaden margen superior ({m} cm)',
      alertOverlap: 'Atención: {ov} piezas encimadas — usa Auto-Nesting',
      alertExceeds: 'Excede ancho de rollo ({y} > {rw} cm)',
      btnCutNow: 'ENVIAR A CORTAR',
      btnCutStop: 'DETENER SIMULACIÓN',
      piecesHeader: 'PIEZAS DEL VEHÍCULO',
      patternSingular: 'patrón',
      patternPlural: 'patrones',
      partWord: 'Parte',
      kitShort: 'Kit',
      pcsShort: 'pzas',
      cutoutWord: 'Calado',
      totalForPrefix: 'Total para',
      piecesNoun: 'piezas',
      canvasInvade: 'INVADE MARGEN SUPERIOR',
      canvasOverlap: 'PIEZA SOLAPADA',
      originReturn: 'Retorno al Origen',
      simStarting: 'Trasladando cabezal al patrón #1:',
      simDone: 'Simulación completada ({n} contornos trazados)',
      simMoving: 'Traslado G0 al patrón #{num}: {label}',
      simCutting: 'Cortando ({num}/{total}): {label} · {pct}%',
      simOrigin: 'Retornando cabezal al origen (0, 0)',
      noteCta: '¿Quieres los +35,000 modelos en tu propio plotter?',
      noteLink: 'Descargar Prueba 7 Días',
      tipSelect: 'Seleccionar / Arrastrar',
      tipPan: 'Mover Mesa (Mano)',
      tipUndo: 'Deshacer (Ctrl+Z)',
      tipRedo: 'Rehacer (Ctrl+Y)',
      tipOrigin: 'Jalar al Origen',
      tipMirrorH: 'Espejo Horizontal',
      tipMirrorV: 'Espejo Vertical',
      tipUngroup: 'Desagrupar piezas múltiples',
      tipDuplicate: 'Duplicar seleccionada',
      tipDelete: 'Quitar pieza',
      tipClear: 'Vaciar mesa',
      tipAddPiece: 'Añadir pieza a la mesa',
    },
    gallery: {
      eyebrow: 'ARQUITECTURA DE ESCRITORIO',
      titleLine1: 'Diseñado para el taller,',
      titleLine2: 'no para editores lentos.',
      subtitle: 'Aplicación nativa Windows con caché instantánea, bóveda vectorial cifrada, perfiles preconfigurados de plotter y control de material.',
      modalClose: 'Cerrar Vista',
    },
    workflow: {
      eyebrow: 'FLUJO EN 4 PASOS',
      titleLine1: 'Del vehículo estacionado al corte',
      titleLine2: 'en menos de tres minutos.',
      subtitle: 'Pensado para eliminar pasos manuales entre tu estación de diseño y la bahía de instalación.',
    },
    plans: {
      eyebrow: 'PRECIOS CLAROS EN USD',
      titleLine1: 'Un solo plan All-Access.',
      titleLine2: 'Elige tu ciclo de suscripción.',
      subtitle: 'Todas las suscripciones incluyen PPF Exterior, PPF Interior, Polarizado, Auto-Nesting y actualizaciones OTA—con 1 mes gratis en el plan de 6 meses y 2 meses gratis en el anual.',
      cycleHint6: '1 Mes Gratis ($80 de ahorro)',
      cycleHint12: '2 Meses Gratis ($160 de ahorro)',
      trialTitle: '¿Prefieres probarlo primero en tu plotter?',
      trialCopy: 'Instala Slyce PRO en Windows 10/11 y activa tu prueba gratuita oficial de 7 días directamente dentro de Cuenta -> Iniciar Prueba 7 Días. Sin tarjeta.',
      trialBtn: 'Solicitar Instalador Windows (Prueba 7 Días)',
    },
    faq: {
      eyebrow: 'PREGUNTAS TÉCNICAS Y LICENCIAS',
      titleLine1: 'Dudas frecuentes antes',
      titleLine2: 'de conectar tu plotter.',
    },
    footer: {
      tagline: 'Software CAM de patrones automotrices y control directo de plotters para talleres de PPF y Polarizado.',
      colNav: 'Navegación',
      colLegal: 'Legal y Privacidad',
      colSupport: 'Soporte Directo',
      termsLink: 'Términos y Licencia',
      privacyLink: 'Política de Privacidad',
      cloudLink: 'Portal Cloud',
      copyright: '© 2026 Slyce LLC · Slyce PRO. Todos los derechos reservados.',
    },
    modals: {
      trialEyebrow: 'PRUEBA OFICIAL 7 DÍAS',
      trialTitle: 'Descargar Slyce PRO para Windows',
      trialSub: 'Completa los datos de tu taller para recibir tu enlace temporal privado por correo y habilitar la prueba oficial de 7 días.',
      subEyebrow: 'REGISTRO DE SUSCRIPCIÓN',
      subTitle: 'Activar Licencia Slyce PRO',
      subSub: 'Registra tu taller para generar tu referencia de orden ($80 / $400 / $800 USD) vía Zelle / Transferencia Directa.',
      labelShop: 'Nombre del Taller / Empresa *',
      labelManager: 'Responsable / Titular *',
      labelEmail: 'Correo Electrónico *',
      labelPhone: 'Teléfono / WhatsApp *',
      labelCity: 'Ciudad / País *',
      labelAddress: 'Dirección (Opcional)',
      termsAgreePrefix: 'Acepto los',
      termsAgreeLink: 'Términos de Licencia (EULA) y Política de Privacidad',
      submitTrial: 'Enviar Link Temporal por Correo',
      submitSub: 'Registrar Orden de Suscripción',
      submitting: 'Procesando...',
      cancelBtn: 'Cancelar',
      successTrialTitle: '¡Revisa tu Correo!',
      successDownloadBtn: 'Revisa tu Bandeja de Correo',
      successSubTitle: '¡Orden Registrada!',
      successSubNote: 'Envía el soporte de tu transferencia Zelle / Directo para recibir tu clave SLY-... al instante:',
      legalTitleTerms: 'Términos y Licencia de Uso (EULA)',
      legalTitlePrivacy: 'Política de Privacidad y Datos',
      legalTabTerms: 'Términos y EULA',
      legalTabPrivacy: 'Privacidad',
      legalClose: 'Cerrar',
      cursorInspect: 'INSPECCIONAR',
      cursorDrag: 'MOVER',
    },
  },
};

export function getWebCopy(lang = getWebLang()) {
  return WEB_COPY[lang === 'es' ? 'es' : 'en'];
}
