import * as THREE from 'three';

/**
 * Controlador en primera persona con cápsula y colisiones exactas contra MeshBVH.
 * Optimizado para celular con UNA SOLA MANO (pulgar derecho por defecto):
 * - Joystick visible y ergonómico en esquina inferior derecha (intercambiable Izq/Der)
 * - Modo 1 Mano: empujar izq/der gira la cámara suavemente mientras caminas adelante/atrás
 * - Arrastrar fuera del joystick permite mirar libremente 360° en cualquier momento
 */
export class FirstPersonController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.radius = 0.42;
    this.capsuleHeight = 1.66;
    this.eyeOffset = 1.56;
    this.locked = false;

    this.position = new THREE.Vector3(0, 0.05, 3.6);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.08;
    this.grounded = true;

    this.bobPhase = 0;
    this.bobAmp = 0;

    // Configuración móvil ergonómica
    this.oneHandTurn = true;      // Joystick X gira la cámara suavemente (ideal 1 mano derecha)
    this.joystickSide = 'right';  // 'right' | 'left'
    this._targetYaw = null;
    this._targetPitch = null;

    this.keys = new Set();
    this.lookPointerId = null;
    this.lastX = 0;
    this.lastY = 0;

    // Estado joystick analógico
    this.joyPointerId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyX = 0;
    this.joyY = 0;
    this.joyMag = 0;

    this._tempBox = new THREE.Box3();
    this._tempSegment = new THREE.Line3();
    this._tempVec = new THREE.Vector3();
    this._triPoint = new THREE.Vector3();
    this._capsulePoint = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();

    this._bindEvents();
  }

  reset(spawnPoint = new THREE.Vector3(0, 0.05, 3.8), yaw = 0) {
    this.position.copy(spawnPoint);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.07;
    this.grounded = true;
    this._targetYaw = null;
    this._targetPitch = null;
    this._syncCamera();
  }

  /**
   * Gira suavemente la cámara para apuntar hacia un punto 3D (útil al tocar una tarea en celular).
   */
  lookAtPoint(point) {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    const dy = point.y - (this.position.y + this.eyeOffset);
    const horiz = Math.max(0.01, Math.hypot(dx, dz));
    this._targetYaw = Math.atan2(-dx, -dz);
    this._targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -0.65, 0.45);
  }

  setJoystickSide(side) {
    this.joystickSide = side === 'left' ? 'left' : 'right';
    const pad = document.getElementById('mobile-joy-pad');
    if (pad) {
      pad.classList.toggle('side-left', this.joystickSide === 'left');
      pad.classList.toggle('side-right', this.joystickSide === 'right');
    }
  }

  setModalLocked(isLocked) {
    this.locked = isLocked;
    if (isLocked) {
      this.keys.clear();
      this.lookPointerId = null;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyY = 0;
      this.joyMag = 0;
      const knob = document.getElementById('touch-knob');
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock();
      }
    }
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this.locked) return;
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.lookPointerId = null;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyY = 0;
      this.joyMag = 0;
    });

    // Arrastre en el canvas para mirar libremente 360°
    const el = this.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (this.locked || this.lookPointerId !== null || e.pointerId === this.joyPointerId) return;
      this.lookPointerId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this._targetYaw = null;
      this._targetPitch = null;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (this.locked) return;
      if (document.pointerLockElement === el) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = Math.max(-1.15, Math.min(1.15, this.pitch - e.movementY * 0.0022));
        return;
      }
      if (e.pointerId !== this.lookPointerId) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      const sens = e.pointerType === 'touch' ? 0.0056 : 0.0040;
      this.yaw -= dx * sens;
      this.pitch = Math.max(-1.15, Math.min(1.15, this.pitch - dy * sens));
    });

    const endLook = (e) => {
      if (e.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
      }
    };
    el.addEventListener('pointerup', endLook);
    el.addEventListener('pointercancel', endLook);

    // Joystick visible ergonómico (anclado al pulgar derecho por defecto)
    const joyPad = document.getElementById('mobile-joy-pad');
    const joyKnob = document.getElementById('touch-knob');
    const maxRadius = 46;

    if (joyPad && joyKnob) {
      const updateFromClient = (clientX, clientY) => {
        const dx = clientX - this.joyOriginX;
        const dy = clientY - this.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxRadius);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
        this.joyX = kx / maxRadius;
        this.joyY = -ky / maxRadius;
        this.joyMag = clamped / maxRadius;
      };

      const resetJoy = () => {
        this.joyPointerId = null;
        this.joyX = 0;
        this.joyY = 0;
        this.joyMag = 0;
        joyPad.classList.remove('pressed');
        joyKnob.style.transform = 'translate(-50%, -50%)';
      };

      joyPad.addEventListener('pointerdown', (e) => {
        if (this.locked || this.joyPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.joyPointerId = e.pointerId;
        this._targetYaw = null;
        this._targetPitch = null;
        const rect = joyPad.getBoundingClientRect();
        this.joyOriginX = rect.left + rect.width / 2;
        this.joyOriginY = rect.top + rect.height / 2;
        joyPad.setPointerCapture(e.pointerId);
        joyPad.classList.add('pressed');
        updateFromClient(e.clientX, e.clientY);
      });

      joyPad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      });

      joyPad.addEventListener('pointerup', (e) => {
        if (e.pointerId === this.joyPointerId) resetJoy();
      });
      joyPad.addEventListener('pointercancel', (e) => {
        if (e.pointerId === this.joyPointerId) resetJoy();
      });
    }
  }

  update(dt, colliderMesh) {
    if (this.locked) {
      this._syncCamera();
      return;
    }

    const stepDt = Math.min(dt, 0.05);

    // Suavizado si el usuario tocó una tarea para orientar la cámara
    if (this._targetYaw !== null) {
      let diff = this._targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, stepDt * 7.5);
      if (this._targetPitch !== null) {
        this.pitch += (this._targetPitch - this.pitch) * Math.min(1, stepDt * 7.5);
      }
      if (Math.abs(diff) < 0.015) {
        this._targetYaw = null;
        this._targetPitch = null;
      }
    }

    // Joystick en modo 1 Mano: eje X gira la cámara suavemente para navegar con solo el pulgar derecho
    if (this.joyMag > 0.08 && this.oneHandTurn) {
      const deadX = Math.abs(this.joyX) < 0.14 ? 0 : this.joyX;
      this.yaw -= deadX * 2.15 * stepDt;
    }

    this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    if (this.joyMag > 0.08) {
      moveForward += this.joyY;
      if (!this.oneHandTurn) {
        moveRight += this.joyX;
      }
    }

    const inputLen = Math.hypot(moveForward, moveRight);
    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.joyMag > 0.88;
    const speed = sprinting ? 5.0 : 3.4;

    if (inputLen > 0.01) {
      const inv = 1 / Math.max(1, inputLen);
      moveForward *= inv;
      moveRight *= inv;
      this.velocity.x = (this._forward.x * moveForward + this._right.x * moveRight) * speed;
      this.velocity.z = (this._forward.z * moveForward + this._right.z * moveRight) * speed;
    } else {
      this.velocity.x *= Math.exp(-16 * stepDt);
      this.velocity.z *= Math.exp(-16 * stepDt);
    }

    this.velocity.y -= 18.0 * stepDt;
    this.position.addScaledVector(this.velocity, stepDt);

    if (this.position.y < 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.grounded = true;
    }

    if (colliderMesh && colliderMesh.geometry.boundsTree) {
      this._resolveCollisions(colliderMesh.geometry.boundsTree);
    }

    this.position.x = THREE.MathUtils.clamp(this.position.x, -6.95, 6.95);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -5.25, 5.25);

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > 0.25) {
      this.bobPhase += stepDt * (sprinting ? 11.5 : 8.2);
      this.bobAmp = THREE.MathUtils.lerp(this.bobAmp, 0.030, stepDt * 10);
    } else {
      this.bobAmp = THREE.MathUtils.lerp(this.bobAmp, 0, stepDt * 10);
    }

    this._syncCamera();
  }

  _resolveCollisions(bvh) {
    const r = this.radius;
    const segStart = this._tempSegment.start;
    const segEnd = this._tempSegment.end;
    segStart.set(this.position.x, this.position.y + r, this.position.z);
    segEnd.set(this.position.x, this.position.y + this.capsuleHeight - r, this.position.z);

    this._tempBox.makeEmpty();
    this._tempBox.expandByPoint(segStart);
    this._tempBox.expandByPoint(segEnd);
    this._tempBox.min.addScalar(-r);
    this._tempBox.max.addScalar(r);

    bvh.shapecast({
      intersectsBounds: (box) => box.intersectsBox(this._tempBox),
      intersectsTriangle: (tri) => {
        const dist = tri.closestPointToSegment(this._tempSegment, this._triPoint, this._capsulePoint);
        if (dist < r) {
          const depth = r - dist;
          const dir = this._tempVec.subVectors(this._capsulePoint, this._triPoint);
          if (dir.lengthSq() < 1e-8) return false;
          dir.normalize();
          this.position.addScaledVector(dir, depth);
          segStart.addScaledVector(dir, depth);
          segEnd.addScaledVector(dir, depth);
          if (dir.y > 0.6) {
            this.velocity.y = Math.max(0, this.velocity.y);
            this.grounded = true;
          }
        }
        return false;
      },
    });
  }

  _syncCamera() {
    const bobY = Math.sin(this.bobPhase) * this.bobAmp;
    this.camera.position.set(
      this.position.x,
      this.position.y + this.eyeOffset + bobY,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}
