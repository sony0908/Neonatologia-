import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { createCelPropMaterial, applyCelPropPreset } from '../shaders/celPropMaterial.js';
import { createSkyDome, applySkyPreset } from '../shaders/skyShader.js';
import { WARD_COLORS, SHIFT_LIGHTING } from '../core/palette.js';
import {
  buildCelMesh,
  boxPart,
  buildHospitalCrib,
  createPatientCupo,
  createNursingStation,
  createClinicalCounters,
  createWestStations,
} from './MedicalProps.js';

export const PATIENT_CONFIGS = [
  {
    id: 'cupo-1',
    cupo: 1,
    name: 'Mateo',
    gestationalAge: '32 sem',
    weightKg: 1.68,
    bedType: 'isolette8000',
    bedLabel: 'Dräger Isolette 8000',
    feedType: 'gastro',
    feedLabel: 'Gastroclisis (bomba)',
    swaddleColor: WARD_COLORS.swaddleBlue,
    position: new THREE.Vector3(-4.95, 0, -4.65),
    hasParentChair: false,
  },
  {
    id: 'cupo-2',
    cupo: 2,
    name: 'Sofía',
    gestationalAge: '35 sem',
    weightKg: 2.24,
    bedType: 'caleo',
    bedLabel: 'Dräger Caleo',
    feedType: 'bolo',
    feedLabel: 'Bolo + agua bidestilada',
    swaddleColor: WARD_COLORS.swaddlePink,
    position: new THREE.Vector3(-1.65, 0, -4.65),
    hasParentChair: false,
  },
  {
    id: 'cupo-3',
    cupo: 3,
    name: 'Lucas',
    gestationalAge: '37 sem',
    weightKg: 2.86,
    bedType: 'crib',
    cribColor: 'green',
    bedLabel: 'Cuna neonatal verde',
    feedType: 'chupete',
    feedLabel: 'Chupete / Mamadera',
    swaddleColor: WARD_COLORS.swaddleMint,
    position: new THREE.Vector3(1.65, 0, -4.65),
    hasParentChair: true,
  },
  {
    id: 'cupo-4',
    cupo: 4,
    name: 'Emilia',
    gestationalAge: '34 sem',
    weightKg: 2.02,
    bedType: 'isolette8000',
    bedLabel: 'Dräger Isolette 8000',
    feedType: 'bolo',
    feedLabel: 'Bolo + agua bidestilada',
    swaddleColor: WARD_COLORS.swaddlePeach,
    position: new THREE.Vector3(4.95, 0, -4.65),
    hasParentChair: false,
  },
];

/**
 * Construye el entorno cerrado de la Unidad de Neonatología con cielo Summer World
 * visible a través de los ventanales, iluminación día/noche y colisiones MeshBVH.
 */
export class WardBuilder {
  constructor(scene, initialMode = 'day') {
    this.scene = scene;
    this.mode = initialMode;
    this.preset = SHIFT_LIGHTING[initialMode];

    this.celMat = createCelPropMaterial(this.preset, { fog: false, doubleSide: false });
    this.skyDome = createSkyDome(this.preset);
    this.scene.add(this.skyDome);

    this.wardGroup = new THREE.Group();
    this.scene.add(this.wardGroup);

    this.cupos = new Map();
    this.interactables = [];
    this.colliderMesh = null;

    this._buildLighting();
    this._buildArchitecture();
    this._buildFurnitureAndPatients();
    this._buildColliders();
  }

