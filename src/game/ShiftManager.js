import { PATIENT_CONFIGS } from '../world/WardBuilder.js';

/**
 * Definición de las 18 funciones reales de una TENS en Neonatología.
 */
export function createInitialDuties(shiftMode = 'day') {
  const isNight = shiftMode === 'night';
  const h9 = isNight ? '21:00' : '09:00';
  const h10 = isNight ? '22:00' : '10:00';
  const h12 = isNight ? '00:00' : '12:00';
  const h1230 = isNight ? '00:30' : '12:30';
  const meal = isNight ? 'Colación nocturna' : 'Desayunar';

  return [
    { id: 'handover', num: 1, title: 'Recibir entrega de turno', done: false, unlocked: true, progress: 0, total: 1 },
    { id: 'ambu_check', num: 2, title: 'Revisar bolsa de reanimación (cupo por cupo)', done: false, unlocked: false, progress: 0, total: 4 },
    { id: 'prep_meds_10', num: 3, title: `Preparar medicamentos ${h10} y aguas bidestiladas`, done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'care_09', num: 4, title: `Atender pacientes ${h9} (SV, muda, sensor, posición)`, done: false, unlocked: false, progress: 0, total: 4 },
    { id: 'feed_09', num: 5, title: `Alimentar bebés ${h9} (chupete / bolo / gastro)`, done: false, unlocked: false, progress: 0, total: 4 },
    { id: 'chart_09', num: 6, title: `Registrar controles ${h9} en ficha`, done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'event_cry', num: 7, title: 'Consolar a bebés que lloren', done: false, unlocked: false, progress: 0, total: 1, dynamic: true },
    { id: 'clean_gastro', num: 8, title: 'Limpiar bajada de leche al terminar gastro', done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'event_desat', num: 9, title: 'Atender desaturación de bebés', done: false, unlocked: false, progress: 0, total: 1, dynamic: true },
    { id: 'breakfast', num: 10, title: meal, done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'assist_exams', num: 11, title: 'Asistir en toma de exámenes previo a atención', done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'prep_supplies_12', num: 12, title: `Preparar insumos ${h12} (sábanas, pesa, shampoo, tinas)`, done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'care_12', num: 13, title: `Atención de bebés ${h12}`, done: false, unlocked: false, progress: 0, total: 4 },
    { id: 'feed_1230', num: 14, title: `Alimentación de bebés ${h1230}`, done: false, unlocked: false, progress: 0, total: 4 },
    { id: 'parent_edu', num: 15, title: 'Entregar educación a padres presentes', done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'chart_12', num: 16, title: `Registrar controles ${h12} en ficha`, done: false, unlocked: false, progress: 0, total: 1 },
    { id: 'event_vomit', num: 17, title: 'Cambiar sábanas si bebé vomita post-alimentación', done: false, unlocked: false, progress: 0, total: 1, dynamic: true },
    { id: 'review_orders', num: 18, title: 'Revisar indicaciones nuevas del día', done: false, unlocked: false, progress: 0, total: 1 },
  ];
}

export class ShiftManager {
  constructor(ward, sound, onStateChange, onToast, onShiftComplete) {
    this.ward = ward;
    this.sound = sound;
    this.onStateChange = onStateChange;
    this.onToast = onToast;
    this.onShiftComplete = onShiftComplete;

    this.shiftMode = 'day';
    this.reset('day');
  }

  reset(shiftMode = 'day') {
    this.shiftMode = shiftMode;
    this.ward.setLightingMode(shiftMode);
    this.duties = createInitialDuties(shiftMode);

    // Reloj en minutos desde medianoche: 08:00 (480) en Día, 20:00 (1200) en Noche
    this.clockMinutes = shiftMode === 'night' ? 20 * 60 : 8 * 60;
    this.energy = 100;
    this.score = 100;
    this.active = false;
    this.completed = false;

    // Estado por cupo
    this.patients = {};
    for (const cfg of PATIENT_CONFIGS) {
      this.patients[cfg.id] = {
        ...cfg,
        ambuChecked: false,
        care09Done: false,
        feed09Done: false,
        care12Done: false,
        feed12Done: false,
        crying: false,
        desaturating: false,
        vomited: false,
        gastroDoneNeedsClean: false,
        spo2: 96 + (cfg.cupo % 3),
        hr: 134 + cfg.cupo * 3,
        temp: 36.6 + (cfg.cupo % 2) * 0.2,
      };
    }

    // Ítems en mano de la TENS
    this.carrying = null; // null | 'exam_kit' | 'gastro_line' | 'clean_sheet'

    // Control de eventos dinámicos
    this._cryTriggered = false;
    this._desatTriggered = false;
    this._vomitTriggered = false;
    this._alarmTimer = 0;
    this._cryTimer = 0;

    // Reset visuales 3D
    if (this.ward.nursingStation?.colleagueGroup) {
      this.ward.nursingStation.colleagueGroup.visible = true;
    }
    for (const [, cupo] of this.ward.cupos) {
      cupo.vomitMesh.visible = false;
      if (cupo.parentGroup) cupo.parentGroup.visible = false;
      cupo.monitor.state.alarm = false;
      cupo.monitor.state.crying = false;
      cupo.monitor.state.status = 'Estable';
    }

    this._refreshMarkers();
    this.onStateChange(this);
  }

  start() {
    this.active = true;
    this._refreshMarkers();
    this.onStateChange(this);
  }

  getDuty(id) {
    return this.duties.find((d) => d.id === id);
  }

