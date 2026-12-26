import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorizeGeometry } from '../shaders/celPropMaterial.js';
import { createSketchLines } from '../shaders/sketchEdges.js';
import { WARD_COLORS } from '../core/palette.js';

/**
 * Utilidad para crear una malla cel-shaded fusionada con líneas dibujadas a mano.
 */
export function buildCelMesh(parts, material, { seed = 10, thresholdAngle = 26, keepChance = 0.78, sketchOpacity = 0.38 } = {}) {
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const lines = createSketchLines(merged, {
    seed,
    thresholdAngle,
    keepChance,
    opacity: sketchOpacity,
    wobble: 0.008,
  });
  mesh.add(lines);
  return mesh;
}

export function boxPart(w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return colorizeGeometry(g, color);
}

export function cylPart(rt, rb, h, segs, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return colorizeGeometry(g, color);
}

export function spherePart(r, ws, hs, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return colorizeGeometry(g, color);
}

/**
 * Crea un CanvasTexture dinámico para el monitor multiparámetro de cada cupo.
 */
export function createVitalMonitorScreen(babyName, cupoNum) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const state = {
    spo2: 97,
    hr: 138,
    temp: 36.7,
    status: 'Estable',
    alarm: false,
    crying: false,
    phase: cupoNum * 1.4,
  };

  function redraw(time = 0) {
    const alarmFlash = state.alarm && Math.floor(time * 4) % 2 === 0;
    ctx.fillStyle = alarmFlash ? '#4a1b24' : '#1b2833';
    ctx.fillRect(0, 0, 256, 176);

    // Header bar
    ctx.fillStyle = state.alarm ? '#d9534f' : '#2d4654';
    ctx.fillRect(0, 0, 256, 28);
    ctx.fillStyle = '#f4efe2';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`CUPO ${cupoNum} · ${babyName.toUpperCase()}`, 10, 19);

    // SpO2
    ctx.fillStyle = state.alarm ? '#ff7b7b' : '#7ae6b8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('SpO2 %', 12, 50);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`${Math.round(state.spo2)}`, 12, 84);

    // HR
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('FC lpm', 102, 50);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${Math.round(state.hr)}`, 102, 82);

    // Temp
    ctx.fillStyle = '#9cd0eb';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('T° C', 184, 50);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(state.temp.toFixed(1), 184, 80);

    // Waveform
    ctx.strokeStyle = state.alarm ? '#ff6b6b' : '#7ae6b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 10; x < 246; x += 4) {
      const t = (x * 0.08) + time * 4.5 + state.phase;
      const beat = Math.pow(Math.max(0, Math.sin(t)), 6) * (state.alarm ? 10 : 18);
      const y = 128 - beat + Math.sin(t * 2.1) * 2;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Status pill
    ctx.fillStyle = state.alarm ? '#ff595e' : state.crying ? '#f4a261' : '#3a6b5c';
    ctx.fillRect(10, 144, 236, 22);
    ctx.fillStyle = '#fff9ee';
    ctx.font = 'bold 12px system-ui, sans-serif';
    const label = state.alarm
      ? '⚠ DESATURACIÓN — ATENDER'
      : state.crying
        ? '😢 LLORANDO — CONSOLAR'
        : state.status;
    ctx.fillText(label, 18, 159);

    texture.needsUpdate = true;
  }

  redraw(0);
  return { texture, state, redraw };
}

/**
 * Crea un marcador flotante 3D (sprite canvas) sobre estaciones/bebés activos.
 */
export function createFloatingMarker() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.43, 1);
  sprite.visible = false;
  sprite.renderOrder = 10;

  let lastText = '';
  let lastBg = '';

  function setLabel(text, bg = '#2f6f5e', visible = true) {
    sprite.visible = visible;
    if (!visible) return;
    if (text === lastText && bg === lastBg) return;
    lastText = text;
    lastBg = bg;

    ctx.clearRect(0, 0, 256, 96);
    // Pill background
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(8, 14, 240, 56, 28);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fbf7ec';
    ctx.stroke();

    // Little pointer triangle
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(116, 70);
    ctx.lineTo(140, 70);
    ctx.lineTo(128, 86);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fffdf7';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
    tex.needsUpdate = true;
  }

  return { sprite, setLabel };
}

/**
 * Helper: crea una cúpula acrílica de una sola pieza (ExtrudeGeometry) con perfil
 * biselado (Isolette 8000) o curvo (Caleo), sin tapas internas ni cortes horizontales.
 */
function createAcrylicDome(width, height, depth, { curved = false, seed = 10, edgeColor = 0x4b748f } = {}) {
  const halfD = depth * 0.5;
  const shape = new THREE.Shape();

  if (curved) {
    // Perfil curvo estilo Dräger Caleo
    const wallH = height * 0.62;
    shape.moveTo(-halfD, 0);
    shape.lineTo(-halfD, wallH);
    shape.quadraticCurveTo(-halfD, height, -halfD * 0.52, height);
    shape.lineTo(halfD * 0.52, height);
    shape.quadraticCurveTo(halfD, height, halfD, wallH);
    shape.lineTo(halfD, 0);
    shape.closePath();
  } else {
    // Perfil trapezoidal achaflanado estilo Dräger Isolette 8000
    const wallH = height * 0.68;
    const topHalfD = halfD * 0.58;
    shape.moveTo(-halfD, 0);
    shape.lineTo(-halfD, wallH);
    shape.lineTo(-topHalfD, height);
    shape.lineTo(topHalfD, height);
    shape.lineTo(halfD, wallH);
    shape.lineTo(halfD, 0);
    shape.closePath();
  }

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 8,
  });
  // Centrar en X y rotar para que el perfil quede en YZ y la extrusión en X
  extrudeGeo.translate(0, 0, -width * 0.5);
  extrudeGeo.rotateY(Math.PI / 2);

  const domeMat = new THREE.MeshBasicMaterial({
    color: 0xcbe8ff,
    transparent: true,
    opacity: 0.30,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(extrudeGeo, domeMat);
  mesh.renderOrder = 3;
  const lines = createSketchLines(extrudeGeo, {
    seed,
    thresholdAngle: 18,
    keepChance: 0.92,
    opacity: 0.52,
    wobble: 0.004,
    color: edgeColor,
  });
  mesh.add(lines);
  return mesh;
}

/**
 * Helper: agrega un nido de contención neonatal acolchado (óvalo/herradura) sobre el colchón.
 */
function addBabyNestParts(parts, cx, baseY, cz) {
  // Base acolchada del nido
  parts.push(boxPart(0.56, 0.028, 0.32, WARD_COLORS.incNest, cx, baseY + 0.014, cz));
  // Rodillos laterales redondeados de contención
  parts.push(
    cylPart(0.036, 0.036, 0.44, 10, WARD_COLORS.incNest, cx, baseY + 0.042, cz - 0.14, 0, 0, Math.PI / 2),
    cylPart(0.036, 0.036, 0.44, 10, WARD_COLORS.incNest, cx, baseY + 0.042, cz + 0.14, 0, 0, Math.PI / 2),
    cylPart(0.036, 0.036, 0.28, 10, WARD_COLORS.incNest, cx - 0.24, baseY + 0.042, cz, Math.PI / 2, 0, 0),
    cylPart(0.036, 0.036, 0.28, 10, WARD_COLORS.incNest, cx + 0.24, baseY + 0.042, cz, Math.PI / 2, 0, 0)
  );
}

/**
 * Helper: anillo cel-shaded de portilla circular/ovalada con pestillo lateral.
 */
function torusPart(r, tube, radSegs, tubSegs, color, x, y, z, rx = 0, ry = 0, sx = 1, sy = 1) {
  const g = new THREE.TorusGeometry(r, tube, radSegs, tubSegs);
  g.scale(sx, sy, 1);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return colorizeGeometry(g, color);
}

/**
 * Construye el modelo 3D cel-shaded de la incubadora Dräger Isolette 8000
 * (cúpula trapezoidal continua de 1 pieza, pedales anclados al pedestal, ruedas exactas en las patas,
 * cajones anclados al chasis, portillas cel-shaded con pestillos, bandeja lateral y porta-suero).
 */
function buildIsolette8000(group, celMat, seedBase) {
  const parts = [];

  // 1. Base en X blanca con ángulo exacto y ruedas alineadas al final de cada brazo (tocando y=0)
  const legAngle = 0.46;
  const legLen = 1.02;
  const tipR = 0.46;
  const wxTip = Math.cos(legAngle) * tipR;
  const wzTip = Math.sin(legAngle) * tipR;

  parts.push(
    boxPart(legLen, 0.06, 0.095, WARD_COLORS.isoPedestal, 0, 0.145, 0, 0, legAngle, 0),
    boxPart(legLen, 0.06, 0.095, WARD_COLORS.isoPedestal, 0, 0.145, 0, 0, -legAngle, 0),
    boxPart(0.26, 0.13, 0.24, WARD_COLORS.isoPedestal, 0, 0.18, 0),
    // Columna elevadora central telescópica
    cylPart(0.082, 0.095, 0.52, 12, WARD_COLORS.isoPedestal, 0, 0.47, 0)
  );

  // 4 ruedas tocando exactamente el suelo (y=0.05 con radio 0.05) + horquillas unidas a las patas
  for (const [wx, wz] of [[-wxTip, wzTip], [wxTip, wzTip], [-wxTip, -wzTip], [wxTip, -wzTip]]) {
    parts.push(
      cylPart(0.05, 0.05, 0.036, 12, WARD_COLORS.wheelDark, wx, 0.05, wz, 0, 0, Math.PI / 2),
      boxPart(0.05, 0.085, 0.055, WARD_COLORS.isoPedestal, wx, 0.105, wz)
    );
  }

  // Pedales de elevación ANCLADOS con brazos metálicos sólidos al bloque central (cero flotación)
  for (const px of [-0.072, 0.072]) {
    parts.push(
      boxPart(0.028, 0.026, 0.16, WARD_COLORS.metalDark, px, 0.13, 0.12),
      boxPart(0.095, 0.026, 0.11, WARD_COLORS.metalSoft, px, 0.118, 0.21, 0.16, 0, 0)
    );
  }

  // 2. Dos módulos de cajones con columnas de anclaje sólidas al chasis celeste
  // Bloque izquierdo (gabinete alto) + soporte
  parts.push(
    cylPart(0.032, 0.032, 0.16, 8, WARD_COLORS.metalSoft, -0.28, 0.66, 0.04),
    boxPart(0.32, 0.29, 0.30, WARD_COLORS.isoDrawer, -0.28, 0.48, 0.04),
    boxPart(0.33, 0.025, 0.31, WARD_COLORS.isoPedestal, -0.28, 0.635, 0.04)
  );
  // Bloque derecho (dos cajones apilados) + columna soporte vertical
  parts.push(
    cylPart(0.034, 0.034, 0.16, 8, WARD_COLORS.metalSoft, 0.18, 0.66, 0.12),
    boxPart(0.34, 0.135, 0.32, WARD_COLORS.isoDrawer, 0.18, 0.41, 0.12),
    boxPart(0.34, 0.135, 0.32, WARD_COLORS.isoDrawer, 0.18, 0.56, 0.12),
    boxPart(0.14, 0.02, 0.02, WARD_COLORS.metalDark, 0.18, 0.45, 0.285),
    boxPart(0.14, 0.02, 0.02, WARD_COLORS.metalDark, 0.18, 0.60, 0.285)
  );

  // 3. Cuerpo principal celeste acero (Isolette 8000)
  parts.push(
    boxPart(1.04, 0.18, 0.64, WARD_COLORS.isoBlue, 0, 0.78, 0),
    boxPart(0.96, 0.06, 0.56, WARD_COLORS.isoBlue, 0, 0.67, 0),
    // Pantalla frontal empotrada + humidificador a la izquierda
    boxPart(0.22, 0.12, 0.03, WARD_COLORS.isoPedestal, -0.10, 0.78, 0.32),
    boxPart(0.16, 0.09, 0.035, 0x263844, -0.10, 0.78, 0.325),
    boxPart(0.08, 0.12, 0.04, WARD_COLORS.wheelDark, -0.32, 0.77, 0.32),
    // Perilla lateral derecha de inclinación + riel cromado lateral
    cylPart(0.044, 0.044, 0.045, 12, WARD_COLORS.isoDrawer, 0.30, 0.77, 0.33, Math.PI / 2),
    boxPart(0.035, 0.028, 0.38, WARD_COLORS.metalSoft, 0.54, 0.78, 0.02),
    // Colchón y nido de contención acolchado
    boxPart(0.88, 0.055, 0.50, WARD_COLORS.sheetClean, 0, 0.895, 0)
  );
  addBabyNestParts(parts, 0, 0.92, 0);

  // 4. Poste derecho con bandeja superior giratoria (con soporte inferior conectado al chasis)
  parts.push(
    cylPart(0.018, 0.018, 0.96, 10, WARD_COLORS.metalSoft, 0.57, 1.24, 0.04),
    boxPart(0.12, 0.04, 0.045, WARD_COLORS.metalDark, 0.52, 0.78, 0.04),
    cylPart(0.05, 0.03, 0.04, 10, WARD_COLORS.isoDrawer, 0.57, 1.69, 0.04),
    boxPart(0.36, 0.035, 0.30, WARD_COLORS.isoPedestal, 0.57, 1.725, 0.04)
  );

  // 5. Poste porta-suero trasero izquierdo con abrazadera sólida al chasis celeste
  parts.push(
    boxPart(0.06, 0.045, 0.10, WARD_COLORS.metalDark, -0.44, 0.78, -0.32),
    cylPart(0.014, 0.014, 0.98, 8, WARD_COLORS.metalSoft, -0.44, 1.26, -0.36),
    boxPart(0.22, 0.018, 0.018, WARD_COLORS.metalSoft, -0.44, 1.75, -0.36)
  );

  // 6. Portillas cel-shaded (aros blancos más finos + pestillos laterales + bisagras frontales)
  for (const px of [-0.22, 0.22]) {
    parts.push(
      torusPart(0.078, 0.013, 8, 18, WARD_COLORS.isoPedestal, px, 1.07, 0.285),
      boxPart(0.032, 0.022, 0.024, WARD_COLORS.metalSoft, px + 0.082, 1.07, 0.288)
    );
  }
  // Portilla ovalada lateral derecha
  parts.push(
    torusPart(0.082, 0.013, 8, 18, WARD_COLORS.isoPedestal, 0.485, 1.07, 0, 0, Math.PI / 2, 1.22, 0.90),
    boxPart(0.024, 0.022, 0.032, WARD_COLORS.metalSoft, 0.488, 1.07, 0.095)
  );

  group.add(buildCelMesh(parts, celMat, { seed: seedBase + 1 }));

  // 7. Cúpula acrílica continua de 1 sola pieza con techo achaflanado (sin corte horizontal!)
  const dome = createAcrylicDome(0.96, 0.46, 0.56, { curved: false, seed: seedBase + 2, edgeColor: 0x4b748f });
  dome.position.set(0, 0.87, 0);
  group.add(dome);
}

/**
 * Helper: crea el cuenco curvo azul cobalto característico de la Dräger Caleo
 * con ExtrudeGeometry suave (sin escalones en bloque).
 */
function caleoBowlPart(width, height, depth, color, cx, baseY, cz) {
  const halfW = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, height);
  shape.lineTo(-halfW, height * 0.72);
  shape.quadraticCurveTo(-halfW * 0.85, height * 0.04, -halfW * 0.42, 0);
  shape.lineTo(halfW * 0.42, 0);
  shape.quadraticCurveTo(halfW * 0.85, height * 0.04, halfW, height * 0.72);
  shape.lineTo(halfW, height);
  shape.closePath();

  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  g.translate(cx, baseY, cz - depth * 0.5);
  return colorizeGeometry(g, color);
}

/**
 * Construye el modelo 3D cel-shaded de la incubadora Dräger Caleo
 * (cuenco azul cobalto curvo esculpido de 1 pieza, columna izquierda con fuelle y barras cromadas,
 * pedales anclados, cúpula acrílica curva continua, JumboPorts esculpidos y pantalla lateral articulada).
 */
function buildCaleo(group, celMat, seedBase) {
  const parts = [];

  // 1. Base en H blanca + 4 ruedas tocando exactamente y=0
  parts.push(
    boxPart(0.96, 0.06, 0.20, WARD_COLORS.caleoWhite, 0, 0.145, 0),
    boxPart(0.15, 0.06, 0.62, WARD_COLORS.caleoWhite, -0.42, 0.145, 0),
    boxPart(0.15, 0.06, 0.62, WARD_COLORS.caleoWhite, 0.42, 0.145, 0)
  );
  for (const [wx, wz] of [[-0.42, 0.26], [0.42, 0.26], [-0.42, -0.26], [0.42, -0.26]]) {
    parts.push(
      cylPart(0.05, 0.05, 0.038, 12, WARD_COLORS.wheelDark, wx, 0.05, wz, 0, 0, Math.PI / 2),
      boxPart(0.052, 0.085, 0.055, WARD_COLORS.caleoWhite, wx, 0.105, wz)
    );
  }

  // Pedales centrales ANCLADOS al travesaño central de la base en H (cero flotación)
  for (const px of [-0.065, 0.065]) {
    parts.push(
      boxPart(0.026, 0.024, 0.12, WARD_COLORS.metalDark, px, 0.13, 0.11),
      boxPart(0.10, 0.026, 0.10, WARD_COLORS.metalSoft, px, 0.118, 0.18, 0.16, 0, 0)
    );
  }

  // 2. Columna elevadora asimétrica izquierda + fuelle negro + barras cromadas
  parts.push(
    cylPart(0.082, 0.092, 0.18, 12, WARD_COLORS.caleoBellows, -0.35, 0.26, 0),
    boxPart(0.24, 0.48, 0.34, WARD_COLORS.caleoWhite, -0.44, 0.56, 0),
    cylPart(0.018, 0.018, 0.92, 10, WARD_COLORS.metalSoft, -0.52, 0.60, 0.12),
    cylPart(0.018, 0.018, 0.92, 10, WARD_COLORS.metalSoft, -0.52, 0.60, -0.12),
    // Abrazaderas que unen las barras a la columna
    boxPart(0.12, 0.04, 0.28, WARD_COLORS.caleoWhite, -0.48, 0.24, 0),
    boxPart(0.12, 0.04, 0.28, WARD_COLORS.caleoWhite, -0.48, 0.78, 0),
    // Brazo soporte blanco bajo el cuenco azul
    boxPart(0.70, 0.11, 0.42, WARD_COLORS.caleoWhite, 0.04, 0.51, 0)
  );

  // 3. Cajón inferior ancho único anclado bajo el brazo soporte
  parts.push(
    boxPart(0.66, 0.18, 0.44, WARD_COLORS.isoDrawer, 0.08, 0.37, 0),
    boxPart(0.14, 0.025, 0.03, WARD_COLORS.metalDark, 0.08, 0.41, 0.23)
  );

  // 4. Cuenco / cuna azul cobalto CURVO esculpido (sello real de Dräger Caleo)
  parts.push(
    caleoBowlPart(0.98, 0.34, 0.56, WARD_COLORS.caleoBlue, 0.04, 0.55, 0),
    // Borde superior azul más intenso + manillas/esquineros integrados
    boxPart(1.04, 0.05, 0.62, WARD_COLORS.caleoBlueDark, 0.04, 0.895, 0),
    boxPart(0.06, 0.09, 0.08, WARD_COLORS.caleoBlueDark, -0.45, 0.91, 0.28),
    boxPart(0.06, 0.09, 0.08, WARD_COLORS.caleoBlueDark, 0.53, 0.91, 0.28),
    // Colchón y nido de contención acolchado
    boxPart(0.86, 0.055, 0.48, WARD_COLORS.sheetClean, 0.04, 0.915, 0)
  );
  addBabyNestParts(parts, 0.04, 0.94, 0);

  // 5. Pantalla de control lateral independiente CONECTADA con brazo articulado al poste izquierdo
  parts.push(
    boxPart(0.18, 0.035, 0.035, WARD_COLORS.metalDark, -0.59, 1.00, 0.12),
    boxPart(0.24, 0.22, 0.06, WARD_COLORS.caleoWhite, -0.69, 1.00, 0.12),
    boxPart(0.13, 0.12, 0.065, 0x204266, -0.72, 1.01, 0.125),
    cylPart(0.025, 0.025, 0.03, 10, WARD_COLORS.metalSoft, -0.61, 0.95, 0.16, Math.PI / 2),
    // Poste trasero anclado a la columna + soporte a la bandeja crema superior
    boxPart(0.14, 0.04, 0.06, WARD_COLORS.metalDark, -0.40, 0.78, -0.26),
    cylPart(0.018, 0.018, 0.88, 10, WARD_COLORS.metalSoft, -0.36, 1.22, -0.29),
    boxPart(0.16, 0.03, 0.05, WARD_COLORS.metalDark, -0.41, 1.44, -0.25),
    boxPart(0.30, 0.032, 0.22, WARD_COLORS.wallTrim, -0.47, 1.465, -0.22)
  );

  // 6. Marcos cel-shaded esculpidos de los JumboPorts frontales (pilares + arcos + pestillos)
  for (const fx of [-0.36, 0.04, 0.44]) {
    parts.push(boxPart(0.042, 0.28, 0.028, WARD_COLORS.caleoWhite, fx, 1.06, 0.282));
  }
  for (const jx of [-0.16, 0.24]) {
    parts.push(
      boxPart(0.32, 0.024, 0.028, WARD_COLORS.caleoWhite, jx, 1.19, 0.282),
      boxPart(0.32, 0.022, 0.028, WARD_COLORS.caleoWhite, jx, 0.95, 0.282),
      boxPart(0.045, 0.022, 0.034, WARD_COLORS.metalSoft, jx, 1.19, 0.292)
    );
  }

  group.add(buildCelMesh(parts, celMat, { seed: seedBase + 1 }));

  // 7. Cúpula acrílica curva continua de 1 sola pieza estilo Dräger Caleo
  const dome = createAcrylicDome(0.92, 0.46, 0.56, { curved: true, seed: seedBase + 2, edgeColor: 0x3b638a });
  dome.position.set(0.04, 0.91, 0);
  group.add(dome);
}

/**
 * Construye la cuna neonatal hospitalaria real con pedestal central, base rodante en X
 * de 4 ruedas, marco tubular con asas y batea acrílica abierta (disponible en verde o celeste).
 */
export function buildHospitalCrib(group, celMat, { colorVariant = 'green', withNest = true, seedBase = 300 } = {}) {
  const frameCol = colorVariant === 'blue' ? WARD_COLORS.cribBlue : WARD_COLORS.cribGreen;
  const colSoft = colorVariant === 'blue' ? WARD_COLORS.cribBlueSoft : WARD_COLORS.cribGreenSoft;
  const edgeCol = colorVariant === 'blue' ? 0x457596 : 0x3b7854;

  const parts = [];

  // 1. Base rodante en X de 4 patas tubulares + ruedas tocando exactamente y=0
  const legAngle = 0.50;
  const legLen = 0.94;
  const tipR = 0.43;
  const wxTip = Math.cos(legAngle) * tipR;
  const wzTip = Math.sin(legAngle) * tipR;

  parts.push(
    boxPart(legLen, 0.045, 0.055, frameCol, 0, 0.13, 0, 0, legAngle, 0),
    boxPart(legLen, 0.045, 0.055, frameCol, 0, 0.13, 0, 0, -legAngle, 0),
    cylPart(0.06, 0.068, 0.10, 12, frameCol, 0, 0.16, 0),
    // Columna central elevadora suave + soporte bajo la batea
    cylPart(0.052, 0.056, 0.54, 12, colSoft, 0, 0.46, 0),
    boxPart(0.46, 0.045, 0.28, frameCol, 0, 0.72, 0)
  );

  for (const [wx, wz] of [[-wxTip, wzTip], [wxTip, wzTip], [-wxTip, -wzTip], [wxTip, -wzTip]]) {
    parts.push(
      cylPart(0.046, 0.046, 0.032, 10, WARD_COLORS.wheelDark, wx, 0.046, wz, 0, 0, Math.PI / 2),
      boxPart(0.042, 0.075, 0.042, frameCol, wx, 0.095, wz)
    );
  }

  // 2. Marco tubular superior del color de la cuna (borde superior + soportes laterales + asas de empuje)
  const rimY = 0.96;
  parts.push(
    // Barras largas delantera y trasera
    cylPart(0.017, 0.017, 0.94, 8, frameCol, 0, rimY, 0.285, 0, 0, Math.PI / 2),
    cylPart(0.017, 0.017, 0.94, 8, frameCol, 0, rimY, -0.285, 0, 0, Math.PI / 2),
    // Barras cortas laterales (asas)
    cylPart(0.017, 0.017, 0.58, 8, frameCol, -0.47, rimY, 0, Math.PI / 2, 0, 0),
    cylPart(0.017, 0.017, 0.58, 8, frameCol, 0.47, rimY, 0, Math.PI / 2, 0, 0),
    // Dos brazos en U que conectan el pedestal central con el marco superior
    boxPart(0.035, 0.24, 0.035, frameCol, -0.22, 0.84, 0.27, 0.14, 0, 0),
    boxPart(0.035, 0.24, 0.035, frameCol, 0.22, 0.84, 0.27, 0.14, 0, 0),
    boxPart(0.035, 0.24, 0.035, frameCol, -0.22, 0.84, -0.27, -0.14, 0, 0),
    boxPart(0.035, 0.24, 0.035, frameCol, 0.22, 0.84, -0.27, -0.14, 0, 0),
    // Base inferior blanca bajo el colchón + colchón + sábana
    boxPart(0.78, 0.04, 0.44, WARD_COLORS.isoPedestal, 0, 0.75, 0),
    boxPart(0.76, 0.06, 0.42, WARD_COLORS.sheetClean, 0, 0.80, 0)
  );

  if (withNest) {
    addBabyNestParts(parts, 0, 0.83, 0);
  }

  group.add(buildCelMesh(parts, celMat, { seed: seedBase + 1 }));

  // 3. Batea acrílica transparente abierta arriba (4 paredes levemente inclinadas hacia afuera)
  const acrylicMat = new THREE.MeshBasicMaterial({
    color: 0xd6f0ff,
    transparent: true,
    opacity: 0.30,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const panes = [
    { w: 0.88, h: 0.22, d: 0.014, x: 0, y: 0.86, z: 0.255, rx: 0.16, rz: 0 },
    { w: 0.88, h: 0.22, d: 0.014, x: 0, y: 0.86, z: -0.255, rx: -0.16, rz: 0 },
    { w: 0.014, h: 0.22, d: 0.50, x: -0.435, y: 0.86, z: 0, rx: 0, rz: 0.14 },
    { w: 0.014, h: 0.22, d: 0.50, x: 0.435, y: 0.86, z: 0, rx: 0, rz: -0.14 },
  ];
  panes.forEach((p, idx) => {
    const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
    const pane = new THREE.Mesh(geo, acrylicMat);
    pane.position.set(p.x, p.y, p.z);
    pane.rotation.set(p.rx, 0, p.rz);
    pane.renderOrder = 3;
    pane.add(createSketchLines(geo, { seed: seedBase + 20 + idx, opacity: 0.42, color: edgeCol }));
    group.add(pane);
  });
}

/**
 * Construye un Cupo completo de Neonatología (Isolette 8000, Caleo o Cuna + Bebé + Monitor + Ambu + Panel mural).
 */
export function createPatientCupo(config, celMat, seedBase) {
  const group = new THREE.Group();

  // 1 y 2. Incubadora específica (Dräger Isolette 8000 / Dräger Caleo) o Cuna neonatal hospitalaria
  if (config.bedType === 'isolette8000') {
    buildIsolette8000(group, celMat, seedBase);
  } else if (config.bedType === 'caleo') {
    buildCaleo(group, celMat, seedBase);
  } else {
    buildHospitalCrib(group, celMat, {
      colorVariant: config.cribColor || 'green',
      withNest: true,
      seedBase,
    });
  }

  // 3. Bebé estilizado Ghibli (animado al respirar / llorar)
  const babyGroup = new THREE.Group();
  const babyOffsetX = config.bedType === 'caleo' ? 0.04 : 0;
  const babyBaseY = config.bedType === 'caleo' ? 0.97 : config.bedType === 'isolette8000' ? 0.95 : 0.86;
  babyGroup.position.set(babyOffsetX, babyBaseY, 0);
  babyGroup.userData.baseY = babyBaseY;
  const babyParts = [
    // Cuerpo envuelto en mantita
    spherePart(0.105, 10, 8, config.swaddleColor, 0.05, 0.045, 0, 1.50, 0.70, 0.90),
    // Cabeza
    spherePart(0.078, 10, 8, WARD_COLORS.skinWarm, -0.135, 0.062, 0, 1.0, 0.95, 0.96),
    // Gorrito suave
    spherePart(0.080, 10, 8, config.swaddleColor, -0.16, 0.070, 0, 0.85, 0.92, 0.95),
  ];
  const babyMesh = buildCelMesh(babyParts, celMat, { seed: seedBase + 3, sketchOpacity: 0.22 });
  babyGroup.add(babyMesh);

  // Indicador visual de mancha de vómito en sábana (oculto por defecto)
  const vomitMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 12),
    new THREE.MeshBasicMaterial({ color: WARD_COLORS.sheetStain, side: THREE.DoubleSide })
  );
  vomitMesh.rotation.x = -Math.PI / 2;
  vomitMesh.position.set(babyOffsetX - 0.20, babyBaseY - 0.015, 0.08);
  vomitMesh.visible = false;
  group.add(vomitMesh);

  group.add(babyGroup);

  // 4. Panel clínico mural detrás del cupo (Z local = -0.95)
  const panelParts = [
    boxPart(1.65, 0.34, 0.08, WARD_COLORS.cabinetWhite, 0, 1.52, -0.95),
    boxPart(1.65, 0.05, 0.09, WARD_COLORS.cabinetAccent, 0, 1.67, -0.95),
    // Tomas de gases (O2 verde, Aire amarillo, Aspiración azul)
    cylPart(0.032, 0.032, 0.06, 10, WARD_COLORS.oxygenPort, -0.18, 1.50, -0.90, Math.PI / 2),
    cylPart(0.032, 0.032, 0.06, 10, WARD_COLORS.airPort, 0.0, 1.50, -0.90, Math.PI / 2),
    cylPart(0.032, 0.032, 0.06, 10, WARD_COLORS.vacuumPort, 0.18, 1.50, -0.90, Math.PI / 2),
  ];

  // Bolsa de reanimación (Ambu) colgada con soporte real al panel mural
  panelParts.push(
    boxPart(0.04, 0.04, 0.11, WARD_COLORS.metalDark, 0.56, 1.55, -0.89),
    spherePart(0.072, 10, 8, WARD_COLORS.ambuGreen, 0.56, 1.44, -0.84, 0.85, 1.45, 0.85),
    cylPart(0.024, 0.052, 0.075, 10, WARD_COLORS.ambuMask, 0.56, 1.56, -0.84),
    cylPart(0.014, 0.014, 0.16, 8, WARD_COLORS.oxygenPort, 0.56, 1.29, -0.84)
  );

  // Bomba de gastroclisis con pedestal rodante de 5 patas real (si el bebé usa gastro)
  if (config.feedType === 'gastro') {
    const gx = -0.78;
    const gz = -0.30;
    // Base rodante de 5 patas tocando y=0
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lx = gx + Math.cos(a) * 0.12;
      const lz = gz + Math.sin(a) * 0.12;
      const wx = gx + Math.cos(a) * 0.22;
      const wz = gz + Math.sin(a) * 0.22;
      panelParts.push(
        boxPart(0.24, 0.028, 0.032, WARD_COLORS.metalSoft, lx, 0.08, lz, 0, -a, 0),
        cylPart(0.028, 0.028, 0.024, 8, WARD_COLORS.wheelDark, wx, 0.03, wz, 0, 0, Math.PI / 2),
        boxPart(0.024, 0.045, 0.024, WARD_COLORS.metalDark, wx, 0.055, wz)
      );
    }
    panelParts.push(
      cylPart(0.035, 0.04, 0.08, 10, WARD_COLORS.metalDark, gx, 0.10, gz),
      cylPart(0.016, 0.018, 1.72, 8, WARD_COLORS.metalSoft, gx, 0.96, gz),
      boxPart(0.20, 0.016, 0.016, WARD_COLORS.metalSoft, gx, 1.81, gz),
      // Bomba de infusión con pantalla
      boxPart(0.22, 0.16, 0.13, WARD_COLORS.cabinetAccent, gx, 1.38, gz + 0.03),
      boxPart(0.14, 0.08, 0.02, 0x223642, gx, 1.39, gz + 0.095),
      // Jeringa / frasco de leche colgando
      cylPart(0.036, 0.036, 0.16, 8, WARD_COLORS.milkColor, gx + 0.07, 1.69, gz)
    );
  }

  const panelMesh = buildCelMesh(panelParts, celMat, { seed: seedBase + 4 });
  group.add(panelMesh);

  // 5. Monitor multiparámetro a la izquierda del panel con pantalla viva
  const monitorBox = buildCelMesh([
    boxPart(0.42, 0.31, 0.12, WARD_COLORS.metalDark, -0.58, 1.56, -0.82),
    boxPart(0.06, 0.06, 0.14, WARD_COLORS.metalSoft, -0.58, 1.56, -0.90),
  ], celMat, { seed: seedBase + 5 });
  group.add(monitorBox);

  const monitor = createVitalMonitorScreen(config.name, config.cupo);
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.37, 0.255),
    new THREE.MeshBasicMaterial({ map: monitor.texture })
  );
  screenMesh.position.set(-0.58, 1.56, -0.755);
  group.add(screenMesh);

  // 6. Silla y figura de madre/padre visitante (para Cupo 3)
  let parentGroup = null;
  if (config.hasParentChair) {
    const chairParts = [
      boxPart(0.48, 0.06, 0.46, WARD_COLORS.cribWood, 0.88, 0.46, 0.15),
      boxPart(0.48, 0.48, 0.06, WARD_COLORS.cribWood, 0.88, 0.72, -0.06),
      boxPart(0.05, 0.46, 0.05, WARD_COLORS.cribWood, 0.67, 0.23, -0.05),
      boxPart(0.05, 0.46, 0.05, WARD_COLORS.cribWood, 1.09, 0.23, -0.05),
      boxPart(0.05, 0.46, 0.05, WARD_COLORS.cribWood, 0.67, 0.23, 0.35),
      boxPart(0.05, 0.46, 0.05, WARD_COLORS.cribWood, 1.09, 0.23, 0.35),
    ];
    group.add(buildCelMesh(chairParts, celMat, { seed: seedBase + 6 }));

    // Figura estilizada de mamá/papá sentado (aparece durante visita)
    parentGroup = new THREE.Group();
    const pParts = [
      // Piernas sentadas
      boxPart(0.36, 0.16, 0.38, WARD_COLORS.parentPants, 0.88, 0.56, 0.22),
      boxPart(0.34, 0.36, 0.14, WARD_COLORS.parentPants, 0.88, 0.30, 0.38),
      // Torso con chaleco cálido
      boxPart(0.38, 0.48, 0.24, WARD_COLORS.parentSweater, 0.88, 0.88, 0.10),
      // Cabeza y cabello
      spherePart(0.13, 10, 8, WARD_COLORS.skinWarm, 0.88, 1.24, 0.12),
      spherePart(0.138, 10, 8, WARD_COLORS.hairSoft, 0.88, 1.28, 0.08, 1.0, 0.9, 1.05),
    ];
    parentGroup.add(buildCelMesh(pParts, celMat, { seed: seedBase + 7 }));
    parentGroup.visible = false;
    group.add(parentGroup);
  }

  // 7. Marcador flotante
  const marker = createFloatingMarker();
  marker.sprite.position.set(0, 1.98, 0);
  group.add(marker.sprite);

  return {
    group,
    babyGroup,
    vomitMesh,
    monitor,
    parentGroup,
    marker,
  };
}

/**
 * Construye la Estación Central de Enfermería (Entrega de turno, Ficha Clínica, Tablero Indicaciones).
 */
export function createNursingStation(celMat) {
  const group = new THREE.Group();

  const parts = [
    // Cuerpo del mesón
    boxPart(4.4, 0.92, 1.05, WARD_COLORS.deskBody, 0, 0.46, 0),
    // Cubierta madera cálida
    boxPart(4.56, 0.07, 1.18, WARD_COLORS.deskTop, 0, 0.955, 0),
    // Alzada frontal
    boxPart(4.4, 0.22, 0.14, WARD_COLORS.cabinetWhite, 0, 1.08, -0.46),

    // Carpeta Entrega de Turno (izquierda)
    boxPart(0.34, 0.04, 0.42, WARD_COLORS.medBottle, -1.5, 1.01, 0.08, 0, 0.14, 0),
    boxPart(0.28, 0.015, 0.36, WARD_COLORS.sheetClean, -1.5, 1.035, 0.08, 0, 0.14, 0),

    // Computador Ficha Clínica (centro)
    boxPart(0.56, 0.36, 0.04, WARD_COLORS.metalDark, 0, 1.26, -0.05),
    boxPart(0.10, 0.16, 0.06, WARD_COLORS.metalSoft, 0, 1.06, -0.05),
    boxPart(0.24, 0.025, 0.18, WARD_COLORS.metalSoft, 0, 1.00, -0.02),
    boxPart(0.42, 0.02, 0.15, WARD_COLORS.cabinetWhite, 0, 1.00, 0.22),

    // Tablero Indicaciones Médicas (derecha)
    boxPart(0.40, 0.46, 0.05, WARD_COLORS.cabinetAccent, 1.5, 1.22, -0.05, -0.22, -0.18, 0),
    boxPart(0.32, 0.38, 0.02, WARD_COLORS.sheetClean, 1.5, 1.22, -0.01, -0.22, -0.18, 0),
  ];

  group.add(buildCelMesh(parts, celMat, { seed: 40 }));

  // Pantalla iluminada del PC
  const pcScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.50, 0.30),
    new THREE.MeshBasicMaterial({ color: 0x9ad4e8 })
  );
  pcScreen.position.set(0, 1.26, -0.025);
  group.add(pcScreen);

  // Colega TENS saliente (visible al inicio para la Entrega de Turno)
  const colleagueGroup = new THREE.Group();
  const colParts = [
    boxPart(0.38, 0.72, 0.24, WARD_COLORS.cabinetAccent, -1.5, 0.36, -0.82),
    boxPart(0.42, 0.56, 0.26, WARD_COLORS.wallLower, -1.5, 1.00, -0.82),
    // Brazos y cuello
    boxPart(0.11, 0.44, 0.12, WARD_COLORS.wallLower, -1.76, 0.98, -0.82),
    boxPart(0.11, 0.44, 0.12, WARD_COLORS.wallLower, -1.24, 0.98, -0.82),
    cylPart(0.055, 0.06, 0.10, 8, WARD_COLORS.skinWarm, -1.5, 1.31, -0.82),
    spherePart(0.135, 10, 8, WARD_COLORS.skinWarm, -1.5, 1.44, -0.82),
    spherePart(0.145, 10, 8, WARD_COLORS.hairSoft, -1.5, 1.48, -0.85),
  ];
  colleagueGroup.add(buildCelMesh(colParts, celMat, { seed: 41 }));
  group.add(colleagueGroup);

  const markerHandover = createFloatingMarker();
  markerHandover.sprite.position.set(-1.5, 1.82, 0);
  group.add(markerHandover.sprite);

  const markerChart = createFloatingMarker();
  markerChart.sprite.position.set(0, 1.82, 0);
  group.add(markerChart.sprite);

  const markerOrders = createFloatingMarker();
  markerOrders.sprite.position.set(1.5, 1.82, 0);
  group.add(markerOrders.sprite);

  return { group, colleagueGroup, markerHandover, markerChart, markerOrders };
}

/**
 * Construye el Mesón de Medicamentos, Exámenes y Lavamanos (Pared Este).
 */
export function createClinicalCounters(celMat) {
  const group = new THREE.Group();

  // 1. Mesón Medicamentos 10am y Aguas Bidestiladas (z = -1.4)
  const medParts = [
    boxPart(0.95, 0.90, 2.0, WARD_COLORS.cabinetWhite, 0, 0.45, -1.4),
    boxPart(1.02, 0.06, 2.08, WARD_COLORS.deskTop, 0, 0.93, -1.4),
    // Bandeja inox + frascos de medicamentos y aguas bidestiladas
    boxPart(0.44, 0.03, 0.62, WARD_COLORS.metalSoft, -0.05, 0.975, -1.4),
    cylPart(0.045, 0.045, 0.14, 10, WARD_COLORS.medBottle, -0.10, 1.05, -1.56),
    cylPart(0.045, 0.045, 0.14, 10, WARD_COLORS.medBottle, -0.10, 1.05, -1.42),
    cylPart(0.055, 0.055, 0.18, 10, WARD_COLORS.waterBottle, 0.06, 1.07, -1.52),
    cylPart(0.055, 0.055, 0.18, 10, WARD_COLORS.waterBottle, 0.06, 1.07, -1.32),
    // Gabinete aéreo pegado a la pared Este
    boxPart(0.42, 0.72, 1.9, WARD_COLORS.cabinetWhite, 0.31, 2.05, -1.4),
  ];
  group.add(buildCelMesh(medParts, celMat, { seed: 50 }));

  // 2. Mesón Toma de Exámenes (z = 1.0)
  const examParts = [
    boxPart(0.95, 0.90, 1.7, WARD_COLORS.cabinetWhite, 0, 0.45, 1.0),
    boxPart(1.02, 0.06, 1.78, WARD_COLORS.deskTop, 0, 0.93, 1.0),
    // Gradilla de tubos de examen + caja de guantes
    boxPart(0.28, 0.08, 0.20, WARD_COLORS.cabinetAccent, -0.06, 1.00, 0.85),
    cylPart(0.018, 0.018, 0.13, 8, WARD_COLORS.medBottle, -0.11, 1.07, 0.85),
    cylPart(0.018, 0.018, 0.13, 8, WARD_COLORS.waterBottle, -0.05, 1.07, 0.85),
    cylPart(0.018, 0.018, 0.13, 8, WARD_COLORS.airPort, 0.01, 1.07, 0.85),
    boxPart(0.24, 0.11, 0.16, WARD_COLORS.swaddleBlue, 0.02, 1.015, 1.24),
  ];
  group.add(buildCelMesh(examParts, celMat, { seed: 51 }));

  // 3. Lavamanos / Limpieza bajada de leche (z = 3.2)
  const sinkParts = [
    boxPart(0.95, 0.88, 1.45, WARD_COLORS.cabinetWhite, 0, 0.44, 3.2),
    boxPart(1.00, 0.08, 1.50, WARD_COLORS.sinkBasin, 0, 0.92, 3.2),
    // Llave de agua cuello cisne conectada al lavamanos
    cylPart(0.022, 0.022, 0.28, 8, WARD_COLORS.metalSoft, 0.28, 1.10, 3.2),
    boxPart(0.18, 0.035, 0.035, WARD_COLORS.metalSoft, 0.20, 1.24, 3.2),
    // Dispensador jabón pegado a la pared Este
    boxPart(0.10, 0.20, 0.10, WARD_COLORS.ambuGreen, 0.47, 1.38, 2.82),
  ];
  group.add(buildCelMesh(sinkParts, celMat, { seed: 52 }));

  const markerMeds = createFloatingMarker();
  markerMeds.sprite.position.set(-0.2, 1.55, -1.4);
  group.add(markerMeds.sprite);

  const markerExams = createFloatingMarker();
  markerExams.sprite.position.set(-0.2, 1.55, 1.0);
  group.add(markerExams.sprite);

  const markerSink = createFloatingMarker();
  markerSink.sprite.position.set(-0.2, 1.55, 3.2);
  group.add(markerSink.sprite);

  return { group, markerMeds, markerExams, markerSink };
}

/**
 * Construye el Carro de Insumos 12:00 / Ropa Limpia y el Rincón de Desayuno (Pared Oeste).
 */
export function createWestStations(celMat) {
  const group = new THREE.Group();

  // 1. Carro de Insumos 12:00 (sábanas, pesa, shampoo, tinas) en z = -1.1
  const cartParts = [
    boxPart(0.85, 0.06, 1.45, WARD_COLORS.cabinetWhite, 0, 0.22, -1.1),
    boxPart(0.85, 0.06, 1.45, WARD_COLORS.cabinetWhite, 0, 0.62, -1.1),
    boxPart(0.85, 0.06, 1.45, WARD_COLORS.cabinetWhite, 0, 1.02, -1.1),
    // Pilares metálicos + ruedas tocando y=0
    cylPart(0.024, 0.024, 0.96, 8, WARD_COLORS.metalSoft, -0.38, 0.56, -1.78),
    cylPart(0.024, 0.024, 0.96, 8, WARD_COLORS.metalSoft, 0.38, 0.56, -1.78),
    cylPart(0.024, 0.024, 0.96, 8, WARD_COLORS.metalSoft, -0.38, 0.56, -0.42),
    cylPart(0.024, 0.024, 0.96, 8, WARD_COLORS.metalSoft, 0.38, 0.56, -0.42),
    cylPart(0.042, 0.042, 0.032, 10, WARD_COLORS.wheelDark, -0.38, 0.042, -1.78, 0, 0, Math.PI / 2),
    cylPart(0.042, 0.042, 0.032, 10, WARD_COLORS.wheelDark, 0.38, 0.042, -1.78, 0, 0, Math.PI / 2),
    cylPart(0.042, 0.042, 0.032, 10, WARD_COLORS.wheelDark, -0.38, 0.042, -0.42, 0, 0, Math.PI / 2),
    cylPart(0.042, 0.042, 0.032, 10, WARD_COLORS.wheelDark, 0.38, 0.042, -0.42, 0, 0, Math.PI / 2),
    // Pila de sábanas limpias
    boxPart(0.46, 0.14, 0.38, WARD_COLORS.sheetClean, 0, 0.72, -1.45),
    boxPart(0.44, 0.10, 0.36, WARD_COLORS.swaddleBlue, 0, 0.84, -1.45),
    // Tina de baño celeste
    boxPart(0.54, 0.18, 0.42, WARD_COLORS.tubBlue, 0, 0.34, -0.82),
    // Pesa pediátrica arriba
    boxPart(0.56, 0.10, 0.44, WARD_COLORS.scaleWhite, 0, 1.10, -1.40),
    // Shampoo neutro y frascos
    cylPart(0.045, 0.05, 0.18, 10, WARD_COLORS.shampooPink, 0.06, 1.14, -0.84),
    cylPart(0.04, 0.04, 0.15, 10, WARD_COLORS.swaddleMint, -0.10, 1.12, -0.78),
  ];
  group.add(buildCelMesh(cartParts, celMat, { seed: 60 }));

  // 2. Rincón de Desayuno / Estar en z = 3.2
  const breakParts = [
    // Mesa redonda madera
    cylPart(0.56, 0.56, 0.06, 16, WARD_COLORS.tableWood, 0.3, 0.76, 3.2),
    cylPart(0.06, 0.09, 0.74, 10, WARD_COLORS.tableWood, 0.3, 0.37, 3.2),
    cylPart(0.32, 0.34, 0.04, 12, WARD_COLORS.metalDark, 0.3, 0.02, 3.2),
    // Taza coral humeante
    cylPart(0.055, 0.048, 0.11, 10, WARD_COLORS.mugCoral, 0.16, 0.845, 3.12),
    // Plato con pan con palta
    cylPart(0.14, 0.12, 0.02, 12, WARD_COLORS.sheetClean, 0.42, 0.80, 3.26),
    boxPart(0.14, 0.04, 0.10, WARD_COLORS.breadWarm, 0.42, 0.83, 3.26, 0, 0.25, 0),
    boxPart(0.12, 0.02, 0.08, WARD_COLORS.avocadoGreen, 0.42, 0.86, 3.26, 0, 0.25, 0),
    // Macetero Ghibli chiquito
    cylPart(0.09, 0.07, 0.14, 10, WARD_COLORS.medBottle, 0.34, 0.86, 2.86),
    spherePart(0.12, 8, 6, 0x4b8f66, 0.34, 1.00, 2.86, 1.1, 0.9, 1.1),
  ];
  group.add(buildCelMesh(breakParts, celMat, { seed: 61 }));

  const markerSupplies = createFloatingMarker();
  markerSupplies.sprite.position.set(0.2, 1.65, -1.1);
  group.add(markerSupplies.sprite);

  const markerBreakfast = createFloatingMarker();
  markerBreakfast.sprite.position.set(0.3, 1.48, 3.2);
  group.add(markerBreakfast.sprite);

  return { group, markerSupplies, markerBreakfast };
}
