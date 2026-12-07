/**
 * Definición multi-región (Abdomen, Tórax, Cerebro, MSK, Cráneo, Ext. Sup., Ext. Inf., RM Lumbar, RM Abdomen, RM Rodilla, RM Hombro y 6 regiones RX) para AbdoTAC 3D.
 * Módulo ES puro sin dependencias de Three.js (compatible con node --test).
 */

import {
  COMPARTMENTS,
  CT_WINDOWS,
  ORGANS,
  applyWindowLevel,
  computeMasteryStats,
} from './abdomen_data.js';

export const VALID_REGIONS = Object.freeze([
  'abdomen',
  'thorax',
  'brain',
  'msk',
  'skull',
  'upper_limb',
  'lower_limb',
  'lumbar_mri',
  'abdomen_mri',
  'knee_mri',
  'shoulder_mri',
  'thorax_xray',
  'abdomen_xray',
  'msk_xray',
  'skull_xray',
  'upper_limb_xray',
  'lower_limb_xray',
]);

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

export const BRAIN_COMPARTMENTS = Object.freeze({
  corteza_sustancia: Object.freeze({
    id: 'corteza_sustancia',
    name: 'Hemisferios y Comisuras',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  sistema_ventricular: Object.freeze({
    id: 'sistema_ventricular',
    name: 'Sistema Ventricular',
    color: '#22d3ee',
    accent: '#67e8f9',
  }),
  nucleos_profundos: Object.freeze({
    id: 'nucleos_profundos',
    name: 'Ganglios Basales y Límbico',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
  fosa_posterior: Object.freeze({
    id: 'fosa_posterior',
    name: 'Fosa Posterior',
    color: '#fb923c',
    accent: '#fdba74',
  }),
});

export const BRAIN_WINDOWS = Object.freeze({
  brain_t1: Object.freeze({
    id: 'brain_t1',
    label: 'Cerebro T1',
    shortLabel: 'Cerebro T1',
    ww: 850,
    wl: 450,
  }),
  grey_white: Object.freeze({
    id: 'grey_white',
    label: 'Gris / Blanca',
    shortLabel: 'Gris/Blanca',
    ww: 420,
    wl: 560,
  }),
  ventricles: Object.freeze({
    id: 'ventricles',
    label: 'LCR / Ventrículos',
    shortLabel: 'LCR',
    ww: 450,
    wl: 260,
  }),
  wide: Object.freeze({
    id: 'wide',
    label: 'Rango Amplio',
    shortLabel: 'Amplia',
    ww: 1050,
    wl: 500,
  }),
});

export const BRAIN_ORGANS = [
  {
    labelIndex: 1,
    id: 'hemisferio_derecho',
    name: 'Hemisferio Cerebral Derecho',
    latin: 'Hemisphaerium cerebri dextrum',
    compartment: 'corteza_sustancia',
    colorHex: '#60a5fa',
    difficulty: 1,
    defaultOpacity: 0.36,
    huTypical: 'T1: sustancia blanca hiperintensa, corteza gris intermedia',
    explodeOffset: [-0.22, 0.06, 0.0],
    cameraOffset: [-0.42, 0.16, 0.56],
    description:
      'Hemisferio cerebral derecho compuesto por corteza y sustancia blanca subcortical de los lóbulos frontal, parietal, temporal y occipital, lateral a la cisura interhemisférica.',
    ctLandmarks:
      'Ocupa la mitad derecha de la bóveda supratentorial; el surco central separa la circunvolución precentral motora de la poscentral sensitiva.',
    clinicalPearl:
      'En secuencias T1 convencionales la sustancia blanca mielinizada brilla más que la corteza gris debido a su contenido lipídico.',
    clue: 'Gran hemisferio derecho supratentorial que envuelve los núcleos profundos derechos.',
  },
  {
    labelIndex: 2,
    id: 'hemisferio_izquierdo',
    name: 'Hemisferio Cerebral Izquierdo',
    latin: 'Hemisphaerium cerebri sinistrum',
    compartment: 'corteza_sustancia',
    colorHex: '#818cf8',
    difficulty: 1,
    defaultOpacity: 0.36,
    huTypical: 'T1: sustancia blanca hiperintensa, corteza gris intermedia',
    explodeOffset: [0.22, 0.06, 0.0],
    cameraOffset: [0.42, 0.16, 0.56],
    description:
      'Hemisferio cerebral izquierdo compuesto por corteza y sustancia blanca subcortical de los lóbulos frontal, parietal, temporal y occipital; habitualmente dominante para el lenguaje.',
    ctLandmarks:
      'Mitad izquierda de la fosa craneal anterior y media; alberga las áreas de Broca (frontal inferior) y Wernicke (temporal superior).',
    clinicalPearl:
      'La asimetría cortical borrada con edema o borramiento de surcos en T1 sugiere lesión isquémica subaguda o efecto de masa.',
    clue: 'Gran hemisferio izquierdo supratentorial separado del derecho por la hoz del cerebro.',
  },
  {
    labelIndex: 3,
    id: 'cuerpo_calloso',
    name: 'Cuerpo Calloso',
    latin: 'Corpus callosum',
    compartment: 'corteza_sustancia',
    colorHex: '#f59e0b',
    difficulty: 1,
    huTypical: 'T1: marcadamente hiperintenso (tracto comisural)',
    explodeOffset: [0.0, 0.18, 0.02],
    cameraOffset: [0.34, 0.20, 0.42],
    description:
      'Principal comisura de sustancia blanca que conecta ambos hemisferios cerebrales; se divide en pico, rodilla, cuerpo y esplenio sobre el techo de los ventrículos laterales.',
    ctLandmarks:
      'Arco denso de sustancia blanca en línea media sagital formando el techo de las astas frontales y cuerpos ventriculares.',
    clinicalPearl:
      'Su grosor y señal en sagital T1 permiten valorar atrofia neurodegenerativa, agenesia comisural o lesiones desmielinizantes periventriculares (dedos de Dawson).',
    clue: 'Arco comisural en línea media que une ambos hemisferios sobre los ventrículos laterales.',
  },
  {
    labelIndex: 4,
    id: 'ventriculo_lat_derecho',
    name: 'Ventrículo Lateral Derecho',
    latin: 'Ventriculus lateralis dexter',
    compartment: 'sistema_ventricular',
    colorHex: '#06b6d4',
    difficulty: 1,
    huTypical: 'T1: muy hipointenso (LCR)',
    explodeOffset: [-0.10, 0.08, 0.04],
    cameraOffset: [-0.32, 0.14, 0.44],
    description:
      'Cavidad ventricular derecha llena de líquido cefalorraquídeo con forma de «C», constituida por asta frontal, cuerpo, atrio y astas occipital y temporal.',
    ctLandmarks:
      'Medialmente delimitado por el septum pellucidum y lateralmente abrazado por la cabeza del núcleo caudado en el asta frontal.',
    clinicalPearl:
      'La dilatación redondeada de las astas temporales es uno de los signos más precoces de hidrocefalia hipertensiva.',
    clue: 'Cavidad derecha en forma de «C» rellena de líquido cefalorraquídeo oscuro en T1.',
  },
  {
    labelIndex: 5,
    id: 'ventriculo_lat_izquierdo',
    name: 'Ventrículo Lateral Izquierdo',
    latin: 'Ventriculus lateralis sinister',
    compartment: 'sistema_ventricular',
    colorHex: '#0891b2',
    difficulty: 1,
    huTypical: 'T1: muy hipointenso (LCR)',
    explodeOffset: [0.10, 0.08, 0.04],
    cameraOffset: [0.32, 0.14, 0.44],
    description:
      'Cavidad ventricular izquierda llena de líquido cefalorraquídeo que drena al tercer ventrículo a través del agujero interventricular izquierdo de Monro.',
    ctLandmarks:
      'Simétrico al derecho respecto a la línea media; en su atrio suele alojar el glomo del plexo coroideo calcificado en adultos.',
    clinicalPearl:
      'El desplazamiento lateral del septum pellucidum y compresión ventricular indica herniación subfalcina contralateral.',
    clue: 'Cavidad izquierda en «C» llena de LCR hipointenso, lateral al núcleo caudado izquierdo.',
  },
  {
    labelIndex: 6,
    id: 'tercer_ventriculo',
    name: 'Tercer Ventrículo',
    latin: 'Ventriculus tertius',
    compartment: 'sistema_ventricular',
    colorHex: '#2dd4bf',
    difficulty: 2,
    huTypical: 'T1: muy hipointenso (LCR en línea media)',
    explodeOffset: [0.0, 0.02, 0.04],
    cameraOffset: [0.24, 0.10, 0.36],
    description:
      'Estrecha cavidad vertical de la línea media diencefálica entre ambos tálamos, comunicada arriba con los ventrículos laterales y abajo con el acueducto cerebral de Silvio.',
    ctLandmarks:
      'Hendidura hipointensa vertical exacta en línea media entre los dos tálamos, por encima de la silla turca y el mesencéfalo.',
    clinicalPearl:
      'Un ensanchamiento > 7–10 mm o un abombamiento de sus recesos anteriores sugiere estenosis del acueducto de Silvio o quiste coloide del agujero de Monro.',
    clue: 'Hendidura central estrecha llena de LCR entre ambos tálamos.',
  },
  {
    labelIndex: 7,
    id: 'cuarto_ventriculo',
    name: 'Cuarto Ventrículo',
    latin: 'Ventriculus quartus',
    compartment: 'sistema_ventricular',
    colorHex: '#14b8a6',
    difficulty: 2,
    huTypical: 'T1: muy hipointenso (LCR romboideo)',
    explodeOffset: [0.0, -0.10, -0.12],
    cameraOffset: [0.26, 0.08, -0.36],
    description:
      'Cavidad ventricular en forma de tienda de campaña ubicada en la fosa posterior entre la cara dorsal de la protuberancia/bulbo y el vermis cerebeloso.',
    ctLandmarks:
      'En sagital dibuja un triángulo con ápice posterior hacia el fastigio cerebeloso; drena hacia la cisterna magna por los agujeros de Magendie y Luschka.',
    clinicalPearl:
      'Su compresión o desplazamiento por lesiones cerebelosas provoca rápidamente hidrocefalia obstructiva triventricular.',
    clue: 'Cavidad romboidea de LCR en la fosa posterior entre el tronco y el cerebelo.',
  },
  {
    labelIndex: 8,
    id: 'talamo',
    name: 'Tálamo',
    latin: 'Thalamus',
    compartment: 'nucleos_profundos',
    colorHex: '#a855f7',
    difficulty: 1,
    huTypical: 'T1: sustancia gris profunda intermedia',
    explodeOffset: [0.0, 0.05, -0.02],
    cameraOffset: [0.30, 0.14, 0.42],
    description:
      'Gran estación par de relevo sensitivo, motor y límbico en el diencéfalo, situado a ambos lados del tercer ventrículo y por encima del mesencéfalo.',
    ctLandmarks:
      'Masa ovoidea medial al brazo posterior de la cápsula interna y lateral al tercer ventrículo.',
    clinicalPearl:
      'Los infartos talámicos lacunares (arterias talamoperforantes) producen déficit hemisensitivo puro o síndrome doloroso talámico de Déjerine-Roussy.',
    clue: 'Núcleo ovoideo bilateral flanqueando directamente el tercer ventrículo.',
  },
  {
    labelIndex: 9,
    id: 'nucleo_caudado',
    name: 'Núcleo Caudado',
    latin: 'Nucleus caudatus',
    compartment: 'nucleos_profundos',
    colorHex: '#ec4899',
    difficulty: 2,
    huTypical: 'T1: sustancia gris profunda intermedia',
    explodeOffset: [0.0, 0.10, 0.10],
    cameraOffset: [0.32, 0.16, 0.44],
    description:
      'Núcleo gris arqueado componente del cuerpo estriado cuya cabeza forma la pared lateral del asta frontal de cada ventrículo lateral y cuyo cuerpo y cola rodean al tálamo.',
    ctLandmarks:
      'Abombamiento piriforme gris en el borde superolateral de las astas frontales, separado del putamen por el brazo anterior de la cápsula interna.',
    clinicalPearl:
      'La atrofia marcada de la cabeza del caudado con ensanchamiento en «caja» de las astas frontales es el signo clásico en RM de la enfermedad de Huntington.',
    clue: 'Núcleo gris en arco pegado a la pared lateral del asta frontal ventricular.',
  },
  {
    labelIndex: 10,
    id: 'putamen',
    name: 'Putamen',
    latin: 'Putamen',
    compartment: 'nucleos_profundos',
    colorHex: '#f43f5e',
    difficulty: 2,
    huTypical: 'T1: sustancia gris profunda intermedia',
    explodeOffset: [0.0, 0.02, 0.12],
    cameraOffset: [0.36, 0.12, 0.46],
    description:
      'Porción lateral del núcleo lenticular y componente principal del estriado motor, ubicado lateral al globo pálido y medial a la cápsula externa e ínsula.',
    ctLandmarks:
      'Cinta biconvexa de sustancia gris entre la cápsula externa/claustro por fuera y el globo pálido por dentro.',
    clinicalPearl:
      'El putamen es la localización más frecuente de hemorragia intraparenquimatosa hipertensiva profunda (arterias lenticuloestriadas).',
    clue: 'Núcleo gris lateral del lenticular, situado entre el globo pálido y la ínsula.',
  },
  {
    labelIndex: 11,
    id: 'globo_palido',
    name: 'Globo Pálido',
    latin: 'Globus pallidus',
    compartment: 'nucleos_profundos',
    colorHex: '#fb7185',
    difficulty: 3,
    huTypical: 'T1: señal intermedia-ligeramente alta por mielina/hierro',
    explodeOffset: [0.0, 0.0, 0.08],
    cameraOffset: [0.30, 0.12, 0.42],
    description:
      'Cuña medial del núcleo lenticular dividida en segmentos interno y externo, separada del tálamo y caudado por la rodilla y brazo posterior de la cápsula interna.',
    ctLandmarks:
      'Triángulo de vértice medial inmediatamente por dentro del putamen y lateral a la cápsula interna.',
    clinicalPearl:
      'La hiperintensidad simétrica en T1 de ambos globos pálidos suele reflejar depósito de manganeso por insuficiencia hepática crónica o nutrición parenteral.',
    clue: 'Cuña medial del núcleo lenticular encajada entre el putamen y la cápsula interna.',
  },
  {
    labelIndex: 12,
    id: 'hipocampo',
    name: 'Hipocampo',
    latin: 'Hippocampus',
    compartment: 'nucleos_profundos',
    colorHex: '#34d399',
    difficulty: 2,
    huTypical: 'T1: sustancia gris arquicortical intermedia',
    explodeOffset: [0.0, -0.06, 0.04],
    cameraOffset: [0.36, 0.10, 0.44],
    description:
      'Estructura límbica curvilínea en el lóbulo temporal medial esencial para la consolidación de la memoria episódica, extendida como caballito de mar en el suelo del asta temporal.',
    ctLandmarks:
      'En cortes coronales T1 muestra morfología característica en «espiral» o «brazo enrollado» bajo el asta temporal, justo detrás de la amígdala.',
    clinicalPearl:
      'La atrofia hipocampal y pérdida de interdigitaciones en coronal T1 orienta a esclerosis mesial temporal (epilepsia) y enfermedad de Alzheimer precoz.',
    clue: 'Estructura temporal medial enrollada bajo las astas temporales detrás de la amígdala.',
  },
  {
    labelIndex: 13,
    id: 'amigdala',
    name: 'Amígdala Cerebral',
    latin: 'Corpus amygdaloideum',
    compartment: 'nucleos_profundos',
    colorHex: '#10b981',
    difficulty: 3,
    huTypical: 'T1: sustancia gris intermedia anterior al hipocampo',
    explodeOffset: [0.0, -0.04, 0.12],
    cameraOffset: [0.34, 0.10, 0.44],
    description:
      'Complejo nuclear ovoideo situado en la porción anteromedial del lóbulo temporal (uncus), justo delante de la cabeza del hipocampo y del receso anterior del asta temporal.',
    ctLandmarks:
      'Masa redondeada de sustancia gris inmediatamente anterior al hipocampo en plano sagital y superior a la punta del asta temporal.',
    clinicalPearl:
      'El aumento asimétrico y edema amigdalar bilateral obliga a descartar encefalitis límbica autoinmune o herpética.',
    clue: 'Núcleo límbico redondeado en el polo temporal medial, justo delante del hipocampo.',
  },
  {
    labelIndex: 14,
    id: 'tronco_encefalico',
    name: 'Tronco Encefálico',
    latin: 'Truncus encephali',
    compartment: 'fosa_posterior',
    colorHex: '#f97316',
    difficulty: 1,
    huTypical: 'T1: señal intermedia mixta de núcleos y tractos',
    explodeOffset: [0.0, -0.14, 0.04],
    cameraOffset: [0.34, 0.06, 0.46],
    description:
      'Columna nerviosa axial formada craneocaudalmente por mesencéfalo, protuberancia (puente) y bulbo raquídeo hasta el foramen magno, con los orígenes de los pares craneales III–XII.',
    ctLandmarks:
      'Anterior al cuarto ventrículo y posterior al clivus; en axial el mesencéfalo tiene perfil de «orejas de Mickey» por los pedúnculos cerebrales.',
    clinicalPearl:
      'El «signo del colibrí» o atrofia mesencefálica selectiva en RM sagital es característico de la parálisis supranuclear progresiva.',
    clue: 'Eje central vertical (mesencéfalo, puente y bulbo) delante del cuarto ventrículo.',
  },
  {
    labelIndex: 15,
    id: 'cerebelo_derecho',
    name: 'Hemisferio Cerebeloso Derecho',
    latin: 'Hemisphaerium cerebelli dextrum',
    compartment: 'fosa_posterior',
    colorHex: '#eab308',
    difficulty: 1,
    huTypical: 'T1: folias corticales y arbor vitae interno',
    explodeOffset: [-0.14, -0.14, -0.12],
    cameraOffset: [-0.36, 0.04, -0.44],
    description:
      'Hemisferio derecho del cerebelo alojado bajo el tentorio en la fosa posterior derecha, encargado de la coordinación motora ipsilateral y tono muscular.',
    ctLandmarks:
      'Ocupa el cuadrante posteroinferior derecho del cráneo por detrás del puente/cuarto ventrículo y debajo del lóbulo occipital derecho.',
    clinicalPearl:
      'Las lesiones cerebelosas producen ataxia apendicular hacia el mismo lado del hemisferio afectado; las amígdalas cerebelosas no deben descender > 5 mm bajo el foramen magno.',
    clue: 'Hemisferio estriado en folias de la fosa posterior derecha bajo el tentorio.',
  },
  {
    labelIndex: 16,
    id: 'cerebelo_izquierdo',
    name: 'Hemisferio Cerebeloso Izquierdo',
    latin: 'Hemisphaerium cerebelli sinistrum',
    compartment: 'fosa_posterior',
    colorHex: '#ca8a04',
    difficulty: 1,
    huTypical: 'T1: folias corticales y arbor vitae interno',
    explodeOffset: [0.14, -0.14, -0.12],
    cameraOffset: [0.36, 0.04, -0.44],
    description:
      'Hemisferio izquierdo del cerebelo ubicado en la fosa posterior izquierda bajo la tienda del cerebelo, unido al derecho por el vermis cerebeloso.',
    ctLandmarks:
      'Ocupa la fosa posterior izquierda dorsalmente al cuarto ventrículo y pedúnculos cerebelosos izquierdos.',
    clinicalPearl:
      'La arteria cerebelosa posteroinferior (PICA) irriga su cara inferior; un infarto masivo puede requerir craniectomía suboccipital descompresiva.',
    clue: 'Hemisferio estriado de la fosa posterior izquierda por debajo del tentorio.',
  },
];

export const MSK_COMPARTMENTS = Object.freeze({
  cintura_escapular_torax: Object.freeze({
    id: 'cintura_escapular_torax',
    name: 'Cintura Escapular y Costillas',
    color: '#22d3ee',
    accent: '#67e8f9',
  }),
  columna_vertebral: Object.freeze({
    id: 'columna_vertebral',
    name: 'Columna Toracolumbar y Sacro',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  pelvis_cadera: Object.freeze({
    id: 'pelvis_cadera',
    name: 'Pelvis y Cadera Ósea',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  musculos_tronco: Object.freeze({
    id: 'musculos_tronco',
    name: 'Paravertebrales e Iliopsoas',
    color: '#ef4444',
    accent: '#fca5a5',
  }),
  musculos_gluteos: Object.freeze({
    id: 'musculos_gluteos',
    name: 'Musculatura Glútea',
    color: '#ec4899',
    accent: '#f9a8d4',
  }),
});

export const MSK_WINDOWS = Object.freeze({
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    shortLabel: 'Hueso',
    ww: 1800,
    wl: 400,
  }),
  muscle: Object.freeze({
    id: 'muscle',
    label: 'Músculo',
    shortLabel: 'Músculo',
    ww: 300,
    wl: 50,
  }),
  spine: Object.freeze({
    id: 'spine',
    label: 'Columna',
    shortLabel: 'Columna',
    ww: 1500,
    wl: 300,
  }),
  soft: Object.freeze({
    id: 'soft',
    label: 'Blandas',
    shortLabel: 'Blandas',
    ww: 400,
    wl: 40,
  }),
});

export const MSK_ORGANS = [
  {
    id: 'clavicula_derecha',
    labelIndex: 1,
    name: 'Clavícula Derecha',
    latin: 'Clavicula dextra',
    compartment: 'cintura_escapular_torax',
    colorHex: '#22d3ee',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.14, 0.24, 0.14],
    description:
      'Hueso largo en forma de S itálica situado en la base del cuello y tórax superior derecho, conectando el manubrio esternal con el acromion de la escápula derecha.',
    ctLandmarks:
      'Primer arco óseo anterosuperior de la cintura escapular derecha, anterior a los vasos subclavios derechos y al ápex pulmonar derecho.',
    clinicalPearl:
      'El tercio medio clavicular es el sitio más frecuente de fractura; un fragmento desplazado puede lesionar el plexo braquial o la vena subclavia.',
    clue: 'Hueso horizontal anterior del hombro derecho entre el esternón y el acromion.',
  },
  {
    id: 'clavicula_izquierda',
    labelIndex: 2,
    name: 'Clavícula Izquierda',
    latin: 'Clavicula sinistra',
    compartment: 'cintura_escapular_torax',
    colorHex: '#06b6d4',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.14, 0.24, 0.14],
    description:
      'Hueso largo par izquierdo con articulación esternoclavicular medial y acromioclavicular lateral, actuando como puntal anterior del hombro izquierdo.',
    ctLandmarks:
      'Se sitúa por delante del primer arco costal izquierdo y sobre el trayecto neurovascular axilosubclavio izquierdo.',
    clinicalPearl:
      'En trauma torácico, las luxaciones esternoclaviculares posteriores requieren TAC urgente por riesgo de compresión traqueal o del tronco venoso braquiocefálico.',
    clue: 'Hueso anterior en forma de S de la cintura escapular izquierda.',
  },
  {
    id: 'escapula_derecha',
    labelIndex: 3,
    name: 'Escápula Derecha',
    latin: 'Scapula dextra',
    compartment: 'cintura_escapular_torax',
    colorHex: '#2dd4bf',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.22, 0.2, -0.16],
    description:
      'Hueso plano triangular posterolateral del hemitórax derecho que aporta la cavidad glenoidea, acromion, espina escapular y apófisis coracoides.',
    ctLandmarks:
      'Se aplica dorsalmente sobre las costillas derechas 2.ª a 7.ª, lateral al músculo erector espinal torácico derecho.',
    clinicalPearl:
      'Las fracturas del cuerpo o cuello escapular se asocian a traumatismos de muy alta energía y obligan a descartar contusión pulmonar y lesión aórtica.',
    clue: 'Hueso plano triangular dorsal derecho sobre la parrilla costal posterior.',
  },
  {
    id: 'escapula_izquierda',
    labelIndex: 4,
    name: 'Escápula Izquierda',
    latin: 'Scapula sinistra',
    compartment: 'cintura_escapular_torax',
    colorHex: '#14b8a6',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.22, 0.2, -0.16],
    description:
      'Hueso triangular plano izquierdo de la cintura escapular, articulado con la cabeza humeral izquierda en la glenoides y con la clavícula en el acromion.',
    ctLandmarks:
      'Región dorsal torácica superior izquierda, separado de las costillas izquierdas por el músculo subescapular y serrato anterior.',
    clinicalPearl:
      'La relación entre el margen anterior de la glenoides y la cabeza humeral en cortes axiales permite identificar luxaciones anteriores o posteriores de hombro.',
    clue: 'Hueso triangular posterior izquierdo articulado con el húmero y la clavícula.',
  },
  {
    id: 'humero_derecho',
    labelIndex: 5,
    name: 'Húmero Proximal Derecho',
    latin: 'Humerus dexter',
    compartment: 'cintura_escapular_torax',
    colorHex: '#67e8f9',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.28, 0.18, 0.02],
    description:
      'Extremo proximal del húmero derecho integrado por la cabeza humeral hemisférica, cuello anatómico, tubérculos mayor (troquíter) y menor (troquín) y diáfisis proximal.',
    ctLandmarks:
      'Porción articular más lateral del hombro derecho en la cavidad glenoidea derecha, inferior al acromion.',
    clinicalPearl:
      'La clasificación de Neer de fracturas del húmero proximal evalúa el desplazamiento de cuatro segmentos clave (cabeza, troquíter, troquín y diáfisis).',
    clue: 'Cabeza y cuello proximal del brazo derecho en la articulación glenohumeral.',
  },
  {
    id: 'humero_izquierdo',
    labelIndex: 6,
    name: 'Húmero Proximal Izquierdo',
    latin: 'Humerus sinister',
    compartment: 'cintura_escapular_torax',
    colorHex: '#a5f3fc',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.28, 0.18, 0.02],
    description:
      'Extremo proximal del húmero izquierdo, articulado con la escápula izquierda y con el surco intertubercular anterior para el tendón de la cabeza larga del bíceps.',
    ctLandmarks:
      'Estructura ósea más lateral del tórax superior izquierdo dentro del campo axial del TAC toracoabdominal.',
    clinicalPearl:
      'El defecto de Hill-Sachs es una fractura por impactación posterolateral de la cabeza humeral típica tras luxación glenohumeral anterior.',
    clue: 'Cabeza y diáfisis proximal del húmero en el hombro izquierdo.',
  },
  {
    id: 'costillas_derechas',
    labelIndex: 7,
    name: 'Parrilla Costal Derecha (1.ª–12.ª)',
    latin: 'Costae dextrae I–XII',
    compartment: 'cintura_escapular_torax',
    colorHex: '#93c5fd',
    defaultOpacity: 0.72,
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.22, 0.1, 0.04],
    description:
      'Conjunto de los doce arcos costales derechos (costillas verdaderas 1.ª–7.ª, falsas 8.ª–10.ª y flotantes 11.ª–12.ª), que protegen el hemitórax y el hígado.',
    ctLandmarks:
      'Rodean circunferencialmente el pulmón y el hígado derechos desde las articulaciones costovertebrales posteriores hasta los cartílagos costales anteriores.',
    clinicalPearl:
      'Las fracturas en las costillas inferiores derechas (9.ª–12.ª) obligan a descartar laceración hepática o renal derecha; tres o más costillas bifocales producen volet costal.',
    clue: 'Conjunto de las doce costillas del hemitórax derecho.',
  },
  {
    id: 'costillas_izquierdas',
    labelIndex: 8,
    name: 'Parrilla Costal Izquierda (1.ª–12.ª)',
    latin: 'Costae sinistrae I–XII',
    compartment: 'cintura_escapular_torax',
    colorHex: '#60a5fa',
    defaultOpacity: 0.72,
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.22, 0.1, 0.04],
    description:
      'Doce arcos costales izquierdos articulados posteriormente con las vértebras T1–T12, protegiendo el pulmón izquierdo, corazón, bazo y riñón izquierdo.',
    ctLandmarks:
      'Arcos óseos oblicuos del hemitórax izquierdo; en cortes axiales se observan segmentos múltiples por corte debido a su trayecto inferoanterior.',
    clinicalPearl:
      'Las fracturas costales bajas izquierdas (9.ª–11.ª) son un centinela clásico de lesión esplénica en traumatismos cerrados.',
    clue: 'Conjunto de las doce costillas del hemitórax izquierdo.',
  },
  {
    id: 'columna_toracica_sup',
    labelIndex: 9,
    name: 'Columna Torácica Superior (T1–T4)',
    latin: 'Vertebrae thoracicae I–IV',
    compartment: 'columna_vertebral',
    colorHex: '#0ea5e9',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.24, -0.14],
    description:
      'Segmento torácico craneal formado por las vértebras T1 a T4, con apófisis espinosas inclinadas inferiormente y fositas costales para las primeras cuatro costillas.',
    ctLandmarks:
      'Eje óseo posterior del mediastino superior, dorsal a la tráquea y al esófago proximal y por encima del plano de la carina (T4–T5).',
    clinicalPearl:
      'A nivel T4–T5 pasa el plano transtorácico de Ludwig que marca el ángulo esternal de Louis, la bifurcación traqueal y la transición del cayado aórtico.',
    clue: 'Cuatro vértebras torácicas más craneales (T1–T4), dorsales a la tráquea.',
  },
  {
    id: 'columna_toracica_med',
    labelIndex: 10,
    name: 'Columna Torácica Media (T5–T8)',
    latin: 'Vertebrae thoracicae V–VIII',
    compartment: 'columna_vertebral',
    colorHex: '#38bdf8',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.16, -0.16],
    description:
      'Segmento medio de la cifosis torácica integrado por las vértebras T5 a T8, con cuerpos vertebrales en forma de corazón en plano axial y conducto raquídeo estrecho.',
    ctLandmarks:
      'Situado detrás de la aurícula izquierda, esófago torácico y aorta descendente; la vena ácigos discurre a su derecha.',
    clinicalPearl:
      'Por tener la menor relación canal medular/médula de todo el raquis, T4–T9 es una "zona crítica" vascular y mecánica con alto riesgo neurológico en fracturas.',
    clue: 'Vértebras torácicas medias (T5–T8) en el vértice posterior de la cifosis dorsal.',
  },
  {
    id: 'columna_toracica_inf',
    labelIndex: 11,
    name: 'Columna Torácica Inferior (T9–T12)',
    latin: 'Vertebrae thoracicae IX–XII',
    compartment: 'columna_vertebral',
    colorHex: '#7dd3fc',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.08, -0.14],
    description:
      'Segmento de transición toracolumbar (T9–T12) cuyos cuerpos ganan volumen progresivamente hasta T12, donde se articulan las últimas costillas flotantes.',
    ctLandmarks:
      'Posterior al hiato esofágico/aórtico del diafragma y pilares diafragmáticos, inmediatamente superior a la vértebra lumbar L1.',
    clinicalPearl:
      'T11 y T12 presentan una sola fosita costal completa y carecen de fosita en la apófisis transversa; T12 actúa como vértebra bisagra entre cifosis y lordosis.',
    clue: 'Segmento vertebral torácico inferior (T9–T12) justo por encima de L1.',
  },
  {
    id: 'vertebra_l1',
    labelIndex: 12,
    name: 'Vértebra Lumbar L1',
    latin: 'Vertebra lumbalis I',
    compartment: 'columna_vertebral',
    colorHex: '#3b82f6',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.04, -0.12],
    description:
      'Primera vértebra lumbar, situada en la transición toracolumbar bajo T12. Presenta cuerpo reniforme, pedículos gruesos y ausencia de costillas.',
    ctLandmarks:
      'Inmediatamente inferior al 12.º par costal y al nivel de origen de las arterias renales y arteria mesentérica superior.',
    clinicalPearl:
      'La unión toracolumbar (T12–L1) concentra la mayor incidencia de fracturas vertebrales por estallido y flexo-distracción en traumatismos.',
    clue: 'Primera vértebra lumbar inmediatamente por debajo de T12 (sin costillas).',
  },
  {
    id: 'vertebra_l2',
    labelIndex: 13,
    name: 'Vértebra Lumbar L2',
    latin: 'Vertebra lumbalis II',
    compartment: 'columna_vertebral',
    colorHex: '#6366f1',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.0, -0.12],
    description:
      'Segunda vértebra lumbar con cuerpo robusto y apófisis costiformes prominentes donde se originan los fascículos del psoas mayor.',
    ctLandmarks:
      'Entre L1 y L3; el cono medular suele finalizar a la altura de L1–L2 para dar paso a la cauda equina.',
    clinicalPearl:
      'Las punciones lumbares diagnósticas se realizan caudalmente a L2–L3 (idealmente L3–L4 o L4–L5) para proteger el cono medular.',
    clue: 'Segunda vértebra lumbar; marca el límite inferior habitual del cono medular.',
  },
  {
    id: 'vertebra_l3',
    labelIndex: 14,
    name: 'Vértebra Lumbar L3',
    latin: 'Vertebra lumbalis III',
    compartment: 'columna_vertebral',
    colorHex: '#818cf8',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.04, -0.12],
    description:
      'Tercera vértebra lumbar, ubicada en el vértice anterior de la lordosis lumbar fisiológica entre L2 y L4.',
    ctLandmarks:
      'Centro del segmento lumbar, flanqueada por ambos músculos psoas y dorsal a la aorta abdominal infrarrenal.',
    clinicalPearl:
      'El área muscular paravertebral medida en un corte axial a nivel de L3 es el estándar radiológico de referencia para cuantificar sarcopenia en TAC.',
    clue: 'Vértebra lumbar central (L3) en el vértice de la lordosis, nivel clásico para medir sarcopenia.',
  },
  {
    id: 'vertebra_l4',
    labelIndex: 15,
    name: 'Vértebra Lumbar L4',
    latin: 'Vertebra lumbalis IV',
    compartment: 'columna_vertebral',
    colorHex: '#a78bfa',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.08, -0.12],
    description:
      'Cuarta vértebra lumbar con cuerpo amplio y apófisis transversas cortas; suele coincidir con la línea intercrestal de Tuffier entre ambas crestas ilíacas.',
    ctLandmarks:
      'Alineada con la bifurcación aórtica hacia las arterias ilíacas comunes y el borde superior de las crestas ilíacas.',
    clinicalPearl:
      'Los niveles L4–L5 y L5–S1 concentran más del 90 % de las hernias discales lumbares y estenosis degenerativas del canal.',
    clue: 'Vértebra lumbar alineada con la línea intercrestal ilíaca y la bifurcación aórtica.',
  },
  {
    id: 'vertebra_l5',
    labelIndex: 16,
    name: 'Vértebra Lumbar L5',
    latin: 'Vertebra lumbalis V',
    compartment: 'columna_vertebral',
    colorHex: '#c084fc',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.12, -0.12],
    description:
      'Vértebra lumbar más caudal y voluminosa, con cuerpo cuneiforme que articula con el promontorio sacro formando el ángulo lumbosacro.',
    ctLandmarks:
      'Inmediatamente superior al sacro entre ambos ilíacos, posterior a la confluencia venosa iliocava.',
    clinicalPearl:
      'La espondilólisis de la pars interarticularis y la espondilolistesis ístmica predominan ampliamente en L5–S1.',
    clue: 'Última vértebra lumbar justo por encima del promontorio sacro.',
  },
  {
    id: 'sacro',
    labelIndex: 17,
    name: 'Sacro',
    latin: 'Os sacrum',
    compartment: 'columna_vertebral',
    colorHex: '#fbbf24',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.18, -0.16],
    description:
      'Hueso triangular curvo resultante de la fusión de S1–S5, encajado entre ambos huesos ilíacos en las articulaciones sacroilíacas.',
    ctLandmarks:
      'Cierra posteriormente el anillo pélvico bajo L5, con forámenes sacros anteriores y posteriores para las raíces S1–S4.',
    clinicalPearl:
      'Las fracturas por insuficiencia sacra ("signo de Honda" en gammagrafía) son causa frecuente de dolor lumbopélvico en pacientes con osteoporosis.',
    clue: 'Hueso triangular posterior de la pelvis entre ambos ilíacos debajo de L5.',
  },
  {
    id: 'coxal_derecho',
    labelIndex: 18,
    name: 'Hueso Coxal Derecho',
    latin: 'Os coxae dextrum',
    compartment: 'pelvis_cadera',
    colorHex: '#f59e0b',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.2, -0.14, 0.04],
    description:
      'Hueso plano par derecho (fusión de ilion, isquion y pubis en el acetábulo derecho) que conforma el hemianillo pélvico derecho.',
    ctLandmarks:
      'Desde la cresta ilíaca derecha hasta la sínfisis púbica y tuberosidad isquiática, articulando con sacro y cabeza femoral derecha.',
    clinicalPearl:
      'Las lesiones en libro abierto aumentan la diástasis púbica y lesionan los ligamentos sacroilíacos anteriores.',
    clue: 'Mitad derecha de la pelvis ósea (ilion, isquion y pubis derechos).',
  },
  {
    id: 'coxal_izquierdo',
    labelIndex: 19,
    name: 'Hueso Coxal Izquierdo',
    latin: 'Os coxae sinistrum',
    compartment: 'pelvis_cadera',
    colorHex: '#fb923c',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.2, -0.14, 0.04],
    description:
      'Hueso plano par izquierdo integrado por ilion, isquion y pubis unidos en la fosa acetabular izquierda.',
    ctLandmarks:
      'Simétrico al coxal derecho; su acetábulo aloja la cabeza femoral izquierda y el agujero obturador ocupa su porción anteroinferior.',
    clinicalPearl:
      'La evaluación de las columnas anterior (iliopectínea) y posterior (ilioisquiática) guía el abordaje quirúrgico acetabular.',
    clue: 'Mitad izquierda de la pelvis ósea con el ala ilíaca y el acetábulo izquierdos.',
  },
  {
    id: 'femur_derecho',
    labelIndex: 20,
    name: 'Fémur Proximal Derecho',
    latin: 'Femur dextrum',
    compartment: 'pelvis_cadera',
    colorHex: '#fde047',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.22, -0.24, 0.06],
    description:
      'Extremo proximal del fémur derecho: cabeza femoral, cuello anatómico, trocánter mayor lateral, trocánter menor posteromedial y diáfisis proximal.',
    ctLandmarks:
      'Articulación coxofemoral derecha en los cortes más caudales del estudio, por debajo del techo acetabular.',
    clinicalPearl:
      'El triángulo de Ward en el cuello femoral representa una zona de baja densidad trabecular vulnerable a fracturas osteoporóticas.',
    clue: 'Cabeza, cuello y región trocantérea proximal del fémur derecho.',
  },
  {
    id: 'femur_izquierdo',
    labelIndex: 21,
    name: 'Fémur Proximal Izquierdo',
    latin: 'Femur sinistrum',
    compartment: 'pelvis_cadera',
    colorHex: '#facc15',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.22, -0.24, 0.06],
    description:
      'Extremo proximal del fémur izquierdo articulado en el acetábulo izquierdo, con trocánter mayor para los abductores glúteos y trocánter menor para el iliopsoas.',
    ctLandmarks:
      'Extremidad inferior izquierda en los cortes pélvicos caudales, simétrico al fémur derecho.',
    clinicalPearl:
      'La irrigación principal de la cabeza femoral procede de las arterias retinaculares de la circunfleja femoral medial; las fracturas intracapsulares desplazadas tienen alto riesgo de necrosis avascular.',
    clue: 'Cabeza, cuello y macizo trocantéreo proximal del fémur izquierdo.',
  },
  {
    id: 'erector_espinal_derecho',
    labelIndex: 22,
    name: 'Erector Espinal Derecho',
    latin: 'Musculus erector spinae dexter',
    compartment: 'musculos_tronco',
    colorHex: '#dc2626',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.1, 0.02, -0.2],
    description:
      'Columna muscular paravertebral posterior derecha (iliocostal, longísimo, espinoso y multífidos) extendida a lo largo de todo el raquis torácico, lumbar y sacro.',
    ctLandmarks:
      'Ocupa los canales paravertebrales posteriores derechos desde el tórax superior hasta el sacro, lateral a las apófisis espinosas.',
    clinicalPearl:
      'Recorre longitudinalmente tórax y abdomen permitiendo comparar trofismo e infiltración grasa muscular en distintos niveles vertebrales.',
    clue: 'Larga banda muscular dorsal derecha paralela a toda la columna toracolumbar.',
  },
  {
    id: 'erector_espinal_izquierdo',
    labelIndex: 23,
    name: 'Erector Espinal Izquierdo',
    latin: 'Musculus erector spinae sinister',
    compartment: 'musculos_tronco',
    colorHex: '#fb7185',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.1, 0.02, -0.2],
    description:
      'Masa muscular extensora dorsal izquierda que recorre los surcos paravertebrales desde el sacro hasta las costillas superiores y columna dorsal.',
    ctLandmarks:
      'A la izquierda de las apófisis espinosas T1–S1, cubierto posteriormente por la fascia toracolumbar y músculo dorsal ancho/trapecio.',
    clinicalPearl:
      'La atrofia asimétrica paravertebral puede observarse en escoliosis estructuradas, radiculopatías crónicas o tras cirugía posterior de columna.',
    clue: 'Larga columna muscular dorsal izquierda adyacente a toda la columna toracolumbar.',
  },
  {
    id: 'iliopsoas_derecho',
    labelIndex: 24,
    name: 'Músculo Iliopsoas Derecho',
    latin: 'Musculus iliopsoas dexter',
    compartment: 'musculos_tronco',
    colorHex: '#ef4444',
    defaultOpacity: 0.85,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.12, -0.06, 0.1],
    description:
      'Complejo flexor de cadera derecha formado por el psoas mayor (originado desde T12–L5) y el músculo ilíaco en la fosa ilíaca interna derecha.',
    ctLandmarks:
      'Desciende anterolateral a los cuerpos lumbares derechos, cruza el borde pélvico y se inserta en el trocánter menor derecho.',
    clinicalPearl:
      'La apendicitis retrocecal, pielonefritis derecha o espondilodiscitis pueden propagarse directamente al psoas mayor derecho.',
    clue: 'Músculo longitudinal derecho junto a los cuerpos L1–L5 hacia la fosa ilíaca.',
  },
  {
    id: 'iliopsoas_izquierdo',
    labelIndex: 25,
    name: 'Músculo Iliopsoas Izquierdo',
    latin: 'Musculus iliopsoas sinister',
    compartment: 'musculos_tronco',
    colorHex: '#f87171',
    defaultOpacity: 0.85,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.12, -0.06, 0.1],
    description:
      'Complejo psoas-ilíaco izquierdo extendido desde la región toracolumbar izquierda a través del retroperitoneo y fosa ilíaca izquierda hasta el fémur.',
    ctLandmarks:
      'Lateral izquierdo a L1–L5 y posterior al colon descendente, convergiendo bajo el ligamento inguinal izquierdo hacia el trocánter menor.',
    clinicalPearl:
      'En el signo del psoas o borramiento de su margen graso en TAC simple se debe sospechar colección o hematoma retroperitoneal.',
    clue: 'Músculo retroperitoneal izquierdo que baja junto a L1–L5 hasta el fémur proximal.',
  },
  {
    id: 'gluteo_mayor_derecho',
    labelIndex: 26,
    name: 'Glúteo Mayor Derecho',
    latin: 'Musculus gluteus maximus dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#ec4899',
    defaultOpacity: 0.42,
    difficulty: 1,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.2, -0.14, -0.22],
    description:
      'Músculo más superficial y voluminoso de la región glútea derecha; extensor potente de la cadera y rotador lateral del muslo derecho.',
    ctLandmarks:
      'Capa muscular posterolateral superficial derecha, dorsal al sacro lateral y cubriendo al glúteo medio y nervio ciático derechos.',
    clinicalPearl:
      'El plano profundo entre el glúteo mayor y los rotadores cortos pélvicos contiene el trayecto del nervio ciático.',
    clue: 'Músculo glúteo más posterior y superficial del lado derecho.',
  },
  {
    id: 'gluteo_mayor_izquierdo',
    labelIndex: 27,
    name: 'Glúteo Mayor Izquierdo',
    latin: 'Musculus gluteus maximus sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#f472b6',
    defaultOpacity: 0.42,
    difficulty: 1,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.2, -0.14, -0.22],
    description:
      'Músculo glúteo superficial izquierdo extendido desde la cara posterior de cresta ilíaca y sacro hasta la cintilla iliotibial y fémur proximal.',
    ctLandmarks:
      'Plano muscular más posterior izquierdo bajo el tejido adiposo subcutáneo de la pelvis.',
    clinicalPearl:
      'Las inyecciones en el cuadrante superoexterno evitan lesionar el nervio ciático y los vasos glúteos superiores.',
    clue: 'Músculo glúteo más grande y superficial del lado izquierdo.',
  },
  {
    id: 'gluteo_medio_derecho',
    labelIndex: 28,
    name: 'Glúteo Medio Derecho',
    latin: 'Musculus gluteus medius dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#db2777',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.24, -0.1, -0.1],
    description:
      'Principal abductor de la cadera derecha y estabilizador pélvico en apoyo monopodal, en plano intermedio entre glúteo mayor y menor.',
    ctLandmarks:
      'Tapiza la cara externa del ala ilíaca derecha dirigiéndose en abanico al trocánter mayor derecho.',
    clinicalPearl:
      'Su disfunción o lesión del nervio glúteo superior causa marcha de Trendelenburg con báscula pélvica contralateral.',
    clue: 'Músculo abductor derecho en plano intermedio sobre la cara externa del ilion.',
  },
  {
    id: 'gluteo_medio_izquierdo',
    labelIndex: 29,
    name: 'Glúteo Medio Izquierdo',
    latin: 'Musculus gluteus medius sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#e879f9',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.24, -0.1, -0.1],
    description:
      'Músculo abductor izquierdo en abanico situado lateralmente al glúteo menor izquierdo y profundo al borde anterolateral del glúteo mayor.',
    ctLandmarks:
      'Entre el hueso ilíaco/glúteo menor (medial) y el glúteo mayor/grasa subcutánea (lateral) en la pelvis izquierda.',
    clinicalPearl:
      'Las roturas tendinosas de glúteo medio y menor equivalen al "manguito rotador de la cadera".',
    clue: 'Músculo glúteo intermedio izquierdo entre el ilion/glúteo menor y el glúteo mayor.',
  },
  {
    id: 'gluteo_menor_derecho',
    labelIndex: 30,
    name: 'Glúteo Menor Derecho',
    latin: 'Musculus gluteus minimus dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#a855f7',
    defaultOpacity: 0.88,
    difficulty: 3,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.22, -0.12, -0.02],
    description:
      'Músculo más profundo del grupo glúteo derecho, adosado directamente a la cortical externa del ilion y cápsula articular de la cadera derecha.',
    ctLandmarks:
      'Capa muscular adyacente a la fosa ilíaca externa derecha, totalmente cubierta por el glúteo medio derecho.',
    clinicalPearl:
      'Su tendón se inserta en la carilla anterior del trocánter mayor, asistiendo la abducción y rotación interna femoral.',
    clue: 'Músculo glúteo más profundo del lado derecho, pegado al ala ilíaca.',
  },
  {
    id: 'gluteo_menor_izquierdo',
    labelIndex: 31,
    name: 'Glúteo Menor Izquierdo',
    latin: 'Musculus gluteus minimus sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#c084fc',
    defaultOpacity: 0.88,
    difficulty: 3,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.22, -0.12, -0.02],
    description:
      'Músculo más profundo de la región glútea izquierda, en contacto directo con la tabla externa del ala ilíaca izquierda.',
    ctLandmarks:
      'Inmediatamente externo al hueso coxal izquierdo y cubierto en su totalidad por el glúteo medio izquierdo.',
    clinicalPearl:
      'Entre los glúteos medio y menor discurren las ramas principales del nervio y vasos glúteos superiores.',
    clue: 'Músculo glúteo más profundo del lado izquierdo, directamente sobre el ala ilíaca.',
  },
];

