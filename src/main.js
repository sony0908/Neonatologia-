import * as THREE from 'three';
import { createPaperPostProcess } from './shaders/paperFilter.js';
import { WardBuilder } from './world/WardBuilder.js';
import { FirstPersonController } from './player/FirstPersonController.js';
import { SoundManager } from './audio/SoundManager.js';
import { ShiftManager } from './game/ShiftManager.js';

// 1. Escena, Cámara y Renderer (ADN exacto de Summer World)
const appEl = document.getElementById('app');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 260);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
appEl.appendChild(renderer.domElement);

const paperPost = createPaperPostProcess(renderer);
paperPost.enabled = true; // Acabado acuarela suave activo por defecto (toggle P)

// 2. Mundo 3D Neonatología, Controlador y Audio
const ward = new WardBuilder(scene, 'day');
const controller = new FirstPersonController(camera, renderer.domElement);
controller.reset(new THREE.Vector3(0, 0.05, 3.8), 0);
controller.setModalLocked(true);

const sound = new SoundManager();

// 3. Referencias DOM
const hudTopLeft = document.getElementById('hud-top-left');
const hudClock = document.getElementById('hud-clock');
const hudMode = document.getElementById('hud-mode');
const hudProgress = document.getElementById('hud-progress');
const hudEnergyFill = document.getElementById('hud-energy-fill');
const hudCarrying = document.getElementById('hud-carrying');

const tasksPanel = document.getElementById('tasks-panel');
const tasksToggle = document.getElementById('tasks-toggle');
const tasksCaret = document.getElementById('tasks-caret');
const tasksList = document.getElementById('tasks-list');

const toastStack = document.getElementById('toast-stack');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const btnInteractNow = document.getElementById('btn-interact-now');
const quickBar = document.getElementById('quick-bar');

const startOverlay = document.getElementById('start-overlay');
const pickDay = document.getElementById('pick-day');
const pickNight = document.getElementById('pick-night');
const btnStartShift = document.getElementById('btn-start-shift');

const actionOverlay = document.getElementById('action-overlay');
const actionSubtitle = document.getElementById('action-subtitle');
const actionTitle = document.getElementById('action-title');
const actionDesc = document.getElementById('action-desc');
const actionChecklist = document.getElementById('action-checklist');
const btnActionClose = document.getElementById('btn-action-close');
const btnActionCancel = document.getElementById('btn-action-cancel');
const btnActionConfirm = document.getElementById('btn-action-confirm');

const summaryOverlay = document.getElementById('summary-overlay');
const summaryText = document.getElementById('summary-text');
const summaryStats = document.getElementById('summary-stats');
const btnReplayDay = document.getElementById('btn-replay-day');
const btnReplayNight = document.getElementById('btn-replay-night');

const btnJoySide = document.getElementById('btn-joy-side');
const mobileJoyPad = document.getElementById('mobile-joy-pad');
const btnProtocol = document.getElementById('btn-protocol');
const protocolOverlay = document.getElementById('protocol-overlay');
const btnProtocolClose = document.getElementById('btn-protocol-close');
const btnProtocolOk = document.getElementById('btn-protocol-ok');
const btnPaper = document.getElementById('btn-paper');
const btnLight = document.getElementById('btn-light');
const btnMute = document.getElementById('btn-mute');
const btnLock = document.getElementById('btn-lock');

function openProtocolModal() {
  controller.setModalLocked(true);
  protocolOverlay.classList.remove('hidden');
}

function closeProtocolModal() {
  protocolOverlay.classList.add('hidden');
  if (shift.active && !shift.completed && !activeAction) {
    controller.setModalLocked(false);
  }
}

btnProtocol.addEventListener('click', openProtocolModal);
btnProtocolClose.addEventListener('click', closeProtocolModal);
btnProtocolOk.addEventListener('click', closeProtocolModal);

const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
let joyMode = isTouchDevice ? 'right' : 'right'; // 'right' | 'left' | 'off'