  getClockText() {
    const total = Math.floor(this.clockMinutes) % (24 * 60);
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  advanceClockTo(minOffsetFromStart) {
    const base = this.shiftMode === 'night' ? 20 * 60 : 8 * 60;
    const target = base + minOffsetFromStart;
    if (target > this.clockMinutes) {
      this.clockMinutes = target;
    }
  }

  /**
   * Actualización por frame: anima bebés, monitores, alarmas y gatilla eventos clínicos.
   */
  update(dt, elapsed) {
    if (!this.active || this.completed) return;

    // Reloj avanza suavemente (1 min simulado cada 4 seg reales)
    this.clockMinutes += dt * 0.25;

    // Drenaje muy suave de energía hasta el desayuno
    const breakfast = this.getDuty('breakfast');
    if (!breakfast.done) {
      this.energy = Math.max(38, this.energy - dt * 0.22);
    }

    let anyDesat = false;
    let anyCry = false;

    for (const cfg of PATIENT_CONFIGS) {
      const p = this.patients[cfg.id];
      const cupoObj = this.ward.cupos.get(cfg.id);
      if (!cupoObj) continue;

      if (p.desaturating) {
        anyDesat = true;
        p.spo2 = Math.max(81, p.spo2 - dt * 0.6);
        p.hr = Math.min(176, p.hr + dt * 1.4);
      } else {
        p.spo2 = Math.min(98, p.spo2 + dt * 2.5);
        p.hr = 136 + Math.sin(elapsed * 0.7 + cfg.cupo) * 4;
      }

      const baseY = cupoObj.babyGroup.userData.baseY ?? 0.94;
      if (p.crying) {
        anyCry = true;
        // Bebé se mueve/agita suavemente al llorar
        cupoObj.babyGroup.rotation.z = Math.sin(elapsed * 12) * 0.14;
        cupoObj.babyGroup.position.y = baseY + Math.abs(Math.sin(elapsed * 9)) * 0.022;
      } else {
        // Respiración tranquila
        cupoObj.babyGroup.rotation.z = 0;
        cupoObj.babyGroup.position.y = baseY + Math.sin(elapsed * 2.2 + cfg.cupo) * 0.007;
      }

      cupoObj.monitor.state.spo2 = p.spo2;
      cupoObj.monitor.state.hr = p.hr;
      cupoObj.monitor.state.temp = p.temp;
      cupoObj.monitor.state.alarm = p.desaturating;
      cupoObj.monitor.state.crying = p.crying;
      cupoObj.monitor.redraw(elapsed);
    }

    if (anyDesat) {
      this._alarmTimer += dt;
      if (this._alarmTimer > 2.2) {
        this._alarmTimer = 0;
        this.sound.playDesatAlarm();
      }
    }
    if (anyCry) {
      this._cryTimer += dt;
      if (this._cryTimer > 3.8) {
        this._cryTimer = 0;
        this.sound.playBabyCry();
      }
    }
  }

  /**
   * Determina qué acción interactiva corresponde al interactuar con una estación o cupo.
   */
  getInteractionFor(target) {
    if (!target) return null;

    // 1. Estación Entrega de Turno
    if (target.type === 'handover') {
      const d = this.getDuty('handover');
      if (!d.done) {
        return {
          title: '1. Recibir Entrega de Turno',
          subtitle: 'Estación de Enfermería · Colega TENS saliente',
          description:
            'Tu colega te entrega los 4 cupos de la Unidad de Neonatología:\n' +
            '• Cupo 1 (Mateo, 32 sem): Incubadora · Alimentación por Gastroclisis.\n' +
            '• Cupo 2 (Sofía, 35 sem): Incubadora · Alimentación en Bolo + agua bidestilada (vigilar SpO2).\n' +
            '• Cupo 3 (Lucas, 37 sem): Cuna · Alimentación con Chupete · Padres vienen a visita.\n' +
            '• Cupo 4 (Emilia, 34 sem): Incubadora · Bolo · Tiene toma de exámenes antes de la atención de las 12:00.',
          checklist: [
            'Confirmar identificación de los 4 recién nacidos',
            'Revisar novedades clínicas y pendientes de enfermería',
            'Recibir llaves de clínica y hojas de control',
          ],
          actionLabel: 'Recibir turno y comenzar ronda',
          onComplete: () => this._completeHandover(),
        };
      }
      return null;
    }

    // 2. Mesón de Medicamentos 10am y Aguas Bidestiladas
    if (target.type === 'meds') {
      const d = this.getDuty('prep_meds_10');
      if (d.unlocked && !d.done) {
        return {
          title: '3. Preparar Medicamentos 10:00 y Aguas Bidestiladas',
          subtitle: 'Clínica de Enfermería · Área limpia',
          description:
            'Prepara la bandeja de medicamentos horarios y las jeringas con agua bidestilada tibia para permeabilizar sondas de alimentación bolo y gastro.',
          checklist: [
            'Higienizar manos y superficie del mesón',
            'Preparar dosis de medicamentos 10:00 según tarjeta (5 correctos)',
            'Cargar jeringas con agua bidestilada para bolo (Sofía, Emilia) y gastro (Mateo)',
          ],
          actionLabel: 'Dejar bandeja lista',
          onComplete: () => this._completeDuty('prep_meds_10', 'Bandeja de medicamentos y aguas bidestiladas lista.'),
        };
      }
      return null;
    }

    // 3. Ficha Clínica (Controles 9am y 12am)
    if (target.type === 'chart') {
      const c09 = this.getDuty('chart_09');
      if (c09.unlocked && !c09.done) {
        return {
          title: '6. Registrar Controles 09:00 en Ficha Clínica',
          subtitle: 'Computador Estación de Enfermería',
          description:
            'Ingresa en la ficha clínica los signos vitales, muda, cambio de posición, rotación de sensor y tolerancia alimentaria de los 4 cupos.',
          checklist: [
            'Cupo 1 Mateo: T° 36.7°C · FC 137 · SpO2 97% · Gastro instalada',
            'Cupo 2 Sofía: T° 36.8°C · FC 140 · SpO2 96% · Bolo tolerado',
            'Cupo 3 Lucas: T° 36.6°C · FC 136 · SpO2 98% · Chupete completo',
            'Cupo 4 Emilia: T° 36.7°C · FC 142 · SpO2 97% · Bolo + agua bidestilada',
          ],
          actionLabel: 'Guardar registros 09:00',
          onComplete: () => this._completeChart09(),
        };
      }
      const c12 = this.getDuty('chart_12');
      if (c12.unlocked && !c12.done) {
        return {
          title: '16. Registrar Controles 12:00 en Ficha Clínica',
          subtitle: 'Computador Estación de Enfermería',
          description:
            'Registra el peso actualizado, aseo/baño, signos vitales, alimentación de las 12:30 y observaciones (educación a padres / cambio de sábana).',
          checklist: [
            'Registrar signos vitales y pesos de los 4 cupos',
            'Documentar alimentación 12:30 (chupete, bolo, gastro)',
            'Consignar educación entregada a padres y tolerancia gástrica',
          ],
          actionLabel: 'Guardar registros 12:00',
          onComplete: () => this._completeChart12(),
        };
      }
      return null;
    }

    // 4. Tablero de Indicaciones Nuevas del Día
    if (target.type === 'orders') {
      const d = this.getDuty('review_orders');
      if (d.unlocked && !d.done) {
        return {
          title: '18. Revisar Indicaciones Nuevas del Día',
          subtitle: 'Tablero de Indicaciones Médicas · Neonatólogo',
          description:
            'El equipo médico actualizó las indicaciones tras la visita matinal. Revísalas y actualiza las tarjetas de cuidado:',
          checklist: [
            'Mateo (Cupo 1): Aumentar volumen de gastroclisis +2 ml por toma',
            'Sofía (Cupo 2): Mantener monitorización continua de SpO2',
            'Lucas (Cupo 3): Fomentar lactancia y apego canguro con padres',
            'Emilia (Cupo 4): Resultado de exámenes en rango normal; vigilar reflujo',
          ],
          actionLabel: 'Confirmar indicaciones y cerrar bloque',
          onComplete: () => this._completeOrders(),
        };
      }
      return null;
    }

    // 5. Lavamanos (Limpieza bajada de leche)
    if (target.type === 'sink') {
      const d = this.getDuty('clean_gastro');
      if (d.unlocked && !d.done) {
        if (this.carrying === 'gastro_line') {
          return {
            title: '8. Limpiar Bajada de Leche (Gastro)',
            subtitle: 'Lavamanos · Estación de Limpieza',
            description:
              'Trajiste la bajada de leche de Mateo al terminar su gastroclisis. Enjuaga y higieniza la bajada para dejarla lista y segura.',
            checklist: [
              'Enjuagar bajada con agua tibia para retirar restos lácteos',
              'Lavar con detergente enzimático suave y enjuagar',
              'Secar y guardar en contenedor limpio rotulado',
            ],
            actionLabel: 'Completar limpieza de bajada',
            onComplete: () => {
              this.carrying = null;
              this._completeDuty('clean_gastro', 'Bajada de leche de gastro limpia y rotulada.');
            },
          };
        }
        return {
          title: 'Lavamanos Clínico',
          subtitle: 'Primero retira la bajada en Cupo 1',
          description: 'Acércate al Cupo 1 (Mateo) para retirar la bajada de leche de la gastroclisis terminada y luego tráela aquí para limpiarla.',
          checklist: ['Ir al Cupo 1 (Mateo) a desconectar la bajada'],
          actionLabel: 'Entendido',
          onComplete: () => {},
        };
      }
      return null;
    }

    // 6. Rincón de Desayuno
    if (target.type === 'breakfast') {
      const d = this.getDuty('breakfast');
      if (d.unlocked && !d.done) {
        const isNight = this.shiftMode === 'night';
        return {
          title: isNight ? '10. Tomar Colación Nocturna' : '10. Desayunar',
          subtitle: 'Rincón de Estar · Pausa breve del turno',
          description:
            'Los 4 cupos están estables y con sus controles al día. Tómate 10 minutos para hidratarte y comer algo antes de la ronda de exámenes y atención de las 12:00.',
          checklist: [
            'Dejar aviso a compañera de sala',
            'Tomar té/café caliente y pan con palta',
            'Lavado clínico de manos al regresar a la unidad',
          ],
          actionLabel: 'Disfrutar pausa (+Energía)',
          onComplete: () => {
            this.energy = 100;
            this._completeDuty('breakfast', '¡Energía recargada al 100%! Lista para la siguiente ronda.');
          },
        };
      }
      return null;
    }

    // 7. Mesón de Exámenes
    if (target.type === 'exams') {
      const d = this.getDuty('assist_exams');
      if (d.unlocked && !d.done && this.carrying !== 'exam_kit') {
        return {
          title: '11. Preparar Bandeja de Exámenes',
          subtitle: 'Mesón de Exámenes · Paso 1 de 2',
          description:
            'Emilia (Cupo 4) requiere toma de exámenes de sangre previo a la atención de las 12:00. Reúne los insumos y llévalos al Cupo 4 para asistir el procedimiento.',
          checklist: [
            'Reunir tubos rotulados, lanceta pediátrica y tórulas',
            'Preparar solución de sacarosa/contención para confort de Emilia',
          ],
          actionLabel: 'Llevar bandeja al Cupo 4 (Emilia)',
          onComplete: () => {
            this.carrying = 'exam_kit';
            this.sound.playClick();
            this.onToast('Llevas la bandeja de exámenes → Dirígete al Cupo 4 (Emilia).');
            this._refreshMarkers();
            this.onStateChange(this);
          },
        };
      }
      return null;
    }

    // 8. Carro de Insumos 12:00 / Sábanas limpias
    if (target.type === 'supplies') {
      // Si hay un bebé que vomitó y aún no llevamos sábana limpia
      const vomitBaby = Object.values(this.patients).find((p) => p.vomited);
      if (vomitBaby && this.carrying !== 'clean_sheet') {
        return {
          title: '17. Retirar Sábana Limpia (Vómito Post-Alimentación)',
          subtitle: 'Carro de Ropa Limpia',
          description: `${vomitBaby.name} (Cupo ${vomitBaby.cupo}) vomitó después de su alimentación. Retira un juego de sábanas limpias y gasas para cambiarlo de inmediato.`,
          checklist: [
            'Tomar sábana clínica tibia y limpia',
            'Tomar paño suave para aseo facial y cambio de ropa si requiere',
          ],
          actionLabel: `Llevar sábana limpia al Cupo ${vomitBaby.cupo}`,
          onComplete: () => {
            this.carrying = 'clean_sheet';
            this.sound.playClick();
            this.onToast(`Sábana limpia en mano → Ve al Cupo ${vomitBaby.cupo} (${vomitBaby.name}).`);
            this._refreshMarkers();
            this.onStateChange(this);
          },
        };
      }

      const d = this.getDuty('prep_supplies_12');
      if (d.unlocked && !d.done) {
        return {
          title: '12. Preparar Insumos para Atención de las 12:00',
          subtitle: 'Carro de Insumos y Ropa',
          description:
            'Deja todo organizado antes de las 12:00 para que la ronda de atención y aseo fluya sin interrupciones:',
          checklist: [
            'Sábanas limpias para cunas e incubadoras',
            'Pesa pediátrica calibrada con paño desechable',
            'Shampoo neutro, tórulas y tinas temperadas',
            'Verificar stock de pañales y sensores limpios',
          ],
          actionLabel: 'Confirmar carro de insumos listo',
          onComplete: () => this._completeDuty('prep_supplies_12', 'Insumos de las 12:00 preparados.'),
        };
      }
      return null;
    }

    // 9. Interacción con un CUPO DE PACIENTE
    if (target.type === 'cupo') {
      return this._getCupoInteraction(this.patients[target.id]);
    }

    return null;
  }

  _getCupoInteraction(p) {
    // PRIORIDAD 1: DESATURACIÓN URGENTE (#9)
    if (p.desaturating) {
      return {
        title: `9. ¡Urgente! Desaturación en Cupo ${p.cupo} (${p.name})`,
        subtitle: `Monitor en alarma · SpO2 actual: ${Math.round(p.spo2)}%`,
        urgent: true,
        description:
          `${p.name} bajó su saturación de oxígeno. Actúa rápido y con suavidad para estabilizarlo:`,
        checklist: [
          'Evaluar vía aérea, posición de cabeza y cuello (posición neutra)',
          'Realizar estimulación táctil suave en planta del pie / espalda',
          'Verificar sensor SpO2 y aporte de oxígeno hasta subir > 94%',
        ],
        actionLabel: 'Estabilizar saturación',
        onComplete: () => {
          p.desaturating = false;
          p.spo2 = 97;
          const d = this.getDuty('event_desat');
          d.unlocked = true;
          d.done = true;
          d.progress = 1;
          this.sound.playSuccess();
          this.onToast(`¡Bien hecho! ${p.name} recuperó SpO2 97%.`);
          this._refreshMarkers();
          this.onStateChange(this);
        },
      };
    }

    // PRIORIDAD 2: BEBÉ LLORANDO (#7)
    if (p.crying) {
      return {
        title: `7. Consolar a ${p.name} (Cupo ${p.cupo})`,
        subtitle: 'Llanto activo · Necesita contención',
        description:
          `${p.name} está llorando e inquieto. Bríndale contención táctil suave estilo cuidado del neurodesarrollo:`,
        checklist: [
          'Hablarle con voz suave y colocar manos tibias en contención',
          'Acomodar nido de contención y ofrecer chupete de consuelo',
          'Esperar a que su frecuencia cardíaca se calme',
        ],
        actionLabel: 'Arrullar y consolar',
        onComplete: () => {
          p.crying = false;
          const d = this.getDuty('event_cry');
          d.unlocked = true;
          d.done = true;
          d.progress = 1;
          this.sound.playSoothe();
          this.onToast(`${p.name} se calmó y volvió a descansar tranquilo.`);
          this._refreshMarkers();
          this.onStateChange(this);
        },
      };
    }

    // PRIORIDAD 3: VÓMITO POST-ALIMENTACIÓN (#17)
    if (p.vomited) {
      if (this.carrying === 'clean_sheet') {
        return {
          title: `17. Cambiar Sábanas — Cupo ${p.cupo} (${p.name})`,
          subtitle: 'Vómito post-alimentación · Con sábana limpia',
          description:
            `Limpia suavemente a ${p.name}, retira la sábana manchada y coloca la sábana limpia para dejarlo seco y cómodo.`,
          checklist: [
            'Asear rostro y cuello con gasa tibia',
            'Retirar sábana manchada sin enfriar al bebé',
            'Extender sábana limpia y reacomodar nido',
          ],
          actionLabel: 'Cambiar sábanas y acomodar',
          onComplete: () => {
            p.vomited = false;
            this.carrying = null;
            const cupoObj = this.ward.cupos.get(p.id);
            if (cupoObj) cupoObj.vomitMesh.visible = false;
            this._completeDuty('event_vomit', `Sábanas de ${p.name} cambiadas y bebé cómodo.`);
          },
        };
      }
      return {
        title: `17. ${p.name} vomitó post-alimentación`,
        subtitle: 'Necesitas una sábana limpia',
        description:
          'Dirígete primero al Carro de Insumos (pared izquierda) para buscar una sábana limpia y cambiarle la ropa de cama.',
        checklist: ['Ir al Carro de Insumos a retirar sábana limpia'],
        actionLabel: 'Ir a buscar sábana',
        onComplete: () => {},
      };
    }

    // #2 REVISAR BOLSA DE REANIMACIÓN (AMBU)
    const ambu = this.getDuty('ambu_check');
    if (ambu.unlocked && !ambu.done && !p.ambuChecked) {
      const hasLooseTube = p.cupo === 2;
      return {
        title: `2. Revisar Bolsa de Reanimación — Cupo ${p.cupo} (${p.name})`,
        subtitle: 'Chequeo de seguridad de inicio de turno',
        description: hasLooseTube
          ? '¡Ojo! La manguera de oxígeno de la bolsa Ambu en Cupo 2 está suelta. Conéctala bien y prueba la válvula de presión.'
          : `Verifica que la bolsa de reanimación neonatal del Cupo ${p.cupo} esté armada, limpia y conectada al flujómetro de O2.`,
        checklist: [
          'Comprobar mascarilla neonatal adecuada al tamaño del bebé',
          hasLooseTube ? 'Reconectar manguera de oxígeno al flujómetro' : 'Verificar conexión firme a red de oxígeno',
          'Comprimir bolsa para confirmar sellado y válvula funcional',
        ],
        actionLabel: 'Bolsa de reanimación OK',
        onComplete: () => {
          p.ambuChecked = true;
          ambu.progress += 1;
          this.sound.playSuccess();
          if (ambu.progress >= 4) {
            this._completeDuty('ambu_check', 'Las 4 bolsas de reanimación están operativas y seguras.');
          } else {
            this.onToast(`Ambu Cupo ${p.cupo} OK (${ambu.progress}/4).`);
            this._refreshMarkers();
            this.onStateChange(this);
          }
        },
      };
    }

    // #4 ATENDER PACIENTES 9AM
    const care09 = this.getDuty('care_09');
    if (care09.unlocked && !care09.done && !p.care09Done) {
      return {
        title: `4. Atención 09:00 — Cupo ${p.cupo}: ${p.name}`,
        subtitle: `${p.gestationalAge} · ${p.bedLabel}`,
        description: 'Realiza la atención integral matinal cuidando termorregulación y manipulación mínima:',
        checklist: [
          `Controlar signos vitales (T° ${p.temp.toFixed(1)}°C, FC ${Math.round(p.hr)}, SpO2 ${Math.round(p.spo2)}%)`,
          'Realizar muda de pañal y aseo perineal suave',
          'Rotar sensor de saturación (SpO2) para proteger la piel',
          'Cambiar posición del bebé y acomodar nido de contención',
        ],
        actionLabel: `Finalizar atención 09:00 de ${p.name}`,
        onComplete: () => {
          p.care09Done = true;
          care09.progress += 1;
          this.sound.playSuccess();
          if (care09.progress >= 4) {
            this._completeDuty('care_09', 'Atención de las 09:00 completada en los 4 cupos.');
          } else {
            this.onToast(`Atención 09:00 Cupo ${p.cupo} lista (${care09.progress}/4).`);
            this._refreshMarkers();
            this.onStateChange(this);
          }
        },
      };
    }

    // #5 ALIMENTAR BEBÉS 9AM (chupete / bolo / gastro)
    const feed09 = this.getDuty('feed_09');
    if (feed09.unlocked && !feed09.done && !p.feed09Done) {
      const feedSteps = {
        chupete: [
          'Entibiar mamadera y verificar temperatura',
          'Posicionar semi-incorporado y alimentar con chupete a su ritmo',
          'Sacar chanchitos suavemente al terminar',
        ],
        bolo: [
          'Verificar ubicación de sonda orogástrica y residuo',
          'Administrar leche en bolo por gravedad lentamente',
          'Permeabilizar sonda con agua bidestilada tibia',
        ],
        gastro: [
          'Cargar jeringa de leche en bomba de gastroclisis',
          'Programar velocidad indicada y verificar conexión de bajada',
          'Dejar infusión continua supervisada',
        ],
      };
      return {
        title: `5. Alimentación 09:00 — Cupo ${p.cupo}: ${p.name}`,
        subtitle: `Vía indicada: ${p.feedLabel}`,
        description: `Alimenta a ${p.name} respetando su vía indicada (${p.feedLabel}):`,
        checklist: feedSteps[p.feedType],
        actionLabel: `Confirmar alimentación (${p.feedType.toUpperCase()})`,
        onComplete: () => {
          p.feed09Done = true;
          feed09.progress += 1;
          this.sound.playSuccess();
          if (feed09.progress >= 4) {
            this._completeDuty('feed_09', 'Los 4 bebés fueron alimentados según indicación.');
          } else {
            this.onToast(`Alimentación ${p.name} lista (${feed09.progress}/4).`);
            this._refreshMarkers();
            this.onStateChange(this);
          }
        },
      };
    }

    // #8 RETIRAR BAJADA DE LECHE GASTRO EN CUPO 1
    const cleanGastro = this.getDuty('clean_gastro');
    if (cleanGastro.unlocked && !cleanGastro.done && p.id === 'cupo-1' && this.carrying !== 'gastro_line') {
      return {
        title: '8. Retirar Bajada de Leche Terminada (Mateo)',
        subtitle: 'Cupo 1 · Bomba de Gastroclisis finalizada',
        description:
          'La gastroclisis de Mateo ya terminó. Desconecta la bajada de leche, permeabiliza su sonda con agua bidestilada y lleva la bajada al Lavamanos.',
        checklist: [
          'Detener bomba de infusión y pinzar sonda',
          'Retirar bajada de leche para higienizarla en el lavamanos',
        ],
        actionLabel: 'Llevar bajada al Lavamanos',
        onComplete: () => {
          this.carrying = 'gastro_line';
          this.sound.playClick();
          this.onToast('Bajada de leche en mano → Dirígete al Lavamanos (pared derecha).');
          this._refreshMarkers();
          this.onStateChange(this);
        },
      };
    }

    // #11 ASISTIR TOMA DE EXÁMENES EN CUPO 4 (EMILIA)
    const exams = this.getDuty('assist_exams');
    if (exams.unlocked && !exams.done && p.id === 'cupo-4' && this.carrying === 'exam_kit') {
      return {
        title: '11. Asistir en Toma de Exámenes — Emilia (Cupo 4)',
        subtitle: 'Paso 2 de 2 · Con bandeja de exámenes',
        description:
          'Contén a Emilia con suavidad mientras se realiza la punción y asegúrate de rotular correctamente las muestras para laboratorio.',
        checklist: [
          'Posicionar y contener a Emilia (analgesia no farmacológica)',
          'Asistir recolección de muestra y compresión suave post-punción',
          'Verificar rótulo de tubos y enviar a laboratorio',
        ],
        actionLabel: 'Completar asistencia de exámenes',
        onComplete: () => {
          this.carrying = null;
          this._completeDuty('assist_exams', 'Exámenes de Emilia tomados y rotulados correctamente.');
        },
      };
    }

    // #13 ATENCIÓN DE BEBÉS 12:00
    const care12 = this.getDuty('care_12');
    if (care12.unlocked && !care12.done && !p.care12Done) {
      return {
        title: `13. Atención 12:00 — Cupo ${p.cupo}: ${p.name}`,
        subtitle: `Peso, aseo, signos vitales y cambio de posición`,
        description: 'Realiza la atención completa del mediodía con los insumos preparados:',
        checklist: [
          `Controlar peso en pesa calibrada (${p.weightKg.toFixed(2)} kg)`,
          'Aseo matinal / baño con shampoo neutro y cambio de sábanas si requiere',
          'Signos vitales, muda, rotación de sensor SpO2 y postura cómoda',
        ],
        actionLabel: `Finalizar atención 12:00 de ${p.name}`,
        onComplete: () => {
          p.care12Done = true;
          care12.progress += 1;
          this.sound.playSuccess();
          if (care12.progress >= 4) {
            this._completeDuty('care_12', 'Atención de las 12:00 completada en los 4 cupos.');
          } else {
            this.onToast(`Atención 12:00 Cupo ${p.cupo} lista (${care12.progress}/4).`);
            this._refreshMarkers();
            this.onStateChange(this);
          }
        },
      };
    }

    // #14 ALIMENTACIÓN 12:30
    const feed12 = this.getDuty('feed_1230');
    if (feed12.unlocked && !feed12.done && !p.feed12Done) {
      return {
        title: `14. Alimentación 12:30 — Cupo ${p.cupo}: ${p.name}`,
        subtitle: `Vía indicada: ${p.feedLabel}`,
        description: `Administra la toma de las 12:30 para ${p.name} (${p.feedLabel}) y evalúa tolerancia:`,
        checklist: [
          'Comprobar tarjeta de leche y temperatura adecuada',
          `Administrar alimentación por ${p.feedLabel}`,
          'Dejar semi-incorporado observando tolerancia gástrica',
        ],
        actionLabel: `Confirmar alimentación 12:30`,
        onComplete: () => {
          p.feed12Done = true;
          feed12.progress += 1;
          this.sound.playSuccess();
          if (feed12.progress >= 4) {
            this._completeDuty('feed_1230', 'Alimentación 12:30 completada en los 4 cupos.');
          } else {
            this.onToast(`Alimentación 12:30 ${p.name} lista (${feed12.progress}/4).`);
            this._refreshMarkers();
            this.onStateChange(this);
          }
        },
      };
    }

    // #15 EDUCACIÓN A PADRES PRESENTES (CUPO 3 - LUCAS)
    const edu = this.getDuty('parent_edu');
    if (edu.unlocked && !edu.done && p.id === 'cupo-3') {
      return {
        title: '15. Entregar Educación a Padres — Cupo 3 (Lucas)',
        subtitle: 'Mamá/Papá de Lucas presentes en visita',
        description:
          'Los padres de Lucas llegaron a acompañarlo. Entrega educación cercana y clara para fortalecer su rol en el cuidado:',
        checklist: [
          'Reforzar técnica correcta de lavado clínico de manos al ingresar',
          'Enseñar posición segura de apego piel con piel (método canguro)',
          'Explicar signos de alarma y técnica de lactancia / mamadera',
        ],
        actionLabel: 'Completar educación a padres',
        onComplete: () => this._completeDuty('parent_edu', 'Padres de Lucas educados y felices con la orientación.'),
      };
    }

    return null;
  }

  _completeHandover() {
    if (this.ward.nursingStation?.colleagueGroup) {
      this.ward.nursingStation.colleagueGroup.visible = false;
    }
    this.advanceClockTo(15);
    this._completeDuty('handover', 'Entrega de turno recibida. Ahora revisa las bolsas Ambu y prepara meds.');
    this.getDuty('ambu_check').unlocked = true;
    this.getDuty('prep_meds_10').unlocked = true;
    this._refreshMarkers();
    this.onStateChange(this);
  }

  _completeChart09() {
    this.advanceClockTo(125); // 10:05
    this._completeDuty('chart_09', 'Controles de las 09:00 registrados en ficha.');
    this.getDuty('clean_gastro').unlocked = true;
    this.getDuty('breakfast').unlocked = true;
    this.getDuty('assist_exams').unlocked = true;
    this.getDuty('prep_supplies_12').unlocked = true;
    this._refreshMarkers();
    this.onStateChange(this);
  }

  _completeChart12() {
    this.advanceClockTo(320); // 13:20
    this._completeDuty('chart_12', 'Controles de las 12:00 registrados. Revisa las indicaciones nuevas del día.');
    this.getDuty('review_orders').unlocked = true;
    this._refreshMarkers();
    this.onStateChange(this);
  }

  _completeOrders() {
    this.advanceClockTo(345); // 13:45
    this._completeDuty('review_orders', '¡Todas las funciones del turno fueron completadas!');
    this.completed = true;
    this._refreshMarkers();
    this.onStateChange(this);
    if (this.onShiftComplete) this.onShiftComplete(this);
  }

  _completeDuty(id, toastMsg) {
    const d = this.getDuty(id);
    if (d) {
      d.done = true;
      d.progress = d.total;
    }
    this.sound.playSuccess();
    if (toastMsg) this.onToast(toastMsg);

    // Progresión de bloques del turno
    if (this.getDuty('ambu_check').done && this.getDuty('prep_meds_10').done && !this.getDuty('care_09').unlocked) {
      this.advanceClockTo(60); // 09:00
      this.getDuty('care_09').unlocked = true;
      this.onToast('⏰ 09:00 — Comienza la ronda de atención de los 4 pacientes.');
      // Gatillar llanto de Lucas (#7)
      if (!this._cryTriggered) {
        this._cryTriggered = true;
        this.patients['cupo-3'].crying = true;
        this.getDuty('event_cry').unlocked = true;
        this.sound.playBabyCry();
        this.onToast('😢 Lucas (Cupo 3) está llorando — párate a consolarlo.');
      }
    }

    if (this.getDuty('care_09').done && !this.getDuty('feed_09').unlocked) {
      this.advanceClockTo(90); // 09:30
      this.getDuty('feed_09').unlocked = true;
      this.onToast('🍼 09:30 — Hora de alimentar a los 4 bebés (chupete, bolo, gastro).');
      // Gatillar desaturación de Sofía (#9)
      if (!this._desatTriggered) {
        this._desatTriggered = true;
        this.patients['cupo-2'].desaturating = true;
        this.patients['cupo-2'].spo2 = 86;
        this.getDuty('event_desat').unlocked = true;
        this.sound.playDesatAlarm();
        this.onToast('⚠️ ¡Alarma en Cupo 2! Sofía está desaturando — atiéndela rápido.');
      }
    }

    if (this.getDuty('feed_09').done && !this.getDuty('chart_09').unlocked) {
      this.advanceClockTo(110); // 09:50
      this.getDuty('chart_09').unlocked = true;
      this.onToast('💻 Registra los controles de las 09:00 en la Ficha Clínica.');
    }

    // Desbloquear bloque 12:00 cuando estén listos gastro, desayuno, exámenes e insumos 12am
    if (
      this.getDuty('clean_gastro').done &&
      this.getDuty('breakfast').done &&
      this.getDuty('assist_exams').done &&
      this.getDuty('prep_supplies_12').done &&
      !this.getDuty('care_12').unlocked
    ) {
      this.advanceClockTo(240); // 12:00
      this.getDuty('care_12').unlocked = true;
      this.onToast('⏰ 12:00 — Comienza la atención de mediodía de los 4 bebés.');
    }

    if (this.getDuty('care_12').done && !this.getDuty('feed_1230').unlocked) {
      this.advanceClockTo(270); // 12:30
      this.getDuty('feed_1230').unlocked = true;
      // Llegan los padres de Lucas al Cupo 3!
      const cupo3 = this.ward.cupos.get('cupo-3');
      if (cupo3?.parentGroup) cupo3.parentGroup.visible = true;
      this.getDuty('parent_edu').unlocked = true;
      this.onToast('🍼 12:30 — Alimentación de bebés. ¡Llegaron los padres de Lucas (Cupo 3)!');
    }

    if (this.getDuty('feed_1230').done && !this._vomitTriggered) {
      this._vomitTriggered = true;
      this.patients['cupo-4'].vomited = true;
      const cupo4 = this.ward.cupos.get('cupo-4');
      if (cupo4) cupo4.vomitMesh.visible = true;
      this.getDuty('event_vomit').unlocked = true;
      this.onToast('🧻 ¡Atención! Emilia (Cupo 4) vomitó post-alimentación. Busca sábana limpia en el carro.');
    }

    if (
      this.getDuty('feed_1230').done &&
      this.getDuty('parent_edu').done &&
      this.getDuty('event_vomit').done &&
      !this.getDuty('chart_12').unlocked
    ) {
      this.advanceClockTo(305); // 13:05
      this.getDuty('chart_12').unlocked = true;
      this.onToast('💻 Registra los controles de las 12:00 en la Ficha Clínica.');
    }

    this._refreshMarkers();
    this.onStateChange(this);
  }

  _refreshMarkers() {
    // Ocultar todos primero
    for (const item of this.ward.interactables) {
      item.marker.setLabel('', '#2f6f5e', false);
    }

    const setM = (id, text, bg = '#2f6f5e') => {
      const it = this.ward.interactables.find((x) => x.id === id);
      if (it) it.marker.setLabel(text, bg, true);
    };

    if (!this.getDuty('handover').done) {
      setM('station-handover', '📋 Entrega Turno', '#d97b54');
      return;
    }

    if (this.getDuty('prep_meds_10').unlocked && !this.getDuty('prep_meds_10').done) {
      setM('station-meds', '💊 Meds 10am + Agua', '#3d7a8a');
    }
    if (this.getDuty('chart_09').unlocked && !this.getDuty('chart_09').done) {
      setM('station-chart', '💻 Ficha 09:00', '#3d7a8a');
    }
    if (this.getDuty('chart_12').unlocked && !this.getDuty('chart_12').done) {
      setM('station-chart', '💻 Ficha 12:00', '#3d7a8a');
    }
    if (this.getDuty('review_orders').unlocked && !this.getDuty('review_orders').done) {
      setM('station-orders', '📑 Indicaciones Día', '#2f6f5e');
    }
    if (this.getDuty('breakfast').unlocked && !this.getDuty('breakfast').done) {
      setM('station-breakfast', this.shiftMode === 'night' ? '☕ Colación' : '☕ Desayunar', '#c9884c');
    }
    if (this.getDuty('assist_exams').unlocked && !this.getDuty('assist_exams').done && this.carrying !== 'exam_kit') {
      setM('station-exams', '🧪 Bandeja Exámenes', '#5d7fa3');
    }
    if (this.getDuty('clean_gastro').unlocked && !this.getDuty('clean_gastro').done && this.carrying === 'gastro_line') {
      setM('station-sink', '🧼 Lavar Bajada', '#3d7a8a');
    }
    if (this.getDuty('prep_supplies_12').unlocked && !this.getDuty('prep_supplies_12').done) {
      setM('station-supplies', '🧺 Insumos 12:00', '#4c806c');
    }

    const vomitBaby = Object.values(this.patients).find((p) => p.vomited);
    if (vomitBaby && this.carrying !== 'clean_sheet') {
      setM('station-supplies', '🧻 Sábana Limpia', '#d97b54');
    }

    // Marcadores de los 4 cupos (prioridad a alertas urgentes)
    for (const cfg of PATIENT_CONFIGS) {
      const p = this.patients[cfg.id];
      if (p.desaturating) {
        setM(p.id, '⚠ DESATURACIÓN', '#c94040');
      } else if (p.crying) {
        setM(p.id, '😢 Consolar Bebé', '#d98a3c');
      } else if (p.vomited) {
        setM(p.id, this.carrying === 'clean_sheet' ? '🛏 Cambiar Sábana' : '🧻 Vómito (Carro)', '#c96840');
      } else if (this.getDuty('ambu_check').unlocked && !this.getDuty('ambu_check').done && !p.ambuChecked) {
        setM(p.id, '🟢 Revisar Ambu', '#2f7a62');
      } else if (this.getDuty('care_09').unlocked && !this.getDuty('care_09').done && !p.care09Done) {
        setM(p.id, '🩺 Atender 09:00', '#2f6f5e');
      } else if (this.getDuty('feed_09').unlocked && !this.getDuty('feed_09').done && !p.feed09Done) {
        setM(p.id, `🍼 ${p.feedType.toUpperCase()}`, '#3d7a8a');
      } else if (this.getDuty('clean_gastro').unlocked && !this.getDuty('clean_gastro').done && p.id === 'cupo-1' && this.carrying !== 'gastro_line') {
        setM(p.id, '🍼 Retirar Bajada', '#3d7a8a');
      } else if (this.getDuty('assist_exams').unlocked && !this.getDuty('assist_exams').done && p.id === 'cupo-4' && this.carrying === 'exam_kit') {
        setM(p.id, '🧪 Tomar Exámenes', '#5d7fa3');
      } else if (this.getDuty('care_12').unlocked && !this.getDuty('care_12').done && !p.care12Done) {
        setM(p.id, '🩺 Atender 12:00', '#2f6f5e');
      } else if (this.getDuty('feed_1230').unlocked && !this.getDuty('feed_1230').done && !p.feed12Done) {
        setM(p.id, `🍼 ${p.feedType.toUpperCase()} 12:30`, '#3d7a8a');
      } else if (this.getDuty('parent_edu').unlocked && !this.getDuty('parent_edu').done && p.id === 'cupo-3') {
        setM(p.id, '👨‍👩‍👦 Educar Padres', '#7c6aa6');
      }
    }
  }
}
