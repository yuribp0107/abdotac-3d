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

export const VALID_REGIONS = Object.freeze(['abdomen', 'thorax', 'brain', 'msk']);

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

export const REGIONS = Object.freeze({
  abdomen: Object.freeze({
    id: 'abdomen',
    label: 'Abdomen',
    brandTitle: 'AbdoTAC 3D',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D abdominal',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    attributionPrefix: 'TAC real',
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
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    attributionPrefix: 'TAC real (Tórax)',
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
    brandTitle: 'AbdoTAC 3D · Cerebro',
    brandSubtitle: 'Correlación RM T1 2D + Neuroanatomía 3D',
    viewerTitle: 'Visor RM 2D (T1)',
    intensityLabel: 'RM T1',
    detailIntensityPrefix: 'Señal T1',
    attributionPrefix: 'RM cerebral real (T1): IXI Dataset',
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
    brandTitle: 'AbdoTAC 3D · MSK',
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D MSK (Tórax, Abdomen y Pelvis)',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    attributionPrefix: 'TAC MSK real: TotalSegmentator',
    emptyTitle: 'Explora MSK: tórax, abdomen y pelvis',
    emptyDesc:
      'Haz clic en cintura escapular, parrilla costal, columna toracolumbar (T1–L5), sacro, pelvis, fémures o musculatura paravertebral, iliopsoas y glútea en el TAC 2D o el modelo 3D.',
    defaultWindow: 'bone',
    storageKey: 'abdo_tac_3d_msk_progress_v1',
    compartments: MSK_COMPARTMENTS,
    windows: MSK_WINDOWS,
    organs: MSK_ORGANS,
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