function syncJoystickUI() {
  if (!shift.active || joyMode === 'off') {
    mobileJoyPad.classList.add('hidden');
  } else {
    mobileJoyPad.classList.remove('hidden');
    controller.setJoystickSide(joyMode);
  }
  btnJoySide.textContent = joyMode === 'right' ? '🕹 Der' : joyMode === 'left' ? '🕹 Izq' : '🕹 Off';
  btnJoySide.classList.toggle('active', joyMode !== 'off');
}

btnJoySide.addEventListener('click', () => {
  joyMode = joyMode === 'right' ? 'left' : joyMode === 'left' ? 'off' : 'right';
  syncJoystickUI();
  const msg = joyMode === 'right'
    ? '🕹 Joystick en mano derecha (1 pulgar camina y gira)'
    : joyMode === 'left'
      ? '🕹 Joystick en mano izquierda'
      : '🕹 Joystick táctil oculto';
  showToast(msg);
});

btnPaper.classList.toggle('active', paperPost.enabled);

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastStack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.3s ease';
    setTimeout(() => el.remove(), 320);
  }, 3600);
}

const CARRY_LABELS = {
  exam_kit: '🧪 Llevas: Bandeja de exámenes → Cupo 4 (Emilia)',
  gastro_line: '🍼 Llevas: Bajada de leche → Lavamanos',
  clean_sheet: '🛏 Llevas: Sábana limpia → Bebé que vomitó',
};

function focusTargetForDuty(dutyId) {
  const map = {
    handover: 'station-handover',
    prep_meds_10: 'station-meds',
    chart_09: 'station-chart',
    chart_12: 'station-chart',
    review_orders: 'station-orders',
    breakfast: 'station-breakfast',
    prep_supplies_12: 'station-supplies',
    parent_edu: 'cupo-3',
    clean_gastro: shift.carrying === 'gastro_line' ? 'station-sink' : 'cupo-1',
    assist_exams: shift.carrying === 'exam_kit' ? 'cupo-4' : 'station-exams',
    event_cry: 'cupo-3',
    event_desat: 'cupo-2',
    event_vomit: shift.carrying === 'clean_sheet' ? 'cupo-4' : 'station-supplies',
  };
  let targetId = map[dutyId];
  if (!targetId) {
    // Buscar primer cupo pendiente
    const pendingCupo = ward.interactables.find((it) => it.type === 'cupo' && shift.getInteractionFor(it));
    if (pendingCupo) targetId = pendingCupo.id;
  }
  const found = ward.interactables.find((it) => it.id === targetId);
  if (found) {
    controller.lookAtPoint(found.position);
    showToast(`👀 Mirando hacia: ${found.label}`);
  }
}

function renderHUD(shift) {
  hudClock.textContent = shift.getClockText();
  hudMode.textContent = shift.shiftMode === 'night' ? '🌙 Turno de Noche' : '☀ Turno de Día';
  const doneCount = shift.duties.filter((d) => d.done).length;
  hudProgress.textContent = `${doneCount} / ${shift.duties.length}`;
  hudEnergyFill.style.width = `${Math.round(shift.energy)}%`;

  if (shift.carrying && CARRY_LABELS[shift.carrying]) {
    hudCarrying.textContent = CARRY_LABELS[shift.carrying];
    hudCarrying.classList.remove('hidden');
  } else {
    hudCarrying.classList.add('hidden');
  }

  tasksList.innerHTML = '';
  for (const d of shift.duties) {
    const li = document.createElement('li');
    const isUrgent =
      (d.id === 'event_desat' && d.unlocked && !d.done) ||
      (d.id === 'event_cry' && d.unlocked && !d.done) ||
      (d.id === 'event_vomit' && d.unlocked && !d.done);

    li.className = 'task-item ' + (
      d.done ? 'done' : isUrgent ? 'urgent' : d.unlocked ? 'active' : 'locked'
    );

    const icon = d.done ? '✓' : isUrgent ? '!' : `${d.num}.`;
    const progHtml = d.total > 1 ? `<span class="task-prog">${d.progress}/${d.total}</span>` : '';
    li.innerHTML = `<span class="task-num">${icon}</span><span>${d.title}</span>${progHtml}`;
    if (d.unlocked && !d.done) {
      li.title = 'Toca para orientar la cámara hacia esta tarea';
      li.addEventListener('click', () => focusTargetForDuty(d.id));
    }
    tasksList.appendChild(li);
  }
}

