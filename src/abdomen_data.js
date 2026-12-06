/**
 * Base de datos radiológica-anatómica y utilidades puras para AbdoTAC 3D.
 * Módulo ES puro sin dependencias de Three.js (compatible con node --test).
 */

export const COMPARTMENTS = Object.freeze({
  supramesocolico: Object.freeze({
    id: 'supramesocolico',
    name: 'Supramesocólico',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  retroperitoneal: Object.freeze({
    id: 'retroperitoneal',
    name: 'Retroperitoneal',
    color: '#34d399',
    accent: '#6ee7b7',
  }),
  digestivo_bajo: Object.freeze({
    id: 'digestivo_bajo',
    name: 'Tubo Digestivo Bajo',
    color: '#fb923c',
    accent: '#fdba74',
  }),
  pelvico: Object.freeze({
    id: 'pelvico',
    name: 'Pélvico',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
  vascular: Object.freeze({
    id: 'vascular',
    name: 'Sistema Vascular',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
});

export const CT_WINDOWS = Object.freeze({
  abdomen: Object.freeze({
    id: 'abdomen',
    label: 'Abdomen',
    ww: 400,
    wl: 40,
  }),
  liver: Object.freeze({
    id: 'liver',
    label: 'Hígado',
    ww: 150,
    wl: 60,
  }),
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    ww: 1800,
    wl: 400,
  }),
  lung: Object.freeze({
    id: 'lung',
    label: 'Pulmón',
    ww: 1500,
    wl: -600,
  }),
});

export const ORGANS = [
  {
    labelIndex: 1,
    id: 'higado',
    name: 'Hígado',
    latin: 'Hepar',
    compartment: 'supramesocolico',
    colorHex: '#9f3a34',
    difficulty: 1,
    huTypical: '45 a 65 UH (parénquima homogéneo)',
    explodeOffset: [-0.22, 0.08, 0.06],
    cameraOffset: [-0.36, 0.14, 0.62],
    description:
      'Víscera sólida más voluminosa del abdomen, situada en el hipocondrio derecho y epigastrio bajo el hemidiafragma derecho, dividida en lóbulos derecho, izquierdo, caudado y cuadrado.',
    ctLandmarks:
      'Ocupa el cuadrante superior derecho; el ligamento falciforme separa los segmentos mediales y laterales izquierdos, y la vena porta entra por el hilio hepático.',
    clinicalPearl:
      'En TAC sin contraste el parénquima hepático normal es ligeramente más denso que el bazo (+8 a +10 UH); en esteatosis hepática la atenuación cae por debajo de 40 UH.',
    clue: 'Gran víscera parenquimatosa del hipocondrio derecho, inmediatamente bajo el diafragma.',
  },
  {
    labelIndex: 2,
    id: 'vesicula',
    name: 'Vesícula Biliar',
    latin: 'Vesica biliaris',
    compartment: 'supramesocolico',
    colorHex: '#4d9b56',
    difficulty: 2,
    huTypical: '0 a 25 UH (bilis hipodensa)',
    explodeOffset: [-0.18, -0.04, 0.18],
    cameraOffset: [-0.28, 0.10, 0.52],
    description:
      'Reservorio piriforme de bilis alojado en la fosa cística de la cara visceral del hígado, entre los segmentos IVb y V, conectado al colédoco por el conducto cístico.',
    ctLandmarks:
      'Estructura ovalada hipodensa adyacente al borde inferior del hígado, medial al segmento V y anterior al duodeno.',
    clinicalPearl:
      'Una pared vesicular > 3 mm con líquido pericolecístico y distensión en TAC sugiere colecistitis aguda; muchos cálculos de colesterol son radiolúcidos en TAC.',
    clue: 'Saco hipodenso en forma de pera anidado bajo la cara inferior del hígado.',
  },
  {
    labelIndex: 3,
    id: 'bazo',
    name: 'Bazo',
    latin: 'Splen / Lien',
    compartment: 'supramesocolico',
    colorHex: '#7c2d50',
    difficulty: 1,
    huTypical: '40 a 55 UH (realce heterogéneo arterial)',
    explodeOffset: [0.24, 0.08, -0.04],
    cameraOffset: [0.42, 0.14, 0.54],
    description:
      'Órgano linfoide intraperitoneal en forma de cuña situado en el hipocondrio izquierdo, protegido por las costillas 9.ª a 11.ª, entre el estómago y el diafragma.',
    ctLandmarks:
      'Cuadrante superior izquierdo posterior al estómago y superior al riñón izquierdo; su diámetro craneocaudal normal suele ser <= 12 cm.',
    clinicalPearl:
      'Es el órgano sólido abdominal más lesionado en traumatismos cerrados; en fase arterial muestra un patrón atigrado fisiológico que se homogeniza en fase portal.',
    clue: 'Víscera semicircular del hipocondrio izquierdo, posterior al fundus gástrico.',
  },
  {
    labelIndex: 4,
    id: 'pancreas',
    name: 'Páncreas',
    latin: 'Pancreas',
    compartment: 'retroperitoneal',
    colorHex: '#e2b96f',
    difficulty: 2,
    huTypical: '35 a 50 UH (aspecto lobulado)',
    explodeOffset: [0.0, 0.02, 0.14],
    cameraOffset: [0.18, 0.14, 0.54],
    description:
      'Glándula mixta retroperitoneal dispuesta oblicuamente desde el marco duodenal (cabeza y proceso unciforme) hasta el hilio esplénico (cuerpo y cola).',
    ctLandmarks:
      'Cruza la línea media anterior a la aorta y vena cava; la vena esplénica discurre pegada a su borde posterior hacia la confluencia portal.',
    clinicalPearl:
      'El aumento focal o difuso con estriación de la grasa peripancreática en TAC define el diagnóstico radiológico y severidad (índice de Balthazar) de la pancreatitis aguda.',
    clue: 'Órgano alargado y lobulado retroperitoneal situado justo delante de la vena esplénica y la aorta.',
  },
  {
    labelIndex: 5,
    id: 'estomago',
    name: 'Estómago',
    latin: 'Gaster',
    compartment: 'supramesocolico',
    colorHex: '#d4746a',
    difficulty: 1,
    huTypical: '-900 a 30 UH (aire, líquido o alimento)',
    explodeOffset: [0.12, 0.05, 0.18],
    cameraOffset: [0.28, 0.14, 0.58],
    description:
      'Segmento dilatado en forma de «J» del tubo digestivo entre el esófago y el duodeno, dividido en cardias, fundus, cuerpo y antro pilórico.',
    ctLandmarks:
      'Visible anterior al páncreas y medial al bazo, frecuentemente con nivel hidroaéreo en decúbito supino en los cortes axiales superiores.',
    clinicalPearl:
      'Un engrosamiento mural gástrico focal > 1 cm con pérdida de la estratificación parietal o adenopatías en curvatura menor requiere estudio endoscópico.',
    clue: 'Víscera hueca del cuadrante superior izquierdo con frecuente contenido de aire y líquido.',
  },
  {
    labelIndex: 6,
    id: 'duodeno',
    name: 'Duodeno',
    latin: 'Duodenum',
    compartment: 'retroperitoneal',
    colorHex: '#c9855a',
    difficulty: 2,
    huTypical: '10 a 40 UH (luz con líquido/gas)',
    explodeOffset: [-0.08, -0.04, 0.12],
    cameraOffset: [-0.22, 0.12, 0.52],
    description:
      'Porción inicial en forma de «C» del intestino delgado (25 cm) que rodea la cabeza del páncreas y recibe la bilis y el jugo pancreático en la ampolla de Vater.',
    ctLandmarks:
      'Su tercera porción (horizontal) cruza la línea media entre la aorta posteriormente y la arteria mesentérica superior anteriormente.',
    clinicalPearl:
      'La compresión de la tercera porción duodenal entre la aorta y la arteria mesentérica superior (ángulo aortomesentérico < 25°) produce el síndrome de Wilkie.',
    clue: 'Asa en forma de «C» mayormente retroperitoneal que abraza la cabeza del páncreas.',
  },
  {
    labelIndex: 7,
    id: 'rinon_derecho',
    name: 'Riñón Derecho',
    latin: 'Ren dexter',
    compartment: 'retroperitoneal',
    colorHex: '#a14449',
    difficulty: 1,
    huTypical: '30 a 45 UH (seno renal graso negativo)',
    explodeOffset: [-0.20, -0.02, -0.14],
    cameraOffset: [-0.42, 0.14, 0.48],
    description:
      'Órgano retroperitoneal par en forma de haba alojado en la fosa lumbar derecha, típicamente 1–2 cm más bajo que el izquierdo por la presencia del hígado.',
    ctLandmarks:
      'Posterior al hígado (espacio de Morison) y lateral al músculo psoas derecho; el hilio renal se orienta anteromedialmente hacia la vena cava inferior.',
    clinicalPearl:
      'La TAC simple sin contraste es el estándar de oro para detectar litiasis ureterales y renales, incluso cálculos de ácido úrico invisibles en radiografía simple.',
    clue: 'Órgano retroperitoneal en forma de frijol situado en el flanco derecho, ligeramente más bajo que su par.',
  },
  {
    labelIndex: 8,
    id: 'rinon_izquierdo',
    name: 'Riñón Izquierdo',
    latin: 'Ren sinister',
    compartment: 'retroperitoneal',
    colorHex: '#963d44',
    difficulty: 1,
    huTypical: '30 a 45 UH (corteza > médula con contraste)',
    explodeOffset: [0.20, 0.02, -0.14],
    cameraOffset: [0.42, 0.14, 0.48],
    description:
      'Órgano retroperitoneal izquierdo ligeramente más largo y alto que el derecho, relacionado superiormente con el bazo y posteriormente con los arcos costales XI–XII.',
    ctLandmarks:
      'Situado en la celda renal izquierda, anterior al músculo cuadrado lumbar y lateral a la aorta abdominal.',
    clinicalPearl:
      'La vena renal izquierda es más larga que la derecha y cruza por delante de la aorta por debajo del origen de la arteria mesentérica superior (pinza aortomesentérica).',
    clue: 'Órgano retroperitoneal izquierdo situado entre el psoas y el borde inferior del bazo.',
  },
  {
    labelIndex: 9,
    id: 'suprarrenal_derecha',
    name: 'Glándula Suprarrenal Derecha',
    latin: 'Glandula suprarenalis dextra',
    compartment: 'retroperitoneal',
    colorHex: '#eab308',
    difficulty: 3,
    huTypical: '10 a 35 UH (rica en lípidos)',
    explodeOffset: [-0.14, 0.12, -0.14],
    cameraOffset: [-0.30, 0.10, 0.42],
    description:
      'Pequeña glándula endocrina triangular o en «Y» invertida situada en el polo superomedial del riñón derecho, inmediatamente posterior a la vena cava inferior.',
    ctLandmarks:
      'Se identifica en cortes axiales altos entre el pilar diafragmático derecho, el lóbulo derecho hepático y la vena cava inferior.',
    clinicalPearl:
      'Un nódulo suprarrenal homogéneo con atenuación <= 10 UH en TAC sin contraste confirma adenoma rico en lípidos sin necesidad de biopsia.',
    clue: 'Pequeña glándula triangular coronando el polo superior del riñón derecho, detrás de la vena cava.',
  },
  {
    labelIndex: 10,
    id: 'suprarrenal_izquierda',
    name: 'Glándula Suprarrenal Izquierda',
    latin: 'Glandula suprarenalis sinistra',
    compartment: 'retroperitoneal',
    colorHex: '#facc15',
    difficulty: 3,
    huTypical: '10 a 35 UH',
    explodeOffset: [0.14, 0.12, -0.14],
    cameraOffset: [0.30, 0.10, 0.42],
    description:
      'Glándula endocrina en forma de semiluna o «V» invertida dispuesta medial al polo superior del riñón izquierdo y posterior a la cola del páncreas.',
    ctLandmarks:
      'Localizada anteromedial al polo superior renal izquierdo y lateral al pilar izquierdo del diafragma y la aorta.',
    clinicalPearl:
      'Su morfología fina en «Y» o «V» invertida en el plano axial permite distinguirla fácilmente de masas del fundus gástrico o bazo accesorio.',
    clue: 'Pequeña glándula endocrina en forma de «Y» invertida sobre el polo superior del riñón izquierdo.',
  },
  {
    labelIndex: 11,
    id: 'intestino_delgado',
    name: 'Intestino Delgado',
    latin: 'Intestinum tenue',
    compartment: 'digestivo_bajo',
    colorHex: '#e08e79',
    difficulty: 2,
    huTypical: '-500 a 30 UH (pliegues conniventes)',
    explodeOffset: [0.06, -0.06, 0.22],
    cameraOffset: [0.22, 0.14, 0.68],
    description:
      'Conjunto de asas de yeyuno e íleon suspendidas por el mesenterio en el compartimento inframesocólico central, encargadas de la absorción principal de nutrientes.',
    ctLandmarks:
      'Asas centrales enmarcadas periféricamente por el colon; el yeyuno predomina en cuadrante superior izquierdo con válvulas conniventes marcadas.',
    clinicalPearl:
      'Un diámetro luminal de asas delgadas > 3 cm con niveles hidroaéreos y un punto de transición calibre-colapso es el signo clásico de obstrucción en TAC.',
    clue: 'Asas intestinales centrales y sinuosas enmarcadas por el colon periférico.',
  },
  {
    labelIndex: 12,
    id: 'colon',
    name: 'Colon (Intestino Grueso)',
    latin: 'Colon',
    compartment: 'digestivo_bajo',
    colorHex: '#b87654',
    difficulty: 1,
    huTypical: '-900 a 40 UH (gas, materia fecal y haustras)',
    explodeOffset: [-0.08, -0.02, 0.16],
    cameraOffset: [0.16, 0.16, 0.72],
    description:
      'Marco periférico del tubo digestivo compuesto por ciego, colon ascendente, transverso, descendente y sigmoide, caracterizado por sus haustras y tenias.',
    ctLandmarks:
      'Enmarca la cavidad abdominal en la periferia; contiene contenido fecal moteado con burbujas de gas y se ubica ascendente/descendente en los canales paracólicos.',
    clinicalPearl:
      'La presencia de divertículos con engrosamiento parietal y estriación de la grasa pericólica en el sigma izquierdo es hallazgo cardinal de diverticulitis aguda.',
    clue: 'Tubo digestivo periférico con haustras que dibuja un marco alrededor del intestino delgado.',
  },
  {
    labelIndex: 13,
    id: 'vejiga',
    name: 'Vejiga Urinaria',
    latin: 'Vesica urinaria',
    compartment: 'pelvico',
    colorHex: '#8b5cf6',
    difficulty: 1,
    huTypical: '0 a 15 UH (orina cercana al agua)',
    explodeOffset: [0.0, -0.18, 0.18],
    cameraOffset: [0.24, 0.18, 0.56],
    description:
      'Víscera muscular hueca extraperitoneal localizada en la pelvis menor, inmediatamente posterior a la sínfisis del pubis, que almacena la orina procedente de ambos uréteres.',
    ctLandmarks:
      'Estructura esférica u ovoide hipodensa de pared fina en la línea media pélvica inferior, anterior al recto.',
    clinicalPearl:
      'El contenido urinario mantiene atenuación de agua (~0–15 UH); en fase excretora tardía la orina yodada forma un nivel de contraste en su interior.',
    clue: 'Reservorio pélvico inferior de atenuación líquida homogénea detrás del pubis.',
  },
  {
    labelIndex: 14,
    id: 'aorta',
    name: 'Aorta Abdominal',
    latin: 'Aorta abdominalis',
    compartment: 'vascular',
    colorHex: '#dc2626',
    difficulty: 1,
    huTypical: '35 a 45 UH simple / > 200 UH con contraste',
    explodeOffset: [0.06, 0.04, -0.10],
    cameraOffset: [0.28, 0.12, 0.56],
    description:
      'Principal tronco arterial del abdomen; desciende por el retroperitoneo ligeramente a la izquierda de la línea media hasta bifurcarse en las arterias ilíacas comunes a nivel de L4.',
    ctLandmarks:
      'Tubo vertical circular inmediatamente anterior al margen izquierdo de los cuerpos vertebrales, con frecuentes placas cálcicas parietales.',
    clinicalPearl:
      'Un diámetro anteroposterior >= 3,0 cm define aneurisma de aorta abdominal (AAA); los calcificaciones parietales permiten medirla incluso sin contraste.',
    clue: 'Gran arteria vertical prevertebral ligeramente a la izquierda de la línea media.',
  },
  {
    labelIndex: 15,
    id: 'vena_cava',
    name: 'Vena Cava Inferior',
    latin: 'Vena cava inferior',
    compartment: 'vascular',
    colorHex: '#2563eb',
    difficulty: 2,
    huTypical: '35 a 45 UH simple',
    explodeOffset: [-0.08, 0.04, -0.10],
    cameraOffset: [-0.28, 0.12, 0.56],
    description:
      'Tronco venoso de gran calibre formado por la confluencia de las venas ilíacas comunes en L5; asciende a la derecha de la aorta y atraviesa el surco posterior del hígado.',
    ctLandmarks:
      'Estructura ovalada o aplanada anterior al borde derecho vertebral, paralela a la aorta, pasando por detrás del lóbulo caudado hepático.',
    clinicalPearl:
      'Un calibre muy colapsado (< 9 mm) sugiere hipovolemia severa, mientras que su distensión con reflujo de contraste indica sobrecarga derecha.',
    clue: 'Gran vena retroperitoneal paralela a la aorta, situada a la derecha de la columna.',
  },
  {
    labelIndex: 16,
    id: 'vena_porta',
    name: 'Vena Porta Hepática',
    latin: 'Vena portae hepatis',
    compartment: 'vascular',
    colorHex: '#0284c7',
    difficulty: 3,
    huTypical: '35 a 45 UH simple / pico a los 60–70 s',
    explodeOffset: [-0.06, 0.06, 0.04],
    cameraOffset: [-0.24, 0.12, 0.48],
    description:
      'Vaso venoso funcional formado detrás del cuello del páncreas por la unión de las venas mesentérica superior y esplénica, aportando ~75 % del flujo sanguíneo al hígado.',
    ctLandmarks:
      'Discurre oblicuamente hacia arriba y a la derecha anterior a la vena cava inferior, ingresando por el hilio hepático junto a la arteria hepática y el colédoco.',
    clinicalPearl:
      'En TAC con contraste en fase venosa portal (65–70 s), la vena porta alcanza su máximo realce y permite descartar trombosis portal o hipertensión portal.',
    clue: 'Vena oblicua que nace detrás del páncreas y penetra en el hilio del hígado.',
  },
  {
    labelIndex: 17,
    id: 'arterias_iliacas',
    name: 'Arterias Ilíacas',
    latin: 'Arteriae iliacae',
    compartment: 'vascular',
    colorHex: '#ef4444',
    difficulty: 3,
    huTypical: '35 a 45 UH simple',
    explodeOffset: [0.0, -0.14, 0.04],
    cameraOffset: [0.24, 0.14, 0.52],
    description:
      'Ramas terminales de bifurcación de la aorta abdominal (ilíacas comunes derecha e izquierda) que descienden hacia la pelvis dividiéndose en ilíacas internas y externas.',
    ctLandmarks:
      'Pareja arterial divergente en «V» invertida por delante de L5–S1 y del músculo psoas mayor, anterior a las venas ilíacas.',
    clinicalPearl:
      'Las arterias ilíacas comunes frecuentemente presentan ateromatosis calcificada en adultos mayores y deben evaluarse en el seguimiento de aneurismas aórticos.',
    clue: 'Bifurcación arterial inferior en «V» invertida que continúa a la aorta hacia la pelvis.',
  },
  {
    labelIndex: 18,
    id: 'venas_iliacas',
    name: 'Venas Ilíacas',
    latin: 'Venae iliacae',
    compartment: 'vascular',
    colorHex: '#3b82f6',
    difficulty: 3,
    huTypical: '35 a 45 UH simple',
    explodeOffset: [0.0, -0.16, -0.06],
    cameraOffset: [-0.24, 0.14, 0.52],
    description:
      'Troncos venosos pélvicos pares (ilíacas comunes, externas e internas) que drenan la pelvis y extremidades inferiores para confluir formando la vena cava inferior.',
    ctLandmarks:
      'Discurren inmediatamente posteriores y ligeramente mediales a las arterias ilíacas homónimas sobre las alas del sacro.',
    clinicalPearl:
      'La vena ilíaca común izquierda cruza por debajo de la arteria ilíaca común derecha; su compresión crónica contra L5 produce el síndrome de May-Thurner.',
    clue: 'Confluencia venosa pélvica en «Y» invertida situada justo detrás de las arterias ilíacas.',
  },
];

const ORGAN_BY_ID = new Map(ORGANS.map((o) => [o.id, o]));
const ORGAN_BY_LABEL = new Map(ORGANS.map((o) => [o.labelIndex, o]));

export function getOrganById(id) {
  if (typeof id !== 'string') return null;
  return ORGAN_BY_ID.get(id) || null;
}

export function getOrganByLabel(labelIndex) {
  const num = Number(labelIndex);
  if (!Number.isInteger(num) || num <= 0) return null;
  return ORGAN_BY_LABEL.get(num) || null;
}

export function getOrgansByCompartment(compartmentId = 'all') {
  if (!compartmentId || compartmentId === 'all') {
    return [...ORGANS];
  }
  return ORGANS.filter((organ) => organ.compartment === compartmentId);
}

export function getOrgansByDifficulty(maxDifficulty = 3) {
  const limit = Number(maxDifficulty);
  if (!Number.isFinite(limit)) return [...ORGANS];
  return ORGANS.filter((organ) => organ.difficulty <= limit);
}

export function applyWindowLevel(hu, ww, wl) {
  const value = Number(hu);
  const width = Math.max(1, Number(ww) || 400);
  const level = Number.isFinite(Number(wl)) ? Number(wl) : 40;
  if (!Number.isFinite(value)) return 0;
  const low = level - width * 0.5;
  const norm = (value - low) / width;
  return Math.round(Math.min(1, Math.max(0, norm)) * 255);
}

function isVec3(value) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export function validateAbdomenDataset(organs = ORGANS) {
  const errors = [];
  if (!Array.isArray(organs) || organs.length === 0) {
    errors.push('El conjunto de órganos debe ser un arreglo no vacío.');
    return { valid: false, errors };
  }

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
        errors.push(`Órgano ${label}: falta campo de texto "${field}".`);
      }
    }

    if (typeof organ.id === 'string') {
      if (seenIds.has(organ.id)) errors.push(`ID duplicado: "${organ.id}".`);
      seenIds.add(organ.id);
    }

    if (!Number.isInteger(organ.labelIndex) || organ.labelIndex < 1 || organ.labelIndex > 18) {
      errors.push(`Órgano ${label}: "labelIndex" debe ser entero en 1..18.`);
    } else if (seenLabels.has(organ.labelIndex)) {
      errors.push(`labelIndex duplicado: ${organ.labelIndex}.`);
    } else {
      seenLabels.add(organ.labelIndex);
    }

    if (!COMPARTMENTS[organ.compartment]) {
      errors.push(`Órgano ${label}: compartimento desconocido "${organ.compartment}".`);
    }

    if (![1, 2, 3].includes(organ.difficulty)) {
      errors.push(`Órgano ${label}: "difficulty" debe ser 1, 2 o 3.`);
    }

    if (!isVec3(organ.explodeOffset)) {
      errors.push(`Órgano ${label}: "explodeOffset" debe ser [ex, ey, ez] finito.`);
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

export function createQuizDeck({ compartment = 'all', maxDifficulty = 3, seed = null } = {}) {
  const limit = Number(maxDifficulty);
  const filtered = ORGANS.filter((organ) => {
    const compMatch = !compartment || compartment === 'all' || organ.compartment === compartment;
    const diffMatch = !Number.isFinite(limit) || organ.difficulty <= limit;
    return compMatch && diffMatch;
  }).map((organ) => organ.id);

  const rng = seed !== null && seed !== undefined ? createMulberry32(seed) : Math.random;
  for (let i = filtered.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = filtered[i];
    filtered[i] = filtered[j];
    filtered[j] = tmp;
  }
  return filtered;
}

export function computeMasteryStats(discoveredIds, masteredIds, totalCount = ORGANS.length) {
  const total = Math.max(0, Number(totalCount) || 0);
  const discoveredSet = new Set(discoveredIds || []);
  const masteredSet = new Set(masteredIds || []);

  const discoveredCount = total > 0 ? Math.min(discoveredSet.size, total) : discoveredSet.size;
  const masteredCount = total > 0 ? Math.min(masteredSet.size, total) : masteredSet.size;

  const percentDiscovered = total > 0 ? Math.round((discoveredCount / total) * 100) : 0;
  const percentMastered = total > 0 ? Math.round((masteredCount / total) * 100) : 0;

  return {
    discoveredCount,
    masteredCount,
    totalCount: total,
    percentDiscovered,
    percentMastered,
  };
}