export const SKULL_COMPARTMENTS = Object.freeze({
  calota_craneal: Object.freeze({
    id: 'calota_craneal',
    name: 'Bóveda Craneal',
    color: '#f8fafc',
    accent: '#e2e8f0',
  }),
  base_craneo: Object.freeze({
    id: 'base_craneo',
    name: 'Base del Cráneo',
    color: '#fbbf24',
    accent: '#fde68a',
  }),
  macizo_facial: Object.freeze({
    id: 'macizo_facial',
    name: 'Macizo Facial',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  columna_cervical: Object.freeze({
    id: 'columna_cervical',
    name: 'Columna Cervical (C1–C7)',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
});

export const SKULL_WINDOWS = Object.freeze({
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    shortLabel: 'Hueso',
    ww: 2500,
    wl: 500,
  }),
  cervical: Object.freeze({
    id: 'cervical',
    label: 'Cervical',
    shortLabel: 'Cervical',
    ww: 1800,
    wl: 400,
  }),
  brain_ct: Object.freeze({
    id: 'brain_ct',
    label: 'Parénquima',
    shortLabel: 'Parénquima',
    ww: 90,
    wl: 40,
  }),
  soft_neck: Object.freeze({
    id: 'soft_neck',
    label: 'Blandas',
    shortLabel: 'Blandas',
    ww: 400,
    wl: 50,
  }),
});

export const SKULL_ORGANS = Object.freeze([
  Object.freeze({
    id: 'frontal',
    labelIndex: 1,
    name: 'Hueso Frontal',
    latin: 'Os frontale',
    compartment: 'calota_craneal',
    colorHex: '#38bdf8',
    huTypical: '600 a 1500 UH (hueso cortical y diploe)',
    difficulty: 1,
    description:
      'Hueso impar anterior de la bóveda craneal que forma la frente, el techo de las órbitas, los senos frontales y el piso de la fosa craneal anterior.',
    ctLandmarks:
      'En los cortes axiales superiores muestra las tablas externa e interna con diploe central, sutura coronal por detrás respecto a los parietales y senos frontales neumatizados en la glabela.',
    clinicalPearl:
      'Las fracturas que comprometen la tabla posterior del seno frontal conllevan riesgo de fístula de LCR, neumoencéfalo y meningitis.',
    clue: 'Hueso anterior de la frente que forma los arcos superciliares y neumatiza los senos frontales.',
    explodeOffset: Object.freeze([0, 0.14, 0.24]),
  }),
  Object.freeze({
    id: 'parietal_derecho',
    labelIndex: 2,
    name: 'Hueso Parietal Derecho',
    latin: 'Os parietale dextrum',
    compartment: 'calota_craneal',
    colorHex: '#34d399',
    huTypical: '600 a 1500 UH (calota diploica)',
    difficulty: 1,
    description:
      'Hueso plano par cuadrilátero que forma la vertiente lateral y superior derecha de la bóveda craneal, articulado mediante suturas coronal, sagital, lambdoidea y escamosa.',
    ctLandmarks:
      'Ubicado en el cuadrante superior derecho del visor (lado anatómico derecho), posterior a la sutura coronal, lateral a la sutura sagital y superior a la escama temporal derecha.',
    clinicalPearl:
      'El surco vascular de la arteria meníngea media discurre por su cara interna; fracturas lineales temporoparietales pueden lacerarla generando un hematoma epidural.',
    clue: 'Hueso plano lateral derecho del techo craneal limitado por la sutura coronal delante y la lambdoidea detrás.',
    explodeOffset: Object.freeze([-0.24, 0.22, -0.02]),
  }),
  Object.freeze({
    id: 'parietal_izquierdo',
    labelIndex: 3,
    name: 'Hueso Parietal Izquierdo',
    latin: 'Os parietale sinistrum',
    compartment: 'calota_craneal',
    colorHex: '#10b981',
    huTypical: '600 a 1500 UH (calota diploica)',
    difficulty: 1,
    description:
      'Hueso plano par simétrico del lado izquierdo de la calota, que recubre el lóbulo parietal ipsilateral y se une al parietal derecho en la línea media.',
    ctLandmarks:
      'Proyectado al lado derecho de la pantalla en cortes axiales y coronales, lateral al seno sagital superior y superior al hueso temporal izquierdo.',
    clinicalPearl:
      'En trauma craneal pediátrico, debe distinguirse una fractura lineal parietal de las suturas accesorias o huesos wormianos en la sutura lambdoidea.',
    clue: 'Compañero izquierdo en el techo craneal, unido en la línea media por la sutura sagital.',
    explodeOffset: Object.freeze([0.24, 0.22, -0.02]),
  }),
  Object.freeze({
    id: 'occipital',
    labelIndex: 4,
    name: 'Hueso Occipital',
    latin: 'Os occipitale',
    compartment: 'calota_craneal',
    colorHex: '#f59e0b',
    huTypical: '650 a 1600 UH (cortical gruesa en inion y clivus)',
    difficulty: 1,
    description:
      'Hueso impar posterior que integra calota y base del cráneo; rodea el agujero magno y presenta los cóndilos occipitales que articulan con el atlas (C1).',
    ctLandmarks:
      'Oculta el cerebelo en su escama posterior; se reconoce la protuberancia occipital externa, la unión esfenooccipital en el clivus y los cóndilos flanqueando el foramen magno.',
    clinicalPearl:
      'Las fracturas de los cóndilos occipitales (clasificación de Anderson y Montesano) indican traumatismo axial de alta energía y requieren evaluar estabilidad craniocervical.',
    clue: 'Hueso posterior de la nuca que circunscribe el foramen magno y articula con C1.',
    explodeOffset: Object.freeze([0, 0.04, -0.26]),
  }),
  Object.freeze({
    id: 'temporal_derecho',
    labelIndex: 5,
    name: 'Hueso Temporal Derecho',
    latin: 'Os temporale dextrum',
    compartment: 'base_craneo',
    colorHex: '#f472b6',
    huTypical: '700 a 1800 UH (cápsula ótica muy densa)',
    difficulty: 2,
    description:
      'Hueso complejo de la base lateral derecha formado por escama, peñasco (porción petrosa), mastoides y porción timpánica; aloja los oídos medio e interno.',
    ctLandmarks:
      'En TAC muestra la pirámide petrosa oblicua de gran densidad cortical, el conducto auditivo externo, celdillas mastoideas derechas y la fosa glenoidea para el cóndilo mandibular derecho.',
    clinicalPearl:
      'Las fracturas del peñasco (longitudinales u oblicuas respecto al eje petroso) pueden causar hemotímpano, parálisis facial del VII par o hipoacusia.',
    clue: 'Hueso lateral derecho de la base del cráneo con celdillas mastoideas y densa pirámide petrosa.',
    explodeOffset: Object.freeze([-0.26, -0.02, -0.04]),
  }),
  Object.freeze({
    id: 'temporal_izquierdo',
    labelIndex: 6,
    name: 'Hueso Temporal Izquierdo',
    latin: 'Os temporale sinistrum',
    compartment: 'base_craneo',
    colorHex: '#ec4899',
    huTypical: '700 a 1800 UH (cápsula ótica muy densa)',
    difficulty: 2,
    description:
      'Hueso lateral izquierdo de la base craneal que alberga el oído interno, la carótida intrapetrosa, la apófisis mastoides izquierda y la articulación temporomandibular izquierda.',
    ctLandmarks:
      'Se identifica lateral al clivus y posterior al ala mayor del esfenoides izquierda, con la arcada cigomática proyectándose hacia adelante hacia el cigomático izquierdo.',
    clinicalPearl:
      'La apófisis estiloides y las celdillas mastoideas izquierdas sirven como reparo clave para localizar la vena yugular interna y el trayecto del nervio facial.',
    clue: 'Hueso petromastoideo del lado izquierdo con el conducto auditivo y fosa mandibular.',
    explodeOffset: Object.freeze([0.26, -0.02, -0.04]),
  }),
  Object.freeze({
    id: 'esfenoides',
    labelIndex: 7,
    name: 'Hueso Esfenoides',
    latin: 'Os sphenoidale',
    compartment: 'base_craneo',
    colorHex: '#facc15',
    huTypical: '500 a 1400 UH (senos neumatizados en su cuerpo)',
    difficulty: 2,
    description:
      'Hueso central en forma de mariposa que enlaza todos los huesos del cráneo; comprende el cuerpo con la silla turca y el seno esfenoidal, las alas mayores/menores y las apófisis pterigoides.',
    ctLandmarks:
      'Centro neurálgico de la fosa craneal media: por encima sostiene la silla turca, adelante limita la pared lateral de ambas órbitas y abajo se proyectan las láminas pterigoideas.',
    clinicalPearl:
      'Un nivel hidroaéreo dentro del seno esfenoidal tras un traumatismo craneoencefálico sugiere fractura de la base del cráneo hasta demostrar lo contrario.',
    clue: 'Hueso central en «alas de mariposa» que aloja la silla turca y el seno esfenoidal.',
    explodeOffset: Object.freeze([0, -0.04, 0.06]),
  }),
  Object.freeze({
    id: 'etmoides',
    labelIndex: 8,
    name: 'Hueso Etmoides',
    latin: 'Os ethmoidale',
    compartment: 'base_craneo',
    colorHex: '#fb7185',
    huTypical: '200 a 900 UH (láminas finas y celdillas aéreas)',
    difficulty: 3,
    description:
      'Hueso delicado e impar situado entre las órbitas, formado por la lámina cribosa horizontal, la crista galli, la lámina perpendicular del tabique y los laberintos etmoidales.',
    ctLandmarks:
      'Entre ambas cavidades orbitarias mediales, superior al tabique nasal y anterior al cuerpo esfenoidal; en cortes coronales y axiales resalta su patrón en panal de celdillas etmoidales.',
    clinicalPearl:
      'Su pared lateral orbitaria (lámina papirácea) es extremadamente delgada y constituye el sitio más frecuente de herniación de grasa orbitaria hacia los senos.',
    clue: 'Hueso esponjoso interorbitario con lámina cribosa y crista galli delante del esfenoides.',
    explodeOffset: Object.freeze([0, 0.04, 0.16]),
  }),
  Object.freeze({
    id: 'maxilar_derecho',
    labelIndex: 9,
    name: 'Maxilar Superior Derecho',
    latin: 'Maxilla dextra',
    compartment: 'macizo_facial',
    colorHex: '#22d3ee',
    huTypical: '400 a 1300 UH (hueso compacto y alvéolos dentarios)',
    difficulty: 2,
    description:
      'Hueso par central del macizo facial derecho que forma el piso de la órbita, la pared lateral nasal, el seno maxilar derecho, la bóveda palatina anterior y la arcada dental superior derecha.',
    ctLandmarks:
      'Se observa rodeando el amplio seno maxilar derecho, lateral a la abertura piriforme nasal, medial al hueso cigomático derecho y superior a la mandíbula.',
    clinicalPearl:
      'En traumatismos faciales, las líneas de fractura de Le Fort I, II y III atraviesan de forma característica los pilares maxilares y las apófisis pterigoides.',
    clue: 'Hueso facial anterior derecho que aloja el seno maxilar derecho y la arcada dentaria superior.',
    explodeOffset: Object.freeze([-0.14, -0.06, 0.24]),
  }),
  Object.freeze({
    id: 'maxilar_izquierdo',
    labelIndex: 10,
    name: 'Maxilar Superior Izquierdo',
    latin: 'Maxilla sinistra',
    compartment: 'macizo_facial',
    colorHex: '#06b6d4',
    huTypical: '400 a 1300 UH (hueso compacto y alvéolos dentarios)',
    difficulty: 2,
    description:
      'Hueso par izquierdo del tercio medio facial que contiene el seno maxilar izquierdo, forma el reborde infraorbitario y participa en el paladar duro.',
    ctLandmarks:
      'Simétrico al derecho pero al lado derecho de la imagen radiológica; debajo del piso orbitario izquierdo y en continuidad medial con la espina nasal anterior.',
    clinicalPearl:
      'La fractura en estallido («blow-out») del piso orbitario suele acompañarse de herniación inferior hacia el techo del seno maxilar con signo de la gota pendiente.',
    clue: 'Pilar del tercio medio facial izquierdo alrededor del seno maxilar homolateral.',
    explodeOffset: Object.freeze([0.14, -0.06, 0.24]),
  }),
  Object.freeze({
    id: 'cigomatico_derecho',
    labelIndex: 11,
    name: 'Cigomático (Malar) Derecho',
    latin: 'Os zygomaticum dextrum',
    compartment: 'macizo_facial',
    colorHex: '#fb923c',
    huTypical: '550 a 1400 UH (hueso cortical robusto)',
    difficulty: 2,
    description:
      'Hueso par que conforma la prominencia de la mejilla derecha, la pared y suelo inferolateral de la órbita derecha y la mitad anterior del arco cigomático.',
    ctLandmarks:
      'En axial forma el contrafuerte lateral del pómulo derecho articulándose mediante sutura cigomaticofrontal superiormente y temporal hacia atrás.',
    clinicalPearl:
      'La fractura en trípode del complejo cigomaticomaxilar rompe simultáneamente el arco cigomático, el reborde infraorbitario y la sutura cigomaticofrontal.',
    clue: 'Hueso prominente del pómulo derecho entre el maxilar y la apófisis cigomática del temporal.',
    explodeOffset: Object.freeze([-0.24, -0.04, 0.18]),
  }),
  Object.freeze({
    id: 'cigomatico_izquierdo',
    labelIndex: 12,
    name: 'Cigomático (Malar) Izquierdo',
    latin: 'Os zygomaticum sinistrum',
    compartment: 'macizo_facial',
    colorHex: '#f97316',
    huTypical: '550 a 1400 UH (hueso cortical robusto)',
    difficulty: 2,
    description:
      'Hueso malar izquierdo que integra el ángulo inferolateral de la órbita izquierda y completa el puente del arco cigomático lateral izquierdo.',
    ctLandmarks:
      'Lateral al seno maxilar izquierdo, formando un arco óseo subcutáneo fácil de seguir en reconstrucciones axiales y 3D.',
    clinicalPearl:
      'El hundimiento del arco cigomático puede comprimir la apófisis coronoides mandibular al abrir la boca causando trismo mecánico.',
    clue: 'Hueso malar izquierdo que forma la esquina externa de la órbita homolateral.',
    explodeOffset: Object.freeze([0.24, -0.04, 0.18]),
  }),
  Object.freeze({
    id: 'huesos_nasales',
    labelIndex: 13,
    name: 'Huesos Propios Nasales',
    latin: 'Ossa nasalia',
    compartment: 'macizo_facial',
    colorHex: '#fde047',
    huTypical: '350 a 1100 UH (láminas corticales anteriores)',
    difficulty: 2,
    description:
      'Par de pequeñas láminas óseas rectangulares unidas en la línea media por debajo de la sutura frontonasal para formar el puente óseo de la nariz.',
    ctLandmarks:
      'En el extremo más anterior superior del macizo facial, inmediatamente inferiores al hueso frontal y mediales a las apófisis frontales de ambos maxilares.',
    clinicalPearl:
      'Constituyen los huesos faciales más frecuentemente fracturados en traumatismos directos; es fundamental distinguir las suturas nasomaxilares normales de trazos agudos.',
    clue: 'Pequeño techo óseo piramidal del puente de la nariz debajo de la glabela.',
    explodeOffset: Object.freeze([0, 0.04, 0.30]),
  }),
  Object.freeze({
    id: 'palatinos_vomer',
    labelIndex: 14,
    name: 'Palatinos, Vómer y Cornetes',
    latin: 'Ossa palatina, vomer et conchae',
    compartment: 'macizo_facial',
    colorHex: '#c084fc',
    huTypical: '250 a 1000 UH (láminas delgadas profundos)',
    difficulty: 3,
    description:
      'Complejo óseo posterior del paladar duro y cavidad nasal profunda formado por el vómer (tabique posterior), ambos palatinos y los cornetes nasales inferiores.',
    ctLandmarks:
      'Se sitúa posterior a los maxilares y anterior a las apófisis pterigoides del esfenoides, dividiendo las coanas y sosteniendo la mucosa nasal inferior.',
    clinicalPearl:
      'La desviación del vómer o las fracturas sagitales del paladar se evalúan con precisión en cortes coronales y axiales finos con ventana ósea.',
    clue: 'Complejo profundo de láminas finas que forman el tabique nasal inferior y el paladar posterior.',
    explodeOffset: Object.freeze([0, -0.06, 0.14]),
  }),
  Object.freeze({
    id: 'mandibula',
    labelIndex: 15,
    name: 'Mandíbula',
    latin: 'Mandibula',
    compartment: 'macizo_facial',
    colorHex: '#fef08a',
    huTypical: '700 a 1800 UH (cortical muy gruesa en sínfisis y ramas)',
    difficulty: 1,
    description:
      'Hueso impar móvil e inferior del macizo facial compuesto por cuerpo en herradura y dos ramas ascendentes con cóndilo articular y apófisis coronoides.',
    ctLandmarks:
      'Reconocible en el tercio facial inferior por el conducto dentario inferior y los cóndilos articulando en ambas fosas mandibulares del temporal.',
    clinicalPearl:
      'Debido a su geometría en anillo junto a la base craneal, más de la mitad de las fracturas mandibulares son bilaterales (p. ej. cuerpo + cóndilo contralateral).',
    clue: 'Único hueso móvil del cráneo en forma de herradura articulado con ambos temporales.',
    explodeOffset: Object.freeze([0, -0.22, 0.20]),
  }),
  Object.freeze({
    id: 'vertebra_c1',
    labelIndex: 16,
    name: 'Atlas (C1)',
    latin: 'Atlas (Vertebra cervicalis I)',
    compartment: 'columna_cervical',
    colorHex: '#a78bfa',
    huTypical: '450 a 1300 UH (arcos y masas laterales)',
    difficulty: 1,
    description:
      'Primera vértebra cervical en anillo óseo sin cuerpo vertebral ni apófisis espinosa; sostiene el peso craneal articulando con los cóndilos occipitales y rodea la apófisis odontoides.',
    ctLandmarks:
      'Anillo ovalado inmediatamente debajo del foramen magno rodeando la odontoides de C2; muestra tubérculo anterior, masas laterales y agujeros transversos para las arterias vertebrales.',
    clinicalPearl:
      'La fractura en estallido del anillo de C1 (fractura de Jefferson) por carga axial separa lateralmente sus masas laterales respecto a C2 en la vista coronal.',
    clue: 'Anillo óseo sin cuerpo vertebral directamente debajo del occipital que abraza la odontoides.',
    explodeOffset: Object.freeze([0, -0.06, -0.10]),
  }),
  Object.freeze({
    id: 'vertebra_c2',
    labelIndex: 17,
    name: 'Axis (C2)',
    latin: 'Axis (Vertebra cervicalis II)',
    compartment: 'columna_cervical',
    colorHex: '#818cf8',
    huTypical: '450 a 1300 UH (odontoides cortical densa)',
    difficulty: 1,
    description:
      'Segunda vértebra cervical caracterizada por la apófisis odontoides («diente») que asciende dentro del arco anterior del atlas permitiendo la rotación cefálica.',
    ctLandmarks:
      'En reconstrucciones sagitales y coronales resalta su odontoides vertical centrada detrás del arco anterior de C1 con un intervalo atlantodental normal < 3 mm en adultos.',
    clinicalPearl:
      'Las fracturas de odontoides tipo II (base del diente) presentan alto riesgo de seudoartrosis; la fractura del ahorcado compromete bilateralmente la pars interarticularis de C2.',
    clue: 'Segunda vértebra cervical con su diente o apófisis odontoides proyectada hacia el atlas.',
    explodeOffset: Object.freeze([0, -0.10, -0.12]),
  }),
  Object.freeze({
    id: 'vertebra_c3',
    labelIndex: 18,
    name: 'Vértebra Cervical C3',
    latin: 'Vertebra cervicalis III (C3)',
    compartment: 'columna_cervical',
    colorHex: '#60a5fa',
    huTypical: '400 a 1250 UH (cuerpo y arco subaxial)',
    difficulty: 2,
    description:
      'Primera vértebra cervical subaxial típica, con cuerpo pequeño ovalado, apófisis unciformes, agujeros transversos y apófisis espinosa bífida.',
    ctLandmarks:
      'Situada inmediatamente inferior al cuerpo de C2 y al nivel del hueso hioides y ángulo mandibular, formando el segmento superior de la lordosis cervical.',
    clinicalPearl:
      'Es crucial comprobar la alineación continua de las 4 líneas cervicales (vertebral anterior, vertebral posterior, espinolaminar y puntas espinosas) en el plano sagital.',
    clue: 'Primera vértebra subaxial típica situada inmediatamente por debajo del axis.',
    explodeOffset: Object.freeze([0, -0.14, -0.14]),
  }),
  Object.freeze({
    id: 'vertebra_c4',
    labelIndex: 19,
    name: 'Vértebra Cervical C4',
    latin: 'Vertebra cervicalis IV (C4)',
    compartment: 'columna_cervical',
    colorHex: '#38bdf8',
    huTypical: '400 a 1250 UH (cuerpo, pedículos y láminas)',
    difficulty: 2,
    description:
      'Vértebra subaxial media ubicada aproximadamente al nivel de la bifurcación carotídea y el borde superior del cartílago tiroides.',
    ctLandmarks:
      'Entre C3 y C5; su canal vertebral triangular es amplio y sus agujeros transversos conducen la arteria vertebral en ambos lados del cuerpo.',
    clinicalPearl:
      'Las lesiones de médula espinal a nivel C3–C4 pueden comprometer los nervios frénicos y la ventilación espontánea del diafragma.',
    clue: 'Vértebra cervical subaxial media entre C3 y C5 al nivel de la bifurcación carotídea.',
    explodeOffset: Object.freeze([0, -0.18, -0.16]),
  }),
  Object.freeze({
    id: 'vertebra_c5',
    labelIndex: 20,
    name: 'Vértebra Cervical C5',
    latin: 'Vertebra cervicalis V (C5)',
    compartment: 'columna_cervical',
    colorHex: '#2dd4bf',
    huTypical: '400 a 1250 UH (mayor estrés biomecánico flexural)',
    difficulty: 2,
    description:
      'Vértebra cervical inferior en el vértice de la lordosis cervical, con apófisis espinosa corta bífida y carillas articulares oblicuas orientadas a ~45°.',
    ctLandmarks:
      'Centro de la columna cervical inferior; sus agujeros intervertebrales y articulaciones uncovertebrales se visualizan nítidamente en axial y coronal.',
    clinicalPearl:
      'C5–C6 es el segmento más móvil de la columna subaxial y el asiento más frecuente de espondilosis cervical, hernias discales y subluxaciones en flexión.',
    clue: 'Vértebra en el ápex de la lordosis cervical baja, entre C4 y C6.',
    explodeOffset: Object.freeze([0, -0.22, -0.18]),
  }),
  Object.freeze({
    id: 'vertebra_c6',
    labelIndex: 21,
    name: 'Vértebra Cervical C6',
    latin: 'Vertebra cervicalis VI (C6)',
    compartment: 'columna_cervical',
    colorHex: '#4ade80',
    huTypical: '400 a 1250 UH (tubérculo carotídeo prominente)',
    difficulty: 3,
    description:
      'Penúltima vértebra cervical cuyo tubérculo anterior prominente (tubérculo de Chassaignac) sirve como referencia palpable frente al cartílago cricoides y donde la arteria vertebral penetra en el foramen transverso.',
    ctLandmarks:
      'Nivel de transición cricotraqueal y esofágica superior, inmediatamente superior a C7; cuerpo más ancho en el plano transverso.',
    clinicalPearl:
      'El agujero transverso de C6 marca habitualmente la entrada de la arteria vertebral en el canal óseo tras su trayecto V1 desde la subclavia.',
    clue: 'Penúltima vértebra cervical con el tubérculo carotídeo de Chassaignac frente al cricoides.',
    explodeOffset: Object.freeze([0, -0.26, -0.20]),
  }),
  Object.freeze({
    id: 'vertebra_c7',
    labelIndex: 22,
    name: 'Vértebra Prominente (C7)',
    latin: 'Vertebra prominens (C7)',
    compartment: 'columna_cervical',
    colorHex: '#f43f5e',
    huTypical: '450 a 1350 UH (apófisis espinosa larga no bífida)',
    difficulty: 2,
    description:
      'Séptima y última vértebra cervical; posee una apófisis espinosa larga, horizontal y no bifurcada que marca la transición cervicotorácica.',
    ctLandmarks:
      'En el extremo inferior del volumen, coronando T1 y el opérculo torácico; su espinosa prominente sobresale posteriormente con mayor longitud que C3–C6.',
    clinicalPearl:
      'Una radiografía o TAC cervical incompleta que no incluya la unión C7–T1 es insuficiente para descartar traumatismo cervical grave (fractura de paleador en la espinosa de C7).',
    clue: 'Última vértebra cervical de transición cervicotorácica con la espinosa más larga y no bífida.',
    explodeOffset: Object.freeze([0, -0.30, -0.22]),
  }),
]);

export const LOWER_LIMB_COMPARTMENTS = Object.freeze({
  cadera_muslo: Object.freeze({
    id: 'cadera_muslo',
    name: 'Cadera, Muslo y Rodilla',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  pierna: Object.freeze({
    id: 'pierna',
    name: 'Pierna (Tibia y Peroné)',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  tarso: Object.freeze({
    id: 'tarso',
    name: 'Tarso (Retropié y Mediopié)',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
  metatarso: Object.freeze({
    id: 'metatarso',
    name: 'Metatarso (1.º–5.º)',
    color: '#34d399',
    accent: '#6ee7b7',
  }),
  falanges_pie: Object.freeze({
    id: 'falanges_pie',
    name: 'Falanges del Pie (1.º–5.º)',
    color: '#f472b6',
    accent: '#f9a8d4',
  }),
});

export const LOWER_LIMB_WINDOWS = Object.freeze({
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    shortLabel: 'Hueso',
    ww: 2000,
    wl: 450,
  }),
  joint: Object.freeze({
    id: 'joint',
    label: 'Articular',
    shortLabel: 'Articular',
    ww: 1500,
    wl: 350,
  }),
  muscle: Object.freeze({
    id: 'muscle',
    label: 'Músculo',
    shortLabel: 'Músculo',
    ww: 350,
    wl: 50,
  }),
  soft: Object.freeze({
    id: 'soft',
    label: 'Blandas',
    shortLabel: 'Blandas',
    ww: 400,
    wl: 40,
  }),
});

export const LOWER_LIMB_ORGANS = Object.freeze([
  Object.freeze({
    id: 'coxal',
    labelIndex: 1,
    name: 'Hueso Coxal Derecho',
    latin: 'Os coxae dextrum',
    compartment: 'cadera_muslo',
    colorHex: '#f59e0b',
    huTypical: '350 a 1200 UH (cortical y esponjosa pélvica)',
    difficulty: 1,
    description:
      'Hueso plano e irregular de la cintura pélvica derecha resultante de la fusión de ilion, isquion y pubis alrededor del acetábulo.',
    ctLandmarks:
      'Corona superior del volumen: cresta ilíaca lateral, espina ilíaca anterosuperior, rama iliopubiana, isquion posterior y copa acetabular abrazando la cabeza femoral.',
    clinicalPearl:
      'En trauma pélvico y acetabular, la TAC axial con reconstrucciones MPR identifica fragmentos intraarticulares y trazos en columnas anterior y posterior de Judet-Letournel.',
    clue: 'Hueso de la hemipelvis derecha que forma el acetábulo donde encaja la cabeza del fémur.',
    explodeOffset: Object.freeze([-0.14, 0.14, 0.0]),
  }),
  Object.freeze({
    id: 'femur',
    labelIndex: 2,
    name: 'Fémur Derecho',
    latin: 'Femur dextrum',
    compartment: 'cadera_muslo',
    colorHex: '#eab308',
    huTypical: '450 a 1450 UH (diáfisis cortical muy gruesa)',
    difficulty: 1,
    description:
      'Hueso largo más voluminoso y resistente del cuerpo; comprende cabeza, cuello anatómico, trocánteres mayor y menor, diáfisis cilíndrica y cóndilos femorales distales.',
    ctLandmarks:
      'Se extiende desde el acetábulo hasta los cóndilos medial y lateral sobre la meseta tibial, con canal medular adiposo central rodeado por gruesa cortical diafisaria.',
    clinicalPearl:
      'La relación entre los cóndilos femorales posteriores y la línea epicondílea es referencia obligada para medir la versión femoral y alinear prótesis de rodilla.',
    clue: 'Hueso único y más largo del muslo derecho desde la cadera hasta los cóndilos de la rodilla.',
    explodeOffset: Object.freeze([-0.08, 0.04, 0.04]),
  }),
  Object.freeze({
    id: 'rotula',
    labelIndex: 3,
    name: 'Rótula (Patela) Derecha',
    latin: 'Patella dextra',
    compartment: 'cadera_muslo',
    colorHex: '#fef08a',
    huTypical: '400 a 1150 UH (mayor hueso sesamoideo)',
    difficulty: 1,
    description:
      'Mayor hueso sesamoideo del organismo, triangular de vértice inferior, incluido en el tendón del cuádriceps delante de la tróclea femoral.',
    ctLandmarks:
      'En corte axial se proyecta estrictamente anterior a los cóndilos femorales; su carilla lateral es más amplia que la medial.',
    clinicalPearl:
      'Las fracturas transversas de rótula con desplazamiento > 2–3 mm alteran el aparato extensor y requieren osteosíntesis con banda de tensión.',
    clue: 'Hueso sesamoideo triangular situado delante de la articulación de la rodilla.',
    explodeOffset: Object.freeze([-0.04, 0.0, 0.24]),
  }),
  Object.freeze({
    id: 'tibia',
    labelIndex: 4,
    name: 'Tibia Derecha',
    latin: 'Tibia dextra',
    compartment: 'pierna',
    colorHex: '#38bdf8',
    huTypical: '450 a 1400 UH (meseta y diáfisis triangular)',
    difficulty: 1,
    description:
      'Hueso largo medial y principal soporte de carga de la pierna derecha; incluye los platillos tibiales, eminencia intercondílea, diáfisis prismática triangular, pilón tibial y maléolo medial.',
    ctLandmarks:
      'Medial al peroné en toda la pierna; en tobillo desciende internamente como maléolo medial y su techo horizontal (plafón tibial) articula sobre la tróclea del astrágalo.',
    clinicalPearl:
      'La clasificación de Schatzker para fracturas de meseta tibial exige evaluación en TAC para cuantificar el hundimiento del platillo y planificar elevación e injerto.',
    clue: 'Hueso grueso e interno de la pierna que soporta la carga desde la rodilla hasta el maléolo medial.',
    explodeOffset: Object.freeze([0.06, -0.06, 0.04]),
  }),
  Object.freeze({
    id: 'perone',
    labelIndex: 5,
    name: 'Peroné (Fíbula) Derecho',
    latin: 'Fibula dextra',
    compartment: 'pierna',
    colorHex: '#06b6d4',
    huTypical: '400 a 1300 UH (cortical delgada estilizada)',
    difficulty: 1,
    description:
      'Hueso largo y delgado situado lateralmente en la pierna derecha; se articula con la tibia en las sindesmosis tibioperoneas proximal y distal y forma el maléolo lateral del tobillo.',
    ctLandmarks:
      'Más lateral y posterior respecto a la tibia en corte axial; su extremo distal desciende más que el maléolo tibial formando la pared externa de la mortaja tibioperoneoastragalina.',
    clinicalPearl:
      'La abertura de la sindesmosis tibioperonea distal o el desplazamiento del maléolo lateral altera la congruencia de la mortaja del tobillo incluso con mínimos milímetros.',
    clue: 'Hueso delgado y externo (lateral) de la pierna que culmina abajo en el maléolo lateral.',
    explodeOffset: Object.freeze([-0.18, -0.06, -0.02]),
  }),
  Object.freeze({
    id: 'astragalo',
    labelIndex: 6,
    name: 'Astrágalo (Talus) Derecho',
    latin: 'Talus dexter',
    compartment: 'tarso',
    colorHex: '#a78bfa',
    huTypical: '350 a 1100 UH (tróclea cubierta por cartílago)',
    difficulty: 2,
    description:
      'Hueso clave del retropié sin inserciones musculares que transmite todo el peso corporal desde la mortaja tibioperonea hacia el calcáneo (inferiormente) y el navicular (anteriormente).',
    ctLandmarks:
      'Encajado entre ambos maléolos en superior, sobre las carillas subtalares del calcáneo en inferior y detrás del hueso navicular en anterior.',
    clinicalPearl:
      'Las fracturas del cuello astragalino con luxación (Hawkins III–IV) presentan elevado riesgo de necrosis avascular del cuerpo astragalino por vascularización retrógrada.',
    clue: 'Hueso superior del tarso que encaja dentro de la pinza bimaleolar del tobillo.',
    explodeOffset: Object.freeze([0.02, -0.10, 0.0]),
  }),
  Object.freeze({
    id: 'calcaneo',
    labelIndex: 7,
    name: 'Calcáneo Derecho',
    latin: 'Calcaneus dexter',
    compartment: 'tarso',
    colorHex: '#c084fc',
    huTypical: '250 a 950 UH (esponjosa trabecular densa bajo corteza)',
    difficulty: 1,
    description:
      'Mayor hueso del pie que forma la prominencia posterior del talón, sostiene al astrágalo mediante el sustentaculum tali y articula anteriormente con el cuboides.',
    ctLandmarks:
      'En el extremo más posterior e inferior del pie; debajo de la articulación subtalar, con trabéculas óseas orientadas según líneas de carga plantar y tuberosidad posterior.',
    clinicalPearl:
      'La clasificación de Sanders en TAC coronal clasifica las fracturas intraarticulares del calcáneo según el número y desplazamiento de trazos en la carilla subtalar posterior.',
    clue: 'Hueso voluminoso del talón situado debajo del astrágalo en la parte posterior del pie.',
    explodeOffset: Object.freeze([-0.02, -0.18, -0.16]),
  }),
  Object.freeze({
    id: 'navicular',
    labelIndex: 8,
    name: 'Navicular (Escafoides Tarsiano)',
    latin: 'Os naviculare dextrum',
    compartment: 'tarso',
    colorHex: '#818cf8',
    huTypical: '350 a 1050 UH (forma de bote medial)',
    difficulty: 2,
    description:
      'Hueso en forma de barquilla del mediopié medial, interpuesto entre la cabeza del astrágalo por detrás y las tres cuñas (cuneiformes) por delante.',
    ctLandmarks:
      'Borde medial del mediopié, anterior a la cabeza astragalina y medial al hueso cuboides.',
    clinicalPearl:
      'Las fracturas por estrés del tercio central avascular del navicular son características en deportistas corredores y pueden pasar inadvertidas en radiografía simple.',
    clue: 'Hueso en media luna de la columna medial del tarso, entre el astrágalo y las cuñas.',
    explodeOffset: Object.freeze([0.08, -0.12, 0.12]),
  }),
  Object.freeze({
    id: 'cuboides',
    labelIndex: 9,
    name: 'Cuboides Derecho',
    latin: 'Os cuboideum dextrum',
    compartment: 'tarso',
    colorHex: '#6366f1',
    huTypical: '300 a 1000 UH (columna lateral del mediopié)',
    difficulty: 2,
    description:
      'Hueso cúbico del borde lateral del tarso que articula con el calcáneo atrás, el cuneiforme lateral y navicular medialmente, y los metatarsianos 4.º y 5.º delante.',
    ctLandmarks:
      'Columnata externa del mediopié entre la apófisis anterior del calcáneo y las bases de los dos últimos metatarsianos; más lateral que el navicular y las cuñas.',
    clinicalPearl:
      'El aplastamiento en cascanueces («nutcracker») del cuboides ocurre por abducción forzada del antepié contra el calcáneo y requiere restaurar la longitud de la columna lateral.',
    clue: 'Hueso cúbico del borde lateral del mediopié delante del calcáneo y detrás del 4.º y 5.º metatarsianos.',
    explodeOffset: Object.freeze([-0.14, -0.14, 0.10]),
  }),
  Object.freeze({
    id: 'cuneiforme_medial',
    labelIndex: 10,
    name: 'Cuneiforme Medial (1.ª Cuña)',
    latin: 'Os cuneiforme mediale dextrum',
    compartment: 'tarso',
    colorHex: '#e879f9',
    huTypical: '350 a 1050 UH (cuña tarsiana mayor)',
    difficulty: 2,
    description:
      'Mayor de las tres cuñas del tarso, situada en el borde medial anterior al navicular y proximal a la base del primer metatarsiano.',
    ctLandmarks:
      'Extremo más interno del mediopié distal; unido lateralmente al cuneiforme intermedio y a la base del 2.º metatarsiano en la articulación de Lisfranc.',
    clinicalPearl:
      'La diastasis > 2 mm entre el cuneiforme medial y la base del 2.º metatarsiano en TAC indica rotura del ligamento de Lisfranc.',
    clue: 'Cuña tarsiana más grande y medial, inmediatamente detrás del primer metatarsiano.',
    explodeOffset: Object.freeze([0.12, -0.14, 0.18]),
  }),
  Object.freeze({
    id: 'cuneiforme_intermedio',
    labelIndex: 11,
    name: 'Cuneiforme Intermedio (2.ª Cuña)',
    latin: 'Os cuneiforme intermedium dextrum',
    compartment: 'tarso',
    colorHex: '#d946ef',
    huTypical: '350 a 1050 UH (menor de las tres cuñas)',
    difficulty: 3,
    description:
      'Hueso en cuña más pequeño del mediopié, encajado entre los cuneiformes medial y lateral, proximal a la base empotrada del 2.º metatarsiano.',
    ctLandmarks:
      'En posición central dentro de la fila distal del tarso entre la 1.ª y 3.ª cuña; forma el nicho («mortaja») donde se enclava la base del 2.º metatarsiano.',
    clinicalPearl:
      'Su menor profundidad anteroposterior respecto a sus vecinos crea la mortaja ósea estabilizadora clave de la articulación tarsometatarsiana de Lisfranc.',
    clue: 'Cuña más pequeña situada justo entre el cuneiforme medial y el lateral.',
    explodeOffset: Object.freeze([0.02, -0.14, 0.20]),
  }),
  Object.freeze({
    id: 'cuneiforme_lateral',
    labelIndex: 12,
    name: 'Cuneiforme Lateral (3.ª Cuña)',
    latin: 'Os cuneiforme laterale dextrum',
    compartment: 'tarso',
    colorHex: '#a855f7',
    huTypical: '350 a 1050 UH (fila distal lateral de cuñas)',
    difficulty: 3,
    description:
      'Cuña externa de la segunda fila tarsiana situada entre el cuneiforme intermedio medialmente y el cuboides lateralmente, frente al tercer metatarsiano.',
    ctLandmarks:
      'Adyacente medial al hueso cuboides y proximal a la base del 3.er metatarsiano sobre la cara anterior del navicular.',
    clinicalPearl:
      'Las avulsiones del borde lateral del cuneiforme lateral o bases metatarsianas vecinas son signos sutiles en TAC de lesión compleja del mediopié.',
    clue: 'Tercera cuña situada entre la 2.ª cuña y el cuboides, detrás del 3.er metatarsiano.',
    explodeOffset: Object.freeze([-0.06, -0.14, 0.18]),
  }),
  Object.freeze({
    id: 'metatarsiano_1',
    labelIndex: 13,
    name: '1.er Metatarsiano Derecho',
    latin: 'Os metatarsi I dextrum',
    compartment: 'metatarso',
    colorHex: '#34d399',
    huTypical: '400 a 1300 UH (el más corto y grueso)',
    difficulty: 1,
    description:
      'Primer rayo largo del pie: el más corto, robusto y ancho del metatarso; articula proximalmente con el cuneiforme medial y distalmente apoya sobre ambos huesos sesamoideos del hallux.',
    ctLandmarks:
      'Borde medial (interno) del antepié, grueso en cortes transversales y acompañado inferiormente en su cabeza por dos sesamoideos plantares.',
    clinicalPearl:
      'Soporta alrededor del doble de carga respecto a los metatarsianos menores; el aumento patológico del ángulo intermetatarsiano M1–M2 define el hallux valgus.',
    clue: 'Metatarsiano medial más corto y robusto correspondiente al primer dedo (hallux).',
    explodeOffset: Object.freeze([0.16, -0.18, 0.24]),
  }),
  Object.freeze({
    id: 'metatarsiano_2',
    labelIndex: 14,
    name: '2.º Metatarsiano Derecho',
    latin: 'Os metatarsi II dextrum',
    compartment: 'metatarso',
    colorHex: '#10b981',
    huTypical: '400 a 1300 UH (eje más largo y empotrado)',
    difficulty: 2,
    description:
      'Hueso más largo del metatarso cuya base encaja profundamente entre el cuneiforme medial y lateral articulando principalmente con el cuneiforme intermedio.',
    ctLandmarks:
      'Segundo rayo desde medial; su base retrocede proximalmente formando la piedra angular anatómica del complejo de Lisfranc.',
    clinicalPearl:
      'Por su longitud y rigidez proximal es el asiento más común de fracturas de estrés («fractura de marcha») en reclutas y corredores.',
    clue: 'Metatarsiano más largo cuya base encaja como piedra angular entre las cuñas.',
    explodeOffset: Object.freeze([0.08, -0.18, 0.26]),
  }),
  Object.freeze({
    id: 'metatarsiano_3',
    labelIndex: 15,
    name: '3.er Metatarsiano Derecho',
    latin: 'Os metatarsi III dextrum',
    compartment: 'metatarso',
    colorHex: '#2dd4bf',
    huTypical: '400 a 1300 UH (rayo central del antepié)',
    difficulty: 2,
    description:
      'Metatarsiano central del pie derecho que articula proximalmente con el cuneiforme lateral y distalmente con la falange proximal del tercer dedo.',
    ctLandmarks:
      'Rayo intermedio situado entre el 2.º y el 4.º metatarsianos; su diáfisis delgada se observa alineada con el eje central del antepié.',
    clinicalPearl:
      'Las fracturas múltiples de cuello metatarsiano de M2–M4 sin reducción pueden generar metatarsalgia por transferencia crónica de carga plantar.',
    clue: 'Metatarsiano central derecho articulado proximalmente con el cuneiforme lateral.',
    explodeOffset: Object.freeze([0.0, -0.18, 0.26]),
  }),
  Object.freeze({
    id: 'metatarsiano_4',
    labelIndex: 16,
    name: '4.º Metatarsiano Derecho',
    latin: 'Os metatarsi IV dextrum',
    compartment: 'metatarso',
    colorHex: '#14b8a6',
    huTypical: '400 a 1300 UH (rayo móvil lateral)',
    difficulty: 2,
    description:
      'Cuarto metatarsiano perteneciente a la columna lateral flexible del pie; articula proximalmente con la porción medial del cuboides.',
    ctLandmarks:
      'Ubicado entre el 3.er y 5.º metatarsianos; su alineación oblicua marca la transición hacia el arco transverso lateral del pie.',
    clinicalPearl:
      'A diferencia de la columna media rígida (M1–M3), la movilidad de M4 y M5 en la articulación cuboideometatarsiana permite adaptar el pie a terreno irregular.',
    clue: 'Cuarto hueso largo del antepié situado entre el 3.º y el 5.º metatarsianos.',
    explodeOffset: Object.freeze([-0.08, -0.18, 0.24]),
  }),
  Object.freeze({
    id: 'metatarsiano_5',
    labelIndex: 17,
    name: '5.º Metatarsiano Derecho',
    latin: 'Os metatarsi V dextrum',
    compartment: 'metatarso',
    colorHex: '#4ade80',
    huTypical: '400 a 1300 UH (apófisis estiloides lateral)',
    difficulty: 2,
    description:
      'Metatarsiano más lateral (externo) del pie; destaca su prominente tuberosidad proximal (apófisis estiloides) donde se inserta el tendón del peroneo corto.',
    ctLandmarks:
      'Borde más externo del antepié frente al cuboides; fácilmente identificable por la apófisis estiloides saliente hacia afuera en su base.',
    clinicalPearl:
      'Debe diferenciarse la fractura por avulsión de la tuberosidad (zona 1) de la fractura de Jones en la unión metafisodiafisaria (zona 2), propensa a seudoartrosis.',
    clue: 'Metatarsiano más externo con una llamativa tuberosidad basal lateral (apófisis estiloides).',
    explodeOffset: Object.freeze([-0.16, -0.18, 0.22]),
  }),
  Object.freeze({
    id: 'falanges_dedo_1',
    labelIndex: 18,
    name: 'Falanges del 1.er Dedo (Hallux)',
    latin: 'Phalanges hallucis dextri',
    compartment: 'falanges_pie',
    colorHex: '#f472b6',
    huTypical: '350 a 1150 UH (falange proximal y distal robustas)',
    difficulty: 1,
    description:
      'Conjunto de las dos únicas falanges (proximal y distal) del primer dedo o dedo gordo del pie derecho, mucho más gruesas que las de los dedos menores.',
    ctLandmarks:
      'En el extremo anteromedial más robusto del antepié, distales a la cabeza del primer metatarsiano.',
    clinicalPearl:
      'La articulación metatarsofalángica del hallux es el sitio clásico de artritis gotosa aguda y de hallux rigidus degenerativo con osteofitos dorsales.',
    clue: 'Las dos gruesas falanges del dedo gordo (hallux) en el extremo anterointerno del pie.',
    explodeOffset: Object.freeze([0.20, -0.22, 0.34]),
  }),
  Object.freeze({
    id: 'falanges_dedo_2',
    labelIndex: 19,
    name: 'Falanges del 2.º Dedo del Pie',
    latin: 'Phalanges digiti II pedis dextri',
    compartment: 'falanges_pie',
    colorHex: '#ec4899',
    huTypical: '300 a 1050 UH (proximal, media y distal)',
    difficulty: 3,
    description:
      'Cadena ósea de tres falanges (proximal, media y distal) correspondiente al segundo dedo del pie derecho, en continuidad con el 2.º metatarsiano.',
    ctLandmarks:
      'Segundo dedo desde el borde medial; frecuentemente alcanza la posición más anterior del pie en morfología griega.',
    clinicalPearl:
      'La hiperextensión metatarsofalángica y flexión interfalángica proximal de las falanges del 2.º dedo produce la deformidad en martillo asociada con sobrecarga de M2.',
    clue: 'Tres pequeñas falanges alineadas distalmente al 2.º metatarsiano, contiguas al hallux.',
    explodeOffset: Object.freeze([0.10, -0.22, 0.36]),
  }),
  Object.freeze({
    id: 'falanges_dedo_3',
    labelIndex: 20,
    name: 'Falanges del 3.er Dedo del Pie',
    latin: 'Phalanges digiti III pedis dextri',
    compartment: 'falanges_pie',
    colorHex: '#fb7185',
    huTypical: '300 a 1050 UH (proximal, media y distal)',
    difficulty: 3,
    description:
      'Tres falanges pequeñas (proximal, media y distal) del tercer dedo del pie derecho situadas inmediatamente distales a la cabeza del 3.er metatarsiano.',
    ctLandmarks:
      'Dedo central entre el 2.º y el 4.º dedo en la porción más anterior e inferior del estudio.',
    clinicalPearl:
      'Los traumatismos axiales directos o por aplastamiento suelen originar fracturas conminutas de la falange distal cuyo manejo suele ser conservador mediante sindactilia.',
    clue: 'Falanges del dedo central del pie situadas delante del 3.er metatarsiano.',
    explodeOffset: Object.freeze([0.0, -0.22, 0.36]),
  }),
  Object.freeze({
    id: 'falanges_dedo_4',
    labelIndex: 21,
    name: 'Falanges del 4.º Dedo del Pie',
    latin: 'Phalanges digiti IV pedis dextri',
    compartment: 'falanges_pie',
    colorHex: '#f43f5e',
    huTypical: '300 a 1050 UH (huesecillos cortos distales)',
    difficulty: 3,
    description:
      'Conjunto trifalángico (proximal, media y distal) del cuarto dedo del pie derecho, articulado con la cabeza del 4.º metatarsiano.',
    ctLandmarks:
      'Cuarto rayo desde medial, interpuesto entre el 3.er dedo y el 5.º dedo en el antepié distal lateral.',
    clinicalPearl:
      'La fusión o sinfalangismo de las falanges media y distal ocurre como variante anatómica fisiológica frecuente en los dedos laterales sin significado patológico.',
    clue: 'Falanges del penúltimo dedo del pie entre el dedo central y el quinto dedo.',
    explodeOffset: Object.freeze([-0.10, -0.22, 0.34]),
  }),
  Object.freeze({
    id: 'falanges_dedo_5',
    labelIndex: 22,
    name: 'Falanges del 5.º Dedo del Pie',
    latin: 'Phalanges digiti V pedis dextri',
    compartment: 'falanges_pie',
    colorHex: '#fb923c',
    huTypical: '300 a 1050 UH (dedo más pequeño y lateral)',
    difficulty: 2,
    description:
      'Falanges del quinto y más externo dedo del pie derecho (frecuentemente bifalángicas por fusión media-distal), distales al 5.º metatarsiano.',
    ctLandmarks:
      'Extremo más lateral (derecho anatómico) y distal del antepié en cortes axiales inferiores.',
    clinicalPearl:
      'La falange proximal del 5.º dedo es el dedo del pie más lesionado por golpes directos descalzo contra muebles («fractura del caminante nocturno»).',
    clue: 'Falanges del dedo pequeño en el extremo anteroexterno más lateral del pie.',
    explodeOffset: Object.freeze([-0.20, -0.22, 0.30]),
  }),
]);

export const UPPER_LIMB_COMPARTMENTS = Object.freeze({
  cintura_brazo: Object.freeze({
    id: 'cintura_brazo',
    name: 'Hombro y Brazo',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  antebrazo: Object.freeze({
    id: 'antebrazo',
    name: 'Antebrazo (Radio y Cúbito)',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  carpo: Object.freeze({
    id: 'carpo',
    name: 'Carpo (Muñeca — 8 Huesos)',
    color: '#a78bfa',
    accent: '#c4b5fd',
  }),
  metacarpo: Object.freeze({
    id: 'metacarpo',
    name: 'Metacarpo (1.º–5.º)',
    color: '#34d399',
    accent: '#6ee7b7',
  }),
  falanges_mano: Object.freeze({
    id: 'falanges_mano',
    name: 'Falanges de la Mano (1.º–5.º)',
    color: '#f472b6',
    accent: '#f9a8d4',
  }),
});

export const UPPER_LIMB_WINDOWS = Object.freeze({
  bone: Object.freeze({
    id: 'bone',
    label: 'Hueso',
    shortLabel: 'Hueso',
    ww: 2000,
    wl: 450,
  }),
  joint: Object.freeze({
    id: 'joint',
    label: 'Articular',
    shortLabel: 'Articular',
    ww: 1500,
    wl: 350,
  }),
  muscle: Object.freeze({
    id: 'muscle',
    label: 'Músculo',
    shortLabel: 'Músculo',
    ww: 350,
    wl: 50,
  }),
  soft: Object.freeze({
    id: 'soft',
    label: 'Blandas',
    shortLabel: 'Blandas',
    ww: 400,
    wl: 40,
  }),
});

export const UPPER_LIMB_ORGANS = Object.freeze([
  Object.freeze({
    id: 'clavicula',
    labelIndex: 1,
    name: 'Clavícula Izquierda',
    latin: 'Clavicula sinistra',
    compartment: 'cintura_brazo',
    colorHex: '#f59e0b',
    huTypical: '350 a 1200 UH (hueso en «S» subcutáneo)',
    difficulty: 1,
    description:
      'Hueso largo en forma de «S» itálica dispuesto horizontalmente en la parte anterosuperior del hombro izquierdo, articulando medialmente con el manubrio esternal y lateralmente con el acromion escapular.',
    ctLandmarks:
      'En los cortes axiales más superiores: extremidad esternal medial en contacto con la escotadura clavicular, diáfisis curvilínea anterior y extremidad acromial lateral.',
    clinicalPearl:
      'El tercio medio es el sitio más frecuente de fracturas claviculares (~80 %); la TAC con reconstrucción 3D define acortamiento e inminencia de lesión neurovascular subclavia en trazos conminutos.',
    clue: 'Hueso horizontal en «S» en el borde anterosuperior de la cintura escapular.',
    explodeOffset: Object.freeze([-0.08, 0.16, 0.14]),
  }),
  Object.freeze({
    id: 'escapula',
    labelIndex: 2,
    name: 'Escápula Izquierda',
    latin: 'Scapula sinistra',
    compartment: 'cintura_brazo',
    colorHex: '#fb923c',
    huTypical: '300 a 1100 UH (cuerpo laminar y cavidad glenoidea)',
    difficulty: 1,
    description:
      'Hueso plano triangular apoyado sobre la cara posterolateral de la parrilla costal superior izquierda; destaca por la espina escapular, el acromion, la apófisis coracoides y la cavidad glenoidea.',
    ctLandmarks:
      'Posterior al tórax y a la clavícula; su ángulo lateral forma la fosa glenoidea frente a la cabeza humeral, con el acromion superior y la coracoides proyectada hacia adelante.',
    clinicalPearl:
      'La TAC con sustracción digital de la cabeza humeral y reconstrucción 3D es el estándar para medir pérdida ósea glenoidea y fracturas intraarticulares tipo Ideberg.',
    clue: 'Hueso plano triangular posterior del hombro que porta el acromion y la cavidad glenoidea.',
    explodeOffset: Object.freeze([0.04, 0.14, -0.18]),
  }),
  Object.freeze({
    id: 'humero',
    labelIndex: 3,
    name: 'Húmero Izquierdo',
    latin: 'Humerus sinister',
    compartment: 'cintura_brazo',
    colorHex: '#facc15',
    huTypical: '400 a 1400 UH (cortical diafisaria gruesa)',
    difficulty: 1,
    description:
      'Único hueso largo del brazo izquierdo; comprende la cabeza esférica, cuellos anatómico y quirúrgico, tubérculos mayor y menor, diáfisis con surco radial, tróclea medial, cóndilo lateral y fosa olecraniana.',
    ctLandmarks:
      'Lateral a la escápula en la articulación glenohumeral, descendiendo verticalmente en el brazo hasta abrirse en los epicóndilos medial/lateral del codo.',
    clinicalPearl:
      'Las fracturas del cuello quirúrgico humeral amenazan al nervio axilar y la arteria circunfleja humeral posterior; en el tercio medio el riesgo corresponde al nervio radial en el surco espiral.',
    clue: 'Hueso largo único del brazo desde la cavidad glenoidea hasta la articulación del codo.',
    explodeOffset: Object.freeze([0.14, 0.04, 0.02]),
  }),
  Object.freeze({
    id: 'radio',
    labelIndex: 4,
    name: 'Radio Izquierdo',
    latin: 'Radius sinister',
    compartment: 'antebrazo',
    colorHex: '#38bdf8',
    huTypical: '400 a 1350 UH (cabeza radial y metáfisis distal)',
    difficulty: 1,
    description:
      'Hueso lateral del antebrazo izquierdo (lado del pulgar); presenta cabeza cilíndrica articular en el codo, cuello, tuberosidad bicipital y un extremo distal ancho con apófisis estiloides radial.',
    ctLandmarks:
      'En posición de pronación/reposo cruza oblicuamente hacia la cara lateral-radial de la muñeca, articulando distalmente de forma directa con el escafoides y el semilunar.',
    clinicalPearl:
      'Las fracturas del radio distal con angulación dorsal (Colles) o volar (Smith) requieren TAC para detectar escalones intraarticulares > 2 mm en las facetas escafoidea y semilunar.',
    clue: 'Hueso del antebrazo alineado distalmente con el lado del pulgar y el escafoides.',
    explodeOffset: Object.freeze([-0.08, -0.04, 0.10]),
  }),
  Object.freeze({
    id: 'cubito',
    labelIndex: 5,
    name: 'Cúbito (Ulna) Izquierdo',
    latin: 'Ulna sinistra',
    compartment: 'antebrazo',
    colorHex: '#06b6d4',
    huTypical: '400 a 1350 UH (olécranon denso y diáfisis)',
    difficulty: 1,
    description:
      'Hueso medial del antebrazo izquierdo; robusto proximalmente con el olécranon y la apófisis coronoides abrazando la tróclea humeral, y afinado distalmente en la cabeza cubital y apófisis estiloides.',
    ctLandmarks:
      'Posterior y medial en el codo (escotadura troclear), afinándose en sentido distal hacia el borde cubital (lado del meñique) de la articulación radiocubital distal.',
    clinicalPearl:
      'La TAC en fracturas complejas de codo evalúa con precisión la altura de la apófisis coronoides (clasificación de Regan-Morrey y O’Driscoll) para restaurar la estabilidad humerocubital.',
    clue: 'Hueso del antebrazo que forma la prominencia del olécranon en el codo y apunta hacia el meñique.',
    explodeOffset: Object.freeze([0.16, -0.04, -0.10]),
  }),
  Object.freeze({
    id: 'escafoides',
    labelIndex: 6,
    name: 'Escafoides Izquierdo',
    latin: 'Os scaphoideum sinistrum',
    compartment: 'carpo',
    colorHex: '#a78bfa',
    huTypical: '350 a 1100 UH (carpo proximal radial)',
    difficulty: 2,
    description:
      'Mayor hueso de la fila proximal del carpo en el borde radial (lateral), alargado y en forma de barca que puentea ambas hileras carpianas y articula con la carilla escafoidea del radio.',
    ctLandmarks:
      'En el extremo distal-radial del antebrazo, inmediatamente distal al radio, medial al trapecio/trapezoide y lateral al hueso semilunar.',
    clinicalPearl:
      'Por su irrigación retrógrada desde la rama dorsal de la arteria radial, las fracturas del polo proximal o cintura presentan alto riesgo de pseudoartrosis y necrosis avascular (previsible en TAC sagital).',
    clue: 'Hueso más grande de la fila proximal radial del carpo, bajo la estiloides del radio y la tabaquera anatómica.',
    explodeOffset: Object.freeze([-0.14, 0.02, 0.12]),
  }),
  Object.freeze({
    id: 'semilunar',
    labelIndex: 7,
    name: 'Semilunar Izquierdo',
    latin: 'Os lunatum sinistrum',
    compartment: 'carpo',
    colorHex: '#c084fc',
    huTypical: '350 a 1050 UH (media luna carpiana central)',
    difficulty: 2,
    description:
      'Hueso central de la fila proximal del carpo con silueta en media luna de concavidad distal, encajado entre el radio proximalmente y la cabeza del hueso grande distalmente.',
    ctLandmarks:
      'Entre el escafoides (lateral/radial) y el piramidal (medial/cubital) en la fila proximal, justo distal a la fosa semilunar del radio.',
    clinicalPearl:
      'Es el hueso implicado en las luxaciones perilunares (signo de la «taza de té derramada» en plano sagital) y en la osteonecrosis idiopática o enfermedad de Kienböck.',
    clue: 'Hueso en forma de media luna situado en el centro de la hilera proximal, entre escafoides y piramidal.',
    explodeOffset: Object.freeze([-0.02, 0.04, 0.06]),
  }),
  Object.freeze({
    id: 'piramidal',
    labelIndex: 8,
    name: 'Piramidal (Triquetro) Izquierdo',
    latin: 'Os triquetrum sinistrum',
    compartment: 'carpo',
    colorHex: '#818cf8',
    huTypical: '300 a 1000 UH (carpo proximal cubital)',
    difficulty: 3,
    description:
      'Hueso piramidal de la fila proximal del carpo en el lado cubital, que articula proximalmente con el complejo del fibrocartílago triangular y anteriormente soporta al hueso pisiforme.',
    ctLandmarks:
      'En el borde cubital de la muñeca, medial al semilunar, proximal al hueso ganchoso y posterior al pisiforme.',
    clinicalPearl:
      'Segundo hueso carpiano más fracturado tras el escafoides, habitualmente por avulsión cortical dorsal del ligamento radiotriquetral («dorsal chip fracture») visible en cortes axiales/sagitales.',
    clue: 'Hueso medial de la hilera proximal del carpo sobre cuya cara palmar se apoya el pisiforme.',
    explodeOffset: Object.freeze([0.14, 0.02, -0.02]),
  }),
  Object.freeze({
    id: 'pisiforme',
    labelIndex: 9,
    name: 'Pisiforme Izquierdo',
    latin: 'Os pisiforme sinistrum',
    compartment: 'carpo',
    colorHex: '#e879f9',
    huTypical: '280 a 950 UH (sesamoideo cubital palmar)',
    difficulty: 3,
    description:
      'Pequeño hueso redondeado con morfología de guisante incluido en el tendón del músculo flexor cubital del carpo; constituye el borde medial del canal de Guyon.',
    ctLandmarks:
      'Prominencia más palmar (anterior en la mano anatómica) y medial del carpo proximal, asentada directamente delante del piramidal.',
    clinicalPearl:
      'Forma junto al gancho del hueso ganchoso el canal de Guyon por donde discurren el nervio y la arteria cubitales; sus fracturas se detectan mejor en TAC axial.',
    clue: 'Pequeño hueso sesamoideo anterior (palmar) apoyado sobre el piramidal en el borde cubital.',
    explodeOffset: Object.freeze([0.18, 0.0, 0.22]),
  }),
  Object.freeze({
    id: 'trapecio',
    labelIndex: 10,
    name: 'Trapecio Izquierdo',
    latin: 'Os trapezium sinistrum',
    compartment: 'carpo',
    colorHex: '#6366f1',
    huTypical: '300 a 1050 UH (silla de montar para el pulgar)',
    difficulty: 2,
    description:
      'Hueso más lateral (radial) de la hilera distal del carpo, dotado de una carilla en silla de montar que permite la amplia oposición del primer metacarpiano (pulgar).',
    ctLandmarks:
      'Entre el polo distal del escafoides y la base del 1.º metacarpiano, lateral al trapezoide.',
    clinicalPearl:
      'La rizartrosis (artrosis trapecio-metacarpiana, clasificación de Eaton-Littler) y las fracturas del tubérculo del trapecio son causas clásicas de dolor en la base del pulgar.',
    clue: 'Hueso más radial de la fila distal del carpo que articula en silla de montar con el pulgar.',
    explodeOffset: Object.freeze([-0.18, -0.04, 0.14]),
  }),
  Object.freeze({
    id: 'trapezoide',
    labelIndex: 11,
    name: 'Trapezoide Izquierdo',
    latin: 'Os trapezoideum sinistrum',
    compartment: 'carpo',
    colorHex: '#8b5cf6',
    huTypical: '280 a 1000 UH (cuña carpiana del 2.º dedo)',
    difficulty: 3,
    description:
      'Menor hueso de la fila distal del carpo en forma de cuña de base dorsal, sólidamente encajado entre el trapecio, el hueso grande, el escafoides y la base del 2.º metacarpiano.',
    ctLandmarks:
      'En la hilera distal entre el trapecio (lateral) y el grande (medial), directamente proximal al 2.º metacarpiano.',
    clinicalPearl:
      'Es el hueso carpiano menos fracturado por estar protegido en mortaja; la TAC resulta esencial ante sospecha de luxación dorsal traumática del 2.º rayo carpometacarpiano.',
    clue: 'Hueso pequeño de la fila distal situado entre el trapecio y el grande, bajo el 2.º metacarpiano.',
    explodeOffset: Object.freeze([-0.08, -0.04, -0.06]),
  }),
  Object.freeze({
    id: 'grande',
    labelIndex: 12,
    name: 'Hueso Grande (Capitado) Izquierdo',
    latin: 'Os capitatum sinistrum',
    compartment: 'carpo',
    colorHex: '#a855f7',
    huTypical: '380 a 1150 UH (mayor hueso del carpo)',
    difficulty: 2,
    description:
      'Hueso central y de mayor tamaño de todo el carpo; su cabeza redondeada encaja en la concavidad distal del semilunar y el escafoides, y su base sostiene principalmente al 3.º metacarpiano.',
    ctLandmarks:
      'Eje central de la muñeca en la fila distal, flanqueado por el trapezoide en lateral y el ganchoso en medial, inmediatamente proximal al 3.º metacarpiano.',
    clinicalPearl:
      'En el síndrome escafocapitado de Fenton, un traumatismo de hiperextensión forzada fractura el escafoides junto al cuello del hueso grande con rotación de 180° del fragmento proximal.',
    clue: 'Mayor hueso del carpo situado en el centro exacto de la fila distal, alineado con el 3.º metacarpiano.',
    explodeOffset: Object.freeze([0.0, -0.06, 0.04]),
  }),
  Object.freeze({
    id: 'ganchoso',
    labelIndex: 13,
    name: 'Hueso Ganchoso (Hamatal) Izquierdo',
    latin: 'Os hamatum sinistrum',
    compartment: 'carpo',
    colorHex: '#d946ef',
    huTypical: '340 a 1080 UH (cuerpo y gancho palmar)',
    difficulty: 2,
    description:
      'Hueso más medial (cubital) de la fila distal del carpo, reconocible por su apófisis unciforme (gancho del ganchoso) proyectada palmarmente hacia el retináculo flexor y el canal de Guyon.',
    ctLandmarks:
      'Medial al hueso grande, distal al piramidal y proximal a las bases de los metacarpianos 4.º y 5.º.',
    clinicalPearl:
      'La fractura del gancho del ganchoso ocurre en deportes de raqueta, golf o bateo; suele pasar inadvertida en radiografías simples y se diagnostica con certeza en cortes axiales de TAC.',
    clue: 'Hueso medial de la fila distal del carpo caracterizado por su gancho palmar bajo el 4.º y 5.º metacarpiano.',
    explodeOffset: Object.freeze([0.14, -0.06, 0.14]),
  }),
  Object.freeze({
    id: 'metacarpiano_1',
    labelIndex: 14,
    name: '1.º Metacarpiano (Pulgar) Izquierdo',
    latin: 'Os metacarpale I sinistrum',
    compartment: 'metacarpo',
    colorHex: '#34d399',
    huTypical: '350 a 1200 UH (diáfisis corta robusta y móvil)',
    difficulty: 1,
    description:
      'Metacarpiano más corto, grueso y rotado del pulgar izquierdo; articula proximalmente en silla de montar con el trapecio y distalmente con la falange proximal del pulgar.',
    ctLandmarks:
      'Borde más lateral (radial) y anterior de la palma, divergente respecto a los cuatro metacarpianos largos.',
    clinicalPearl:
      'La fractura-luxación de Bennett (trazo intraarticular oblicuo volar en la base) y la de Rolando (conminuta en T/Y) son inestables por la tracción del músculo abductor largo del pulgar.',
    clue: 'Metacarpiano corto, robusto y divergente del pulgar en el borde radial.',
    explodeOffset: Object.freeze([-0.20, -0.10, 0.12]),
  }),
  Object.freeze({
    id: 'metacarpiano_2',
    labelIndex: 15,
    name: '2.º Metacarpiano (Índice) Izquierdo',
    latin: 'Os metacarpale II sinistrum',
    compartment: 'metacarpo',
    colorHex: '#10b981',
    huTypical: '350 a 1250 UH (metacarpiano de mayor longitud)',
    difficulty: 2,
    description:
      'Hueso más largo de todos los metacarpianos, con una base ancha bifurcada que articula rígidamente con el trapezoide, el trapecio y el hueso grande para el dedo índice.',
    ctLandmarks:
      'Segundo rayo desde el borde radial, entre el 1.º metacarpiano lateral y el 3.º metacarpiano medial.',
    clinicalPearl:
      'Las bases del 2.º y 3.º metacarpianos forman la unidad fija central de la mano, fundamental para la estabilidad de la pinza y la transmisión de cargas al carpo.',
    clue: 'Metacarpiano más largo de la mano, correspondiente al dedo índice y articulado con el trapezoide.',
    explodeOffset: Object.freeze([-0.10, -0.12, 0.06]),
  }),
  Object.freeze({
    id: 'metacarpiano_3',
    labelIndex: 16,
    name: '3.º Metacarpiano (Medio) Izquierdo',
    latin: 'Os metacarpale III sinistrum',
    compartment: 'metacarpo',
    colorHex: '#2dd4bf',
    huTypical: '350 a 1250 UH (con apófisis estiloides dorsal basal)',
    difficulty: 2,
    description:
      'Metacarpiano del dedo medio que posee una apófisis estiloides dorsorradial en su base para la inserción del extensor radial corto del carpo y articula con el hueso grande.',
    ctLandmarks:
      'Rayo central de la palma, entre el 2.º y el 4.º metacarpiano, distal al hueso grande.',
    clinicalPearl:
      'La protuberancia ósea de la estiloides en la base del 3.º metacarpiano («carpal boss») se evalúa en TAC sagital para diferenciar osteofito carpometacarpiano, osículo accesorio o fractura.',
    clue: 'Metacarpiano central de la palma alineado proximalmente con el hueso grande.',
    explodeOffset: Object.freeze([0.0, -0.14, 0.0]),
  }),
  Object.freeze({
    id: 'metacarpiano_4',
    labelIndex: 17,
    name: '4.º Metacarpiano (Anular) Izquierdo',
    latin: 'Os metacarpale IV sinistrum',
    compartment: 'metacarpo',
    colorHex: '#14b8a6',
    huTypical: '320 a 1150 UH (diáfisis fina del cuarto rayo)',
    difficulty: 3,
    description:
      'Hueso largo delgado del cuarto rayo palmar izquierdo que articula proximalmente con el hueso ganchoso y parcialmente con el grande.',
    ctLandmarks:
      'Cuarto rayo desde el lado radial, entre el 3.º metacarpiano lateral y el 5.º metacarpiano medial.',
    clinicalPearl:
      'El acortamiento del 4.º metacarpiano (signo de Archibald en el puente metacarpiano) aparece en el pseudohipoparatiroidismo y se asocia con lesiones de alta energía de la articulación carpometacarpiana cubital.',
    clue: 'Metacarpiano del dedo anular situado entre el 3.º y el 5.º rayo sobre el ganchoso.',
    explodeOffset: Object.freeze([0.08, -0.14, -0.02]),
  }),
  Object.freeze({
    id: 'metacarpiano_5',
    labelIndex: 18,
    name: '5.º Metacarpiano (Meñique) Izquierdo',
    latin: 'Os metacarpale V sinistrum',
    compartment: 'metacarpo',
    colorHex: '#22c55e',
    huTypical: '320 a 1150 UH (borde cubital palmar)',
    difficulty: 1,
    description:
      'Metacarpiano más medial (cubital) y móvil tras el del pulgar; su base articula con el hueso ganchoso permitiendo flexión palmar durante la prensión.',
    ctLandmarks:
      'Borde cubital (interno/medial) del metacarpo izquierdo, distal al hueso ganchoso.',
    clinicalPearl:
      'El cuello del 5.º metacarpiano es el asiento de la clásica «fractura del boxeador» tras impacto con el puño cerrado; la TAC cuantifica con exactitud la angulación volar y rotación.',
    clue: 'Metacarpiano más medial (borde cubital) perteneciente al dedo meñique.',
    explodeOffset: Object.freeze([0.16, -0.14, -0.04]),
  }),
  Object.freeze({
    id: 'falanges_mano_1',
    labelIndex: 19,
    name: 'Falanges del 1.º Dedo (Pulgar)',
    latin: 'Phalanges digiti I manus sinistrae',
    compartment: 'falanges_mano',
    colorHex: '#fb7185',
    huTypical: '280 a 1050 UH (falange proximal y distal)',
    difficulty: 1,
    description:
      'Conjunto óseo de las dos falanges del pulgar izquierdo (proximal y distal con tuberosidad ungueal), distales al 1.º metacarpiano.',
    ctLandmarks:
      'Extremo distal del primer rayo (borde más lateral/radial de la mano izquierda).',
    clinicalPearl:
      'En el lado cubital de la base de la falange proximal se produce la avulsión del ligamento colateral cubital («pulgar del esquiador» o lesión de Stener).',
    clue: 'Dos falanges (proximal y distal) en el extremo del dedo pulgar.',
    explodeOffset: Object.freeze([-0.24, -0.20, 0.14]),
  }),
  Object.freeze({
    id: 'falanges_mano_2',
    labelIndex: 20,
    name: 'Falanges del 2.º Dedo (Índice)',
    latin: 'Phalanges digiti II manus sinistrae',
    compartment: 'falanges_mano',
    colorHex: '#f472b6',
    huTypical: '280 a 1050 UH (tres falanges trifalángicas)',
    difficulty: 2,
    description:
      'Cadena ósea de las falanges proximal, media y distal del dedo índice izquierdo, articuladas por las interfaces metacarpofalángica e interfalángicas.',
    ctLandmarks:
      'Segundo dedo desde el borde radial, entre el pulgar y el dedo medio.',
    clinicalPearl:
      'La articulación interfalángica proximal del índice soporta cargas de pinza lateral; fracturas-luxaciones volares del labio medio comprometen su congruencia.',
    clue: 'Falanges proximal, media y distal del dedo índice.',
    explodeOffset: Object.freeze([-0.14, -0.24, 0.08]),
  }),
  Object.freeze({
    id: 'falanges_mano_3',
    labelIndex: 21,
    name: 'Falanges del 3.º Dedo (Medio)',
    latin: 'Phalanges digiti III manus sinistrae',
    compartment: 'falanges_mano',
    colorHex: '#f43f5e',
    huTypical: '280 a 1050 UH (rayo digital más largo)',
    difficulty: 2,
    description:
      'Falanges proximal, media y distal del tercer dedo o dedo medio izquierdo, formando la proyección más distal de la mano anatómica.',
    ctLandmarks:
      'Eje longitudinal más distal y central entre los dedos de la mano izquierda.',
    clinicalPearl:
      'Las avulsiones del tendón extensor terminal en la base de la falange distal originan el «dedo en martillo» («mallet finger» óseo).',
    clue: 'Falanges del dedo más largo y central de la mano.',
    explodeOffset: Object.freeze([0.0, -0.26, 0.0]),
  }),
  Object.freeze({
    id: 'falanges_mano_4',
    labelIndex: 22,
    name: 'Falanges del 4.º Dedo (Anular)',
    latin: 'Phalanges digiti IV manus sinistrae',
    compartment: 'falanges_mano',
    colorHex: '#ec4899',
    huTypical: '260 a 1000 UH (tres falanges del cuarto dedo)',
    difficulty: 2,
    description:
      'Falanges proximal, media y distal del cuarto dedo o dedo anular izquierdo, distales al 4.º metacarpiano.',
    ctLandmarks:
      'Cuarto rayo digital situado entre los dedos medio y meñique en los cortes inferiores de la mano.',
    clinicalPearl:
      'El 4.º dedo es la localización clásica (~75 % de los casos) de la lesión de Jersey (avulsión del tendón flexor profundo de la base de la falange distal al agarrar una camiseta).',
    clue: 'Falanges del dedo anular situadas entre el dedo medio y el meñique.',
    explodeOffset: Object.freeze([0.12, -0.26, -0.04]),
  }),
  Object.freeze({
    id: 'falanges_mano_5',
    labelIndex: 23,
    name: 'Falanges del 5.º Dedo (Meñique)',
    latin: 'Phalanges digiti V manus sinistrae',
    compartment: 'falanges_mano',
    colorHex: '#fda4af',
    huTypical: '250 a 950 UH (falanges del borde cubital)',
    difficulty: 2,
    description:
      'Falanges proximal, media y distal del quinto dedo o meñique izquierdo, en el borde cubital más medial de la mano.',
    ctLandmarks:
      'Borde más medial (cubital) de los dedos de la mano izquierda, distal al 5.º metacarpiano.',
    clinicalPearl:
      'Las fracturas oblicuas intraarticulares de la cabeza de la falange proximal en niños y adultos tienden a la malrotación clínica si no se evalúa el alineamiento con el escafoides al flexionar.',
    clue: 'Falanges del dedo más pequeño situado en el borde cubital (interno) de la mano.',
    explodeOffset: Object.freeze([0.22, -0.24, -0.08]),
  }),
]);

export const LUMBAR_MRI_COMPARTMENTS = Object.freeze({
  vertebras_lumbares: Object.freeze({
    id: 'vertebras_lumbares',
    name: 'Vértebras T11–L5',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  discos_intervertebrales: Object.freeze({
    id: 'discos_intervertebrales',
    name: 'Discos Intervertebrales',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  canal_espinal: Object.freeze({
    id: 'canal_espinal',
    name: 'Canal Espinal y LCR',
    color: '#22d3ee',
    accent: '#67e8f9',
  }),
});

export const LUMBAR_MRI_WINDOWS = Object.freeze({
  spine_t2: Object.freeze({
    id: 'spine_t2',
    label: 'Columna T2',
    shortLabel: 'Columna T2',
    ww: 700,
    wl: 340,
  }),
  discs: Object.freeze({
    id: 'discs',
    label: 'Discos / Médula',
    shortLabel: 'Discos',
    ww: 360,
    wl: 180,
  }),
  csf_canal: Object.freeze({
    id: 'csf_canal',
    label: 'LCR / Saco Tecal',
    shortLabel: 'LCR',
    ww: 550,
    wl: 520,
  }),
  wide: Object.freeze({
    id: 'wide',
    label: 'Rango Amplio',
    shortLabel: 'Amplia',
    ww: 1050,
    wl: 480,
  }),
});

export const LUMBAR_MRI_ORGANS = Object.freeze([
  Object.freeze({
    labelIndex: 1,
    id: 'vertebra_t11',
    name: 'Vértebra Torácica T11',
    latin: 'Vertebra thoracica XI',
    compartment: 'vertebras_lumbares',
    colorHex: '#0284c7',
    difficulty: 2,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, 0.24, -0.06]),
    cameraOffset: Object.freeze([0.45, 0.20, 0.36]),
    description:
      'Undécima vértebra torácica situada en el extremo craneal de la transición toracolumbar, inmediatamente superior a T12.',
    ctLandmarks:
      'Cuerpo vertebral más superior del campo sagital lumbar T2-SPACE, por encima del disco T11–T12 y dorsal al segmento torácico inferior.',
    clinicalPearl:
      'La transición T11–L1 concentra el mayor porcentaje de fracturas por estallido y aplastamiento vertebral en trauma axial.',
    clue: 'Vértebra más superior visible en la serie lumbar, justo encima de T12.',
  }),
  Object.freeze({
    labelIndex: 2,
    id: 'vertebra_t12',
    name: 'Vértebra Torácica T12',
    latin: 'Vertebra thoracica XII',
    compartment: 'vertebras_lumbares',
    colorHex: '#0ea5e9',
    difficulty: 2,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, 0.18, -0.06]),
    cameraOffset: Object.freeze([0.45, 0.16, 0.36]),
    description:
      'Duodécima vértebra torácica; actúa como vértebra bisagra entre la cifosis dorsal rígida y la lordosis lumbar móvil.',
    ctLandmarks:
      'Situada entre T11 y L1; a nivel de T12–L1 suele localizarse la porción distal del cono medular en el adulto.',
    clinicalPearl:
      'Un cambio de señal hiperintenso en T2/STIR del cuerpo vertebral con edema trabecular diferencia fracturas agudas de aplastamientos crónicos.',
    clue: 'Última vértebra torácica, inmediatamente superior a L1 y al nivel típico del cono medular.',
  }),
  Object.freeze({
    labelIndex: 3,
    id: 'vertebra_l1',
    name: 'Vértebra Lumbar L1',
    latin: 'Vertebra lumbalis I',
    compartment: 'vertebras_lumbares',
    colorHex: '#38bdf8',
    difficulty: 1,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, 0.12, -0.04]),
    cameraOffset: Object.freeze([0.44, 0.12, 0.36]),
    description:
      'Primera vértebra lumbar, con cuerpo vertebral amplio y reniforme adaptado a la carga axial del tronco.',
    ctLandmarks:
      'Inmediatamente inferior a T12; su cara posterior delimita la pared anterior del conducto vertebral a la altura de la transición cono–cauda equina.',
    clinicalPearl:
      'El cono medular termina normalmente entre el borde inferior de T12 y el cuerpo de L1–L2; un cono por debajo de L2 sugiere médula anclada.',
    clue: 'Primera vértebra lumbar, justo debajo de T12.',
  }),
  Object.freeze({
    labelIndex: 4,
    id: 'vertebra_l2',
    name: 'Vértebra Lumbar L2',
    latin: 'Vertebra lumbalis II',
    compartment: 'vertebras_lumbares',
    colorHex: '#60a5fa',
    difficulty: 2,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, 0.06, -0.04]),
    cameraOffset: Object.freeze([0.44, 0.08, 0.36]),
    description:
      'Segunda vértebra lumbar, localizada en la mitad superior de la lordosis lumbar entre L1 y L3.',
    ctLandmarks:
      'Cuerpo vertebral entre los discos L1–L2 y L2–L3; en su pared posterior converge el plexo venoso basivertebral.',
    clinicalPearl:
      'En secuencias T2 sagitales suele observarse un foco lineal hiperintenso posterior medio que corresponde a la entrada de la vena basivertebral.',
    clue: 'Segunda vértebra lumbar, entre L1 y L3.',
  }),
  Object.freeze({
    labelIndex: 5,
    id: 'vertebra_l3',
    name: 'Vértebra Lumbar L3',
    latin: 'Vertebra lumbalis III',
    compartment: 'vertebras_lumbares',
    colorHex: '#818cf8',
    difficulty: 1,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, 0.0, -0.02]),
    cameraOffset: Object.freeze([0.44, 0.04, 0.36]),
    description:
      'Tercera vértebra lumbar, situada en el vértice anterior de la lordosis lumbar fisiológica.',
    ctLandmarks:
      'Vértebra lumbar central flanqueada por L2 arriba y L4 abajo; platillos vertebrales paralelos al plano axial.',
    clinicalPearl:
      'Los cambios Modic tipo I (edema hiperintenso en T2 e hipointenso en T1) en los platillos adyacentes se asocian a lumbalgia inflamatoria activa.',
    clue: 'Vértebra central (L3) en el punto más anterior de la curvatura lordótica lumbar.',
  }),
  Object.freeze({
    labelIndex: 6,
    id: 'vertebra_l4',
    name: 'Vértebra Lumbar L4',
    latin: 'Vertebra lumbalis IV',
    compartment: 'vertebras_lumbares',
    colorHex: '#a78bfa',
    difficulty: 1,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, -0.06, -0.02]),
    cameraOffset: Object.freeze([0.44, -0.02, 0.36]),
    description:
      'Cuarta vértebra lumbar, penúltimo cuerpo vertebral presacro y referencia anatómica de la línea intercrestal.',
    ctLandmarks:
      'Entre los discos L3–L4 y L4–L5; el espacio L4–L5 es uno de los más afectados por espondilolistesis degenerativa.',
    clinicalPearl:
      'Un desplazamiento anterior de L4 sobre L5 sin defecto de la pars interarticularis define la espondilolistesis degenerativa clásica.',
    clue: 'Penúltima vértebra lumbar, justo por encima de L5.',
  }),
  Object.freeze({
    labelIndex: 7,
    id: 'vertebra_l5',
    name: 'Vértebra Lumbar L5',
    latin: 'Vertebra lumbalis V',
    compartment: 'vertebras_lumbares',
    colorHex: '#c084fc',
    difficulty: 1,
    huTypical: 'T2: señal trabecular intermedia con margen cortical hipointenso',
    explodeOffset: Object.freeze([0.0, -0.14, 0.0]),
    cameraOffset: Object.freeze([0.44, -0.08, 0.36]),
    description:
      'Quinta y última vértebra lumbar; presenta cuerpo cuneiforme más alto anteriormente para articularse con el promontorio sacro en L5–S1.',
    ctLandmarks:
      'Vértebra más inferior de la columna móvil, inmediatamente craneal al disco oblicuo L5–S1 y al sacro.',
    clinicalPearl:
      'La lisis ístmica bilateral de la pars interarticularis en L5 causa espondilolistesis ístmica con alargamiento aparente del canal sagital.',
    clue: 'Última vértebra lumbar, apoyada sobre el disco L5–S1.',
  }),
  Object.freeze({
    labelIndex: 8,
    id: 'disco_t11_t12',
    name: 'Disco Intervertebral T11–T12',
    latin: 'Discus intervertebralis T11–T12',
    compartment: 'discos_intervertebrales',
    colorHex: '#d97706',
    difficulty: 3,
    huTypical: 'T2: núcleo pulposo hiperintenso rodeado de anillo fibroso hipointenso',
    explodeOffset: Object.freeze([0.0, 0.21, 0.14]),
    cameraOffset: Object.freeze([0.38, 0.18, 0.32]),
    description:
      'Disco fibrocartilaginoso entre T11 y T12 formado por un núcleo pulposo rico en agua y proteoglicanos y un anillo fibroso periférico laminar.',
    ctLandmarks:
      'Espacio intervertebral más craneal de la serie, interpuesto entre los cuerpos de T11 y T12.',
    clinicalPearl:
      'Las hernias discales torácicas inferiores como T11–T12 son infrecuentes pero pueden comprimir directamente el cono medular.',
    clue: 'Disco intervertebral más superior de la serie, situado entre T11 y T12.',
  }),
  Object.freeze({
    labelIndex: 9,
    id: 'disco_t12_l1',
    name: 'Disco Intervertebral T12–L1',
    latin: 'Discus intervertebralis T12–L1',
    compartment: 'discos_intervertebrales',
    colorHex: '#f59e0b',
    difficulty: 2,
    huTypical: 'T2: núcleo pulposo hiperintenso / deshidratado hipointenso',
    explodeOffset: Object.freeze([0.0, 0.15, 0.14]),
    cameraOffset: Object.freeze([0.38, 0.14, 0.32]),
    description:
      'Disco de la unión toracolumbar entre T12 y L1, sometido a transición biomecánica entre rotación torácica y flexo-extensión lumbar.',
    ctLandmarks:
      'Localizado entre T12 y L1, inmediatamente anterior al extremo distal del cono medular.',
    clinicalPearl:
      'En secuencias T2 los nódulos de Schmorl aparecen como herniaciones focales del núcleo pulposo hacia los platillos vertebrales adyacentes.',
    clue: 'Disco situado en la bisagra toracolumbar entre T12 y L1.',
  }),
  Object.freeze({
    labelIndex: 10,
    id: 'disco_l1_l2',
    name: 'Disco Intervertebral L1–L2',
    latin: 'Discus intervertebralis L1–L2',
    compartment: 'discos_intervertebrales',
    colorHex: '#fbbf24',
    difficulty: 2,
    huTypical: 'T2: núcleo pulposo hiperintenso cuando está hidratado',
    explodeOffset: Object.freeze([0.0, 0.09, 0.14]),
    cameraOffset: Object.freeze([0.38, 0.10, 0.32]),
    description:
      'Primer disco estrictamente lumbar entre los cuerpos vertebrales L1 y L2.',
    ctLandmarks:
      'Espacio intervertebral entre L1 y L2, anterior al origen proximal de las raíces de la cola de caballo.',
    clinicalPearl:
      'En la clasificación de Pfirrmann en RM T2, un disco grado I–II mantiene señal blanca homogénea, mientras que un grado IV–V se vuelve oscuro y colapsado.',
    clue: 'Disco lumbar superior situado entre L1 y L2.',
  }),
  Object.freeze({
    labelIndex: 11,
    id: 'disco_l2_l3',
    name: 'Disco Intervertebral L2–L3',
    latin: 'Discus intervertebralis L2–L3',
    compartment: 'discos_intervertebrales',
    colorHex: '#fcd34d',
    difficulty: 2,
    huTypical: 'T2: núcleo pulposo hiperintenso / anillo fibroso oscuro',
    explodeOffset: Object.freeze([0.0, 0.03, 0.14]),
    cameraOffset: Object.freeze([0.38, 0.05, 0.32]),
    description:
      'Disco intervertebral lumbar situado entre L2 y L3, amortiguador de cargas en la lordosis media.',
    ctLandmarks:
      'Interespacio horizontal entre los cuerpos de L2 y L3, anterior al saco tecal con raíces de cauda equina.',
    clinicalPearl:
      'Un foco hiperintenso focal en la porción posterior del anillo fibroso en T2 (HIZ, High Intensity Zone) sugiere fisura anular dolorosa.',
    clue: 'Disco intervertebral entre las vértebras L2 y L3.',
  }),
  Object.freeze({
    labelIndex: 12,
    id: 'disco_l3_l4',
    name: 'Disco Intervertebral L3–L4',
    latin: 'Discus intervertebralis L3–L4',
    compartment: 'discos_intervertebrales',
    colorHex: '#fb923c',
    difficulty: 2,
    huTypical: 'T2: núcleo pulposo hiperintenso / hipointenso en degeneración',
    explodeOffset: Object.freeze([0.0, -0.03, 0.14]),
    cameraOffset: Object.freeze([0.38, 0.0, 0.32]),
    description:
      'Disco intervertebral situado entre L3 y L4, inmediatamente inferior al vértice lordótico de L3.',
    ctLandmarks:
      'Entre L3 y L4; las hernias posterolaterales en este nivel suelen comprimir la raíz descendente L4.',
    clinicalPearl:
      'La protrusión concéntrica de L3–L4 combinada con hipertrofia del ligamento amarillo produce estenosis central del canal lumbar.',
    clue: 'Disco situado entre L3 y L4, por debajo de la vértebra lumbar central.',
  }),
  Object.freeze({
    labelIndex: 13,
    id: 'disco_l4_l5',
    name: 'Disco Intervertebral L4–L5',
    latin: 'Discus intervertebralis L4–L5',
    compartment: 'discos_intervertebrales',
    colorHex: '#f97316',
    difficulty: 1,
    huTypical: 'T2: hipointenso frecuente por deshidratación discal (Pfirrmann III–V)',
    explodeOffset: Object.freeze([0.0, -0.09, 0.14]),
    cameraOffset: Object.freeze([0.38, -0.06, 0.32]),
    description:
      'Penúltimo disco lumbar entre L4 y L5; soporta máxima movilidad en flexo-extensión junto con L5–S1.',
    ctLandmarks:
      'Entre L4 y L5; sitio clásico de pérdida de altura e hipointensidad en T2 por deshidratación.',
    clinicalPearl:
      'Junto con L5–S1, L4–L5 representa > 90 % de las hernias discales lumbares sintomáticas (típica radiculopatía L5 en hernia paracentral).',
    clue: 'Penúltimo disco lumbar entre L4 y L5, sitio muy frecuente de hernia discal.',
  }),
  Object.freeze({
    labelIndex: 14,
    id: 'disco_l5_s1',
    name: 'Disco Intervertebral L5–S1',
    latin: 'Discus intervertebralis L5–S1',
    compartment: 'discos_intervertebrales',
    colorHex: '#ea580c',
    difficulty: 1,
    huTypical: 'T2: disco lumbosacro frecuentemente hipointenso en adultos',
    explodeOffset: Object.freeze([0.0, -0.17, 0.14]),
    cameraOffset: Object.freeze([0.38, -0.12, 0.32]),
    description:
      'Disco lumbosacro más caudal e inclinado oblicuamente entre L5 y el platillo superior del sacro (S1).',
    ctLandmarks:
      'Espacio discal más inferior y de orientación más oblicua de la columna lumbar, justo bajo el cuerpo de L5.',
    clinicalPearl:
      'Una hernia paracentral en L5–S1 comprime habitualmente la raíz S1 descendente (ciatalgia hacia pantorrilla y borde lateral del pie).',
    clue: 'Disco más inferior y oblicuo, situado debajo de L5 en la unión lumbosacra.',
  }),
  Object.freeze({
    labelIndex: 15,
    id: 'canal_espinal',
    name: 'Canal Espinal y Saco Tecal (LCR)',
    latin: 'Canalis vertebralis et saccus duralis',
    compartment: 'canal_espinal',
    colorHex: '#22d3ee',
    defaultOpacity: 0.72,
    difficulty: 1,
    huTypical: 'T2: muy hiperintenso (LCR brillante rodeando las raíces de la cauda equina)',
    explodeOffset: Object.freeze([0.0, 0.0, -0.18]),
    cameraOffset: Object.freeze([0.46, 0.04, -0.34]),
    description:
      'Conducto raquídeo lumbar ocupado por el saco dural repleto de líquido cefalorraquídeo, el cono medular (hasta T12–L1) y las raíces nerviosas de la cauda equina.',
    ctLandmarks:
      'Columna continua brillante en T2 inmediatamente posterior a los cuerpos vertebrales y discos, y anterior a los arcos posteriores.',
    clinicalPearl:
      'En secuencias T2 el LCR se comporta como un mielograma natural brillante: la obliteración del espacio de LCR perirradicular define estenosis de canal.',
    clue: 'Columna longitudinal brillante en T2 (LCR) inmediatamente detrás de los cuerpos vertebrales y discos.',
  }),
]);

export const ABDOMEN_MRI_COMPARTMENTS = Object.freeze({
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
  vascular: Object.freeze({
    id: 'vascular',
    name: 'Sistema Vascular',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
});

export const ABDOMEN_MRI_WINDOWS = Object.freeze({
  abdomen_mri: Object.freeze({
    id: 'abdomen_mri',
    label: 'Abdomen RM',
    shortLabel: 'Abdomen RM',
    ww: 850,
    wl: 450,
  }),
  liver_mri: Object.freeze({
    id: 'liver_mri',
    label: 'Hígado / Bazo',
    shortLabel: 'Hígado',
    ww: 450,
    wl: 550,
  }),
  vascular_mri: Object.freeze({
    id: 'vascular_mri',
    label: 'Vascular / Contraste',
    shortLabel: 'Vascular',
    ww: 600,
    wl: 620,
  }),
  wide: Object.freeze({
    id: 'wide',
    label: 'Rango Amplio',
    shortLabel: 'Amplia',
    ww: 1100,
    wl: 520,
  }),
});

export const ABDOMEN_MRI_ORGANS = Object.freeze([
  Object.freeze({
    labelIndex: 1,
    id: 'higado',
    name: 'Hígado',
    latin: 'Hepar',
    compartment: 'supramesocolico',
    colorHex: '#9f3a34',
    difficulty: 1,
    huTypical: 'RM T1: parénquima homogéneo hiperintenso respecto al bazo',
    explodeOffset: Object.freeze([-0.22, 0.08, 0.06]),
    cameraOffset: Object.freeze([-0.36, 0.14, 0.62]),
    description:
      'Víscera parenquimatosa más voluminosa del abdomen, situada bajo el hemidiafragma derecho, con alta intensidad relativa en T1 por su riqueza proteica y vascularización dual.',
    ctLandmarks:
      'Ocupa el hipocondrio derecho y epigastrio; las venas suprahepáticas y ramas portales se distinguen como estructuras tubulares que convergen en la cava o el hilio.',
    clinicalPearl:
      'En RM T1 sin contraste el hígado sano siempre es más brillante que el bazo; la inversión de esta relación indica sobrecarga férrica (hemocromatosis) o esteatosis en fase opuesta.',
    clue: 'Gran víscera sólida del hipocondrio derecho, más brillante que el bazo en T1.',
  }),
  Object.freeze({
    labelIndex: 2,
    id: 'vesicula',
    name: 'Vesícula Biliar',
    latin: 'Vesica biliaris',
    compartment: 'supramesocolico',
    colorHex: '#4d9b56',
    difficulty: 2,
    huTypical: 'RM T1: bilis hipointensa (variable según concentración)',
    explodeOffset: Object.freeze([-0.18, -0.04, 0.18]),
    cameraOffset: Object.freeze([-0.28, 0.10, 0.52]),
    description:
      'Reservorio piriforme de bilis alojado en la fosa cística inferior del hígado, entre los segmentos IVb y V.',
    ctLandmarks:
      'Estructura ovalada adherida a la cara visceral del lóbulo hepático derecho, anterior al duodeno y medial al ángulo cólico derecho.',
    clinicalPearl:
      'La bilis diluida es oscura en T1 y brillante en T2, pero en ayuno prolongado la bilis concentrada puede volverse hiperintensa en T1 por sales biliares y colesterol.',
    clue: 'Saco ovalado bajo el borde inferior del hígado, típicamente hipointenso en T1.',
  }),
  Object.freeze({
    labelIndex: 3,
    id: 'bazo',
    name: 'Bazo',
    latin: 'Splen / Lien',
    compartment: 'supramesocolico',
    colorHex: '#7c2d50',
    difficulty: 1,
    huTypical: 'RM T1: señal intermedia ligeramente menor que el hígado',
    explodeOffset: Object.freeze([0.24, 0.08, -0.04]),
    cameraOffset: Object.freeze([0.42, 0.14, 0.54]),
    description:
      'Órgano linfoide intraperitoneal en el hipocondrio izquierdo, posterior al fundus gástrico y superior al riñón izquierdo.',
    ctLandmarks:
      'Cuadrante superior izquierdo bajo la cúpula diafragmática izquierda; en fase arterial con gadolinio muestra el característico patrón atigrado transitorio.',
    clinicalPearl:
      'El patrón heterogéneo "en cebra" o atigrado del bazo en T1 con gadolinio arterial es fisiológico por flujos distintos entre pulpa roja y blanca.',
    clue: 'Víscera semicircular del hipocondrio izquierdo, posterior al estómago.',
  }),
  Object.freeze({
    labelIndex: 4,
    id: 'estomago',
    name: 'Estómago',
    latin: 'Gaster',
    compartment: 'supramesocolico',
    colorHex: '#d4746a',
    difficulty: 1,
    huTypical: 'RM T1: luz hipointensa (gas/líquido) con pared de señal intermedia',
    explodeOffset: Object.freeze([0.12, 0.05, 0.18]),
    cameraOffset: Object.freeze([0.28, 0.14, 0.58]),
    description:
      'Segmento dilatado en «J» del tubo digestivo entre el esófago abdominal y el duodeno, situado en el epigastrio e hipocondrio izquierdo.',
    ctLandmarks:
      'Anterior al páncreas y medial al bazo; en RM la pared gástrica realza tras gadolinio rodeando una luz oscura por aire o fluido.',
    clinicalPearl:
      'El gas intraluminal produce ausencia de señal (negro puro) en todas las secuencias de RM debido a la baja densidad protónica y susceptibilidad magnética.',
    clue: 'Víscera hueca del cuadrante superior izquierdo con luz muy oscura y pliegues parietales.',
  }),
  Object.freeze({
    labelIndex: 5,
    id: 'esofago',
    name: 'Esófago Distal / Unión Gastroesofágica',
    latin: 'Oesophagus (pars abdominalis)',
    compartment: 'supramesocolico',
    colorHex: '#e11d48',
    difficulty: 2,
    huTypical: 'RM T1: pared muscular de señal intermedia alrededor de luz colapsada',
    explodeOffset: Object.freeze([0.02, 0.22, -0.04]),
    cameraOffset: Object.freeze([0.26, 0.20, 0.48]),
    description:
      'Segmento distal del esófago que atraviesa el hiato esofágico del diafragma a la altura de T10–T11 para continuarse con el cardias gástrico.',
    ctLandmarks:
      'Estructura tubular vertical en línea media posterior al lóbulo hepático izquierdo y anterior a la aorta toracoabdominal.',
    clinicalPearl:
      'El estudio sagital y axial de la unión gastroesofágica permite valorar hernias hiatales por deslizamiento y engrosamiento mural neoplásico.',
    clue: 'Conducto vertical craneal en la línea media justo antes de entrar al cardias gástrico.',
  }),
  Object.freeze({
    labelIndex: 6,
    id: 'pancreas',
    name: 'Páncreas',
    latin: 'Pancreas',
    compartment: 'retroperitoneal',
    colorHex: '#e2b96f',
    difficulty: 2,
    huTypical: 'RM T1: hiperintenso fisiológico por alto contenido proteico acinar',
    explodeOffset: Object.freeze([0.0, 0.02, 0.14]),
    cameraOffset: Object.freeze([0.18, 0.14, 0.54]),
    description:
      'Glándula mixta retroperitoneal que se extiende oblicuamente desde el marco duodenal hasta el hilio esplénico.',
    ctLandmarks:
      'Cruza la línea media por delante de la aorta y la confluencia esplenoportal; en RM T1 con supresión grasa es el órgano sólido más brillante del abdomen.',
    clinicalPearl:
      'En RM T1 con saturación grasa el páncreas normal es marcadamente hiperintenso; la pérdida focal de esta señal sugiere pancreatitis o adenocarcinoma ductal.',
    clue: 'Glándula alargada retroperitoneal y brillante en T1 situada delante de la vena esplénica.',
  }),
  Object.freeze({
    labelIndex: 7,
    id: 'duodeno',
    name: 'Duodeno',
    latin: 'Duodenum',
    compartment: 'retroperitoneal',
    colorHex: '#c9855a',
    difficulty: 2,
    huTypical: 'RM T1: contenido intraluminal hipointenso con pared intermedia',
    explodeOffset: Object.freeze([-0.08, -0.04, 0.12]),
    cameraOffset: Object.freeze([-0.22, 0.12, 0.52]),
    description:
      'Segmento inicial en «C» del intestino delgado mayoritariamente retroperitoneal que rodea la cabeza del páncreas.',
    ctLandmarks:
      'Se sitúa medial al riñón derecho y vesícula biliar, cruzando la línea media por delante de la aorta en su tercera porción.',
    clinicalPearl:
      'La relación íntima entre la segunda porción duodenal y la cabeza pancreática permite localizar el colédoco distal y la ampolla de Vater.',
    clue: 'Asa en forma de «C» que abraza la cabeza del páncreas a la derecha de la línea media.',
  }),
  Object.freeze({
    labelIndex: 8,
    id: 'rinon_derecho',
    name: 'Riñón Derecho',
    latin: 'Ren dexter',
    compartment: 'retroperitoneal',
    colorHex: '#a14449',
    difficulty: 1,
    huTypical: 'RM T1: corteza ligeramente más hiperintensa que la médula renal',
    explodeOffset: Object.freeze([-0.20, -0.02, -0.14]),
    cameraOffset: Object.freeze([-0.42, 0.14, 0.48]),
    description:
      'Órgano retroperitoneal par derecho en forma de haba alojado en la fosa renal derecha, por debajo del lóbulo hepático derecho.',
    ctLandmarks:
      'Posterior al hígado y lateral al psoas derecho; en T1 sin o con contraste permite apreciar la diferenciación corticomedular y la grasa del seno renal.',
    clinicalPearl:
      'La pérdida de diferenciación corticomedular en T1 es un signo sensible y precoz de nefropatía parenquimatosa o insuficiencia renal.',
    clue: 'Órgano retroperitoneal derecho situado inmediatamente debajo del hígado.',
  }),
  Object.freeze({
    labelIndex: 9,
    id: 'rinon_izquierdo',
    name: 'Riñón Izquierdo',
    latin: 'Ren sinister',
    compartment: 'retroperitoneal',
    colorHex: '#963d44',
    difficulty: 1,
    huTypical: 'RM T1: corteza > médula en señal (sin contraste o corticomedular)',
    explodeOffset: Object.freeze([0.20, 0.02, -0.14]),
    cameraOffset: Object.freeze([0.42, 0.14, 0.48]),
    description:
      'Órgano retroperitoneal izquierdo ligeramente más elevado que el derecho, relacionado superiormente con el bazo y anteriormente con la cola del páncreas.',
    ctLandmarks:
      'Celda renal izquierda, posterior al estómago/páncreas y lateral a la aorta abdominal.',
    clinicalPearl:
      'Los quistes renales simples muestran señal muy baja en T1 y muy alta en T2 sin realce posgadolinio; los quistes hiperintensos en T1 sugieren contenido hemorrágico o proteico.',
    clue: 'Órgano retroperitoneal izquierdo inferior al bazo y lateral a la aorta.',
  }),
  Object.freeze({
    labelIndex: 10,
    id: 'suprarrenal_derecha',
    name: 'Glándula Suprarrenal Derecha',
    latin: 'Glandula suprarenalis dextra',
    compartment: 'retroperitoneal',
    colorHex: '#eab308',
    difficulty: 3,
    huTypical: 'RM T1: señal parenquimatosa intermedia (caída de señal en fase opuesta)',
    explodeOffset: Object.freeze([-0.14, 0.12, -0.14]),
    cameraOffset: Object.freeze([-0.30, 0.10, 0.42]),
    description:
      'Glándula endocrina suprarrenal derecha en forma de «Y» invertida sobre el polo superior del riñón derecho, detrás de la vena cava inferior.',
    ctLandmarks:
      'Visible entre el lóbulo derecho del hígado, el pilar diafragmático derecho y la cara posterior de la vena cava inferior.',
    clinicalPearl:
      'La RM con desplazamiento químico (T1 en fase y fase opuesta) detecta lípidos intracitoplasmáticos en adenomas suprarrenales mediante caída de señal en fuera de fase.',
    clue: 'Pequeña glándula triangular detrás de la vena cava inferior, sobre el polo superior del riñón derecho.',
  }),
  Object.freeze({
    labelIndex: 11,
    id: 'suprarrenal_izquierda',
    name: 'Glándula Suprarrenal Izquierda',
    latin: 'Glandula suprarenalis sinistra',
    compartment: 'retroperitoneal',
    colorHex: '#facc15',
    difficulty: 3,
    huTypical: 'RM T1: señal parenquimatosa intermedia',
    explodeOffset: Object.freeze([0.14, 0.12, -0.14]),
    cameraOffset: Object.freeze([0.30, 0.10, 0.42]),
    description:
      'Glándula endocrina suprarrenal izquierda dispuesta anteromedialmente al polo superior del riñón izquierdo y posterior al cuerpo/cola del páncreas.',
    ctLandmarks:
      'Pequeña estructura en «Y» invertida entre el polo renal superior izquierdo, el pilar diafragmático izquierdo y el bazo.',
    clinicalPearl:
      'El feocromocitoma suprarrenal presenta de forma clásica un patrón marcadamente hiperintenso ("signo de la bombilla") en T2.',
    clue: 'Pequeña glándula sobre el polo superior del riñón izquierdo, detrás del páncreas.',
  }),
  Object.freeze({
    labelIndex: 12,
    id: 'aorta',
    name: 'Aorta Abdominal',
    latin: 'Aorta abdominalis',
    compartment: 'vascular',
    colorHex: '#dc2626',
    difficulty: 1,
    huTypical: 'RM T1: vacío de flujo oscuro sin contraste / brillante con gadolinio',
    explodeOffset: Object.freeze([0.04, 0.0, -0.14]),
    cameraOffset: Object.freeze([0.22, 0.12, 0.62]),
    description:
      'Principal tronco arterial del abdomen, descendiendo por delante y ligeramente a la izquierda de los cuerpos vertebrales desde el hiato aórtico.',
    ctLandmarks:
      'Conducto tubular retroperitoneal izquierdo respecto a la línea media vertebral, originando el tronco celíaco, la arteria mesentérica superior y las arterias renales.',
    clinicalPearl:
      'En secuencias spin-echo T1 sin contraste la sangre de flujo rápido aparece negra ("flow void"), facilitando la detección de trombos murales o disección sin contraste.',
    clue: 'Gran vaso arterial vertical retroperitoneal ligeramente a la izquierda de la columna.',
  }),
  Object.freeze({
    labelIndex: 13,
    id: 'vena_cava',
    name: 'Vena Cava Inferior',
    latin: 'Vena cava inferior',
    compartment: 'vascular',
    colorHex: '#2563eb',
    difficulty: 1,
    huTypical: 'RM T1: señal baja por flujo o intermedia tras contraste venoso',
    explodeOffset: Object.freeze([-0.06, 0.0, -0.12]),
    cameraOffset: Object.freeze([-0.26, 0.12, 0.62]),
    description:
      'Gran colector venoso retroperitoneal situado a la derecha de la aorta que recibe las venas renales y suprahepáticas antes de entrar en la aurícula derecha.',
    ctLandmarks:
      'Discurre por el margen posterior del lóbulo caudado hepático, a la derecha de la aorta y anterior al pilar diafragmático derecho.',
    clinicalPearl:
      'La RM abdominal es el método de elección para estadificar el trombo tumoral en cava inferior en carcinomas de células renales sin radiación.',
    clue: 'Gran vaso venoso paralelo a la aorta a la derecha de la línea media, surcando el hígado.',
  }),
]);

export const KNEE_MRI_COMPARTMENTS = Object.freeze({
  huesos_rodilla: Object.freeze({
    id: 'huesos_rodilla',
    name: 'Huesos de la Rodilla',
    color: '#cbd5e1',
    accent: '#e2e8f0',
  }),
  cartilago_articular: Object.freeze({
    id: 'cartilago_articular',
    name: 'Cartílago Articular',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  meniscos: Object.freeze({
    id: 'meniscos',
    name: 'Meniscos',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  ligamentos_tendones: Object.freeze({
    id: 'ligamentos_tendones',
    name: 'Ligamentos y Tendones',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
});

export const KNEE_MRI_WINDOWS = Object.freeze({
  knee_t1: Object.freeze({
    id: 'knee_t1',
    label: 'Rodilla 3D',
    shortLabel: 'Rodilla',
    ww: 820,
    wl: 420,
  }),
  cartilage: Object.freeze({
    id: 'cartilage',
    label: 'Cartílago / Interfaz',
    shortLabel: 'Cartílago',
    ww: 460,
    wl: 360,
  }),
  ligaments: Object.freeze({
    id: 'ligaments',
    label: 'Meniscos / Ligamentos',
    shortLabel: 'Ligam.',
    ww: 520,
    wl: 240,
  }),
  wide: Object.freeze({
    id: 'wide',
    label: 'Rango Amplio',
    shortLabel: 'Amplia',
    ww: 1150,
    wl: 550,
  }),
});

export const KNEE_MRI_ORGANS = Object.freeze([
  Object.freeze({
    labelIndex: 1,
    id: 'femur_distal',
    name: 'Fémur Distal',
    latin: 'Os femoris (extremitas distalis)',
    compartment: 'huesos_rodilla',
    colorHex: '#e2e8f0',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea epifisaria hiperintensa con cortical negra',
    explodeOffset: Object.freeze([0.0, 0.22, 0.0]),
    cameraOffset: Object.freeze([0.48, 0.18, 0.36]),
    description:
      'Extremidad distal ensanchada del fémur, formada por los cóndilos femoral medial y lateral separados posteriormente por la escotadura intercondílea y unidos anteriormente en la tróclea femoral.',
    ctLandmarks:
      'Epífisis superior de la articulación; en T1 su hueso esponjoso es muy brillante por la médula grasa, delineado por un halo cortical fino negro bajo el cartílago femoral.',
    clinicalPearl:
      'El cóndilo femoral medial desciende ligeramente más que el lateral en coronal y se articula con la cara patelar asimétrica de la tróclea femoral.',
    clue: 'Gran hueso epifisario superior de la rodilla con dos cóndilos y una tróclea anterior.',
  }),
  Object.freeze({
    labelIndex: 2,
    id: 'tibia_proximal',
    name: 'Tibia Proximal',
    latin: 'Tibia (extremitas proximalis)',
    compartment: 'huesos_rodilla',
    colorHex: '#cbd5e1',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea epifisaria brillante y mesetas tibiales delimitadas',
    explodeOffset: Object.freeze([0.0, -0.22, 0.0]),
    cameraOffset: Object.freeze([0.48, -0.14, 0.36]),
    description:
      'Extremo proximal de la tibia con los platillos o mesetas tibiales medial (cóncava) y lateral (ligeramente convexa), separados por la eminencia intercondílea con las espinas tibiales.',
    ctLandmarks:
      'Epífisis inferior principal que soporta la carga axial; en su cara anterior destaca la tuberosidad tibial donde se inserta el tendón rotuliano.',
    clinicalPearl:
      'En secuencias con saturación grasa, un patrón de contusión ósea en "beso" entre el cóndilo femoral lateral y el platillo tibial posterolateral es clásico de rotura aguda del LCA.',
    clue: 'Hueso principal inferior que forma los dos platillos articulares de la rodilla.',
  }),
  Object.freeze({
    labelIndex: 3,
    id: 'rotula',
    name: 'Rótula (Patela)',
    latin: 'Patella',
    compartment: 'huesos_rodilla',
    colorHex: '#f1f5f9',
    difficulty: 1,
    huTypical: 'RM T1: médula esponjosa hiperintensa encapsulada en cortical hipointensa',
    explodeOffset: Object.freeze([0.0, 0.05, 0.24]),
    cameraOffset: Object.freeze([0.44, 0.06, 0.38]),
    description:
      'El mayor hueso sesamoideo del cuerpo humano, engastado en el aparato extensor de la rodilla por delante de la tróclea femoral.',
    ctLandmarks:
      'Situada en el plano más anterior de la articulación, entre la inserción proximal del tendón del cuádriceps y el origen distal del tendón rotuliano.',
    clinicalPearl:
      'La relación entre la longitud del tendón rotuliano y el diámetro diagonal rotuliano (índice de Insall-Salvati, normal 0.8–1.2) permite diagnosticar patela alta o baja.',
    clue: 'Hueso sesamoideo anterior deslizable frente a la tróclea femoral.',
  }),
  Object.freeze({
    labelIndex: 4,
    id: 'perone_proximal',
    name: 'Peroné (Fíbula) Proximal',
    latin: 'Fibula (caput et collum)',
    compartment: 'huesos_rodilla',
    colorHex: '#94a3b8',
    difficulty: 2,
    huTypical: 'RM T1: médula ósea brillante posterolateral a la tibia',
    explodeOffset: Object.freeze([0.16, -0.22, -0.10]),
    cameraOffset: Object.freeze([0.48, -0.12, -0.24]),
    description:
      'Cabeza y tercio proximal del peroné, articulados con el cóndilo tibial lateral en la articulación tibioperonea proximal sin participar directamente en la carga tibiofemoral.',
    ctLandmarks:
      'Situado en la vertiente posterolateral e inferior de la rodilla; su vértice estiloides recibe la inserción del ligamento colateral lateral y el bíceps femoral.',
    clinicalPearl:
      'El nervio peroneo común rodea directamente el cuello del peroné, haciéndolo vulnerable a neuropraxia tras luxaciones de rodilla o lesiones de la esquina posterolateral.',
    clue: 'Hueso delgado posterolateral y por debajo del platillo tibial externo, inserción del LCL.',
  }),
  Object.freeze({
    labelIndex: 5,
    id: 'cartilago_femoral',
    name: 'Cartílago Articular Femoral',
    latin: 'Cartilago articularis femoris',
    compartment: 'cartilago_articular',
    colorHex: '#38bdf8',
    defaultOpacity: 0.85,
    difficulty: 1,
    huTypical: 'RM T1: banda laminar continua de señal intermedia sobre cóndilos y tróclea',
    explodeOffset: Object.freeze([0.0, 0.14, 0.02]),
    cameraOffset: Object.freeze([0.42, 0.08, 0.36]),
    description:
      'Capa lisa de cartílago hialino que recubre ambos cóndilos femorales y el surco troclear anterior para distribuir cargas y reducir la fricción articular.',
    ctLandmarks:
      'Ribete curvo de señal gris intermedia interpuesto inmediatamente por debajo de la cortical negra distal del fémur.',
    clinicalPearl:
      'La RM de alta resolución permite graduar defectos condrales focales y adelgazamiento osteoartrítico en los compartimentos medial, lateral y troclear.',
    clue: 'Manto curvo de cartílago hialino que tapiza los cóndilos femorales y la tróclea.',
  }),
  Object.freeze({
    labelIndex: 6,
    id: 'cartilago_tibial_medial',
    name: 'Cartílago Articular Tibial Medial',
    latin: 'Cartilago articularis tibiae medialis',
    compartment: 'cartilago_articular',
    colorHex: '#0ea5e9',
    defaultOpacity: 0.88,
    difficulty: 2,
    huTypical: 'RM T1: banda articular cóncava de señal intermedia en el platillo medial',
    explodeOffset: Object.freeze([-0.08, -0.10, 0.0]),
    cameraOffset: Object.freeze([-0.40, 0.04, 0.36]),
    description:
      'Revestimiento condral hialino del platillo tibial medial, de perfil ligeramente cóncavo para acoger el cóndilo femoral medial y protegido periféricamente por el menisco medial.',
    ctLandmarks:
      'Lámina de señal intermedia apoyada directamente sobre la cortical subcondral medial de la tibia y cubierta en su periferia por el menisco medial.',
    clinicalPearl:
      'El compartimento tibiofemoral medial soporta ~60 % de la carga durante la marcha y es el sitio más frecuente de desgaste condral en gonartrosis en varo.',
    clue: 'Revestimiento cartilaginoso del platillo tibial medial, cóncavo y debajo del menisco interno.',
  }),
  Object.freeze({
    labelIndex: 7,
    id: 'cartilago_tibial_lateral',
    name: 'Cartílago Articular Tibial Lateral',
    latin: 'Cartilago articularis tibiae lateralis',
    compartment: 'cartilago_articular',
    colorHex: '#0284c7',
    defaultOpacity: 0.88,
    difficulty: 2,
    huTypical: 'RM T1: capa cartilaginosa convexa de señal intermedia en el platillo lateral',
    explodeOffset: Object.freeze([0.08, -0.10, 0.0]),
    cameraOffset: Object.freeze([0.40, 0.04, 0.36]),
    description:
      'Cartílago hialino del platillo tibial lateral, ligeramente convexo anteroposteriormente y más grueso en su zona central descubierta por el menisco lateral.',
    ctLandmarks:
      'Lámina de señal intermedia sobre la meseta tibial externa, del mismo lado que la cabeza del peroné y el LCL.',
    clinicalPearl:
      'A diferencia del platillo medial, el cartílago tibial lateral es más grueso para compensar la congruencia convexa con el cóndilo femoral lateral.',
    clue: 'Capa articular sobre el platillo tibial externo, del mismo lado que el peroné.',
  }),
  Object.freeze({
    labelIndex: 8,
    id: 'cartilago_rotuliano',
    name: 'Cartílago Articular Rotuliano',
    latin: 'Cartilago articularis patellae',
    compartment: 'cartilago_articular',
    colorHex: '#7dd3fc',
    defaultOpacity: 0.88,
    difficulty: 2,
    huTypical: 'RM T1: banda condral muy gruesa (hasta 5–6 mm) de señal intermedia posterior a la rótula',
    explodeOffset: Object.freeze([0.0, 0.05, 0.16]),
    cameraOffset: Object.freeze([0.42, 0.06, 0.32]),
    description:
      'El cartílago articular más grueso del cuerpo humano, tapizando las carillas medial, lateral y crestal de la cara posterior de la rótula frente a la tróclea femoral.',
    ctLandmarks:
      'Cojín semicircular de señal gris intermedia adherido a la cara posterior de la rótula y confrontado con la tróclea del cartílago femoral.',
    clinicalPearl:
      'La condromalacia rotuliana se manifiesta precozmente como abombamiento, fisuras lineales hiperintensas en T2/DP o pérdida de grosor del cartílago retropatelar.',
    clue: 'Gruesa capa de cartílago adherida a la cara posterior de la rótula.',
  }),
  Object.freeze({
    labelIndex: 9,
    id: 'menisco_medial',
    name: 'Menisco Medial (Interno)',
    latin: 'Meniscus medialis',
    compartment: 'meniscos',
    colorHex: '#f59e0b',
    difficulty: 1,
    huTypical: 'RM T1: fibrocartílago hipointenso (negro) en forma de «C» abierta y cuña triangular',
    explodeOffset: Object.freeze([-0.14, 0.0, 0.04]),
    cameraOffset: Object.freeze([-0.42, 0.06, 0.34]),
    description:
      'Fibrocartílago semilunar en forma de «C» abierta con cuerno posterior notablemente más ancho que el anterior, firmemente anclado a la cápsula y al ligamento colateral medial.',
    ctLandmarks:
      'En los cortes sagitales mediales aparece como dos triángulos negros (cuernos anterior y posterior) enfrentados vértice con vértice entre fémur y tibia mediales.',
    clinicalPearl:
      'Su escasa movilidad por estar adherido al LCM lo hace mucho más propenso a roturas (especialmente del cuerno posterior y raíz posterior) que el menisco lateral.',
    clue: 'Menisco interno en forma de «C» abierta con cuerno posterior más ancho, adherido al LCM.',
  }),
  Object.freeze({
    labelIndex: 10,
    id: 'menisco_lateral',
    name: 'Menisco Lateral (Externo)',
    latin: 'Meniscus lateralis',
    compartment: 'meniscos',
    colorHex: '#fbbf24',
    difficulty: 1,
    huTypical: 'RM T1: fibrocartílago hipointenso en anillo cerrado casi simétrico',
    explodeOffset: Object.freeze([0.14, 0.0, 0.04]),
    cameraOffset: Object.freeze([0.42, 0.06, 0.34]),
    description:
      'Fibrocartílago externo de radio más cerrado y uniforme ("en O" incompleta) que cubre un mayor porcentaje del platillo tibial lateral, sin unirse al LCL por el paso del tendón poplíteo.',
    ctLandmarks:
      'En sagital externo sus cuernos anterior y posterior muestran altura similar («corbata de moño»); situado del mismo lado que el peroné y el LCL.',
    clinicalPearl:
      'Un menisco lateral discoide congénito pierde la forma semilunar y muestra continuidad en > 3 cortes sagitales contiguos de 4 mm en "pajarita".',
    clue: 'Menisco externo en anillo casi cerrado de espesor uniforme, del lado del peroné.',
  }),
  Object.freeze({
    labelIndex: 11,
    id: 'ligamento_cruzado_anterior',
    name: 'Ligamento Cruzado Anterior (LCA)',
    latin: 'Ligamentum cruciatum anterius',
    compartment: 'ligamentos_tendones',
    colorHex: '#f43f5e',
    difficulty: 1,
    huTypical: 'RM T1: banda oblicua estriada hipointensa paralela al techo de Blumensaat',
    explodeOffset: Object.freeze([0.0, 0.04, 0.04]),
    cameraOffset: Object.freeze([0.40, 0.08, 0.30]),
    description:
      'Principal estabilizador frente a la traslación tibial anterior y rotación interna; discurre oblicuamente desde la cara medial del cóndilo femoral lateral hasta el área intercondílea anterior tibial.',
    ctLandmarks:
      'Banda recta en la escotadura intercondílea central, anterior al LCP, con fibras oblicuas hacia adelante e inferiormente (~45–55°) paralelas a la línea de Blumensaat.',
    clinicalPearl:
      'La discontinuidad focal, orientación horizontalizada u edema difuso ("signo de la escotadura vacía") en sagital/coronal confirman la rotura completa del LCA.',
    clue: 'Ligamento intraarticular oblicuo desde cóndilo externo posterior hacia meseta tibial anterior.',
  }),
  Object.freeze({
    labelIndex: 12,
    id: 'ligamento_cruzado_posterior',
    name: 'Ligamento Cruzado Posterior (LCP)',
    latin: 'Ligamentum cruciatum posterius',
    compartment: 'ligamentos_tendones',
    colorHex: '#e11d48',
    difficulty: 1,
    huTypical: 'RM T1: cordón grueso y homogéneamente negro en curva de «palo de hockey»',
    explodeOffset: Object.freeze([0.0, 0.02, -0.06]),
    cameraOffset: Object.freeze([0.40, 0.08, -0.32]),
    description:
      'Ligamento más grueso y resistente de la rodilla; limita el desplazamiento tibial posterior extendiéndose desde la cara lateral del cóndilo femoral medial hacia el borde posterior tibial.',
    ctLandmarks:
      'Cordón posterior al LCA en el centro articular, característico por su arco cóncavo hacia delante y su señal negra densa y uniforme en extensión.',
    clinicalPearl:
      'En flexión pasiva o reposo normal adopta una curva suave; una señal focal intrasustancia y engrosamiento > 7 mm en sagital sugieren desgarro del LCP.',
    clue: 'Ligamento grueso y muy oscuro en forma de «palo de hockey», posterior al LCA.',
  }),
  Object.freeze({
    labelIndex: 13,
    id: 'ligamento_colateral_medial',
    name: 'Ligamento Colateral Medial (LCM)',
    latin: 'Ligamentum collaterale tibiale',
    compartment: 'ligamentos_tendones',
    colorHex: '#a855f7',
    difficulty: 2,
    huTypical: 'RM T1: banda plana hipointensa medial que une epicóndilo medial y tibia',
    explodeOffset: Object.freeze([-0.20, 0.0, 0.0]),
    cameraOffset: Object.freeze([-0.46, 0.06, 0.24]),
    description:
      'Complejo ligamentoso plano en el flanco interno de la rodilla (fascículos superficial y profundo meniscofemoral/meniscotibial), principal freno frente al estrés en valgo.',
    ctLandmarks:
      'Visible de arriba abajo en cortes coronales mediales como una cinta negra adherida a la cara externa del menisco medial.',
    clinicalPearl:
      'La "tríada desgraciada de O’Donoghue" asocia rotura del LCA, lesión del LCM y desgarro meniscal tras traumatismo en valgo y rotación.',
    clue: 'Banda laminar vertical en el borde interno de la rodilla, fusionada al menisco medial.',
  }),
  Object.freeze({
    labelIndex: 14,
    id: 'ligamento_colateral_lateral',
    name: 'Ligamento Colateral Lateral (LCL)',
    latin: 'Ligamentum collaterale fibulare',
    compartment: 'ligamentos_tendones',
    colorHex: '#c084fc',
    difficulty: 2,
    huTypical: 'RM T1: cordón redondeado hipointenso extracapsular hacia la cabeza del peroné',
    explodeOffset: Object.freeze([0.20, 0.0, -0.04]),
    cameraOffset: Object.freeze([0.46, 0.06, -0.22]),
    description:
      'Cordón fibroso tenso del compartimento externo que desciende oblicuamente posterior desde el epicóndilo femoral lateral hasta la cara lateral de la cabeza del peroné, separado del menisco lateral.',
    ctLandmarks:
      'Trayecto oblicuo superoanterior a inferoposterior en cortes coronales y sagitales externos hasta confluir en la cabeza del peroné junto al tendón del bíceps.',
    clinicalPearl:
      'A diferencia del LCM, el LCL es extracapsular y no se inserta en el menisco lateral; raramente se lesiona de forma aislada fuera de lesiones posterolaterales.',
    clue: 'Cordón fibroso externo que baja oblicuo desde el fémur hasta la cabeza del peroné.',
  }),
  Object.freeze({
    labelIndex: 15,
    id: 'tendon_rotuliano',
    name: 'Tendón / Ligamento Rotuliano',
    latin: 'Ligamentum patellae',
    compartment: 'ligamentos_tendones',
    colorHex: '#34d399',
    difficulty: 1,
    huTypical: 'RM T1: cinta plana y densa muy hipointensa desde ápex rotuliano a tuberosidad tibial',
    explodeOffset: Object.freeze([0.0, -0.08, 0.24]),
    cameraOffset: Object.freeze([0.44, -0.02, 0.40]),
    description:
      'Continuación distal del aparato extensor desde el polo inferior de la rótula hasta la tuberosidad anterior de la tibia (TAT), inmediatamente anterior a la grasa de Hoffa.',
    ctLandmarks:
      'Cinta longitudinal anterior en plano sagital medio, rectilínea y negra, situada detrás del tejido subcutáneo y por delante del cuerpo adiposo infrapatelar.',
    clinicalPearl:
      'La tendinopatía rotuliana proximal ("rodilla del saltador") produce engrosamiento focal y señal hiperintensa en el polo inferior rotuliano.',
    clue: 'Cinta tendinosa anterior que une el vértice inferior de la rótula con la tibia proximal.',
  }),
  Object.freeze({
    labelIndex: 16,
    id: 'tendon_cuadriceps',
    name: 'Tendón del Cuádriceps',
    latin: 'Tendo musculi quadricipitis femoris',
    compartment: 'ligamentos_tendones',
    colorHex: '#10b981',
    difficulty: 2,
    huTypical: 'RM T1: banda multilaminar hipointensa superior a la rótula',
    explodeOffset: Object.freeze([0.0, 0.16, 0.20]),
    cameraOffset: Object.freeze([0.44, 0.14, 0.38]),
    description:
      'Tendón ancho formado por la convergencia trifascicular del recto femoral, vasto medial/lateral y vasto intermedio, insertado en la base o polo superior de la rótula.',
    ctLandmarks:
      'Estructura laminar hipointensa en la región anterior suprapatelar, justo por encima del receso articular suprarrotuliano y anterior a la diáfisis femoral.',
    clinicalPearl:
      'En RM sagital se distingue normalmente su arquitectura estratificada en capas trilaminares con finas vetas grasas interfasciculares.',
    clue: 'Tendón ancho anterior situado inmediatamente por encima del polo superior de la rótula.',
  }),
]);

export const SHOULDER_MRI_COMPARTMENTS = Object.freeze({
  oseo_hombro: Object.freeze({
    id: 'oseo_hombro',
    name: 'Complejo Óseo y Cintura Escapular',
    color: '#e2e8f0',
    accent: '#f8fafc',
  }),
  manguito_rotador: Object.freeze({
    id: 'manguito_rotador',
    name: 'Manguito Rotador',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
  musculos_hombro: Object.freeze({
    id: 'musculos_hombro',
    name: 'Musculatura Deltoidea y Periescapular',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  relaciones_toracicas: Object.freeze({
    id: 'relaciones_toracicas',
    name: 'Relaciones Cervicotorácicas',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
});

export const SHOULDER_MRI_WINDOWS = Object.freeze({
  shoulder_mri: Object.freeze({
    id: 'shoulder_mri',
    label: 'Hombro RM',
    shortLabel: 'Hombro',
    ww: 780,
    wl: 420,
  }),
  muscle_detail: Object.freeze({
    id: 'muscle_detail',
    label: 'Manguito / Músculo',
    shortLabel: 'Manguito',
    ww: 520,
    wl: 340,
  }),
  bone_marrow: Object.freeze({
    id: 'bone_marrow',
    label: 'Médula / Cortical',
    shortLabel: 'Ósea RM',
    ww: 950,
    wl: 560,
  }),
  wide_mri: Object.freeze({
    id: 'wide_mri',
    label: 'Rango Amplio',
    shortLabel: 'Amplia',
    ww: 1200,
    wl: 600,
  }),
});

export const SHOULDER_MRI_ORGANS = Object.freeze([
  Object.freeze({
    labelIndex: 1,
    id: 'humero_proximal',
    name: 'Húmero Proximal',
    latin: 'Humerus (extremitas proximalis)',
    compartment: 'oseo_hombro',
    colorHex: '#e2e8f0',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea epifisaria hiperintensa con cortical hipointensa',
    explodeOffset: Object.freeze([0.24, -0.06, 0.04]),
    cameraOffset: Object.freeze([0.52, 0.14, 0.44]),
    description:
      'Epífisis y metáfisis proximal del húmero, compuesta por la cabeza humeral hemisférica articulada con la glena, el cuello anatómico y los tubérculos mayor (troquíter) y menor (troquín) separados por la corredera bicipital.',
    ctLandmarks:
      'Se identifica lateralmente como una estructura esférica de médula trabecular bien delimitada bajo el deltoides y enfrentada a la cavidad glenoidea.',
    clinicalPearl:
      'Las fracturas-luxaciones o un defecto de impactación posterolateral en la cabeza humeral (lesión de Hill-Sachs) son marcadores clásicos de inestabilidad glenohumeral anterior.',
    clue: 'Hueso largo lateral cuya cabeza hemisférica forma la articulación glenohumeral.',
  }),
  Object.freeze({
    labelIndex: 2,
    id: 'escapula',
    name: 'Escápula (Omóplato)',
    latin: 'Scapula',
    compartment: 'oseo_hombro',
    colorHex: '#cbd5e1',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea en cuello y espina con cortical fina hipointensa',
    explodeOffset: Object.freeze([-0.08, -0.02, -0.20]),
    cameraOffset: Object.freeze([0.48, 0.18, -0.42]),
    description:
      'Hueso plano triangular posterolateral del tórax que aporta la cavidad glenoidea, la espina de la escápula con su acromion terminal y la apófisis coracoides anterior.',
    ctLandmarks:
      'Su lámina separa anteriormente la fosa subescapular y posteriormente divide las fosas supraespinosa e infraespinosa mediante la espina escapular.',
    clinicalPearl:
      'La inclinación glenoidea y la morfología del acromion (Bigliani tipos I–III) influyen directamente en el pinzamiento subacromial sobre el tendón del supraespinoso.',
    clue: 'Hueso plano posterior en forma de Y en cortes sagitales que sostiene la cavidad glenoidea.',
  }),
  Object.freeze({
    labelIndex: 3,
    id: 'clavicula',
    name: 'Clavícula',
    latin: 'Clavicula',
    compartment: 'oseo_hombro',
    colorHex: '#f1f5f9',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea trabecular brillante con cortical negra en forma de S',
    explodeOffset: Object.freeze([-0.04, 0.24, 0.18]),
    cameraOffset: Object.freeze([0.44, 0.28, 0.46]),
    description:
      'Hueso largo en S itálica situado en la región anterosuperior de la cintura escapular, que actúa como puntal mecánico entre el manubrio esternal y el acromion.',
    ctLandmarks:
      'Recorre transversalmente la parte más alta y anterior del hombro, inmediatamente por encima del plexo braquial y los vasos subclavios.',
    clinicalPearl:
      'En la articulación acromioclavicular (AC), la artrosis con osteofitos inferiores puede comprimir la unión miotendinosa del supraespinoso.',
    clue: 'Puntal óseo anterosuperior en forma de S que conecta el esternón con el acromion.',
  }),
  Object.freeze({
    labelIndex: 4,
    id: 'supraespinoso',
    name: 'Músculo Supraespinoso',
    latin: 'Musculus supraspinatus',
    compartment: 'manguito_rotador',
    colorHex: '#f43f5e',
    difficulty: 1,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([0.04, 0.22, -0.02]),
    cameraOffset: Object.freeze([0.44, 0.26, 0.36]),
    description:
      'Músculo superior del manguito rotador originado en la fosa supraespinosa de la escápula; discurre bajo el arco coracoacromial hasta insertarse en la carilla superior del tubérculo mayor humeral.',
    ctLandmarks:
      'Alojado por encima de la espina escapular y por debajo del trapecio en cortes coronales y sagitales oblicuos (signo del "signo de la tangente" en Y escapular).',
    clinicalPearl:
      'Es el tendón del manguito rotador lesionado con mayor frecuencia (desgarros crónicos y atrofia de Goutallier evaluada en cortes sagitales en T1).',
    clue: 'Músculo superior del manguito alojado por encima de la espina de la escápula.',
  }),
  Object.freeze({
    labelIndex: 5,
    id: 'infraespinoso',
    name: 'Músculo Infraespinoso',
    latin: 'Musculus infraspinatus',
    compartment: 'manguito_rotador',
    colorHex: '#fb7185',
    difficulty: 1,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([0.04, -0.06, -0.22]),
    cameraOffset: Object.freeze([0.46, 0.10, -0.44]),
    description:
      'Potente rotador externo del hombro y componente posterosuperior del manguito rotador, situado en la amplia fosa infraespinosa dorsal de la escápula e insertado en la carilla media del tubérculo mayor.',
    ctLandmarks:
      'Adherido a la cara posterior del cuerpo escapular por debajo de la espina de la escápula y cubierto lateralmente por el deltoides posterior.',
    clinicalPearl:
      'Junto con el redondo menor garantiza la rotación externa activa; la denervación aislada del nervio supraescapular en la escotadura espinoglenoidea produce edema/atrofia selectiva del infraespinoso.',
    clue: 'Gran músculo posterior del manguito rotador en la cara dorsal de la escápula.',
  }),
  Object.freeze({
    labelIndex: 6,
    id: 'subescapular',
    name: 'Músculo Subescapular',
    latin: 'Musculus subscapularis',
    compartment: 'manguito_rotador',
    colorHex: '#e11d48',
    difficulty: 1,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([0.04, -0.02, 0.22]),
    cameraOffset: Object.freeze([0.46, 0.08, 0.44]),
    description:
      'Principal músculo anterior del manguito rotador y potente rotador interno; tapiza la cara costal anterior (fosa subescapular) de la escápula y se inserta en el tubérculo menor (troquín).',
    ctLandmarks:
      'En axial se observa inmediatamente por delante de la lámina escapular y posterior a la apófisis coracoides y la pared torácica.',
    clinicalPearl:
      'Sus roturas craneales suelen asociarse con luxación medial del tendón de la cabeza larga del bíceps al perder la polea bicipital anterior.',
    clue: 'Único músculo anterior del manguito rotador ubicado en la cara costal anterior de la escápula.',
  }),
  Object.freeze({
    labelIndex: 7,
    id: 'deltoides',
    name: 'Músculo Deltoides',
    latin: 'Musculus deltoideus',
    compartment: 'musculos_hombro',
    colorHex: '#f59e0b',
    defaultOpacity: 0.78,
    difficulty: 1,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([0.28, 0.08, 0.02]),
    cameraOffset: Object.freeze([0.56, 0.16, 0.40]),
    description:
      'Voluminoso músculo multipenniforme con tres porciones (clavicular, acromial y espinal) que envuelve en capuchón la cara lateral de la articulación glenohumeral y converge en la tuberosidad deltoidea del húmero.',
    ctLandmarks:
      'Capa muscular superficial más lateral del hombro que abraza el húmero proximal por delante, por fuera y por detrás bajo el tejido celular subcutáneo.',
    clinicalPearl:
      'Inervado por el nervio axilar (circunflejo); su integridad es esencial para mantener la elevación del brazo en prótesis invertida de hombro tras artropatía masiva del manguito.',
    clue: 'Gran músculo superficial en forma de capuchón sobre la cara externa del húmero proximal.',
  }),
  Object.freeze({
    labelIndex: 8,
    id: 'trapecio',
    name: 'Músculo Trapecio',
    latin: 'Musculus trapezius',
    compartment: 'musculos_hombro',
    colorHex: '#fbbf24',
    defaultOpacity: 0.78,
    difficulty: 2,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([-0.14, 0.20, -0.18]),
    cameraOffset: Object.freeze([0.46, 0.24, -0.40]),
    description:
      'Músculo superficial cervicotorácico posterior en lámina ancha que se inserta en el tercio lateral de la clavícula, el acromion y la espina escapular para elevar, rotar y retraer la escápula.',
    ctLandmarks:
      'Cubre el borde posterosuperior del cuello y el dorso alto inmediatamente superficial al supraespinoso, elevador de la escápula y romboides.',
    clinicalPearl:
      'Su parálisis por lesión iatrogénica del nervio espinal accesorio (XI par) produce caída del hombro y escápula alada lateral característica.',
    clue: 'Lámina muscular superficial posterosuperior que cubre al supraespinoso desde el cuello al acromion.',
  }),
  Object.freeze({
    labelIndex: 9,
    id: 'elevador_escapula',
    name: 'Músculo Elevador de la Escápula',
    latin: 'Musculus levator scapulae',
    compartment: 'musculos_hombro',
    colorHex: '#d97706',
    difficulty: 3,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([-0.16, 0.22, -0.06]),
    cameraOffset: Object.freeze([0.44, 0.26, -0.36]),
    description:
      'Cinta muscular posterolateral del cuello que desciende desde las apófisis transversas C1–C4 hasta el ángulo superior y borde medial supraespinoso de la escápula.',
    ctLandmarks:
      'Fascículo vertical situado profundo al trapecio superior, entre los escalenos/paravertebrales medialmente y el ángulo superomedial escapular.',
    clinicalPearl:
      'Es asiento frecuente de puntos gatillo miofasciales y atrapamiento dinámico en la unión con el nervio escapular dorsal.',
    clue: 'Banda muscular oblicua alta que asciende desde el ángulo superior escapular hacia la columna cervical.',
  }),
  Object.freeze({
    labelIndex: 10,
    id: 'romboides',
    name: 'Músculos Romboides',
    latin: 'Musculi rhomboidei major et minor',
    compartment: 'musculos_hombro',
    colorHex: '#ea580c',
    difficulty: 3,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([-0.16, 0.02, -0.22]),
    cameraOffset: Object.freeze([0.44, 0.14, -0.44]),
    description:
      'Plano muscular profundo interescapular (romboides menor y mayor) extendido oblicuamente desde las apófisis espinosas C7–T5 hasta todo el borde medial o vertebral de la escápula.',
    ctLandmarks:
      'Lámina oblicua situada exactamente entre el trapecio superficialmente y la musculatura paravertebral/erectora de la columna en profundidad.',
    clinicalPearl:
      'Junto con el serrato anterior estabiliza el borde medial escapular contra la parrilla costal para permitir la abducción estable del miembro superior.',
    clue: 'Lámina muscular medial y oblicua profunda al trapecio entre la columna dorsal y el borde vertebral escapular.',
  }),
  Object.freeze({
    labelIndex: 11,
    id: 'dorsal_ancho',
    name: 'Músculo Dorsal Ancho',
    latin: 'Musculus latissimus dorsi',
    compartment: 'musculos_hombro',
    colorHex: '#b45309',
    defaultOpacity: 0.80,
    difficulty: 2,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([0.14, -0.22, -0.16]),
    cameraOffset: Object.freeze([0.48, -0.06, -0.42]),
    description:
      'Amplio músculo dorsolateral inferior del tronco cuyo fascículo axilar asciende rodeando el ángulo inferior escapular y el redondo mayor hasta insertarse en el fondo de la corredera bicipital humeral.',
    ctLandmarks:
      'Visible en los cortes axiales y coronales más inferiores rodeando la pared torácica posterolateral bajo la punta de la escápula y hacia el pliegue axilar posterior.',
    clinicalPearl:
      'Forma el borde posterior de la axila y se utiliza ampliamente en transferencias tendinosas para reconstrucción de roturas irreparables del manguito posterosuperior.',
    clue: 'Gran músculo dorsal inferior que cruza el ángulo inferior escapular rumbo al pliegue axilar.',
  }),
  Object.freeze({
    labelIndex: 12,
    id: 'vertice_pulmonar',
    name: 'Vértice Pulmonar',
    latin: 'Apex pulmonis',
    compartment: 'relaciones_toracicas',
    colorHex: '#38bdf8',
    defaultOpacity: 0.52,
    difficulty: 2,
    huTypical: 'RM T1: vacío de señal alveolar marcadamente hipointenso',
    explodeOffset: Object.freeze([-0.22, -0.04, 0.06]),
    cameraOffset: Object.freeze([0.44, 0.14, 0.44]),
    description:
      'Cúpula craneal del pulmón delimitada en el opérculo torácico por la primera costilla y las inserciones escalénicas, medial a la fosa subescapular.',
    ctLandmarks:
      'Espacio oscuro casi negro (vacío de señal aéreo) en la cavidad hemitorácica medial, separado del subescapular por la pared costal.',
    clinicalPearl:
      'Los tumores del surco superior (tumor de Pancoast) pueden infiltrar el plexo braquial inferior simulando dolor radicular u hombro doloroso refractario.',
    clue: 'Cúpula pulmonar medial negra por aire intrapulmonar junto a la cara medial de la jaula torácica.',
  }),
  Object.freeze({
    labelIndex: 13,
    id: 'columna_cervicotoracica',
    name: 'Columna Cervicotorácica',
    latin: 'Columna vertebralis cervicothoracica',
    compartment: 'relaciones_toracicas',
    colorHex: '#0ea5e9',
    difficulty: 1,
    huTypical: 'RM T1: médula ósea vertebral hiperintensa en línea media',
    explodeOffset: Object.freeze([-0.26, 0.06, -0.10]),
    cameraOffset: Object.freeze([0.46, 0.18, -0.36]),
    description:
      'Segmento de transición cervicotorácica inferior (C6–T6 aprox.) con cuerpos vertebrales, pedículos, láminas y apófisis espinosas que sirven de eje medial para el trapecio, romboides y elevador escapular.',
    ctLandmarks:
      'Eje óseo medial segmentado alineado en el margen interno del estudio, dorsal al vértice pulmonar.',
    clinicalPearl:
      'La radiculopatía cervical C5–C6 es el principal diagnóstico diferencial neurológico de una rotura del manguito rotador.',
    clue: 'Eje vertebral óseo medial de referencia en el límite interno del campo escapular.',
  }),
  Object.freeze({
    labelIndex: 14,
    id: 'musculatura_paravertebral',
    name: 'Musculatura Paravertebral',
    latin: 'Musculus erector spinae',
    compartment: 'relaciones_toracicas',
    colorHex: '#6366f1',
    difficulty: 2,
    huTypical: 'RM T1: tejido muscular estriado de señal intermedia homogénea',
    explodeOffset: Object.freeze([-0.22, -0.02, -0.24]),
    cameraOffset: Object.freeze([0.44, 0.12, -0.44]),
    description:
      'Masa muscular profunda erectora de la columna y transversoespinosa alojada en el canal paravertebral posterior, inmediatamente medial a las costillas y anterior al trapecio y romboides.',
    ctLandmarks:
      'Columnas musculares simétricas flanqueando las apófisis espinosas dorsales, profundas a los músculos romboides.',
    clinicalPearl:
      'Sirve de referencia anatómica constante en RM sagital para graduar la infiltración grasa muscular en la transición cervicotorácica.',
    clue: 'Columna muscular dorsal profunda adosada directamente a los arcos posteriores vertebrales.',
  }),
]);

export const XRAY_WINDOWS = Object.freeze({
  rx_standard: Object.freeze({
    id: 'rx_standard',
    label: 'Estándar',
    shortLabel: 'Estándar',
    ww: 2200,
    wl: 350,
    xrayPreset: 'rx_standard',
  }),
  rx_bone: Object.freeze({
    id: 'rx_bone',
    label: 'Ósea',
    shortLabel: 'Ósea',
    ww: 2600,
    wl: 650,
    xrayPreset: 'rx_bone',
  }),
  rx_penetrated: Object.freeze({
    id: 'rx_penetrated',
    label: 'Penetrada',
    shortLabel: 'Penetrada',
    ww: 2800,
    wl: 450,
    xrayPreset: 'rx_penetrated',
  }),
  rx_inverted: Object.freeze({
    id: 'rx_inverted',
    label: 'Invertida',
    shortLabel: 'Invertida',
    ww: 2400,
    wl: 500,
    xrayPreset: 'rx_inverted',
  }),
});

export const REGIONS = Object.freeze({
  abdomen: Object.freeze({
    id: 'abdomen',
    label: 'Abdomen',
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D abdominal',
    pageTitle: 'AbdoTAC 3D — Atlas Radiológico Abdominal PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Órganos segmentados',
    searchPlaceholder: 'Buscar órgano en español o latín...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC real',
    attributionSource: 'TAC real: TotalSegmentator',
    attributionCaseSeparator: ' ',
    attributionLicense: 'CC-BY-4.0',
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
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · Tórax',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D torácica y cardíaca',
    pageTitle: 'AbdoTAC 3D · Tórax — Atlas Radiológico PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Estructuras segmentadas',
    searchPlaceholder: 'Buscar estructura torácica o en latín...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC real (Tórax)',
    attributionSource: 'TAC real (Tórax): TotalSegmentator',
    attributionCaseSeparator: ' ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora tórax y mediastino',
    emptyDesc:
      'Haz clic en los 5 lóbulos pulmonares, tráquea, esófago, cámaras cardíacas o grandes vasos en el TAC 2D o el modelo 3D.',
    defaultWindow: 'mediastinum',
    storageKey: 'abdo_tac_3d_thorax_progress_v1',
    compartments: THORAX_COMPARTMENTS,
    windows: THORAX_WINDOWS,
    organs: THORAX_ORGANS,
  }),
  brain: Object.freeze({
    id: 'brain',
    label: 'Cerebro',
    modality: 'mri',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · Cerebro',
    brandSubtitle: 'Correlación RM T1 2D + Neuroanatomía 3D',
    pageTitle: 'AbdoTAC 3D · Cerebro — Atlas Neuroanatómico RM T1 + 3D',
    viewerTitle: 'Visor RM 2D (T1)',
    intensityLabel: 'RM T1',
    detailIntensityPrefix: 'Señal T1',
    landmarksLabel: 'Referencias en RM T1',
    listTitle: 'Estructuras segmentadas',
    searchPlaceholder: 'Buscar estructura cerebral o en latín...',
    focusButtonLabel: 'Sincronizar corte RM y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la RM',
    attributionPrefix: 'RM cerebral real (T1): IXI Dataset',
    attributionSource: 'RM cerebral real (T1): IXI Dataset',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-SA-3.0',
    emptyTitle: 'Explora cerebro y fosa posterior',
    emptyDesc:
      'Haz clic en los hemisferios, cuerpo calloso, ventrículos, ganglios basales, hipocampo, tronco o cerebelo en la RM 2D o el modelo 3D.',
    defaultWindow: 'brain_t1',
    storageKey: 'abdo_tac_3d_brain_progress_v1',
    compartments: BRAIN_COMPARTMENTS,
    windows: BRAIN_WINDOWS,
    organs: BRAIN_ORGANS,
  }),
  msk: Object.freeze({
    id: 'msk',
    label: 'MSK',
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · MSK',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D MSK (Tórax, Abdomen y Pelvis)',
    pageTitle: 'AbdoTAC 3D · MSK — Atlas Musculoesquelético PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Estructuras MSK segmentadas',
    searchPlaceholder: 'Buscar hueso, músculo o término latino...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC MSK real: TotalSegmentator',
    attributionSource: 'TAC MSK real: TotalSegmentator',
    attributionCaseSeparator: ' ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora MSK: tórax, abdomen y pelvis',
    emptyDesc:
      'Haz clic en cintura escapular, parrilla costal, columna toracolumbar (T1–L5), sacro, pelvis, fémures o musculatura paravertebral, iliopsoas y glútea en el TAC 2D o el modelo 3D.',
    defaultWindow: 'bone',
    storageKey: 'abdo_tac_3d_msk_progress_v1',
    compartments: MSK_COMPARTMENTS,
    windows: MSK_WINDOWS,
    organs: MSK_ORGANS,
  }),
  skull: Object.freeze({
    id: 'skull',
    label: 'Cráneo',
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · Cráneo',
    brandSubtitle: 'Correlación PACS 2D + Osteología 3D Craneocervical',
    pageTitle: 'AbdoTAC 3D · Cráneo — Atlas Osteológico PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Huesos segmentados',
    searchPlaceholder: 'Buscar hueso craneal, vértebra o latín...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC Cráneo real: Visible Human / BodyParts3D',
    attributionSource: 'TAC Cráneo real: Visible Human / BodyParts3D',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0 / CC-BY-SA-2.1-JP',
    emptyTitle: 'Explora huesos del cráneo y cervicales',
    emptyDesc:
      'Haz clic en los huesos de la bóveda, base del cráneo, macizo facial, mandíbula o vértebras cervicales (C1–C7) en el TAC 2D o el modelo 3D.',
    defaultWindow: 'bone',
    storageKey: 'abdo_tac_3d_skull_progress_v1',
    compartments: SKULL_COMPARTMENTS,
    windows: SKULL_WINDOWS,
    organs: SKULL_ORGANS,
  }),
  upper_limb: Object.freeze({
    id: 'upper_limb',
    label: 'Ext. Sup.',
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · Ext. Sup.',
    brandSubtitle: 'Correlación PACS 2D + Osteología 3D de Extremidad Superior',
    pageTitle: 'AbdoTAC 3D · Ext. Sup. — Atlas Osteológico PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Huesos segmentados',
    searchPlaceholder: 'Buscar hueso de ext. superior o latín...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC Ext. Sup. real: Visible Human / BoneHub',
    attributionSource: 'TAC Ext. Sup. real: Visible Human / BoneHub',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora extremidad superior y mano',
    emptyDesc:
      'Haz clic en clavícula, escápula, húmero, radio, cúbito, los 8 huesos del carpo, metacarpianos o falanges en el TAC 2D o el modelo 3D.',
    defaultWindow: 'bone',
    storageKey: 'abdo_tac_3d_upper_limb_progress_v1',
    compartments: UPPER_LIMB_COMPARTMENTS,
    windows: UPPER_LIMB_WINDOWS,
    organs: UPPER_LIMB_ORGANS,
  }),
  lower_limb: Object.freeze({
    id: 'lower_limb',
    label: 'Ext. Inf.',
    modality: 'ct',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · Ext. Inf.',
    brandSubtitle: 'Correlación PACS 2D + Osteología 3D de Extremidad Inferior',
    pageTitle: 'AbdoTAC 3D · Ext. Inf. — Atlas Osteológico PACS + 3D',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    landmarksLabel: 'Referencias en TAC',
    listTitle: 'Huesos segmentados',
    searchPlaceholder: 'Buscar hueso de ext. inferior o latín...',
    focusButtonLabel: 'Sincronizar corte TAC y cámara 3D',
    hoverPrompt: 'Pasa el cursor por el TAC',
    attributionPrefix: 'TAC Ext. Inf. real: Visible Human / BoneHub',
    attributionSource: 'TAC Ext. Inf. real: Visible Human / BoneHub',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora extremidad inferior y pie',
    emptyDesc:
      'Haz clic en coxal, fémur, rótula, tibia, peroné, huesos del tarso, metatarsianos o falanges en el TAC 2D o el modelo 3D.',
    defaultWindow: 'bone',
    storageKey: 'abdo_tac_3d_lower_limb_progress_v1',
    compartments: LOWER_LIMB_COMPARTMENTS,
    windows: LOWER_LIMB_WINDOWS,
    organs: LOWER_LIMB_ORGANS,
  }),
  lumbar_mri: Object.freeze({
    id: 'lumbar_mri',
    label: 'RM Lumbar',
    modality: 'mri',
    defaultPlane: 'sagittal',
    brandTitle: 'AbdoTAC 3D · RM Lumbar',
    brandSubtitle: 'Correlación RM T2-SPACE 2D + Columna Lumbar 3D',
    pageTitle: 'AbdoTAC 3D · RM Lumbar — Atlas Espinal RM T2 + 3D',
    viewerTitle: 'Visor RM 2D (T2)',
    intensityLabel: 'RM T2',
    detailIntensityPrefix: 'Señal T2',
    landmarksLabel: 'Referencias en RM T2',
    listTitle: 'Estructuras lumbares',
    searchPlaceholder: 'Buscar vértebra, disco, canal o latín...',
    focusButtonLabel: 'Sincronizar corte RM y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la RM',
    attributionPrefix: 'RM Columna Lumbar real (T2-SPACE): SPIDER Dataset',
    attributionSource: 'RM Columna Lumbar real (T2-SPACE): SPIDER Dataset',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora columna lumbar en RM T2',
    emptyDesc:
      'Haz clic en las vértebras T11–L5, discos intervertebrales o el canal espinal con LCR brillante en la RM 2D o el modelo 3D.',
    defaultWindow: 'spine_t2',
    storageKey: 'abdo_tac_3d_lumbar_mri_progress_v1',
    compartments: LUMBAR_MRI_COMPARTMENTS,
    windows: LUMBAR_MRI_WINDOWS,
    organs: LUMBAR_MRI_ORGANS,
  }),
  abdomen_mri: Object.freeze({
    id: 'abdomen_mri',
    label: 'RM Abdomen',
    modality: 'mri',
    defaultPlane: 'axial',
    brandTitle: 'AbdoTAC 3D · RM Abdomen',
    brandSubtitle: 'Correlación RM T1 2D + Anatomía Abdominal 3D',
    pageTitle: 'AbdoTAC 3D · RM Abdomen — Atlas Abdominal RM T1 + 3D',
    viewerTitle: 'Visor RM 2D (T1)',
    intensityLabel: 'RM T1',
    detailIntensityPrefix: 'Señal RM',
    landmarksLabel: 'Referencias en RM',
    listTitle: 'Órganos en RM',
    searchPlaceholder: 'Buscar órgano abdominal en RM o latín...',
    focusButtonLabel: 'Sincronizar corte RM y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la RM',
    attributionPrefix: 'RM Abdomen real: AMOS22 Dataset',
    attributionSource: 'RM Abdomen real: AMOS22 Dataset',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora abdomen en RM T1',
    emptyDesc:
      'Haz clic en los 13 órganos abdominales y grandes vasos en la RM 2D o el modelo 3D para correlacionar su intensidad de señal.',
    defaultWindow: 'abdomen_mri',
    storageKey: 'abdo_tac_3d_abdomen_mri_progress_v1',
    compartments: ABDOMEN_MRI_COMPARTMENTS,
    windows: ABDOMEN_MRI_WINDOWS,
    organs: ABDOMEN_MRI_ORGANS,
  }),
  knee_mri: Object.freeze({
    id: 'knee_mri',
    label: 'RM Rodilla',
    modality: 'mri',
    defaultPlane: 'sagittal',
    brandTitle: 'AbdoTAC 3D · RM Rodilla',
    brandSubtitle: 'Correlación RM 3D Isotrópica + Anatomía Articular de Rodilla',
    pageTitle: 'AbdoTAC 3D · RM Rodilla — Atlas Articular RM 3D + PACS',
    viewerTitle: 'Visor RM 2D (3D T1)',
    intensityLabel: 'RM T1',
    detailIntensityPrefix: 'Señal RM',
    landmarksLabel: 'Referencias en RM',
    listTitle: 'Estructuras articulares',
    searchPlaceholder: 'Buscar hueso, cartílago, menisco o ligamento...',
    focusButtonLabel: 'Sincronizar corte RM y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la RM',
    attributionPrefix: 'RM Rodilla real (3D T1): Open Knee(s)',
    attributionSource: 'RM Rodilla real (3D T1): Open Knee(s)',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora la articulación de la rodilla en RM 3D',
    emptyDesc:
      'Haz clic en huesos, cartílagos articulares, meniscos, ligamentos cruzados/colaterales o tendones en la RM 2D o el modelo 3D.',
    defaultWindow: 'knee_t1',
    storageKey: 'abdo_tac_3d_knee_mri_progress_v1',
    compartments: KNEE_MRI_COMPARTMENTS,
    windows: KNEE_MRI_WINDOWS,
    organs: KNEE_MRI_ORGANS,
  }),
  shoulder_mri: Object.freeze({
    id: 'shoulder_mri',
    label: 'RM Hombro',
    modality: 'mri',
    defaultPlane: 'coronal',
    brandTitle: 'AbdoTAC 3D · RM Hombro',
    brandSubtitle: 'Correlación RM 3D + Complejo Glenohumeral y Manguito Rotador',
    pageTitle: 'AbdoTAC 3D · RM Hombro — Atlas Articular y Muscular RM 3D + PACS',
    viewerTitle: 'Visor RM 2D (3D T1)',
    intensityLabel: 'RM T1',
    detailIntensityPrefix: 'Señal RM',
    landmarksLabel: 'Referencias en RM',
    listTitle: 'Estructuras del hombro',
    searchPlaceholder: 'Buscar hueso, músculo del manguito o latín...',
    focusButtonLabel: 'Sincronizar corte RM y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la RM',
    attributionPrefix: 'RM Hombro real (3D T1/Dixon): TotalSegmentator MRI + MuscleMap',
    attributionSource: 'RM Hombro real (3D T1/Dixon): TotalSegmentator MRI + MuscleMap',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0 / MIT',
    emptyTitle: 'Explora el complejo articular del hombro en RM 3D',
    emptyDesc:
      'Haz clic en húmero proximal, escápula, clavícula, supraespinoso, infraespinoso, subescapular, deltoides o musculatura periescapular en la RM 2D o el modelo 3D.',
    defaultWindow: 'shoulder_mri',
    storageKey: 'abdo_tac_3d_shoulder_mri_progress_v1',
    compartments: SHOULDER_MRI_COMPARTMENTS,
    windows: SHOULDER_MRI_WINDOWS,
    organs: SHOULDER_MRI_ORGANS,
  }),
  thorax_xray: Object.freeze({
    id: 'thorax_xray',
    label: 'RX Tórax',
    modality: 'xray',
    defaultPlane: 'frontal',
    defaultAngle: 0,
    frontalLabel: 'PA',
    brandTitle: 'AbdoTAC 3D · RX Tórax',
    brandSubtitle: 'Radiografía Digital Proyectada (DRR) + Tórax y Mediastino 3D',
    pageTitle: 'AbdoTAC 3D · RX Tórax — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Estructuras torácicas',
    searchPlaceholder: 'Buscar lóbulo pulmonar, corazón, vaso o latín...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Tórax (DRR física desde TAC real): TotalSegmentator',
    attributionSource: 'RX Tórax (DRR física desde TAC real): TotalSegmentator',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora radiografía de tórax PA, oblicua y lateral',
    emptyDesc:
      'Haz clic en los campos pulmonares, silueta cardíaca, cayado aórtico, tráquea o grandes vasos sobre la placa RX 2D o el modelo 3D y rota el haz en vivo.',
    defaultWindow: 'rx_standard',
    storageKey: 'abdo_tac_3d_thorax_xray_progress_v1',
    compartments: THORAX_COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: THORAX_ORGANS,
  }),
  abdomen_xray: Object.freeze({
    id: 'abdomen_xray',
    label: 'RX Abdomen',
    modality: 'xray',
    defaultPlane: 'frontal',
    defaultAngle: 0,
    frontalLabel: 'AP',
    brandTitle: 'AbdoTAC 3D · RX Abdomen',
    brandSubtitle: 'Radiografía Simple Abdominal (DRR) + Correlación Visceral 3D',
    pageTitle: 'AbdoTAC 3D · RX Abdomen — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Vísceras proyectadas',
    searchPlaceholder: 'Buscar víscera, asa, vaso o término latino...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Abdomen (DRR física desde TAC real): TotalSegmentator',
    attributionSource: 'RX Abdomen (DRR física desde TAC real): TotalSegmentator',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora radiografía simple de abdomen',
    emptyDesc:
      'Haz clic en las sombras hepática, esplénica y renales, el estómago, el marco cólico o la pelvis sobre la placa RX 2D o el modelo 3D.',
    defaultWindow: 'rx_standard',
    storageKey: 'abdo_tac_3d_abdomen_xray_progress_v1',
    compartments: COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: ORGANS,
  }),
  msk_xray: Object.freeze({
    id: 'msk_xray',
    label: 'RX Columna',
    modality: 'xray',
    defaultPlane: 'frontal',
    defaultAngle: 0,
    frontalLabel: 'AP',
    brandTitle: 'AbdoTAC 3D · RX Columna y Pelvis',
    brandSubtitle: 'Radiografía Ósea de Tronco Completo (DRR) + Esqueleto Axial 3D',
    pageTitle: 'AbdoTAC 3D · RX Columna/MSK — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Estructuras óseas y MSK',
    searchPlaceholder: 'Buscar vértebra, costilla, pelvis o músculo...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Columna/MSK (DRR física desde TAC real): TotalSegmentator',
    attributionSource: 'RX Columna/MSK (DRR física desde TAC real): TotalSegmentator',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora radiografía de columna, tórax óseo y pelvis',
    emptyDesc:
      'Haz clic en clavículas, parrilla costal, cuerpos vertebrales T1–S5, pelvis ósea o grupos musculares en la placa RX 2D o el modelo 3D.',
    defaultWindow: 'rx_bone',
    storageKey: 'abdo_tac_3d_msk_xray_progress_v1',
    compartments: MSK_COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: MSK_ORGANS,
  }),
  skull_xray: Object.freeze({
    id: 'skull_xray',
    label: 'RX Cráneo',
    modality: 'xray',
    defaultPlane: 'lateral',
    defaultAngle: 90,
    frontalLabel: 'AP',
    brandTitle: 'AbdoTAC 3D · RX Cráneo',
    brandSubtitle: 'Radiografía Craneocervical (DRR Lateral/AP) + Osteología 3D',
    pageTitle: 'AbdoTAC 3D · RX Cráneo — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Huesos proyectados',
    searchPlaceholder: 'Buscar hueso craneal, silla turca, C1–C7 o latín...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Cráneo (DRR física desde TAC real): Visible Human / BodyParts3D',
    attributionSource: 'RX Cráneo (DRR física desde TAC real): Visible Human / BodyParts3D',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0 / CC-BY-SA-2.1-JP',
    emptyTitle: 'Explora radiografía lateral y AP de cráneo',
    emptyDesc:
      'Haz clic en bóveda craneal, base del cráneo, macizo facial, mandíbula o columna cervical C1–C7 sobre la placa RX 2D o el modelo 3D.',
    defaultWindow: 'rx_bone',
    storageKey: 'abdo_tac_3d_skull_xray_progress_v1',
    compartments: SKULL_COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: SKULL_ORGANS,
  }),
  upper_limb_xray: Object.freeze({
    id: 'upper_limb_xray',
    label: 'RX Ext. Sup.',
    modality: 'xray',
    defaultPlane: 'frontal',
    defaultAngle: 0,
    frontalLabel: 'AP',
    brandTitle: 'AbdoTAC 3D · RX Ext. Sup.',
    brandSubtitle: 'Radiografía Osteoarticular de Extremidad Superior (DRR) + 3D',
    pageTitle: 'AbdoTAC 3D · RX Ext. Sup. — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Huesos proyectados',
    searchPlaceholder: 'Buscar húmero, radio, cúbito, carpo o falange...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Ext. Sup. (DRR física desde TAC real): Visible Human / BoneHub',
    attributionSource: 'RX Ext. Sup. (DRR física desde TAC real): Visible Human / BoneHub',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora radiografía de extremidad superior',
    emptyDesc:
      'Haz clic en hombro, húmero, codo, antebrazo, huesos del carpo, metacarpianos o falanges en la placa RX 2D o el modelo 3D.',
    defaultWindow: 'rx_bone',
    storageKey: 'abdo_tac_3d_upper_limb_xray_progress_v1',
    compartments: UPPER_LIMB_COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: UPPER_LIMB_ORGANS,
  }),
  lower_limb_xray: Object.freeze({
    id: 'lower_limb_xray',
    label: 'RX Ext. Inf.',
    modality: 'xray',
    defaultPlane: 'frontal',
    defaultAngle: 0,
    frontalLabel: 'AP',
    brandTitle: 'AbdoTAC 3D · RX Ext. Inf.',
    brandSubtitle: 'Radiografía Osteoarticular de Extremidad Inferior (DRR) + 3D',
    pageTitle: 'AbdoTAC 3D · RX Ext. Inf. — Atlas Radiográfico DRR + 3D',
    viewerTitle: 'Visor RX 2D (DRR)',
    intensityLabel: 'Aten. RX',
    detailIntensityPrefix: 'Densidad / UH',
    landmarksLabel: 'Referencias en RX / TAC',
    listTitle: 'Huesos proyectados',
    searchPlaceholder: 'Buscar coxal, fémur, rótula, tibia, peroné o tarso...',
    focusButtonLabel: 'Sincronizar placa RX y cámara 3D',
    hoverPrompt: 'Pasa el cursor por la radiografía',
    attributionPrefix: 'RX Ext. Inf. (DRR física desde TAC real): Visible Human / BoneHub',
    attributionSource: 'RX Ext. Inf. (DRR física desde TAC real): Visible Human / BoneHub',
    attributionCaseSeparator: ' · ',
    attributionLicense: 'CC-BY-4.0',
    emptyTitle: 'Explora radiografía de extremidad inferior',
    emptyDesc:
      'Haz clic en cadera, fémur, rodilla, rótula, tibia, peroné, tarso o dedos del pie sobre la placa RX 2D o el modelo 3D.',
    defaultWindow: 'rx_bone',
    storageKey: 'abdo_tac_3d_lower_limb_xray_progress_v1',
    compartments: LOWER_LIMB_COMPARTMENTS,
    windows: XRAY_WINDOWS,
    organs: LOWER_LIMB_ORGANS,
  }),
});

export function getRegionConfig(regionId = 'abdomen') {
  return REGIONS[regionId] || REGIONS.abdomen;
}

export function formatRegionAttribution(regionId = 'abdomen', caseId = '') {
  const cfg = getRegionConfig(regionId);
  const source = cfg.attributionSource || cfg.attributionPrefix || 'TAC real: TotalSegmentator';
  const license = cfg.attributionLicense || 'CC-BY-4.0';
  const separator = cfg.attributionCaseSeparator ?? ' · ';
  const cleanCaseId = typeof caseId === 'string' ? caseId.trim() : '';
  const caseSegment = cleanCaseId ? `${separator}${cleanCaseId}` : '';
  return `${source}${caseSegment} (${license})`;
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