  _buildLighting() {
    this.sunLight = new THREE.DirectionalLight(0xfff9ea, 1.0);
    this.sunLight.position.copy(this.preset.sunDir).multiplyScalar(18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 42;
    const d = 12;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00015;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.radius = 1.5;
    this.scene.add(this.sunLight);
  }

  setLightingMode(mode) {
    this.mode = mode;
    this.preset = SHIFT_LIGHTING[mode] || SHIFT_LIGHTING.day;
    applyCelPropPreset(this.celMat, this.preset);
    applySkyPreset(this.skyDome, this.preset);
    this.sunLight.position.copy(this.preset.sunDir).multiplyScalar(18);
  }

  _buildArchitecture() {
    // Sala de Neonatología: X [-7.5, 7.5], Z [-5.8, 5.8], Y [0, 3.5]
    const parts = [];

    // Piso cálido madera miel con franjas suaves
    parts.push(boxPart(15.2, 0.14, 11.8, WARD_COLORS.floorWood, 0, -0.07, 0));
    for (let x = -6; x <= 6; x += 2.0) {
      parts.push(boxPart(0.06, 0.006, 11.5, WARD_COLORS.floorStripe, x, 0.003, 0));
    }

    // Cielo raso con vigas suaves y luminarias pastel
    parts.push(boxPart(15.2, 0.16, 11.8, WARD_COLORS.ceiling, 0, 3.58, 0));
    for (const lz of [-3.0, 0.6, 3.6]) {
      for (const lx of [-4.2, 0, 4.2]) {
        parts.push(boxPart(1.8, 0.06, 0.55, 0xfffcf2, lx, 3.47, lz));
      }
    }

    // Pared Norte (Z = -5.8) con 3 ventanales altos sobre los cupos para ver el cielo Ghibli
    // Zócalo inferior completo (Y: 0 -> 1.85)
    parts.push(boxPart(15.2, 1.15, 0.22, WARD_COLORS.wallLower, 0, 0.575, -5.85));
    parts.push(boxPart(15.2, 0.07, 0.25, WARD_COLORS.wallTrim, 0, 1.16, -5.84));
    parts.push(boxPart(15.2, 0.72, 0.22, WARD_COLORS.wallUpper, 0, 1.54, -5.85));
    // Dintel superior (Y: 3.10 -> 3.55)
    parts.push(boxPart(15.2, 0.45, 0.22, WARD_COLORS.wallUpper, 0, 3.325, -5.85));
    // Pilares entre ventanales (Y: 1.90 -> 3.10)
    for (const px of [-7.0, -3.3, 0.0, 3.3, 7.0]) {
      parts.push(boxPart(0.85, 1.25, 0.24, WARD_COLORS.wallUpper, px, 2.50, -5.85));
    }
    // Marcos de madera/crema de los ventanales
    for (const wx of [-5.15, -1.65, 1.65, 5.15]) {
      parts.push(boxPart(2.6, 0.07, 0.26, WARD_COLORS.windowFrame, wx, 1.92, -5.84));
      parts.push(boxPart(2.6, 0.07, 0.26, WARD_COLORS.windowFrame, wx, 3.08, -5.84));
      parts.push(boxPart(0.06, 1.16, 0.26, WARD_COLORS.windowFrame, wx, 2.50, -5.84));
    }

    // Pared Sur (Z = +5.8) — Puerta doble de acceso restringido a Neonatología
    parts.push(boxPart(15.2, 1.15, 0.22, WARD_COLORS.wallLower, 0, 0.575, 5.85));
    parts.push(boxPart(15.2, 0.07, 0.25, WARD_COLORS.wallTrim, 0, 1.16, 5.84));
    parts.push(boxPart(15.2, 2.38, 0.22, WARD_COLORS.wallUpper, 0, 2.36, 5.85));
    // Puerta doble hospitalaria
    parts.push(boxPart(1.90, 2.35, 0.10, WARD_COLORS.doorWood, 0, 1.175, 5.72));
    parts.push(boxPart(0.06, 2.35, 0.12, WARD_COLORS.windowFrame, 0, 1.175, 5.71));
    parts.push(boxPart(0.52, 0.72, 0.12, WARD_COLORS.doorGlass, -0.48, 1.62, 5.71));
    parts.push(boxPart(0.52, 0.72, 0.12, WARD_COLORS.doorGlass, 0.48, 1.62, 5.71));

    // Pared Este (X = +7.5)
    parts.push(boxPart(0.22, 1.15, 11.8, WARD_COLORS.wallLower, 7.55, 0.575, 0));
    parts.push(boxPart(0.25, 0.07, 11.8, WARD_COLORS.wallTrim, 7.54, 1.16, 0));
    parts.push(boxPart(0.22, 2.38, 11.8, WARD_COLORS.wallUpper, 7.55, 2.36, 0));

    // Pared Oeste (X = -7.5)
    parts.push(boxPart(0.22, 1.15, 11.8, WARD_COLORS.wallLower, -7.55, 0.575, 0));
    parts.push(boxPart(0.25, 0.07, 11.8, WARD_COLORS.wallTrim, -7.54, 1.16, 0));
    parts.push(boxPart(0.22, 2.38, 11.8, WARD_COLORS.wallUpper, -7.55, 2.36, 0));

    const archMesh = buildCelMesh(parts, this.celMat, {
      seed: 101,
      thresholdAngle: 30,
      keepChance: 0.72,
      sketchOpacity: 0.30,
    });
    this.wardGroup.add(archMesh);

    // Letrero pintado sobre la puerta y cartel de la unidad
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 96;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#7aa9b8';
    sctx.beginPath();
    sctx.roundRect(4, 4, 504, 88, 18);
    sctx.fill();
    sctx.strokeStyle = '#f4efe2';
    sctx.lineWidth = 5;
    sctx.stroke();
    sctx.fillStyle = '#fffdf7';
    sctx.font = 'bold 30px system-ui, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('UNIDAD DE NEONATOLOGÍA', 256, 36);
    sctx.font = '600 18px system-ui, sans-serif';
    sctx.fillText('ACCESO RESTRINGIDO · LAVADO DE MANOS OBLIGATORIO', 256, 68);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.42),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signMesh.position.set(0, 2.75, 5.71);
    signMesh.rotation.y = Math.PI;
    this.wardGroup.add(signMesh);
  }

