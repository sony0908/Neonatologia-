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
 * Construye el modelo 3D cel-shaded de la incubadora Dräger Isolette 8000
 * basado en fotografía de referencia (cuerpo celeste, cajones flotantes, cúpula achaflanada,
 * portillas circulares/ovaladas, bandeja lateral superior y porta-suero).
 */
function buildIsolette8000(group, celMat, acrylicMat, seedBase) {
  const parts = [];

  // Base en X blanca + 4 ruedas médicas + pedales de altura
  parts.push(
    boxPart(0.96, 0.06, 0.10, WARD_COLORS.isoPedestal, 0, 0.14, 0, 0, 0.42, 0),
    boxPart(0.96, 0.06, 0.10, WARD_COLORS.isoPedestal, 0, 0.14, 0, 0, -0.42, 0),
    boxPart(0.24, 0.14, 0.24, WARD_COLORS.isoPedestal, 0, 0.22, 0),
    // Pedales centrales de elevación
    boxPart(0.10, 0.03, 0.12, WARD_COLORS.metalSoft, -0.07, 0.11, 0.19, 0.18, 0, 0),
    boxPart(0.10, 0.03, 0.12, WARD_COLORS.metalSoft, 0.07, 0.11, 0.19, 0.18, 0, 0),
    // Columna elevadora central
    cylPart(0.085, 0.095, 0.56, 12, WARD_COLORS.isoPedestal, 0, 0.48, 0)
  );
  for (const [wx, wz] of [[-0.42, 0.22], [0.42, 0.22], [-0.42, -0.22], [0.42, -0.22]]) {
    parts.push(
      cylPart(0.048, 0.048, 0.035, 10, WARD_COLORS.wheelDark, wx, 0.055, wz, 0, 0, Math.PI / 2),
      boxPart(0.045, 0.08, 0.055, WARD_COLORS.isoPedestal, wx, 0.10, wz)
    );
  }

  // Dos módulos de cajones flotantes bajo el cuerpo celeste
  // Bloque izquierdo (gabinete alto)
  parts.push(
    boxPart(0.32, 0.30, 0.30, WARD_COLORS.isoDrawer, -0.28, 0.50, 0.04),
    boxPart(0.33, 0.025, 0.31, WARD_COLORS.isoPedestal, -0.28, 0.66, 0.04)
  );
  // Bloque derecho (dos cajones apilados giratorios)
  parts.push(
    boxPart(0.34, 0.14, 0.32, WARD_COLORS.isoDrawer, 0.18, 0.43, 0.14),
    boxPart(0.34, 0.14, 0.32, WARD_COLORS.isoDrawer, 0.18, 0.58, 0.14),
    boxPart(0.14, 0.02, 0.02, WARD_COLORS.metalDark, 0.18, 0.47, 0.305),
    boxPart(0.14, 0.02, 0.02, WARD_COLORS.metalDark, 0.18, 0.62, 0.305)
  );

  // Cuerpo principal celeste acero (Isolette 8000)
  parts.push(
    boxPart(1.04, 0.18, 0.64, WARD_COLORS.isoBlue, 0, 0.78, 0),
    boxPart(0.96, 0.07, 0.56, WARD_COLORS.isoBlue, 0, 0.67, 0),
    // Pantalla frontal empotrada + humidificador a la izquierda
    boxPart(0.22, 0.12, 0.03, WARD_COLORS.isoPedestal, -0.10, 0.78, 0.32),
    boxPart(0.16, 0.09, 0.035, 0x263844, -0.10, 0.78, 0.325),
    boxPart(0.08, 0.12, 0.04, WARD_COLORS.wheelDark, -0.32, 0.77, 0.32),
    // Perilla lateral derecha de inclinación + barra cromada
    cylPart(0.045, 0.045, 0.05, 12, WARD_COLORS.isoDrawer, 0.30, 0.77, 0.33, Math.PI / 2),
    boxPart(0.04, 0.03, 0.36, WARD_COLORS.metalSoft, 0.54, 0.78, 0.02),
    // Colchón y nido de contención
    boxPart(0.88, 0.06, 0.50, WARD_COLORS.sheetClean, 0, 0.89, 0),
    boxPart(0.56, 0.07, 0.34, WARD_COLORS.incNest, 0, 0.925, 0)
  );

  // Poste derecho con bandeja superior giratoria
  parts.push(
    cylPart(0.018, 0.018, 0.94, 10, WARD_COLORS.metalSoft, 0.56, 1.24, 0.04),
    boxPart(0.14, 0.03, 0.03, WARD_COLORS.metalSoft, 0.50, 0.78, 0.04),
    boxPart(0.36, 0.04, 0.30, WARD_COLORS.isoPedestal, 0.56, 1.72, 0.04)
  );

  // Poste porta-suero (IV pole) trasero izquierdo
  parts.push(
    cylPart(0.014, 0.014, 0.92, 8, WARD_COLORS.metalSoft, -0.44, 1.28, -0.34),
    boxPart(0.22, 0.018, 0.018, WARD_COLORS.metalSoft, -0.44, 1.73, -0.34)
  );

  group.add(buildCelMesh(parts, celMat, { seed: seedBase + 1 }));

  // Cúpula acrílica achaflanada (cuerpo + techo biselado superior)
  const hoodLower = new THREE.BoxGeometry(0.96, 0.36, 0.56);
  const hoodLowerMesh = new THREE.Mesh(hoodLower, acrylicMat);
  hoodLowerMesh.position.set(0, 1.06, 0);
  hoodLowerMesh.add(createSketchLines(hoodLower, { seed: seedBase + 2, opacity: 0.44, color: 0x567d94 }));
  group.add(hoodLowerMesh);

  const hoodTop = new THREE.BoxGeometry(0.84, 0.12, 0.42);
  const hoodTopMesh = new THREE.Mesh(hoodTop, acrylicMat);
  hoodTopMesh.position.set(0, 1.30, 0);
  hoodTopMesh.add(createSketchLines(hoodTop, { seed: seedBase + 3, opacity: 0.42, color: 0x567d94 }));
  group.add(hoodTopMesh);

  // 2 portillas redondas frontales con aros blancos + 1 portilla ovalada lateral derecha
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f7 });
  for (const px of [-0.21, 0.21]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 8, 18), ringMat);
    ring.position.set(px, 1.07, 0.285);
    group.add(ring);
  }
  const sideRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 18), ringMat);
  sideRing.rotation.y = Math.PI / 2;
  sideRing.scale.set(1.25, 0.92, 1);
  sideRing.position.set(0.485, 1.08, 0);
  group.add(sideRing);
}