function showSummary(shift) {
  controller.setModalLocked(true);
  mobileJoyPad.classList.add('hidden');
  const modeName = shift.shiftMode === 'night' ? 'Turno de Noche' : 'Turno de Día';
  summaryText.textContent = `Completaste las 18 funciones del ${modeName} en la Unidad de Neonatología cuidando a Mateo, Sofía, Lucas y Emilia con dedicación y seguridad.`;
  summaryStats.innerHTML = `
    <div class="stat-box"><strong>18 / 18</strong><span>Funciones cumplidas</span></div>
    <div class="stat-box"><strong>${Math.round(shift.energy)}%</strong><span>Energía TENS</span></div>
    <div class="stat-box"><strong>${shift.getClockText()}</strong><span>Hora de cierre</span></div>
  `;
  summaryOverlay.classList.remove('hidden');
}

const shift = new ShiftManager(ward, sound, renderHUD, showToast, showSummary);

// 4. Selección de turno e inicio
let selectedMode = 'day';
pickDay.addEventListener('click', () => {
  selectedMode = 'day';
  pickDay.classList.add('selected');
  pickNight.classList.remove('selected');
  ward.setLightingMode('day');
});
pickNight.addEventListener('click', () => {
  selectedMode = 'night';
  pickNight.classList.add('selected');
  pickDay.classList.remove('selected');
  ward.setLightingMode('night');
});

function startShift(mode) {
  shift.reset(mode);
  shift.start();
  controller.reset(new THREE.Vector3(0, 0.05, 3.8), 0);
  controller.setModalLocked(false);

  startOverlay.classList.add('hidden');
  summaryOverlay.classList.add('hidden');
  hudTopLeft.classList.remove('hidden');
  tasksPanel.classList.remove('hidden');
  quickBar.classList.remove('hidden');

  // En pantallas angostas (celular), colapsar la lista inicial para dejar vista 3D limpia
  if (window.innerWidth < 720) {
    tasksPanel.classList.add('collapsed');
    tasksToggle.setAttribute('aria-expanded', 'false');
    tasksCaret.textContent = '▸';
  }
  syncJoystickUI();

  showToast('📋 Acércate a la Estación de Enfermería (carpeta roja) para recibir la entrega de turno.');
}

btnStartShift.addEventListener('click', () => startShift(selectedMode));
btnReplayDay.addEventListener('click', () => startShift('day'));
btnReplayNight.addEventListener('click', () => startShift('night'));

// 5. Modal interactivo de acciones clínicas
let activeAction = null;

function openActionModal(action) {
  activeAction = action;
  controller.setModalLocked(true);
  actionSubtitle.textContent = action.subtitle || '';
  actionTitle.textContent = action.title || '';
  actionDesc.textContent = action.description || '';
  btnActionConfirm.textContent = action.actionLabel || 'Confirmar';

  actionChecklist.innerHTML = '';
  const checkboxes = [];
  (action.checklist || []).forEach((stepText) => {
    const label = document.createElement('label');
    label.className = 'check-step';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.addEventListener('change', () => {
      label.classList.toggle('checked', cb.checked);
      sound.playClick();
      updateConfirmState();
    });
    const span = document.createElement('span');
    span.textContent = stepText;
    label.appendChild(cb);
    label.appendChild(span);
    actionChecklist.appendChild(label);
    checkboxes.push(cb);
  });

  function updateConfirmState() {
    const allChecked = checkboxes.every((c) => c.checked);
    btnActionConfirm.disabled = !allChecked;
  }
  updateConfirmState();

  actionOverlay.classList.remove('hidden');
}

