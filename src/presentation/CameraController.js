import * as THREE from "three";
import { CameraMode, Phase } from "../core/contracts.js";
import { gridToWorld } from "../core/RuleQueries.js";

/**
 * Spatial Camera Controller (SIDELINE, FIRST_PERSON with Minecraft-map tilt tracking, DRONE).
 * In First-Person Resolution, camera stays stationary while occupied bot detaches & glides.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.mode = CameraMode.SIDELINE;
    this.sidelineTarget = new THREE.Vector3(50, 0, 50);
    this.sidelineYaw = 0; // radians around Y
    this.sidelinePitch = 0.66; // radians down
    this.sidelineDistance = 104;

    this.fpsYaw = 0; // 0 looks along +X (toward Orange North Goal)
    this.fpsPitchDeg = -6; // degrees; < -25 triggers Coach's Tablet tilt-to-peek
    this._lockedFpsPos = null;

    this._dragging = false;
    this._dragDistance = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._pinchDist = 0;
    this._pointers = new Map();

    this._bindEvents();
  }

  _bindEvents() {
    if (!this.domElement) return;

    this._onPointerDown = (e) => {
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 1) {
        this._dragging = true;
        this._dragDistance = 0;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
      } else if (this._pointers.size === 2) {
        this._pinchDist = this._computePinchDist();
      }
    };

    this._onPointerMove = (e) => {
      if (!this._pointers.has(e.pointerId)) return;
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pointers.size === 2 && this.mode === CameraMode.SIDELINE) {
        const d = this._computePinchDist();
        const delta = this._pinchDist - d;
        this.sidelineDistance = Math.max(48, Math.min(135, this.sidelineDistance + delta * 0.25));
        this._pinchDist = d;
        return;
      }

      if (!this._dragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._dragDistance += Math.hypot(dx, dy);

      if (this.mode === CameraMode.FIRST_PERSON) {
        this.fpsYaw -= dx * 0.0045;
        this.fpsPitchDeg = Math.max(-55, Math.min(35, this.fpsPitchDeg - dy * 0.18));
      } else if (this.mode === CameraMode.SIDELINE) {
        if (e.buttons === 2 || e.shiftKey) {
          this.sidelineTarget.x = Math.max(15, Math.min(85, this.sidelineTarget.x - dx * 0.12));
          this.sidelineTarget.z = Math.max(15, Math.min(85, this.sidelineTarget.z - dy * 0.12));
        } else {
          this.sidelineYaw -= dx * 0.005;
          this.sidelinePitch = Math.max(0.42, Math.min(1.28, this.sidelinePitch + dy * 0.004));
        }
      }
    };

    this._onPointerUp = (e) => {
      this._pointers.delete(e.pointerId);
      if (this._pointers.size === 0) {
        this._dragging = false;
      }
    };

    this._onWheel = (e) => {
      if (this.mode !== CameraMode.SIDELINE) return;
      this.sidelineDistance = Math.max(48, Math.min(135, this.sidelineDistance + e.deltaY * 0.05));
    };

    this.domElement.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerUp);
    this.domElement.addEventListener("wheel", this._onWheel, { passive: true });
  }

  _computePinchDist() {
    const pts = [...this._pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  wasDrag() {
    return this._dragDistance > 8;
  }

  getPitchDegrees() {
    return this.fpsPitchDeg;
  }

  setPitchDegrees(deg) {
    this.fpsPitchDeg = Math.max(-55, Math.min(35, deg));
  }

  resetForMode(mode) {
    this.mode = mode;
    if (mode === CameraMode.FIRST_PERSON) {
      this.fpsYaw = 0;
      this.fpsPitchDeg = -6;
      this._lockedFpsPos = null;
    } else if (mode === CameraMode.SIDELINE) {
      this.sidelineTarget.set(50, 0, 50);
      this.sidelineYaw = 0;
      this.sidelinePitch = 0.66;
      this.sidelineDistance = 104;
    }
  }

  update(gameState, dt = 0.016, reducedMotion = false, visualResolutionActive = false) {
    if (!gameState) return;
    this.mode = gameState.cameraMode;
    const smooth = reducedMotion ? 0.35 : Math.min(1, dt * 8);

    const isResolution =
      visualResolutionActive ||
      gameState.phase === Phase.RESOLUTION_3A_BALL ||
      gameState.phase === Phase.RESOLUTION_3B_BOTS;

    // Hero-frame the spinning 3D midfield coin during opening Coin Toss
    if (gameState.phase === Phase.COIN_TOSS) {
      const coinCamPos = new THREE.Vector3(50, 26, 86);
      this.camera.position.lerp(coinCamPos, smooth);
      this.camera.lookAt(50, 12, 50);
      return;
    }

    if (this.mode === CameraMode.DRONE) {
      this._lockedFpsPos = null;
      const desiredPos = new THREE.Vector3(50, 96, 86);
      this.camera.position.lerp(desiredPos, smooth);
      this.camera.lookAt(50, 0, 50);
      return;
    }

    if (this.mode === CameraMode.FIRST_PERSON) {
      const viewBot =
        gameState.bots.find((b) => b.id === gameState.viewpointBotId) ||
        gameState.bots.find((b) => b.id === "P_MID") ||
        gameState.bots[0];

      if (!isResolution) {
        const w = gridToWorld(gameState.grid, viewBot.pos, 0);
        const eyePos = new THREE.Vector3(w.worldX, 3.6, w.worldZ);
        this._lockedFpsPos = eyePos.clone();
        this.camera.position.lerp(eyePos, smooth);
      } else if (this._lockedFpsPos) {
        // Stationary camera during First-Person resolution for comfort
        this.camera.position.copy(this._lockedFpsPos);
      }

      const pitchRad = THREE.MathUtils.degToRad(this.fpsPitchDeg);
      const lookDir = new THREE.Vector3(
        Math.cos(pitchRad) * Math.cos(this.fpsYaw),
        Math.sin(pitchRad),
        Math.cos(pitchRad) * Math.sin(this.fpsYaw)
      );
      this.camera.lookAt(this.camera.position.clone().add(lookDir.multiplyScalar(20)));
      return;
    }

    // SIDELINE 3D Chessboard Mode
    this._lockedFpsPos = null;
    const horiz = Math.cos(this.sidelinePitch) * this.sidelineDistance;
    const vert = Math.sin(this.sidelinePitch) * this.sidelineDistance;
    const desired = new THREE.Vector3(
      this.sidelineTarget.x + Math.sin(this.sidelineYaw) * horiz,
      vert,
      this.sidelineTarget.z + Math.cos(this.sidelineYaw) * horiz
    );
    this.camera.position.lerp(desired, smooth);
    this.camera.lookAt(this.sidelineTarget);
  }

  dispose() {
    if (!this.domElement) return;
    this.domElement.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
    this.domElement.removeEventListener("wheel", this._onWheel);
  }
}