/**
 * Construye el modelo 3D cel-shaded de la incubadora Dräger Caleo
 * basado en fotografía de referencia (cuenco azul cobalto curvo, columna izquierda con fuelle,
 * cajón inferior ancho, JumboPorts cuadrados redondeados y pantalla lateral independiente).
 */
function buildCaleo(group, celMat, acrylicMat, seedBase) {
  const parts = [];

  // Base en H blanca + 4 ruedas + pedales centrales
  parts.push(
    boxPart(0.96, 0.06, 0.20, WARD_COLORS.caleoWhite, 0, 0.14, 0),
    boxPart(0.16, 0.06, 0.62, WARD_COLORS.caleoWhite, -0.42, 0.14, 0),
    boxPart(0.16, 0.06, 0.62, WARD_COLORS.caleoWhite, 0.42, 0.14, 0),
    // Pedales centrales
    boxPart(0.11, 0.03, 0.10, WARD_COLORS.metalSoft, -0.06, 0.11, 0.14, 0.16, 0, 0),
    boxPart(0.11, 0.03, 0.10, WARD_COLORS.metalSoft, 0.06, 0.11, 0.14, 0.16, 0, 0)
  );
  for (const [wx, wz] of [[-0.42, 0.26], [0.42, 0.26], [-0.42, -0.26], [0.42, -0.26]]) {
    parts.push(
      cylPart(0.048, 0.048, 0.038, 10, WARD_COLORS.wheelDark, wx, 0.055, wz, 0, 0, Math.PI / 2),
      boxPart(0.05, 0.08, 0.055, WARD_COLORS.caleoWhite, wx, 0.10, wz)
    );
  }

  // Columna elevadora asimétrica izquierda + fuelle negro + barras cromadas
  parts.push(
    cylPart(0.085, 0.095, 0.16, 12, WARD_COLORS.caleoBellows, -0.34, 0.25, 0),
    boxPart(0.22, 0.46, 0.34, WARD_COLORS.caleoWhite, -0.44, 0.56, 0),
    cylPart(0.018, 0.018, 0.86, 10, WARD_COLORS.metalSoft, -0.52, 0.58, 0.12),
    cylPart(0.018, 0.018, 0.86, 10, WARD_COLORS.metalSoft, -0.52, 0.58, -0.12),
    // Brazo soporte blanco bajo el cuenco azul
    boxPart(0.68, 0.10, 0.42, WARD_COLORS.caleoWhite, 0.04, 0.52, 0)
  );

  // Cajón inferior ancho único bajo el cuenco
  parts.push(
    boxPart(0.66, 0.18, 0.44, WARD_COLORS.isoDrawer, 0.08, 0.38, 0),
    boxPart(0.14, 0.025, 0.03, WARD_COLORS.metalDark, 0.08, 0.42, 0.23)
  );

  // Cuenco / cuna azul cobalto característico de Dräger Caleo
  parts.push(
    // Parte baja curva del cuenco (escalonado limpio estilo gouache)
    boxPart(0.66, 0.14, 0.44, WARD_COLORS.caleoBlue, 0.04, 0.62, 0),
    boxPart(0.86, 0.14, 0.54, WARD_COLORS.caleoBlue, 0.04, 0.72, 0),
    boxPart(0.98, 0.12, 0.60, WARD_COLORS.caleoBlue, 0.04, 0.82, 0),
    // Borde superior azul más intenso + manillas de esquina
    boxPart(1.04, 0.05, 0.64, WARD_COLORS.caleoBlueDark, 0.04, 0.89, 0),
    // Colchón y nido de contención
    boxPart(0.86, 0.06, 0.48, WARD_COLORS.sheetClean, 0.04, 0.91, 0),
    boxPart(0.54, 0.07, 0.34, WARD_COLORS.incNest, 0.04, 0.945, 0)
  );

  // Pantalla de control lateral independiente a la izquierda (sello distintivo de Caleo)
  parts.push(
    boxPart(0.24, 0.22, 0.06, WARD_COLORS.caleoWhite, -0.68, 1.00, 0.12),
    boxPart(0.13, 0.12, 0.065, 0x204266, -0.71, 1.01, 0.125),
    cylPart(0.025, 0.025, 0.03, 10, WARD_COLORS.metalSoft, -0.60, 0.95, 0.16, Math.PI / 2),
    // Poste trasero con bandeja superior crema
    cylPart(0.018, 0.018, 0.88, 10, WARD_COLORS.metalSoft, -0.32, 1.28, -0.34),
    boxPart(0.32, 0.035, 0.24, WARD_COLORS.wallTrim, -0.46, 1.46, -0.26)
  );

  group.add(buildCelMesh(parts, celMat, { seed: seedBase + 1 }));

  // Cúpula acrílica redondeada con pilares blancos y JumboPorts (puertas cuadradas)
  const hoodGeo = new THREE.BoxGeometry(0.92, 0.42, 0.56);
  const hood = new THREE.Mesh(hoodGeo, acrylicMat);
  hood.position.set(0.04, 1.12, 0);
  hood.add(createSketchLines(hoodGeo, { seed: seedBase + 2, opacity: 0.44, color: 0x456e94 }));
  group.add(hood);

  // Pilares blancos característicos de las puertas JumboPort
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f8 });
  for (const fx of [-0.36, 0.04, 0.44]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.30, 0.025), frameMat);
    pillar.position.set(fx, 1.08, 0.285);
    group.add(pillar);
  }
  // Marcos superiores de los dos JumboPorts frontales
  for (const jx of [-0.16, 0.24]) {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.025, 0.025), frameMat);
    topBar.position.set(jx, 1.18, 0.285);
    group.add(topBar);
  }
}