  _buildFurnitureAndPatients() {
    // 1. 4 Cupos de pacientes
    PATIENT_CONFIGS.forEach((cfg, idx) => {
      const cupoObj = createPatientCupo(cfg, this.celMat, 200 + idx * 20);
      cupoObj.group.position.copy(cfg.position);
      this.wardGroup.add(cupoObj.group);
      this.cupos.set(cfg.id, { config: cfg, ...cupoObj });

      this.interactables.push({
        id: cfg.id,
        type: 'cupo',
        label: `Cupo ${cfg.cupo}: ${cfg.name} (${cfg.bedLabel})`,
        position: cfg.position.clone().add(new THREE.Vector3(0, 1.0, 0.25)),
        radius: 2.35,
        marker: cupoObj.marker,
      });
    });

    // 2. Estación Central de Enfermería
    this.nursingStation = createNursingStation(this.celMat);
    this.nursingStation.group.position.set(0, 0, 1.65);
    this.wardGroup.add(this.nursingStation.group);

    this.interactables.push(
      {
        id: 'station-handover',
        type: 'handover',
        label: 'Carpeta de Entrega de Turno',
        position: new THREE.Vector3(-1.5, 1.1, 1.65),
        radius: 2.25,
        marker: this.nursingStation.markerHandover,
      },
      {
        id: 'station-chart',
        type: 'chart',
        label: 'Computador — Ficha Clínica',
        position: new THREE.Vector3(0, 1.1, 1.65),
        radius: 2.25,
        marker: this.nursingStation.markerChart,
      },
      {
        id: 'station-orders',
        type: 'orders',
        label: 'Tablero de Indicaciones Nuevas del Día',
        position: new THREE.Vector3(1.5, 1.1, 1.65),
        radius: 2.25,
        marker: this.nursingStation.markerOrders,
      }
    );

    // 3. Mesones Clínicos (Este)
    this.eastStations = createClinicalCounters(this.celMat);
    this.eastStations.group.position.set(6.92, 0, 0);
    this.wardGroup.add(this.eastStations.group);

    this.interactables.push(
      {
        id: 'station-meds',
        type: 'meds',
        label: 'Mesón de Medicamentos 10:00 y Aguas Bidestiladas',
        position: new THREE.Vector3(6.45, 1.05, -1.4),
        radius: 2.35,
        marker: this.eastStations.markerMeds,
      },
      {
        id: 'station-exams',
        type: 'exams',
        label: 'Bandeja de Toma de Exámenes',
        position: new THREE.Vector3(6.45, 1.05, 1.0),
        radius: 2.35,
        marker: this.eastStations.markerExams,
      },
      {
        id: 'station-sink',
        type: 'sink',
        label: 'Lavamanos — Limpieza de Bajada de Leche',
        position: new THREE.Vector3(6.45, 1.05, 3.2),
        radius: 2.35,
        marker: this.eastStations.markerSink,
      }
    );

    // 4. Estaciones Oeste (Carro Insumos 12am + Desayuno)
    this.westStations = createWestStations(this.celMat);
    this.westStations.group.position.set(-6.85, 0, 0);
    this.wardGroup.add(this.westStations.group);

    this.interactables.push(
      {
        id: 'station-supplies',
        type: 'supplies',
        label: 'Carro de Insumos 12:00 (Sábanas, Pesa, Shampoo, Tinas)',
        position: new THREE.Vector3(-6.45, 1.05, -1.1),
        radius: 2.45,
        marker: this.westStations.markerSupplies,
      },
      {
        id: 'station-breakfast',
        type: 'breakfast',
        label: 'Rincón de Estar — Desayunar',
        position: new THREE.Vector3(-6.45, 0.95, 3.2),
        radius: 2.45,
        marker: this.westStations.markerBreakfast,
      }
    );
    // Cuna neonatal celeste de recambio estacionada junto al carro de insumos (Pared Oeste)
    const spareBlueCrib = new THREE.Group();
    buildHospitalCrib(spareBlueCrib, this.celMat, {
      colorVariant: 'blue',
      withNest: false,
      seedBase: 360,
    });
    spareBlueCrib.position.set(-6.55, 0, 1.05);
    spareBlueCrib.rotation.y = Math.PI / 2;
    this.wardGroup.add(spareBlueCrib);
  }