function closeActionModal() {
  activeAction = null;
  actionOverlay.classList.add('hidden');
  if (shift.active && !shift.completed) {
    controller.setModalLocked(false);
  }
}

btnActionClose.addEventListener('click', closeActionModal);
btnActionCancel.addEventListener('click', closeActionModal);
btnActionConfirm.addEventListener('click', () => {
  if (!activeAction) return;
  const cb = activeAction.onComplete;
  closeActionModal();
  if (cb) cb();
});

// 6. Detección de objetivo interactivo cercano
let currentTarget = null;
let currentAction = null;
const _camDir = new THREE.Vector3();
const _toItem = new THREE.Vector3();

function findBestTarget() {
  if (!shift.active || controller.locked) return null;
  camera.getWorldDirection(_camDir);

  let best = null;
  let bestScore = -Infinity;

  for (const item of ward.interactables) {
    const dist = controller.position.distanceTo(item.position);
    if (dist > item.radius) continue;
    const action = shift.getInteractionFor(item);
    if (!action) continue;

    _toItem.subVectors(item.position, camera.position).normalize();
    const dot = _camDir.dot(_toItem);
    if (dot < 0.35 && dist > 1.35) continue;

    const score = dot * 2.0 - dist * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = { item, action };
    }
  }
  return best;
}

function triggerCurrentInteraction() {
  if (currentAction) {
    openActionModal(currentAction);
  }
}

btnInteractNow.addEventListener('click', triggerCurrentInteraction);

// 7. Controles de teclado y barra rápida
tasksToggle.addEventListener('click', () => {
  const collapsed = tasksPanel.classList.toggle('collapsed');
  tasksToggle.setAttribute('aria-expanded', String(!collapsed));
  tasksCaret.textContent = collapsed ? '▸' : '▾';
});

btnPaper.addEventListener('click', () => {
  const on = paperPost.toggle();
  btnPaper.classList.toggle('active', on);
});

btnLight.addEventListener('click', () => {
  const next = ward.mode === 'day' ? 'night' : 'day';
  ward.setLightingMode(next);
  showToast(next === 'night' ? '🌙 Vista nocturna activada' : '☀️ Vista diurna activada');
});

btnMute.addEventListener('click', () => {
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? '🔇 Silencio' : '🔊 Audio';
});

btnLock.addEventListener('click', () => {
  if (!controller.locked) {
    renderer.domElement.requestPointerLock?.();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && activeAction) {
    closeActionModal();
    return;
  }
  if (controller.locked) return;

  if (e.code === 'KeyE') {
    triggerCurrentInteraction();
  } else if (e.code === 'KeyP') {
    const on = paperPost.toggle();
    btnPaper.classList.toggle('active', on);
  } else if (e.code === 'KeyM') {
    const muted = sound.toggleMute();
    btnMute.textContent = muted ? '🔇 Silencio' : '🔊 Audio';
  } else if (e.code === 'KeyL') {
    const next = ward.mode === 'day' ? 'night' : 'day';
    ward.setLightingMode(next);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  paperPost.resize();
});

// 8. Loop principal
const clock = new THREE.Clock();
let uiSyncTimer = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  controller.update(dt, ward.colliderMesh);
  ward.update(elapsed);
  shift.update(dt, elapsed);

  uiSyncTimer += dt;
  if (uiSyncTimer > 0.35 && shift.active) {
    uiSyncTimer = 0;
    hudClock.textContent = shift.getClockText();
    hudEnergyFill.style.width = `${Math.round(shift.energy)}%`;
  }

  const found = findBestTarget();
  if (found) {
    currentTarget = found.item;
    currentAction = found.action;
    interactText.textContent = found.action.title;
    interactPrompt.classList.remove('hidden');
  } else {
    currentTarget = null;
    currentAction = null;
    interactPrompt.classList.add('hidden');
  }

  paperPost.render(scene, camera);
}

animate();