/**
 * Construye un Cupo completo de Neonatología (Isolette 8000, Caleo o Cuna + Bebé + Monitor + Ambu + Panel mural).
 */
export function createPatientCupo(config, celMat, seedBase) {
  const group = new THREE.Group();
  const acrylicMat = new THREE.MeshBasicMaterial({
    color: 0xdaf0ff,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1 y 2. Incubadora específica (Dräger Isolette 8000 / Dräger Caleo) o Cuna acrílica
  if (config.bedType === 'isolette8000') {
    buildIsolette8000(group, celMat, acrylicMat, seedBase);
  } else if (config.bedType === 'caleo') {
    buildCaleo(group, celMat, acrylicMat, seedBase);
  } else {
    // Cuna acrílica / hospitalaria (Cupo 3 - Lucas)
    const baseParts = [];
    for (const dx of [-0.44, 0.44]) {
      for (const dz of [-0.28, 0.28]) {
        baseParts.push(cylPart(0.04, 0.04, 0.08, 8, WARD_COLORS.metalDark, dx, 0.04, dz));
        baseParts.push(cylPart(0.025, 0.025, 0.72, 8, WARD_COLORS.cribWood, dx, 0.42, dz));
      }
    }
    baseParts.push(boxPart(0.94, 0.08, 0.60, WARD_COLORS.cribWood, 0, 0.78, 0));
    baseParts.push(boxPart(0.88, 0.08, 0.52, WARD_COLORS.sheetClean, 0, 0.86, 0));
    baseParts.push(boxPart(0.54, 0.07, 0.34, WARD_COLORS.incNest, 0, 0.90, 0));
    group.add(buildCelMesh(baseParts, celMat, { seed: seedBase + 1 }));

    const wallGeo = new THREE.BoxGeometry(0.92, 0.28, 0.56);
    const wall = new THREE.Mesh(wallGeo, acrylicMat);
    wall.position.set(0, 0.96, 0);
    wall.add(createSketchLines(wallGeo, { seed: seedBase + 2, opacity: 0.45, color: 0x5c8499 }));
    group.add(wall);
  }

  // 3. Bebé estilizado Ghibli (animado al respirar / llorar)
  const babyGroup = new THREE.Group();
  babyGroup.position.set(0, 0.94, 0);
  const babyParts = [
    // Cuerpo envuelto en mantita
    spherePart(0.11, 10, 8, config.swaddleColor, 0.05, 0.04, 0, 1.55, 0.72, 0.92),
    // Cabeza
    spherePart(0.082, 10, 8, WARD_COLORS.skinWarm, -0.14, 0.06, 0, 1.0, 0.95, 0.96),
    // Gorrito suave
    spherePart(0.084, 10, 8, config.swaddleColor, -0.165, 0.068, 0, 0.85, 0.92, 0.95),
  ];
  const babyMesh = buildCelMesh(babyParts, celMat, { seed: seedBase + 3, sketchOpacity: 0.24 });
  babyGroup.add(babyMesh);

  // Indicador visual de mancha de vómito en sábana (oculto por defecto)
  const vomitMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 12),
    new THREE.MeshBasicMaterial({ color: WARD_COLORS.sheetStain, side: THREE.DoubleSide })
  );
  vomitMesh.rotation.x = -Math.PI / 2;
  vomitMesh.position.set(-0.22, 0.915, 0.08);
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

  // Bolsa de reanimación (Ambu) colgada a la derecha del panel
  panelParts.push(
    cylPart(0.065, 0.05, 0.20, 10, WARD_COLORS.ambuGreen, 0.56, 1.44, -0.84, 0, 0, 0.15),
    cylPart(0.025, 0.055, 0.08, 10, WARD_COLORS.ambuMask, 0.53, 1.56, -0.84, 0, 0, 0.15)
  );

  // Bomba de gastroclisis (si el bebé usa gastro)
  if (config.feedType === 'gastro') {
    panelParts.push(
      cylPart(0.018, 0.018, 1.85, 8, WARD_COLORS.metalSoft, -0.72, 0.92, -0.35),
      boxPart(0.22, 0.16, 0.14, WARD_COLORS.cabinetAccent, -0.72, 1.38, -0.35),
      cylPart(0.04, 0.04, 0.18, 8, WARD_COLORS.milkColor, -0.72, 1.68, -0.35)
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
    spherePart(0.14, 10, 8, WARD_COLORS.skinWarm, -1.5, 1.44, -0.82),
    spherePart(0.148, 10, 8, WARD_COLORS.hairSoft, -1.5, 1.48, -0.85),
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
    // Gabinete aéreo
    boxPart(0.42, 0.72, 1.9, WARD_COLORS.cabinetWhite, 0.26, 2.05, -1.4),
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
    // Llave de agua cuello cisne
    cylPart(0.022, 0.022, 0.28, 8, WARD_COLORS.metalSoft, 0.28, 1.10, 3.2),
    boxPart(0.18, 0.035, 0.035, WARD_COLORS.metalSoft, 0.20, 1.24, 3.2),
    // Dispensador jabón
    boxPart(0.10, 0.20, 0.10, WARD_COLORS.ambuGreen, 0.34, 1.38, 2.82),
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
    // Pilares metálicos
    cylPart(0.025, 0.025, 1.05, 8, WARD_COLORS.metalSoft, -0.38, 0.56, -1.78),
    cylPart(0.025, 0.025, 1.05, 8, WARD_COLORS.metalSoft, 0.38, 0.56, -1.78),
    cylPart(0.025, 0.025, 1.05, 8, WARD_COLORS.metalSoft, -0.38, 0.56, -0.42),
    cylPart(0.025, 0.025, 1.05, 8, WARD_COLORS.metalSoft, 0.38, 0.56, -0.42),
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
