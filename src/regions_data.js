/**
 * Definición multi-región (Abdomen y Tórax) para AbdoTAC 3D.
 * Módulo ES puro sin dependencias de Three.js (compatible con node --test).
 */

import {
  COMPARTMENTS,
  CT_WINDOWS,
  ORGANS,
  applyWindowLevel,
  computeMasteryStats,
} from './abdomen_data.js';

export const VALID_REGIONS = Object.freeze(['abdomen', 'thorax']);

export const THORAX_COMPARTMENTS = Object.freeze({
  pulmonar: Object.freeze({
    id: 'pulmonar',
    name: 'Parénquima Pulmonar',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  mediastino: Object.freeze({
    id: 'mediastino',
    name: 'Vía Aérea y Mediastino',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  cardiaco: Object.freeze({
    id: 'cardiaco',
    name: 'Corazón y Cámaras',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
  vascular_toracico: Object.freeze({
    id: 'vascular_toracico',
    name: 'Grandes Vasos',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
});

export const THORAX_WINDOWS = Object.freeze({
  mediastinum: Object.freeze({
    id: 'mediastinum',
    label: 'Mediastino',
    shortLabel: 'Mediastino',
    ww: 350,
    wl: 50,
  }),
  lung: Object.freeze({
    id: 'lung',
    label: 'Pulmón',
    shortLabel: 'Pulmón',
    ww: 1500,
    wl: -600,
  }),
  vascular: Object.freeze({
    id: 'vascular',
    label: 'Angio / Vasos',
    shortLabel: 'Angio',
    ww: 600,
    wl: 150,
  }),
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    shortLabel: 'Hueso',
    ww: 1800,
    wl: 400,
  }),
});

export const THORAX_ORGANS = [
  {
    labelIndex: 1,
    id: 'pulmon_sup_der',
    name: 'Lóbulo Superior Derecho',
    latin: 'Lobus superior pulmonis dextri',
    compartment: 'pulmonar',
    colorHex: '#60a5fa',
    difficulty: 1,
    defaultOpacity: 0.56,
    huTypical: '-900 a -700 UH (parénquima aireado)',
    explodeOffset: [-0.24, 0.12, 0.0],
    cameraOffset: [-0.42, 0.18, 0.58],
    description:
      'Lóbulo craneal del pulmón derecho (segmentos apical, posterior y anterior), separado del lóbulo medio por la cisura menor u horizontal y del inferior por la cisura oblicua.',
    ctLandmarks:
      'Ocupa el vértice y tercio superior del hemitórax derecho; su límite inferior anterior sigue la cisura menor en el plano axial y sagital.',
    clinicalPearl:
      'En TAC de alta resolución, la cisura menor aparece como una banda avascular lineal o hiperdensa fina según el grosor de corte; el lóbulo superior derecho es sitio clásico de tuberculosis postprimaria.',
    clue: 'Lóbulo craneal del hemitórax derecho, por encima de la cisura horizontal.',
  },
  {
    labelIndex: 2,
    id: 'pulmon_med_der',
    name: 'Lóbulo Medio Derecho',
    latin: 'Lobus medius pulmonis dextri',
    compartment: 'pulmonar',
    colorHex: '#38bdf8',
    difficulty: 2,
    defaultOpacity: 0.56,
    huTypical: '-900 a -700 UH (parénquima aireado)',
    explodeOffset: [-0.24, -0.02, 0.14],
    cameraOffset: [-0.40, 0.08, 0.56],
    description:
      'Lóbulo anteromedial exclusivo del pulmón derecho (segmentos lateral y medial), limitado arriba por la cisura horizontal y posteriormente por la cisura oblicua.',
    ctLandmarks:
      'Se apoya directamente sobre el borde cardíaco derecho en el hemitórax anterior medio e inferior.',
    clinicalPearl:
      'La atelectasia del lóbulo medio borra el borde cardíaco derecho (signo de la silueta) y se asocia con compresión del bronquio lobar medio (síndrome del lóbulo medio).',
    clue: 'Cuña pulmonar anterior derecha en contacto íntimo con la aurícula derecha.',
  },
  {
    labelIndex: 3,
    id: 'pulmon_inf_der',
    name: 'Lóbulo Inferior Derecho',
    latin: 'Lobus inferior pulmonis dextri',
    compartment: 'pulmonar',
    colorHex: '#0284c7',
    difficulty: 1,
    defaultOpacity: 0.56,
    huTypical: '-900 a -700 UH (parénquima aireado)',
    explodeOffset: [-0.24, -0.10, -0.10],
    cameraOffset: [-0.42, 0.06, -0.52],
    description:
      'Lóbulo basal y posterior del pulmón derecho (segmento superior y cuatro basales), extendido desde los hilios hasta el receso costofrénico posterior sobre el hemidiafragma derecho.',
    ctLandmarks:
      'Domina la región dorsal e inferior del hemitórax derecho por detrás de la cisura oblicua y por encima de la cúpula hepática.',
    clinicalPearl:
      'Es la localización más frecuente de neumonía por aspiración en pacientes en decúbito supino (especialmente su segmento superior o apical basal).',
    clue: 'Gran lóbulo dorsal y basal del pulmón derecho apoyado sobre el diafragma.',
  },
  {
    labelIndex: 4,
    id: 'pulmon_sup_izq',
    name: 'Lóbulo Superior Izquierdo',
    latin: 'Lobus superior pulmonis sinistri',
    compartment: 'pulmonar',
    colorHex: '#818cf8',
    difficulty: 1,
    defaultOpacity: 0.56,
    huTypical: '-900 a -700 UH (parénquima aireado)',
    explodeOffset: [0.24, 0.10, 0.06],
    cameraOffset: [0.42, 0.16, 0.58],
    description:
      'Lóbulo craneal y anterior del pulmón izquierdo que incluye tanto la división superior (apicoposterior y anterior) como la língula (homóloga al lóbulo medio derecho).',
    ctLandmarks:
      'Rodea por arriba y adelante a la cisura oblicua izquierda; su porción lingular contacta con el borde ventricular izquierdo del corazón.',
    clinicalPearl:
      'A diferencia del lado derecho, el pulmón izquierdo solo tiene cisura oblicua; la consolidación de la língula borra el contorno cardíaco izquierdo en radiografía y TAC.',
    clue: 'Lóbulo craneal y anterior del pulmón izquierdo que incluye la língula.',
  },
  {
    labelIndex: 5,
    id: 'pulmon_inf_izq',
    name: 'Lóbulo Inferior Izquierdo',
    latin: 'Lobus inferior pulmonis sinistri',
    compartment: 'pulmonar',
    colorHex: '#4f46e5',
    difficulty: 1,
    defaultOpacity: 0.56,
    huTypical: '-900 a -700 UH (parénquima aireado)',
    explodeOffset: [0.24, -0.10, -0.10],
    cameraOffset: [0.42, 0.06, -0.52],
    description:
      'Lóbulo posterior y basal del pulmón izquierdo situado detrás de la cisura oblicua izquierda, posterior al corazón y adyacente a la aorta torácica descendente.',
    ctLandmarks:
      'Ocupa el hemitórax izquierdo posterior e inferior hasta el seno costofrénico izquierdo, sobre el fondo gástrico y el bazo.',
    clinicalPearl:
      'Las áreas atelectásicas laminares subpleurales en bases posteriores pueden simular enfermedad intersticial en pacientes en supino; un corte en prono las despeja.',
    clue: 'Lóbulo posterior y basal izquierdo detrás del corazón y junto a la aorta descendente.',
  },
  {
    labelIndex: 6,
    id: 'traquea',
    name: 'Tráquea',
    latin: 'Trachea',
    compartment: 'mediastino',
    colorHex: '#f59e0b',
    difficulty: 1,
    huTypical: '-1000 UH (luz aérea central)',
    explodeOffset: [0.0, 0.16, 0.02],
    cameraOffset: [0.26, 0.24, 0.56],
    description:
      'Conducto aéreo fibrocartilaginoso central del mediastino superior con anillos en «C» y pared membranosa posterior, que desciende desde la laringe hasta bifurcarse en la carina (T4–T5).',
    ctLandmarks:
      'Columna de aire redondeada u ovalada en la línea media mediastínica, inmediatamente anterior al esófago y a la izquierda del cayado de la ácigos.',
    clinicalPearl:
      'El aplanamiento anteroposterior o morfología en «sable» (índice coronal/sagital < 0,6) se asocia a EPOC grave; la desviación traqueal orienta hacia masas o colapso pulmonar.',
    clue: 'Tubo lleno de aire (-1000 UH) en la línea media del mediastino superior.',
  },
  {
    labelIndex: 7,
    id: 'esofago',
    name: 'Esófago Torácico',
    latin: 'Oesophagus thoracicus',
    compartment: 'mediastino',
    colorHex: '#d97706',
    difficulty: 2,
    huTypical: '20 a 45 UH (pared muscular)',
    explodeOffset: [0.04, 0.04, -0.14],
    cameraOffset: [0.30, 0.14, -0.48],
    description:
      'Tubo muscular del mediastino posterior que discurre por detrás de la tráquea y de la aurícula izquierda, descendiendo anterior a los cuerpos vertebrales dorsales hasta el hiato esofágico.',
    ctLandmarks:
      'Se localiza inmediatamente posterior a la tráquea arriba y a la aurícula izquierda en el mediastino medio-inferior, anterior a la aorta descendente o a su derecha.',
    clinicalPearl:
      'Un grosor de pared esofágica > 5 mm en segmento distendido o burbujas de neumomediastino periesofágicas obligan a descartar neoplasia o perforación (síndrome de Boerhaave).',
    clue: 'Conducto muscular del mediastino posterior pegado detrás de la tráquea y la aurícula izquierda.',
  },
  {
    labelIndex: 8,
    id: 'auricula_derecha',
    name: 'Aurícula Derecha',
    latin: 'Atrium dextrum',
    compartment: 'cardiaco',
    colorHex: '#fb7185',
    difficulty: 2,
    huTypical: '35 a 50 UH simple / pico precoz venoso',
    explodeOffset: [-0.14, 0.0, 0.06],
    cameraOffset: [-0.36, 0.10, 0.48],
    description:
      'Cavidad cardíaca que recibe el retorno venoso sistémico de las venas cavas superior e inferior y del seno coronario, formando el contorno derecho de la silueta cardíaca.',
    ctLandmarks:
      'Forma el borde derecho del corazón en planos axial y coronal, medial al lóbulo medio derecho y lateral a la raíz aórtica.',
    clinicalPearl:
      'La punta de un catéter venoso central debe proyectarse idealmente en la unión cavoauricular superior; el realce temprano aquí marca la llegada del bolo de contraste IV.',
    clue: 'Cámara derecha del corazón que recibe las venas cavas y forma el borde cardíaco derecho.',
  },
  {
    labelIndex: 9,
    id: 'ventriculo_derecho',
    name: 'Ventrículo Derecho',
    latin: 'Ventriculus dexter',
    compartment: 'cardiaco',
    colorHex: '#f43f5e',
    difficulty: 2,
    huTypical: '35 a 50 UH simple',
    explodeOffset: [-0.06, -0.06, 0.16],
    cameraOffset: [-0.26, 0.12, 0.50],
    description:
      'Cavidad cardíaca más anterior del corazón, situada inmediatamente detrás del esternón, encargada de bombear sangre venosa hacia el tronco de la arteria pulmonar.',
    ctLandmarks:
      'Cámara de pared más delgada adyacente a la cara posterior del esternón y separada del ventrículo izquierdo por el tabique interventricular.',
    clinicalPearl:
      'En tromboembolia pulmonar aguda, un cociente diámetro VD/VI > 1,0 en plano axial o el abombamiento septal hacia la izquierda indica sobrecarga derecha crítica.',
    clue: 'Cámara cardíaca más anterior, situada justo detrás del esternón.',
  },
  {
    labelIndex: 10,
    id: 'auricula_izquierda',
    name: 'Aurícula Izquierda',
    latin: 'Atrium sinistrum',
    compartment: 'cardiaco',
    colorHex: '#e11d48',
    difficulty: 2,
    huTypical: '35 a 50 UH simple',
    explodeOffset: [0.06, 0.02, -0.08],
    cameraOffset: [0.30, 0.14, -0.46],
    description:
      'Cavidad cardíaca más posterior del corazón que recibe las cuatro venas pulmonares y se sitúa por debajo de la carina traqueal y por delante del esófago.',
    ctLandmarks:
      'Cara posterior del corazón, anterior al esófago y la aorta torácica descendente, e inferior a la bifurcación de las arterias pulmonares.',
    clinicalPearl:
      'Su dilatación severa abre el ángulo carinal (> 90°) y comprime el esófago; la orejuela izquierda es el foco más frecuente de trombos en fibrilación auricular.',
    clue: 'Cámara cardíaca más posterior, justo por delante del esófago y bajo la carina.',
  },
  {
    labelIndex: 11,
    id: 'ventriculo_izquierdo',
    name: 'Ventrículo Izquierdo',
    latin: 'Ventriculus sinister',
    compartment: 'cardiaco',
    colorHex: '#be123c',
    difficulty: 2,
    huTypical: '35 a 50 UH simple',
    explodeOffset: [0.12, -0.06, 0.10],
    cameraOffset: [0.34, 0.10, 0.50],
    description:
      'Cavidad cardíaca izquierda que forma el ápex cardíaco y expulsa la sangre oxigenada a través de la válvula aórtica hacia la aorta ascendente.',
    ctLandmarks:
      'Ocupa el sector izquierdo y lateral del corazón apuntando hacia abajo, adelante e izquierda, rodeado por el grueso miocardio.',
    clinicalPearl:
      'Los trombos murales apicales postinfarto aparecen en TAC con contraste como defectos de repleción hipodensos adheridos al ápex.',
    clue: 'Cavidad cardíaca izquierda que forma el ápex del corazón dentro del miocardio.',
  },
  {
    labelIndex: 12,
    id: 'miocardio',
    name: 'Miocardio Ventricular Izquierdo',
    latin: 'Myocardium ventriculi sinistri',
    compartment: 'cardiaco',
    colorHex: '#9f1239',
    difficulty: 3,
    huTypical: '40 a 60 UH (pared muscular)',
    explodeOffset: [0.16, -0.08, 0.14],
    cameraOffset: [0.38, 0.12, 0.52],
    description:
      'Capa muscular gruesa en herradura del ventrículo izquierdo (incluyendo el tabique interventricular), cuyo grosor triplica al del ventrículo derecho.',
    ctLandmarks:
      'Anillo o semiluna muscular gruesa envolviendo la cavidad del ventrículo izquierdo, muy nítido cuando hay contraste intracavitario.',
    clinicalPearl:
      'El adelgazamiento focal con calcificación curvilínea o metaplasia lipomatosa subendocárdica en TAC sugiere infarto crónico de miocardio.',
    clue: 'Pared muscular gruesa en herradura que rodea al ventrículo izquierdo.',
  },
  {
    labelIndex: 13,
    id: 'aorta_toracica',
    name: 'Aorta Torácica',
    latin: 'Aorta thoracica',
    compartment: 'vascular_toracico',
    colorHex: '#ef4444',
    difficulty: 1,
    huTypical: '35 a 50 UH simple / > 200 UH angio',
    explodeOffset: [0.06, 0.08, -0.10],
    cameraOffset: [0.34, 0.18, 0.54],
    description:
      'Gran tronco arterial sistémico compuesto por raíz/aorta ascendente, cayado aórtico (del que nacen tronco braquiocefálico, carótida común y subclavia izquierdas) y aorta descendente paravertebral izquierda.',
    ctLandmarks:
      'En axial se ven simultáneamente la aorta ascendente anterior derecha y la descendente paravertebral izquierda; el cayado cruza oblicuamente a nivel de T4.',
    clinicalPearl:
      'En angio-TAC por síndrome aórtico agudo se busca colgajo intimal (disección), hematoma intramural (hiperdenso sin contraste) o úlcera penetrante; diámetro ascendente normal < 40 mm.',
    clue: 'Gran arteria en bastón: asciende central, forma el cayado y desciende a la izquierda vertebral.',
  },
  {
    labelIndex: 14,
    id: 'arteria_pulmonar',
    name: 'Arteria Pulmonar',
    latin: 'Truncus pulmonalis',
    compartment: 'vascular_toracico',
    colorHex: '#8b5cf6',
    difficulty: 2,
    huTypical: '35 a 50 UH simple / > 200 UH angio-TEP',
    explodeOffset: [0.02, 0.08, 0.10],
    cameraOffset: [0.28, 0.16, 0.56],
    description:
      'Tronco pulmonar que nace del tracto de salida del ventrículo derecho y se bifurca bajo el cayado aórtico (ventana aortopulmonar) en arterias pulmonares derecha e izquierda.',
    ctLandmarks:
      'En el corte axial de la bifurcación pulmonar adopta forma de «T» o tirachinas inmediatamente anterior a la carina y a la izquierda de la aorta ascendente.',
    clinicalPearl:
      'Un diámetro del tronco pulmonar principal > 29 mm o mayor que la aorta ascendente sugiere hipertensión pulmonar; en angio-TAC se buscan defectos de repleción por tromboembolia.',
    clue: 'Gran vaso que bifurca en forma de «T» bajo el cayado aórtico hacia ambos hilios.',
  },
  {
    labelIndex: 15,
    id: 'vena_cava_inf_toracica',
    name: 'Vena Cava Inferior (Segmento Torácico)',
    latin: 'Vena cava inferior',
    compartment: 'vascular_toracico',
    colorHex: '#2563eb',
    difficulty: 3,
    huTypical: '35 a 45 UH simple',
    explodeOffset: [-0.10, -0.14, -0.04],
    cameraOffset: [-0.30, 0.08, 0.50],
    description:
      'Segmento supradiafragmático terminal de la vena cava inferior que atraviesa el foramen de la cava (T8) para desembocar en la pared inferoposterior de la aurícula derecha.',
    ctLandmarks:
      'Estructura venosa ovalada en la unión tóraco-abdominal derecha, continua inferiormente con la cava retrohepática y superiormente con la aurícula derecha.',
    clinicalPearl:
      'La opacificación retrógrada densa de la VCI supradiafragmática y venas suprahepáticas en fases arteriales rápidas es signo clásico de insuficiencia tricuspídea o fallo cardíaco derecho.',
    clue: 'Corto tronco venoso derecho que cruza el diafragma entrando en la base de la aurícula derecha.',
  },
];

export const REGIONS = Object.freeze({
  abdomen: Object.freeze({
    id: 'abdomen',
    label: 'Abdomen',
    brandTitle: 'AbdoTAC 3D',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D abdominal',
    emptyTitle: 'Explora abdomen y pelvis',
    emptyDesc:
      'Haz clic en cualquier órgano del TAC 2D, del modelo 3D o de la lista inferior para correlacionar su anatomía y densidad en Unidades Hounsfield.',
    defaultWindow: 'abdomen',
    storageKey: 'abdo_tac_3d_progress_v1',
    compartments: COMPARTMENTS,
    windows: CT_WINDOWS,
    organs: ORGANS,
  }),
  thorax: Object.freeze({
    id: 'thorax',
    label: 'Tórax',
    brandTitle: 'AbdoTAC 3D · Tórax',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D torácica y cardíaca',
    emptyTitle: 'Explora tórax y mediastino',
    emptyDesc:
      'Haz clic en los 5 lóbulos pulmonares, tráquea, esófago, cámaras cardíacas o grandes vasos en el TAC 2D o el modelo 3D.',
    defaultWindow: 'mediastinum',
    storageKey: 'abdo_tac_3d_thorax_progress_v1',
    compartments: THORAX_COMPARTMENTS,
    windows: THORAX_WINDOWS,
    organs: THORAX_ORGANS,
  }),
});

export function getRegionConfig(regionId = 'abdomen') {
  return REGIONS[regionId] || REGIONS.abdomen;
}

export function getRegionOrgans(regionId = 'abdomen') {
  return getRegionConfig(regionId).organs;
}

export function getRegionCompartments(regionId = 'abdomen') {
  return getRegionConfig(regionId).compartments;
}

export function getRegionWindows(regionId = 'abdomen') {
  return getRegionConfig(regionId).windows;
}

export function getRegionOrganById(regionId = 'abdomen', id) {
  if (typeof id !== 'string') return null;
  const organs = getRegionOrgans(regionId);
  return organs.find((o) => o.id === id) || null;
}

export function getRegionOrganByLabel(regionId = 'abdomen', labelIndex) {
  const num = Number(labelIndex);
  if (!Number.isInteger(num) || num <= 0) return null;
  const organs = getRegionOrgans(regionId);
  return organs.find((o) => o.labelIndex === num) || null;
}

export function getRegionOrgansByCompartment(regionId = 'abdomen', compartmentId = 'all') {
  const organs = getRegionOrgans(regionId);
  if (!compartmentId || compartmentId === 'all') {
    return [...organs];
  }
  return organs.filter((organ) => organ.compartment === compartmentId);
}

function isVec3(value) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export function validateRegionDataset(organs = THORAX_ORGANS, compartments = THORAX_COMPARTMENTS) {
  const errors = [];
  if (!Array.isArray(organs) || organs.length === 0) {
    errors.push('El conjunto de estructuras debe ser un arreglo no vacío.');
    return { valid: false, errors };
  }

  const maxLabel = organs.length;
  const seenIds = new Set();
  const seenLabels = new Set();
  const stringFields = [
    'id',
    'name',
    'latin',
    'compartment',
    'colorHex',
    'huTypical',
    'description',
    'ctLandmarks',
    'clinicalPearl',
    'clue',
  ];

  organs.forEach((organ, idx) => {
    const label = organ && organ.id ? organ.id : `#${idx}`;
    if (!organ || typeof organ !== 'object') {
      errors.push(`Entrada ${label} no es un objeto válido.`);
      return;
    }

    for (const field of stringFields) {
      if (typeof organ[field] !== 'string' || organ[field].trim().length === 0) {
        errors.push(`Estructura ${label}: falta campo de texto "${field}".`);
      }
    }

    if (typeof organ.id === 'string') {
      if (seenIds.has(organ.id)) errors.push(`ID duplicado: "${organ.id}".`);
      seenIds.add(organ.id);
    }

    if (!Number.isInteger(organ.labelIndex) || organ.labelIndex < 1 || organ.labelIndex > maxLabel) {
      errors.push(`Estructura ${label}: "labelIndex" debe ser entero en 1..${maxLabel}.`);
    } else if (seenLabels.has(organ.labelIndex)) {
      errors.push(`labelIndex duplicado: ${organ.labelIndex}.`);
    } else {
      seenLabels.add(organ.labelIndex);
    }

    if (!compartments || !compartments[organ.compartment]) {
      errors.push(`Estructura ${label}: compartimento desconocido "${organ.compartment}".`);
    }

    if (![1, 2, 3].includes(organ.difficulty)) {
      errors.push(`Estructura ${label}: "difficulty" debe ser 1, 2 o 3.`);
    }

    if (!isVec3(organ.explodeOffset)) {
      errors.push(`Estructura ${label}: "explodeOffset" debe ser [ex, ey, ez] finito.`);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
  };
}

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 1;
  }
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

function createMulberry32(seed) {
  let t = hashSeed(seed);
  return function nextRandom() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRegionQuizDeck({
  region = 'abdomen',
  compartment = 'all',
  maxDifficulty = 3,
  seed = null,
} = {}) {
  const organs = getRegionOrgans(region);
  const limit = Number(maxDifficulty);
  const filtered = organs
    .filter((organ) => {
      const compMatch = !compartment || compartment === 'all' || organ.compartment === compartment;
      const diffMatch = !Number.isFinite(limit) || organ.difficulty <= limit;
      return compMatch && diffMatch;
    })
    .map((organ) => organ.id);

  const rng = seed !== null && seed !== undefined ? createMulberry32(seed) : Math.random;
  for (let i = filtered.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = filtered[i];
    filtered[i] = filtered[j];
    filtered[j] = tmp;
  }
  return filtered;
}

export { applyWindowLevel, computeMasteryStats };