  _buildColliders() {
    // Cajas simples herméticas para MeshBVH (piso, paredes, mesón, incubadoras, carros)
    const boxes = [];
    const addBox = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      boxes.push(g.index ? g.toNonIndexed() : g);
    };

    // Piso y 4 paredes
    addBox(16, 0.2, 12.6, 0, -0.1, 0);
    addBox(16, 3.6, 0.4, 0, 1.8, -5.85);
    addBox(16, 3.6, 0.4, 0, 1.8, 5.85);
    addBox(0.4, 3.6, 12.4, 7.55, 1.8, 0);
    addBox(0.4, 3.6, 12.4, -7.55, 1.8, 0);

    // Estación central
    addBox(4.55, 1.15, 1.18, 0, 0.575, 1.65);

    // 4 Cupos
    for (const cfg of PATIENT_CONFIGS) {
      addBox(1.12, 1.35, 0.72, cfg.position.x, 0.675, cfg.position.z);
    }

    // Mesones Este
    addBox(1.1, 1.0, 6.2, 6.92, 0.5, 0.85);

    // Carro, cuna celeste de recambio y mesa Oeste
    addBox(1.0, 1.1, 1.6, -6.85, 0.55, -1.1);
    addBox(0.75, 1.0, 1.05, -6.55, 0.5, 1.05);
    addBox(1.25, 0.9, 1.25, -6.55, 0.45, 3.2);

    const merged = mergeGeometries(boxes, false);
    boxes.forEach((b) => b.dispose());
    merged.boundsTree = new MeshBVH(merged);

    this.colliderMesh = new THREE.Mesh(
      merged,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.scene.add(this.colliderMesh);
  }

  update(time) {
    if (this.skyDome?.material?.uniforms?.uTime) {
      this.skyDome.material.uniforms.uTime.value = time;
    }
  }
}
