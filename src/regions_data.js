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
  columna_lumbar: Object.freeze({
    id: 'columna_lumbar',
    name: 'Columna Lumbar y Sacro',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  pelvis_cadera: Object.freeze({
    id: 'pelvis_cadera',
    name: 'Pelvis y Cadera Ósea',
    color: '#f59e0b',
    accent: '#fcd34d',
  }),
  musculos_lumbares: Object.freeze({
    id: 'musculos_lumbares',
    name: 'Musculatura Lumbar y Psoas',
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
    id: 'vertebra_l1',
    labelIndex: 1,
    name: 'Vértebra Lumbar L1',
    latin: 'Vertebra lumbalis I',
    compartment: 'columna_lumbar',
    colorHex: '#38bdf8',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.24, -0.08],
    description:
      'Primera vértebra lumbar, situada en la transición toracolumbar bajo T12. Presenta un cuerpo vertebral reniforme, pedículos gruesos y apófisis mamilares.',
    ctLandmarks:
      'Cuerpo vertebral inmediatamente inferior al último par de costillas flotantes (T12) y al nivel de origen de las arterias renales y tronco celíaco/AMS.',
    clinicalPearl:
      'La unión toracolumbar (T12–L1) concentra la mayor incidencia de fracturas vertebrales traumáticas por cambio de rigidez axial.',
    clue: 'Primera vértebra lumbar inmediatamente por debajo de T12 (sin costillas).',
  },
  {
    id: 'vertebra_l2',
    labelIndex: 2,
    name: 'Vértebra Lumbar L2',
    latin: 'Vertebra lumbalis II',
    compartment: 'columna_lumbar',
    colorHex: '#60a5fa',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.16, -0.09],
    description:
      'Segunda vértebra lumbar con cuerpo vertebral robusto y apófisis costiformes bien desarrolladas para inserción del psoas mayor y cuadrado lumbar.',
    ctLandmarks:
      'Entre L1 y L3; a nivel L1–L2 termina habitualmente el cono medular en adultos y discurren los hilios renales.',
    clinicalPearl:
      'La punción lumbar y bloqueos raquídeos se realizan por debajo de L2–L3 para evitar lesionar el cono medular.',
    clue: 'Segunda vértebra lumbar; a nivel del borde inferior de L1–L2 termina el cono medular.',
  },
  {
    id: 'vertebra_l3',
    labelIndex: 3,
    name: 'Vértebra Lumbar L3',
    latin: 'Vertebra lumbalis III',
    compartment: 'columna_lumbar',
    colorHex: '#818cf8',
    difficulty: 2,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.08, -0.1],
    description:
      'Tercera vértebra lumbar, situada en el vértice anterior de la lordosis lumbar fisiológica. Posee el arco posterior más vertical del segmento lumbar medio.',
    ctLandmarks:
      'En el centro de la columna lumbar (debajo de L2 y sobre L4), anterior al músculo erector espinal y posterior a la aorta distal.',
    clinicalPearl:
      'El plano transumbilical y el origen de la arteria mesentérica inferior suelen proyectarse a la altura de L3.',
    clue: 'Vértebra lumbar central en el vértice de la lordosis, entre L2 y L4.',
  },
  {
    id: 'vertebra_l4',
    labelIndex: 4,
    name: 'Vértebra Lumbar L4',
    latin: 'Vertebra lumbalis IV',
    compartment: 'columna_lumbar',
    colorHex: '#a78bfa',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, 0.0, -0.11],
    description:
      'Cuarta vértebra lumbar con cuerpo amplio y apófisis transversas más cortas; suele coincidir con la línea intercrestal de Tuffier que une ambas crestas ilíacas.',
    ctLandmarks:
      'Alineada en plano axial con la bifurcación aórtica hacia las arterias ilíacas comunes y el borde superior de las crestas ilíacas.',
    clinicalPearl:
      'El disco L4–L5 y L5–S1 concentran más del 90 % de las hernias discales lumbares sintomáticas (radiculopatía L5 o S1).',
    clue: 'Vértebra lumbar alineada con la línea entre ambas crestas ilíacas y la bifurcación aórtica.',
  },
  {
    id: 'vertebra_l5',
    labelIndex: 5,
    name: 'Vértebra Lumbar L5',
    latin: 'Vertebra lumbalis V',
    compartment: 'columna_lumbar',
    colorHex: '#c084fc',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.07, -0.12],
    description:
      'Última y más voluminosa vértebra lumbar, con cuerpo ligeramente cuneiforme de mayor altura anterior que posterior y gruesas apófisis transversas.',
    ctLandmarks:
      'Inmediatamente superior al promontorio sacro, entre las crestas ilíacas derechas e izquierdas y posterior a la confluencia iliocava.',
    clinicalPearl:
      'La espondilólisis del istmo interarticular (pars interarticularis) ocurre con máxima frecuencia en L5.',
    clue: 'Vértebra más caudal de la columna lumbar, justo por encima del sacro.',
  },
  {
    id: 'sacro',
    labelIndex: 6,
    name: 'Sacro',
    latin: 'Os sacrum',
    compartment: 'columna_lumbar',
    colorHex: '#fbbf24',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0, -0.14, -0.16],
    description:
      'Hueso triangular formado por la fusión de cinco vértebras sacras (S1–S5), articulado lateralmente con ambos ilíacos en las articulaciones sacroilíacas.',
    ctLandmarks:
      'Forma la pared posterior de la pelvis ósea desde el promontorio bajo L5 hasta el cóccix, con cuatro pares de forámenes sacros.',
    clinicalPearl:
      'Las fracturas de alas sacras (zonas de Denis I–III) pueden pasar desapercibidas en radiografía simple pero son evidentes en reconstrucción coronal TAC.',
    clue: 'Hueso triangular posterior de la pelvis entre ambos huesos coxales bajo L5.',
  },
  {
    id: 'coxal_derecho',
    labelIndex: 7,
    name: 'Hueso Coxal Derecho',
    latin: 'Os coxae dextrum',
    compartment: 'pelvis_cadera',
    colorHex: '#f59e0b',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.22, -0.08, 0.02],
    description:
      'Hueso plano par resultante de la fusión del ilion, isquion y pubis en el acetábulo derecho. Forma la mitad derecha del anillo pélvico.',
    ctLandmarks:
      'Se extiende desde la cresta ilíaca derecha hasta la sínfisis púbica y tuberosidad isquiática, articulándose con sacro y cabeza femoral derecha.',
    clinicalPearl:
      'En trauma pélvico de alta energía se evalúa la integridad del anillo en los arcos anteriores (ramas ilio/isquiopúbicas) y sacroilíacos.',
    clue: 'Mitad derecha de la pelvis ósea (ilion, isquion y pubis derechos).',
  },
  {
    id: 'coxal_izquierdo',
    labelIndex: 8,
    name: 'Hueso Coxal Izquierdo',
    latin: 'Os coxae sinistrum',
    compartment: 'pelvis_cadera',
    colorHex: '#fb923c',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.22, -0.08, 0.02],
    description:
      'Hueso plano par izquierdo compuesto por ilion, isquion y pubis unidos en el acetábulo izquierdo, delimitando lateralmente la cavidad pélvica.',
    ctLandmarks:
      'Simétrico al coxal derecho; el acetábulo izquierdo recibe a la cabeza femoral izquierda y la espina ilíaca anterosuperior marca su borde anterior.',
    clinicalPearl:
      'La línea iliopectínea y la línea ilioisquiática en TAC axial/coronal son clave para clasificar fracturas de las columnas acetabulares.',
    clue: 'Mitad izquierda de la pelvis ósea que incluye el acetábulo izquierdo.',
  },
  {
    id: 'femur_derecho',
    labelIndex: 9,
    name: 'Fémur Proximal Derecho',
    latin: 'Femur dextrum',
    compartment: 'pelvis_cadera',
    colorHex: '#fde047',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [-0.24, -0.22, 0.06],
    description:
      'Extremo proximal del fémur derecho que incluye la cabeza femoral esférica en el acetábulo, el cuello femoral, los trocánteres mayor y menor y la diáfisis proximal.',
    ctLandmarks:
      'Segmento articular inferior de la cadera derecha; el ángulo cervicodiafisario normal oscila entre 125° y 135°.',
    clinicalPearl:
      'La línea de Shenton y las trabéculas de compresión del cuello femoral son esenciales al descartar fracturas subcapitales o pertrocantéreas.',
    clue: 'Hueso proximal de la extremidad inferior derecha articulado con el acetábulo derecho.',
  },
  {
    id: 'femur_izquierdo',
    labelIndex: 10,
    name: 'Fémur Proximal Izquierdo',
    latin: 'Femur sinistrum',
    compartment: 'pelvis_cadera',
    colorHex: '#facc15',
    difficulty: 1,
    huTypical: '400 a 1200 UH (hueso cortical/trabecular)',
    explodeOffset: [0.24, -0.22, 0.06],
    description:
      'Extremo proximal del fémur izquierdo formado por cabeza, cuello, trocánter mayor lateral (inserción del glúteo medio/menor) y trocánter menor medial (iliopsoas).',
    ctLandmarks:
      'Articulación coxofemoral izquierda en los cortes pélvicos inferiores, simétrico al fémur derecho.',
    clinicalPearl:
      'El trocánter menor recibe la inserción del tendón del iliopsoas; una avulsión en adultos obliga a descartar lesión tumoral subyacente.',
    clue: 'Cabeza, cuello y trocánteres proximales del fémur izquierdo.',
  },
  {
    id: 'iliopsoas_derecho',
    labelIndex: 11,
    name: 'Músculo Iliopsoas Derecho',
    latin: 'Musculus iliopsoas dexter',
    compartment: 'musculos_lumbares',
    colorHex: '#ef4444',
    defaultOpacity: 0.85,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.12, 0.02, 0.1],
    description:
      'Unidad muscular compuesta por el psoas mayor (originado en T12–L5) y el músculo ilíaco (fosa ilíaca interna derecha), principal flexor de la cadera derecha.',
    ctLandmarks:
      'Desciende lateral a los cuerpos lumbares derechos, se une al músculo ilíaco en la fosa ilíaca y cruza anterior a la cadera hacia el trocánter menor derecho.',
    clinicalPearl:
      'Los abscesos o hematomas del psoas obliteran los planos grasos retroperitoneales y pueden descender hasta la ingle siguiendo su vaina.',
    clue: 'Músculo largo derecho que desciende junto a los cuerpos vertebrales L1–L5 hacia la fosa ilíaca.',
  },
  {
    id: 'iliopsoas_izquierdo',
    labelIndex: 12,
    name: 'Músculo Iliopsoas Izquierdo',
    latin: 'Musculus iliopsoas sinister',
    compartment: 'musculos_lumbares',
    colorHex: '#f87171',
    defaultOpacity: 0.85,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.12, 0.02, 0.1],
    description:
      'Unidad miotendinosa izquierda formada por psoas mayor e ilíaco, que tapiza la pared abdominal posterior izquierda y la fosa ilíaca homolateral.',
    ctLandmarks:
      'Lateral izquierdo a L1–L5, posterior al colon descendente/riñón izquierdo y convergente hacia el trocánter menor izquierdo.',
    clinicalPearl:
      'En TAC simple, la asimetría hipodensa del músculo psoas suele indicar edema, colección o necrosis inflamatoria de origen renal, espinal o intestinal.',
    clue: 'Músculo paravertebral anterior izquierdo que discurre por la fosa ilíaca hacia el fémur izquierdo.',
  },
  {
    id: 'erector_espinal_derecho',
    labelIndex: 13,
    name: 'Erector Espinal Derecho',
    latin: 'Musculus erector spinae dexter',
    compartment: 'musculos_lumbares',
    colorHex: '#dc2626',
    defaultOpacity: 0.72,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.1, 0.06, -0.22],
    description:
      'Masa muscular paravertebral posterior derecha (iliocostal, longísimo, espinoso y multífido) encargada de la extensión y estabilización del raquis lumbar.',
    ctLandmarks:
      'Ocupa el canal paravertebral posterior derecho, lateral a las apófisis espinosas lumbares y dorsal a las apófisis transversas.',
    clinicalPearl:
      'En lumbalgia crónica se evalúa en TAC/RM la atrofia con infiltración grasa de los multífidos y erectores espinales en los canales paravertebrales.',
    clue: 'Masa muscular dorsal paravertebral derecha situada detrás de las vértebras lumbares.',
  },
  {
    id: 'erector_espinal_izquierdo',
    labelIndex: 14,
    name: 'Erector Espinal Izquierdo',
    latin: 'Musculus erector spinae sinister',
    compartment: 'musculos_lumbares',
    colorHex: '#fb7185',
    defaultOpacity: 0.72,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.1, 0.06, -0.22],
    description:
      'Complejo muscular extensor y rotador izquierdo de la columna dorsolumbar, rodeado posteriormente por la fascia toracolumbar.',
    ctLandmarks:
      'A la izquierda de las apófisis espinosas de L1–L5 y dorsolateral a las láminas vertebrales y articulaciones facetarias izquierdas.',
    clinicalPearl:
      'Su densidad muscular homogénea (40–60 UH) sirve de referencia para detectar hipoatenuación por esteatosis o hematoma postraumático.',
    clue: 'Masa muscular dorsal paravertebral izquierda flanqueando las apófisis espinosas lumbares.',
  },
  {
    id: 'gluteo_mayor_derecho',
    labelIndex: 15,
    name: 'Glúteo Mayor Derecho',
    latin: 'Musculus gluteus maximus dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#ec4899',
    defaultOpacity: 0.42,
    difficulty: 1,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.22, -0.1, -0.24],
    description:
      'Músculo más grande y superficial de la región glútea derecha; extensor y rotador externo potente del muslo derecho.',
    ctLandmarks:
      'Plano más posterior y superficial de la nalga derecha, cubriendo el sacro lateral, ligamento sacrotuberoso, glúteo medio y nervio ciático.',
    clinicalPearl:
      'Por su espesor muscular es visible de inmediato bajo el tejido celular subcutáneo glúteo; en su cara profunda discurre el nervio ciático derecho.',
    clue: 'Músculo más superficial y voluminoso de la región glútea derecha.',
  },
  {
    id: 'gluteo_mayor_izquierdo',
    labelIndex: 16,
    name: 'Glúteo Mayor Izquierdo',
    latin: 'Musculus gluteus maximus sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#f472b6',
    defaultOpacity: 0.42,
    difficulty: 1,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.22, -0.1, -0.24],
    description:
      'Músculo glúteo más superficial y grueso del lado izquierdo, extendido desde la cresta ilíaca posterior y el sacro hacia el tracto iliotibial y tuberosidad glútea.',
    ctLandmarks:
      'Capa muscular posterolateral superficial izquierda, dorsal al glúteo medio izquierdo y al isquion.',
    clinicalPearl:
      'Las inyecciones intramusculares glúteas deben evitar el cuadrante inferomedial del glúteo mayor para proteger el nervio ciático.',
    clue: 'Músculo glúteo más posterior y superficial del lado izquierdo.',
  },
  {
    id: 'gluteo_medio_derecho',
    labelIndex: 17,
    name: 'Glúteo Medio Derecho',
    latin: 'Musculus gluteus medius dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#db2777',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.26, -0.06, -0.1],
    description:
      'Principal abductor y estabilizador pélvico de la cadera derecha durante la marcha, situado en el plano intermedio entre glúteo mayor y glúteo menor.',
    ctLandmarks:
      'Tapiza la cara glútea externa del ala ilíaca derecha entre las líneas glúteas anterior y posterior, convergiendo hacia el trocánter mayor derecho.',
    clinicalPearl:
      'Su rotura tendinosa o denervación (nervio glúteo superior) produce el signo de Trendelenburg con caída pélvica contralateral.',
    clue: 'Músculo abductor derecho en plano intermedio sobre la cara externa del ala ilíaca.',
  },
  {
    id: 'gluteo_medio_izquierdo',
    labelIndex: 18,
    name: 'Glúteo Medio Izquierdo',
    latin: 'Musculus gluteus medius sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#e879f9',
    defaultOpacity: 0.62,
    difficulty: 2,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.26, -0.06, -0.1],
    description:
      'Músculo abductor izquierdo en abanico que se origina en la superficie externa del ilion izquierdo y se inserta en la carilla lateral/superoposterior del trocánter mayor.',
    ctLandmarks:
      'Entre la cara lateral del ala ilíaca izquierda / glúteo menor (profundo) y el glúteo mayor / grasa subcutánea (superficial).',
    clinicalPearl:
      'Conocido como el "manguito rotador de la cadera", junto al glúteo menor suele afectarse en la tendinopatía del trocánter mayor.',
    clue: 'Músculo glúteo intermedio izquierdo aplicado lateralmente al ilion y profundo al glúteo mayor.',
  },
  {
    id: 'gluteo_menor_derecho',
    labelIndex: 19,
    name: 'Glúteo Menor Derecho',
    latin: 'Musculus gluteus minimus dexter',
    compartment: 'musculos_gluteos',
    colorHex: '#a855f7',
    defaultOpacity: 0.88,
    difficulty: 3,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [-0.24, -0.1, -0.02],
    description:
      'Músculo más profundo del grupo glúteo derecho, en contacto directo con la tabla externa del ala ilíaca derecha y la cápsula articular coxofemoral.',
    ctLandmarks:
      'Adosado directamente a la cortical ósea lateral del ilion derecho, completamente cubierto por el glúteo medio derecho.',
    clinicalPearl:
      'Su plano fascial con el glúteo medio aloja el paquete neurovascular glúteo superior; inserta en la carilla anterior del trocánter mayor.',
    clue: 'Músculo glúteo más profundo del lado derecho, adherido al ala ilíaca bajo el glúteo medio.',
  },
  {
    id: 'gluteo_menor_izquierdo',
    labelIndex: 20,
    name: 'Glúteo Menor Izquierdo',
    latin: 'Musculus gluteus minimus sinister',
    compartment: 'musculos_gluteos',
    colorHex: '#c084fc',
    defaultOpacity: 0.88,
    difficulty: 3,
    huTypical: '35 a 65 UH (músculo esquelético)',
    explodeOffset: [0.24, -0.1, -0.02],
    description:
      'Músculo glúteo más profundo izquierdo, abductor y rotador interno de la cadera izquierda situado inmediatamente sobre la cara externa del ilion izquierdo.',
    ctLandmarks:
      'Separado del hueso ilíaco izquierdo solo por su inserción perióstica y cubierto lateralmente por el glúteo medio izquierdo.',
    clinicalPearl:
      'Las calcificaciones entesopáticas o bursitis en su inserción en el trocánter mayor son causa frecuente de dolor lateral de cadera.',
    clue: 'Músculo glúteo más profundo del lado izquierdo, directamente sobre la cortical ilíaca.',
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
    brandSubtitle: 'Correlación PACS 2D + Anatomía 3D musculoesquelética',
    viewerTitle: 'Visor TAC 2D',
    intensityLabel: 'HU',
    detailIntensityPrefix: 'UH',
    attributionPrefix: 'TAC MSK real: TotalSegmentator',
    emptyTitle: 'Explora pelvis, columna y músculos',
    emptyDesc:
      'Haz clic en las vértebras lumbares (L1–L5), sacro, pelvis, fémures, iliopsoas, erectores espinales o glúteos en el TAC 2D o el modelo 3D.',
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
