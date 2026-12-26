import * as THREE from 'three';

/**
 * Paleta gouache cel-shaded para la Unidad de Neonatología,
 * heredada del ADN visual de Summer World (Studio Ghibli / Summer Afternoon).
 * Sombras siempre con color (lavanda / azul-petróleo), jamás negro sucio.
 */
export const WARD_COLORS = {
  // Arquitectura hospitalaria cálida Ghibli
  wallUpper: 0xf4efe2,       // Crema marfil luminoso
  wallLower: 0xb7d4c4,       // Verde menta-salvia pastel (zócalo clínico acogedor)
  wallTrim: 0xded2bc,        // Moldura arena clara
  ceiling: 0xf8f5ec,         // Cielo raso crema suave
  floorWood: 0xd9bc94,       // Piso vinílico madera miel cálida
  floorStripe: 0xc9ab81,     // Veta / junta sutil del piso
  windowFrame: 0xe8e0cf,     // Marco de ventanal crema
  doorWood: 0xc6986d,        // Puerta madera cálida
  doorGlass: 0xbde1ff,       // Cristal celeste pastel Summer World

  // Mobiliario clínico
  deskTop: 0xe6d4b8,         // Cubierta madera clara
  deskBody: 0x8fb3a3,        // Frente verde clínico suave
  cabinetWhite: 0xf2f0e8,    // Mueble clínico marfil
  cabinetAccent: 0x7aa9b8,   // Acento celeste hospitalario
  metalSoft: 0xc7d2d9,       // Acero inoxidable gouache (sin gris sucio)
  metalDark: 0x6f828f,       // Detalle metálico azul-pizarra
  sinkBasin: 0xe6eff2,       // Lavamanos porcelana clara

  // Incubadoras y cunas (Dräger Isolette 8000 y Dräger Caleo)
  incBase: 0xeef3f4,         // Base blanca cálida
  incPanel: 0x8db9ca,        // Panel control celeste
  isoBlue: 0x82abc6,         // Celeste acero gouache Dräger Isolette 8000
  isoDrawer: 0xdce2e4,       // Cajones perla Isolette 8000
  isoPedestal: 0xe7ecec,     // Base en X blanca Isolette 8000
  caleoBlue: 0x4f84bc,       // Azul cobalto suave Dräger Caleo
  caleoBlueDark: 0x3b6ea6,   // Borde superior azul Caleo
  caleoWhite: 0xedf1f2,      // Columna y base Caleo
  caleoBellows: 0x3c454e,    // Fuelle elevador Caleo
  wheelDark: 0x454f57,       // Ruedas médicas pizarra
  incMattress: 0xf9f1dc,     // Colchón crema
  incNest: 0xe9c8a8,         // Nido de contención durazno suave
  cribWood: 0xd4a97d,        // Madera silla padres
  cribGreen: 0x4b9968,       // Cuna neonatal hospitalaria verde (foto referencia)
  cribGreenSoft: 0x8cc7a0,   // Columna suave verde cuna
  cribBlue: 0x5d9ec7,        // Cuna neonatal hospitalaria celeste
  cribBlueSoft: 0x99c6e3,    // Columna suave celeste cuna
  sheetClean: 0xf7f8fa,      // Sábana limpia blanca-celeste
  sheetStain: 0xe3d398,      // Sábana manchada post-vómito

  // Bebés y ropa
  skinWarm: 0xf2c5a6,        // Tono piel suave
  swaddleBlue: 0xa7cde3,     // Mantita celeste
  swaddlePink: 0xf0bcc3,     // Mantita rosa pastel
  swaddleMint: 0xb4dbc4,     // Mantita menta
  swaddlePeach: 0xf5d1a9,    // Mantita durazno
  hairSoft: 0x694e3f,        // Cabello café cálido

  // Insumos médicos
  ambuGreen: 0x65b891,       // Bolsa de reanimación (Ambu) verde clínico
  ambuMask: 0xd9eef7,        // Mascarilla translúcida
  oxygenPort: 0x62b578,      // Toma de oxígeno verde
  airPort: 0xe8c468,         // Toma de aire amarillo cálido
  vacuumPort: 0x74a3cf,      // Toma de aspiración azul
  medBottle: 0xe58a73,       // Frasco medicamento coral
  waterBottle: 0x9cd0eb,     // Agua bidestilada celeste
  milkColor: 0xfff8e6,       // Leche materna / fórmula
  shampooPink: 0xf0a8b8,     // Shampoo neutro
  tubBlue: 0x9ecbe0,         // Tina de baño
  scaleWhite: 0xf1f4f5,      // Pesa pediátrica

  // Rincón de desayuno / estar
  tableWood: 0xc89a6f,
  mugCoral: 0xe07f67,
  breadWarm: 0xd9a76a,
  avocadoGreen: 0x8eb86e,

  // Padres de visita
  parentShirt: 0x7c9cb8,
  parentSweater: 0xd99679,
  parentPants: 0x5c6f82,
};

/**
 * Presets de iluminación adaptados de Summer World para interior de hospital
 * con ventanales al cielo exterior (Turno de Día y Turno de Noche).
 */
export const SHIFT_LIGHTING = {
  day: {
    name: 'Turno de Día (Mañana soleada)',
    sunDir: new THREE.Vector3(-0.35, 0.78, -0.52).normalize(),
    sunColor: new THREE.Color(1.02, 0.99, 0.93),
    shadowTint: new THREE.Color(0.64, 0.72, 0.78),
    skyTop: new THREE.Color(0.26, 0.58, 0.89),
    skyMid: new THREE.Color(0.47, 0.75, 0.94),
    skyHorizon: new THREE.Color(0.78, 0.90, 0.96),
    fogColor: new THREE.Color(0.92, 0.94, 0.92),
    cloudLit: new THREE.Color(1.0, 0.97, 0.89),
    cloudMid: new THREE.Color(0.95, 0.87, 0.76),
    cloudShadow: new THREE.Color(0.78, 0.83, 0.89),
    isNight: false,
    nightAmount: 0.0,
    ambientIntensity: 0.85,
    lampIntensity: 0.35,
  },
  night: {
    name: 'Turno de Noche (Guardia nocturna)',
    sunDir: new THREE.Vector3(0.32, 0.74, -0.58).normalize(),
    sunColor: new THREE.Color(0.84, 0.86, 0.94),
    shadowTint: new THREE.Color(0.36, 0.43, 0.58),
    skyTop: new THREE.Color(0.04, 0.08, 0.20),
    skyMid: new THREE.Color(0.09, 0.16, 0.34),
    skyHorizon: new THREE.Color(0.18, 0.27, 0.45),
    fogColor: new THREE.Color(0.22, 0.27, 0.38),
    cloudLit: new THREE.Color(0.46, 0.56, 0.74),
    cloudMid: new THREE.Color(0.27, 0.36, 0.54),
    cloudShadow: new THREE.Color(0.13, 0.19, 0.32),
    isNight: true,
    nightAmount: 1.0,
    ambientIntensity: 0.55,
    lampIntensity: 0.65,
  },
};
