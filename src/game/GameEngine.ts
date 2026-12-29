import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import type { GameSettings } from '../config/settings';
import { createTestingArena, type TestingArena } from './arena';
import { AssetLoader } from './assetLoader';
import {
  clampToArena,
  computeSkeletonSpawnPosition,
  distance2D,
  isTargetInArc,
  PLAYER_RADIUS,
  PLAYER_SPAWN,
  rollDamage,
  SKELETON_RADIUS,
  SKILLS,
  type CombatTelemetry,
  type EnemyHudSnapshot,
  type FlaskState,
  type FloatingNumberEvent,
  type HudStateSnapshot,
  type SkillCooldownState,
  type SkillId,
  type Vec2,
} from './entities';
import {
  createPlayerRig,
  createSkeletonRig,
  type PlayerRig,
  type SkeletonRig,
} from './models';

interface SkeletonRuntime {
  id: number;
  name: string;
  level: number;
  rig: SkeletonRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  state: 'spawning' | 'chase' | 'windup' | 'recover';
  stateTimer: number;
  hitFlashTimer: number;
  walkCycle: number;
  attackAngle: number;
}

interface ProjectileRuntime {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  hitIds: Set<number>;
}

interface TransientEffect {
  mesh: THREE.Object3D;
  age: number;
  duration: number;
  update: (t: number, dt: number) => void;
}

interface DamageRecord {
  time: number;
  amount: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudStateSnapshot) => void;
  onFloatingNumber: (event: FloatingNumberEvent) => void;
  onSettingsChange?: (settings: GameSettings) => void;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  public readonly sound: SoundEngine;
  private readonly assets = new AssetLoader();

  private settings: GameSettings;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private arena: TestingArena;
  private playerRig: PlayerRig;

  // Ground raycast & cursor markers
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(0, 0);
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private cursorWorld = new THREE.Vector3(0, 0, 0);
  private cursorMarker: THREE.Mesh;
  private moveMarker: THREE.Mesh;
  private moveMarkerTimer = 0;

  // Player state
  private playerPos: Vec2 = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z };
  private playerFacing = Math.PI; // Facing north toward arena center
  private playerHp = 100;
  private readonly playerMaxHp = 100;
  private playerEnergy = 100;
  private readonly playerMaxEnergy = 100;
  private playerAlive = true;
  private playerWalkCycle = 0;
  private playerSlashTimer = 0;
  private playerComboStep = 0;
  private playerComboResetTimer = 0;
  private playerHitFlash = 0;
  private playerInvulnTimer = 0;
  private playerDashVelocity: Vec2 = { x: 0, z: 0 };
  private playerDashTimer = 0;
  private moveTarget: Vec2 | null = null;
  private attackTargetId: number | null = null;
  private lastInteractedEnemyId: number | null = null;
  private hoveredEnemyId: number | null = null;

  private cooldowns: SkillCooldownState = {
    slash: 0,
    rail: 0,
    nova: 0,
    lunge: 0,
    dashCharges: 2,
    dashMaxCharges: 2,
    dashRecharge: 0,
  };

  private flasks: FlaskState = {
    hpCharges: 3,
    hpMaxCharges: 3,
    hpCooldown: 0,
    energyCharges: 3,
    energyMaxCharges: 3,
    energyCooldown: 0,
  };

  // Input state
  private keysDown = new Set<string>();
  private lmbHeld = false;
  private rmbHeld = false;

  // Entities & VFX
  private skeletons: SkeletonRuntime[] = [];
  private projectiles: ProjectileRuntime[] = [];
  private effects: TransientEffect[] = [];
  private nextEntityId = 1;
  private nextFloatId = 1;

  // Telemetry & camera juice
  private telemetry: CombatTelemetry = {
    activeEnemies: 0,
    defeatedCount: 0,
    totalDamageDealt: 0,
    lastHitDamage: 0,
    lastHitCrit: false,
    dps: 0,
  };
  private recentDamage: DamageRecord[] = [];
  private cameraTarget = new THREE.Vector3(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
  private shakeIntensity = 0;
  private hitStopTimer = 0;

  // Loop state
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private paused = false;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;
  private disposed = false;

  // Reusable projection vector
  private projVec = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.sound = new SoundEngine(this.settings);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.container.appendChild(this.renderer.domElement);

    // Scene with cyber-noir atmospheric depth
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070a10);
    this.scene.fog = new THREE.FogExp2(0x070a10, 0.017);

    // Isometric ARPG camera (Diablo 3 / Path of Exile angle)
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 160);
    this.camera.position.set(PLAYER_SPAWN.x, 16.5, PLAYER_SPAWN.z + 13.5);
    this.camera.lookAt(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);

    // Timeless 3-point stylized lighting
    const hemi = new THREE.HemisphereLight(0x88b4e6, 0x0d1118, 0.85);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xedf4ff, 1.85);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = this.settings.shadows;
    this.keyLight.shadow.camera.left = -22;
    this.keyLight.shadow.camera.right = 22;
    this.keyLight.shadow.camera.top = 22;
    this.keyLight.shadow.camera.bottom = -22;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    // Cool cyan rim light from the north-west to separate silhouettes cleanly
    const rimLight = new THREE.DirectionalLight(0x00d9ff, 0.65);
    rimLight.position.set(-16, 10, -18);
    this.scene.add(rimLight);

    // Subtle warm cyber-amber accent fill from north-east
    const accentLight = new THREE.DirectionalLight(0xffb833, 0.35);
    accentLight.position.set(16, 8, -14);
    this.scene.add(accentLight);

    // Open Testing Arena
    this.arena = createTestingArena();
    this.scene.add(this.arena.group);

    // Player Rig spawned immediately at the Player Spawn Point
    this.playerRig = createPlayerRig();
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.playerFacing;
    this.scene.add(this.playerRig.root);

    // Subtle cursor aim reticle on floor
    this.cursorMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.34, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfcee0a,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.cursorMarker.rotation.x = -Math.PI / 2;
    this.cursorMarker.position.y = 0.04;
    this.scene.add(this.cursorMarker);

    // Click-to-move destination pulse ring
    this.moveMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.34, 24),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.moveMarker.rotation.x = -Math.PI / 2;
    this.moveMarker.position.y = 0.045;
    this.scene.add(this.moveMarker);

    this.applySettings(this.settings);
    this.spawnBeamEffect(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0x00e5ff);
    this.bindEvents();
    this.emitHud();

    // Preload Blender .glb assets and hot-swap any skeleton spawned during initial load
    void this.assets.preloadAll().then(() => {
      if (this.disposed) return;
      for (const skel of this.skeletons) {
        if (skel.rig.source === 'fallback') {
          const glb = this.assets.instantiate('chrome_skeleton');
          if (!glb) continue;
          const nextRig = createSkeletonRig(glb);
          nextRig.root.position.copy(skel.rig.root.position);
          nextRig.root.rotation.copy(skel.rig.root.rotation);
          nextRig.telegraphMat.color.setHex(
            this.settings.highContrastTelegraphs ? 0xfcee0a : 0xff2e4c,
          );
          this.scene.remove(skel.rig.root);
          this.scene.add(nextRig.root);
          skel.rig = nextRig;
        }
      }
    });

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.applySettings(this.settings);

    const maxDpr =
      this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.5 : 2;
    const targetPixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr) * this.settings.renderScale;
    this.renderer.setPixelRatio(Math.max(0.5, targetPixelRatio));

    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.keyLight.castShadow = this.settings.shadows;
    const shadowSize =
      this.settings.quality === 'low' ? 512 : this.settings.quality === 'medium' ? 1024 : 2048;
    if (this.keyLight.shadow.mapSize.width !== shadowSize) {
      this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;

    // Update telegraph visuals on existing skeletons immediately
    for (const skel of this.skeletons) {
      skel.rig.telegraphMat.color.setHex(this.settings.highContrastTelegraphs ? 0xfcee0a : 0xff2e4c);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.lmbHeld = false;
      this.rmbHeld = false;
      this.keysDown.clear();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public spawnSkeleton(): void {
    this.sound.unlock();
    const spawnPos = computeSkeletonSpawnPosition(this.skeletons.length);
    const glbInstance = this.assets.instantiate('chrome_skeleton');
    const rig = createSkeletonRig(glbInstance);
    rig.root.position.set(spawnPos.x, 0, spawnPos.z);
    rig.telegraphMat.color.setHex(this.settings.highContrastTelegraphs ? 0xfcee0a : 0xff2e4c);

    const facing = Math.atan2(this.playerPos.x - spawnPos.x, this.playerPos.z - spawnPos.z);
    rig.root.rotation.y = facing;
    rig.body.scale.set(0.01, 0.01, 0.01);
    this.scene.add(rig.root);

    const id = this.nextEntityId++;
    this.skeletons.push({
      id,
      name: 'CHROME SKELETON',
      level: 1,
      rig,
      x: spawnPos.x,
      z: spawnPos.z,
      vx: 0,
      vz: 0,
      facing,
      hp: 120,
      maxHp: 120,
      state: 'spawning',
      stateTimer: 0.42,
      hitFlashTimer: 0,
      walkCycle: 0,
      attackAngle: facing,
    });

    this.lastInteractedEnemyId = id;
    this.telemetry.activeEnemies = this.skeletons.length;
    this.spawnBeamEffect(spawnPos.x, spawnPos.z, 0xff2e4c);
    this.sound.playSkeletonSpawn();
    this.emitHud();
  }

  public clearEnemies(): void {
    for (const skel of this.skeletons) {
      this.scene.remove(skel.rig.root);
    }
    this.skeletons = [];
    this.attackTargetId = null;
    this.hoveredEnemyId = null;
    this.lastInteractedEnemyId = null;
    this.telemetry.activeEnemies = 0;
    this.sound.playUiClick();
    this.emitHud();
  }

  public resetPlayer(): void {
    this.playerPos = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z };
    this.playerFacing = Math.PI;
    this.playerHp = this.playerMaxHp;
    this.playerEnergy = this.playerMaxEnergy;
    this.playerAlive = true;
    this.playerInvulnTimer = 0.6;
    this.playerDashTimer = 0;
    this.moveTarget = null;
    this.attackTargetId = null;

    this.cooldowns = {
      slash: 0,
      rail: 0,
      nova: 0,
      lunge: 0,
      dashCharges: 2,
      dashMaxCharges: 2,
      dashRecharge: 0,
    };
    this.flasks = {
      hpCharges: 3,
      hpMaxCharges: 3,
      hpCooldown: 0,
      energyCharges: 3,
      energyMaxCharges: 3,
      energyCooldown: 0,
    };

    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.playerFacing;
    this.spawnBeamEffect(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0x00e5ff);
    this.sound.playFlask();
    this.emitFloatingNumber(this.playerPos.x, 2.2, this.playerPos.z, 'REBOOTED', 'status');
    this.emitHud();
  }

  public triggerSkill(skillId: SkillId): void {
    if (!this.playerAlive || this.paused) return;
    this.sound.unlock();
    switch (skillId) {
      case 'slash':
        this.performSlash();
        break;
      case 'rail':
        this.performRailBolt();
        break;
      case 'nova':
        this.performPulseNova();
        break;
      case 'lunge':
        this.performPhaseStrike();
        break;
      case 'dash':
        this.performPhaseDash();
        break;
    }
  }

  public useFlask(kind: 'hp' | 'energy'): void {
    if (!this.playerAlive || this.paused) return;
    this.sound.unlock();

    if (kind === 'hp') {
      if (this.flasks.hpCharges <= 0 || this.flasks.hpCooldown > 0 || this.playerHp >= this.playerMaxHp) {
        return;
      }
      this.flasks.hpCharges -= 1;
      this.flasks.hpCooldown = 1.0;
      const heal = 45;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + heal);
      this.sound.playFlask();
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0x22c55e, 1.8, 0.35);
      this.emitFloatingNumber(this.playerPos.x, 2.1, this.playerPos.z, `+${heal} HP`, 'heal');
    } else {
      if (
        this.flasks.energyCharges <= 0 ||
        this.flasks.energyCooldown > 0 ||
        this.playerEnergy >= this.playerMaxEnergy
      ) {
        return;
      }
      this.flasks.energyCharges -= 1;
      this.flasks.energyCooldown = 1.0;
      const restore = 50;
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + restore);
      this.sound.playFlask();
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0x00e5ff, 1.8, 0.35);
      this.emitFloatingNumber(this.playerPos.x, 2.1, this.playerPos.z, `+${restore} RAM`, 'energy');
    }
    this.emitHud();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ---- Input Binding ----

  private readonly handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.updateCursorWorld();
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.paused) return;
    this.sound.unlock();
    this.handlePointerMove(e);

    if (e.button === 0) {
      this.lmbHeld = true;
      if (!this.playerAlive) return;

      const allowClickMove = this.settings.movementMode !== 'wasd';
      const shiftHeld = e.shiftKey;

      if (shiftHeld || !allowClickMove) {
        // Stand and slash toward cursor
        this.faceCursor();
        this.performSlash();
        return;
      }

      // Check if clicking on a skeleton
      const clickedEnemy = this.pickEnemyUnderCursor();
      if (clickedEnemy) {
        this.attackTargetId = clickedEnemy.id;
        this.lastInteractedEnemyId = clickedEnemy.id;
        const dist = distance2D(this.playerPos, clickedEnemy);
        if (dist <= 2.75) {
          this.playerFacing = Math.atan2(
            clickedEnemy.x - this.playerPos.x,
            clickedEnemy.z - this.playerPos.z,
          );
          this.moveTarget = null;
          this.performSlash();
        } else {
          this.moveTarget = { x: clickedEnemy.x, z: clickedEnemy.z };
        }
      } else {
        this.attackTargetId = null;
        this.moveTarget = clampToArena({ x: this.cursorWorld.x, z: this.cursorWorld.z });
        this.triggerMoveMarker(this.moveTarget.x, this.moveTarget.z);
      }
    } else if (e.button === 2) {
      this.rmbHeld = true;
      if (!this.playerAlive) return;
      this.faceCursor();
      this.performRailBolt();
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 0) this.lmbHeld = false;
    if (e.button === 2) this.rmbHeld = false;
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (this.paused || !this.settings.scrollZoom) return;
    const delta = e.deltaY > 0 ? 0.07 : -0.07;
    const nextZoom = Math.min(1.4, Math.max(0.7, Number((this.settings.cameraZoom + delta).toFixed(2))));
    if (nextZoom !== this.settings.cameraZoom) {
      this.settings.cameraZoom = nextZoom;
      this.callbacks.onSettingsChange?.({ ...this.settings });
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const key = e.key.toLowerCase();
    this.keysDown.add(key);

    if (key === 'q') {
      e.preventDefault();
      this.triggerSkill('nova');
    } else if (key === 'e') {
      e.preventDefault();
      this.triggerSkill('lunge');
    } else if (key === 'w' && this.settings.movementMode === 'click') {
      e.preventDefault();
      this.triggerSkill('lunge');
    } else if (key === ' ') {
      e.preventDefault();
      this.triggerSkill('dash');
    } else if (key === '1') {
      this.useFlask('hp');
    } else if (key === '2') {
      this.useFlask('energy');
    } else if (key === 't') {
      this.spawnSkeleton();
    } else if (key === 'r') {
      this.resetPlayer();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.key.toLowerCase());
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('wheel', this.handleWheel);
  }

  // ---- Targeting Helpers ----

  private updateCursorWorld(): void {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.cursorWorld.copy(hit);
      const clamped = clampToArena({ x: hit.x, z: hit.z }, 0.35);
      this.cursorMarker.position.set(clamped.x, 0.04, clamped.z);
    }

    const hovered = this.pickEnemyUnderCursor();
    this.hoveredEnemyId = hovered ? hovered.id : null;
  }

  private pickEnemyUnderCursor(): SkeletonRuntime | null {
    let best: SkeletonRuntime | null = null;
    let bestDist = 1.45;
    for (const skel of this.skeletons) {
      const d = Math.hypot(skel.x - this.cursorWorld.x, skel.z - this.cursorWorld.z);
      if (d < bestDist) {
        bestDist = d;
        best = skel;
      }
    }
    return best;
  }

  private faceCursor(): void {
    const dx = this.cursorWorld.x - this.playerPos.x;
    const dz = this.cursorWorld.z - this.playerPos.z;
    if (Math.hypot(dx, dz) > 0.05) {
      this.playerFacing = Math.atan2(dx, dz);
    }
  }

  private triggerMoveMarker(x: number, z: number): void {
    this.moveMarker.position.set(x, 0.045, z);
    this.moveMarkerTimer = 0.35;
  }

  // ---- Combat Skills ----

  private performSlash(): void {
    if (this.cooldowns.slash > 0) return;

    // Optional QoL auto-target nearest skeleton within melee reach
    if (this.settings.autoTarget && this.skeletons.length > 0) {
      let nearest: SkeletonRuntime | null = null;
      let nearestDist = 3.1;
      for (const skel of this.skeletons) {
        const d = distance2D(this.playerPos, skel);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = skel;
        }
      }
      if (nearest) {
        this.playerFacing = Math.atan2(nearest.x - this.playerPos.x, nearest.z - this.playerPos.z);
      } else {
        this.faceCursor();
      }
    } else {
      this.faceCursor();
    }

    const step = this.playerComboStep;
    this.playerComboStep = (this.playerComboStep + 1) % 3;
    this.playerComboResetTimer = 1.1;
    this.cooldowns.slash = SKILLS.slash.cooldown;
    this.playerSlashTimer = 0.22;

    this.sound.playSlash(step);
    this.spawnSlashArcEffect(this.playerPos.x, this.playerPos.z, this.playerFacing, step);

    // Subtle forward momentum step
    const stepPos = clampToArena({
      x: this.playerPos.x + Math.sin(this.playerFacing) * 0.24,
      z: this.playerPos.z + Math.cos(this.playerFacing) * 0.24,
    });
    this.playerPos = stepPos;

    const baseDamage = step === 2 ? 32 : 22;
    const critChance = step === 2 ? 0.3 : 0.18;
    let landedHit = false;

    for (const skel of [...this.skeletons]) {
      if (isTargetInArc(this.playerPos, this.playerFacing, skel, 3.05, Math.PI * 0.42)) {
        const roll = rollDamage(baseDamage, critChance);
        this.damageSkeleton(skel, roll.amount, roll.isCrit, 4.2);
        landedHit = true;
      }
    }

    if (landedHit) {
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + 6);
      this.addCameraShake(step === 2 ? 0.22 : 0.12);
      if (!this.settings.reducedMotion) {
        this.hitStopTimer = step === 2 ? 0.032 : 0.018;
      }
    }
  }

  private performRailBolt(): void {
    const def = SKILLS.rail;
    if (this.cooldowns.rail > 0 || this.playerEnergy < def.energyCost) return;

    this.faceCursor();
    this.playerEnergy -= def.energyCost;
    this.cooldowns.rail = def.cooldown;
    this.sound.playRailBolt();

    const dirX = Math.sin(this.playerFacing);
    const dirZ = Math.cos(this.playerFacing);
    const speed = 26;

    const boltGeo = new THREE.BoxGeometry(0.16, 0.14, 1.35);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const bolt = new THREE.Mesh(boltGeo, boltMat);
    bolt.position.set(this.playerPos.x + dirX * 0.9, 1.15, this.playerPos.z + dirZ * 0.9);
    bolt.rotation.y = this.playerFacing;
    this.scene.add(bolt);

    this.projectiles.push({
      mesh: bolt,
      x: bolt.position.x,
      z: bolt.position.z,
      vx: dirX * speed,
      vz: dirZ * speed,
      life: 1.1,
      hitIds: new Set<number>(),
    });

    this.addCameraShake(0.08);
  }

  private performPulseNova(): void {
    const def = SKILLS.nova;
    if (this.cooldowns.nova > 0 || this.playerEnergy < def.energyCost) return;

    this.playerEnergy -= def.energyCost;
    this.cooldowns.nova = def.cooldown;
    this.sound.playPulseNova();
    this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0x00e5ff, 5.1, 0.42);
    this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0xfcee0a, 3.6, 0.3);

    for (const skel of [...this.skeletons]) {
      const dist = distance2D(this.playerPos, skel);
      if (dist <= 5.0) {
        const roll = rollDamage(44, 0.25);
        this.damageSkeleton(skel, roll.amount, roll.isCrit, 8.8);
      }
    }

    this.addCameraShake(0.32);
  }

  private performPhaseStrike(): void {
    const def = SKILLS.lunge;
    if (this.cooldowns.lunge > 0 || this.playerEnergy < def.energyCost) return;

    this.faceCursor();
    this.playerEnergy -= def.energyCost;
    this.cooldowns.lunge = def.cooldown;
    this.playerInvulnTimer = Math.max(this.playerInvulnTimer, 0.25);
    this.sound.playPhaseStrike();

    const startX = this.playerPos.x;
    const startZ = this.playerPos.z;
    const dirX = Math.sin(this.playerFacing);
    const dirZ = Math.cos(this.playerFacing);
    const lungeDist = 6.2;

    const endPos = clampToArena({
      x: startX + dirX * lungeDist,
      z: startZ + dirZ * lungeDist,
    });

    // Spawn 3 cyber afterimages along path
    for (let i = 0; i < 3; i++) {
      const t = i / 3;
      this.spawnAfterimage(
        startX + (endPos.x - startX) * t,
        startZ + (endPos.z - startZ) * t,
        this.playerFacing,
        0x00e5ff,
      );
    }

    this.playerPos = endPos;
    this.moveTarget = null;
    this.playerSlashTimer = 0.26;
    this.spawnSlashArcEffect(endPos.x, endPos.z, this.playerFacing, 2);

    // Hit all skeletons within 1.45m of the dash segment
    const segDx = endPos.x - startX;
    const segDz = endPos.z - startZ;
    const segLenSq = Math.max(0.001, segDx * segDx + segDz * segDz);

    for (const skel of [...this.skeletons]) {
      const t = Math.max(
        0,
        Math.min(1, ((skel.x - startX) * segDx + (skel.z - startZ) * segDz) / segLenSq),
      );
      const closestX = startX + segDx * t;
      const closestZ = startZ + segDz * t;
      const distToLine = Math.hypot(skel.x - closestX, skel.z - closestZ);
      if (distToLine <= 1.65) {
        const roll = rollDamage(54, 0.38);
        this.damageSkeleton(skel, roll.amount, roll.isCrit, 5.5);
      }
    }

    this.addCameraShake(0.28);
  }

  private performPhaseDash(): void {
    if (this.cooldowns.dashCharges <= 0 || this.playerDashTimer > 0) return;

    this.cooldowns.dashCharges -= 1;
    if (this.cooldowns.dashRecharge <= 0) {
      this.cooldowns.dashRecharge = SKILLS.dash.cooldown;
    }

    // Dash along WASD direction if pressed, otherwise toward cursor
    let dx = 0;
    let dz = 0;
    if (this.settings.movementMode !== 'click') {
      if (this.keysDown.has('w') || this.keysDown.has('arrowup')) dz -= 1;
      if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) dz += 1;
      if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) dx -= 1;
      if (this.keysDown.has('d') || this.keysDown.has('arrowright')) dx += 1;
    }
    if (dx === 0 && dz === 0) {
      dx = this.cursorWorld.x - this.playerPos.x;
      dz = this.cursorWorld.z - this.playerPos.z;
    }
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;

    this.playerFacing = Math.atan2(dx, dz);
    this.playerDashVelocity = { x: dx * 22, z: dz * 22 };
    this.playerDashTimer = 0.2;
    this.playerInvulnTimer = Math.max(this.playerInvulnTimer, 0.3);
    this.moveTarget = null;
    this.attackTargetId = null;

    this.spawnAfterimage(this.playerPos.x, this.playerPos.z, this.playerFacing, 0x00e5ff);
    this.sound.playDash();
  }

  // ---- Damage & Skeleton Lifecycle ----

  private damageSkeleton(
    skel: SkeletonRuntime,
    amount: number,
    isCrit: boolean,
    knockbackSpeed: number,
  ): void {
    skel.hp = Math.max(0, skel.hp - amount);
    skel.hitFlashTimer = this.settings.hitFlash ? 0.12 : 0;
    this.lastInteractedEnemyId = skel.id;

    // Knockback away from player
    const dx = skel.x - this.playerPos.x;
    const dz = skel.z - this.playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    skel.vx += (dx / len) * knockbackSpeed;
    skel.vz += (dz / len) * knockbackSpeed;

    // Telemetry
    this.telemetry.totalDamageDealt += amount;
    this.telemetry.lastHitDamage = amount;
    this.telemetry.lastHitCrit = isCrit;
    this.recentDamage.push({ time: this.elapsedTime, amount });

    this.sound.playHit(isCrit);
    this.spawnHitSparks(skel.x, 1.2, skel.z, isCrit ? 0xfcee0a : 0x00e5ff);
    this.emitFloatingNumber(
      skel.x + (Math.random() - 0.5) * 0.4,
      2.15,
      skel.z,
      isCrit ? `${amount}!` : `${amount}`,
      isCrit ? 'crit' : 'normal',
    );

    if (skel.hp <= 0) {
      this.killSkeleton(skel);
    }
  }

  private killSkeleton(skel: SkeletonRuntime): void {
    this.scene.remove(skel.rig.root);
    this.skeletons = this.skeletons.filter((item) => item.id !== skel.id);
    if (this.attackTargetId === skel.id) this.attackTargetId = null;
    if (this.hoveredEnemyId === skel.id) this.hoveredEnemyId = null;

    this.telemetry.defeatedCount += 1;
    this.telemetry.activeEnemies = this.skeletons.length;

    // PoE / Diablo 3 flask refill on kill
    if (this.flasks.hpCharges < this.flasks.hpMaxCharges) {
      this.flasks.hpCharges += 1;
    }
    if (this.flasks.energyCharges < this.flasks.energyMaxCharges) {
      this.flasks.energyCharges += 1;
    }

    this.sound.playSkeletonDeath();
    this.spawnDeathShatter(skel.x, skel.z);
    this.addCameraShake(0.24);
    this.emitHud();
  }

  private damagePlayer(amount: number): void {
    if (!this.playerAlive || this.playerInvulnTimer > 0) return;

    this.playerHp = Math.max(0, this.playerHp - amount);
    this.playerHitFlash = this.settings.hitFlash ? 0.16 : 0;
    this.sound.playPlayerHit();
    this.addCameraShake(0.28);
    this.emitFloatingNumber(this.playerPos.x, 2.2, this.playerPos.z, `-${amount}`, 'player-hit');

    if (this.playerHp <= 0) {
      this.playerAlive = false;
      this.moveTarget = null;
      this.attackTargetId = null;
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0xff2e4c, 3.2, 0.5);
      this.emitHud();
    }
  }

  // ---- Main Simulation Tick ----

  private readonly tick = (timestamp: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    // FPS measurement
    this.fpsSamples += 1;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }

    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedTime += rawDt;
    this.arena.update(this.elapsedTime);
    this.updateCooldowns(rawDt);
    this.updatePlayer(rawDt);
    this.updateSkeletons(rawDt);
    this.updateProjectiles(rawDt);
    this.updateEffects(rawDt);
    this.updateCamera(rawDt);
    this.updateTelemetry();

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  };

  private updateCooldowns(dt: number): void {
    this.cooldowns.slash = Math.max(0, this.cooldowns.slash - dt);
    this.cooldowns.rail = Math.max(0, this.cooldowns.rail - dt);
    this.cooldowns.nova = Math.max(0, this.cooldowns.nova - dt);
    this.cooldowns.lunge = Math.max(0, this.cooldowns.lunge - dt);

    if (this.cooldowns.dashCharges < this.cooldowns.dashMaxCharges) {
      this.cooldowns.dashRecharge -= dt;
      if (this.cooldowns.dashRecharge <= 0) {
        this.cooldowns.dashCharges += 1;
        this.cooldowns.dashRecharge =
          this.cooldowns.dashCharges < this.cooldowns.dashMaxCharges ? SKILLS.dash.cooldown : 0;
      }
    }

    this.flasks.hpCooldown = Math.max(0, this.flasks.hpCooldown - dt);
    this.flasks.energyCooldown = Math.max(0, this.flasks.energyCooldown - dt);

    if (this.playerAlive) {
      // Passive Neural RAM regeneration
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + dt * 9.5);
    }

    if (this.playerComboResetTimer > 0) {
      this.playerComboResetTimer -= dt;
      if (this.playerComboResetTimer <= 0) {
        this.playerComboStep = 0;
      }
    }
  }

  private updatePlayer(dt: number): void {
    if (!this.playerAlive) {
      this.playerRig.body.rotation.x = THREE.MathUtils.lerp(this.playerRig.body.rotation.x, -Math.PI / 2, dt * 8);
      this.playerRig.body.position.y = THREE.MathUtils.lerp(this.playerRig.body.position.y, 0.2, dt * 8);
      return;
    }

    this.playerRig.body.rotation.x = THREE.MathUtils.lerp(this.playerRig.body.rotation.x, 0, dt * 12);
    this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);

    // Move marker decay
    if (this.moveMarkerTimer > 0) {
      this.moveMarkerTimer -= dt;
      const mat = this.moveMarker.material as THREE.MeshBasicMaterial;
      const p = Math.max(0, this.moveMarkerTimer / 0.35);
      mat.opacity = p * 0.7;
      const s = 1 + (1 - p) * 0.9;
      this.moveMarker.scale.set(s, s, 1);
    }

    let moving = false;
    const moveSpeed = 8.4;

    if (this.playerDashTimer > 0) {
      this.playerDashTimer -= dt;
      this.playerPos = clampToArena({
        x: this.playerPos.x + this.playerDashVelocity.x * dt,
        z: this.playerPos.z + this.playerDashVelocity.z * dt,
      });
      moving = true;
    } else {
      // WASD Movement (active in 'hybrid' and 'wasd' modes)
      let wasdX = 0;
      let wasdZ = 0;
      if (this.settings.movementMode !== 'click') {
        if (this.keysDown.has('w') || this.keysDown.has('arrowup')) wasdZ -= 1;
        if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) wasdZ += 1;
        if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) wasdX -= 1;
        if (this.keysDown.has('d') || this.keysDown.has('arrowright')) wasdX += 1;
      }

      if (wasdX !== 0 || wasdZ !== 0) {
        const len = Math.hypot(wasdX, wasdZ);
        wasdX /= len;
        wasdZ /= len;
        this.playerPos = clampToArena({
          x: this.playerPos.x + wasdX * moveSpeed * dt,
          z: this.playerPos.z + wasdZ * moveSpeed * dt,
        });
        this.moveTarget = null;
        this.attackTargetId = null;
        if (this.playerSlashTimer <= 0) {
          this.playerFacing = Math.atan2(wasdX, wasdZ);
        }
        moving = true;
      } else if (this.settings.movementMode !== 'wasd') {
        // Hold-LMB continuous click-to-move / chase-attack
        if (this.lmbHeld && !this.keysDown.has('shift')) {
          if (this.attackTargetId !== null) {
            const target = this.skeletons.find((s) => s.id === this.attackTargetId);
            if (target) {
              this.moveTarget = { x: target.x, z: target.z };
            } else {
              this.attackTargetId = null;
            }
          } else {
            this.moveTarget = clampToArena({ x: this.cursorWorld.x, z: this.cursorWorld.z });
          }
        }

        // Handle attack target arrival
        if (this.attackTargetId !== null) {
          const target = this.skeletons.find((s) => s.id === this.attackTargetId);
          if (!target) {
            this.attackTargetId = null;
            this.moveTarget = null;
          } else {
            const dist = distance2D(this.playerPos, target);
            if (dist <= 2.65) {
              this.moveTarget = null;
              this.playerFacing = Math.atan2(target.x - this.playerPos.x, target.z - this.playerPos.z);
              this.performSlash();
            } else {
              this.moveTarget = { x: target.x, z: target.z };
            }
          }
        }

        if (this.moveTarget) {
          const dx = this.moveTarget.x - this.playerPos.x;
          const dz = this.moveTarget.z - this.playerPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.22) {
            const step = Math.min(dist, moveSpeed * dt);
            this.playerPos = clampToArena({
              x: this.playerPos.x + (dx / dist) * step,
              z: this.playerPos.z + (dz / dist) * step,
            });
            this.playerFacing = Math.atan2(dx, dz);
            moving = true;
          } else {
            this.moveTarget = null;
          }
        }
      }

      // Hold-LMB repeat slash in WASD mode or Shift-attack
      if (this.lmbHeld && (this.settings.movementMode === 'wasd' || this.keysDown.has('shift'))) {
        this.performSlash();
      }
      if (this.rmbHeld) {
        this.performRailBolt();
      }
    }

    // Rig transform & procedural stride / slash animations
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.playerFacing;

    if (moving) {
      this.playerWalkCycle += dt * 13;
      const swing = Math.sin(this.playerWalkCycle) * 0.55;
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.6;
      this.playerRig.body.position.y = Math.abs(Math.cos(this.playerWalkCycle)) * 0.08;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.leftLeg.rotation.x, 0, dt * 12);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightLeg.rotation.x, 0, dt * 12);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.lerp(this.playerRig.leftArm.rotation.x, 0, dt * 12);
      this.playerRig.body.position.y = Math.sin(this.elapsedTime * 3) * 0.03;
    }

    if (this.playerSlashTimer > 0) {
      this.playerSlashTimer = Math.max(0, this.playerSlashTimer - dt);
      const p = 1 - this.playerSlashTimer / 0.22;
      const sweepDir = this.playerComboStep % 2 === 0 ? 1 : -1;
      this.playerRig.rightArm.rotation.x = -0.85;
      this.playerRig.rightArm.rotation.y = sweepDir * (-1.3 + p * 2.6);
    } else {
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.x, 0.12, dt * 14);
      this.playerRig.rightArm.rotation.y = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.y, 0, dt * 14);
    }

    // Hit flash on player armor
    if (this.playerHitFlash > 0) {
      this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);
      for (const m of this.playerRig.hitFlashMaterials) {
        m.emissive.setHex(this.playerHitFlash > 0 ? 0xff2e4c : 0x000000);
        m.emissiveIntensity = this.playerHitFlash > 0 ? 0.9 : 0;
      }
    }
  }

  private updateSkeletons(dt: number): void {
    const chaseSpeed = 4.35;

    for (const skel of this.skeletons) {
      // Knockback velocity decay
      if (Math.hypot(skel.vx, skel.vz) > 0.05) {
        const next = clampToArena({
          x: skel.x + skel.vx * dt,
          z: skel.z + skel.vz * dt,
        });
        skel.x = next.x;
        skel.z = next.z;
        const drag = Math.exp(-9 * dt);
        skel.vx *= drag;
        skel.vz *= drag;
      }

      // Hit flash decay
      if (skel.hitFlashTimer > 0) {
        skel.hitFlashTimer = Math.max(0, skel.hitFlashTimer - dt);
        for (const m of skel.rig.hitFlashMaterials) {
          m.emissive.setHex(skel.hitFlashTimer > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = skel.hitFlashTimer > 0 ? 0.85 : 0;
        }
      }

      // State machine
      const distToPlayer = distance2D(skel, this.playerPos);
      const angleToPlayer = Math.atan2(this.playerPos.x - skel.x, this.playerPos.z - skel.z);

      if (skel.state === 'spawning') {
        skel.stateTimer -= dt;
        const progress = Math.min(1, 1 - skel.stateTimer / 0.42);
        const s = 0.2 + 0.8 * progress;
        skel.rig.body.scale.set(s, s, s);
        if (skel.stateTimer <= 0) {
          skel.rig.body.scale.set(1, 1, 1);
          skel.state = 'chase';
        }
      } else if (!this.playerAlive) {
        skel.rig.telegraphMesh.visible = false;
        skel.state = 'chase';
      } else if (skel.state === 'chase') {
        skel.rig.telegraphMesh.visible = false;
        skel.facing = angleToPlayer;

        if (distToPlayer <= 2.15) {
          skel.state = 'windup';
          skel.stateTimer = 0.68;
          skel.attackAngle = angleToPlayer;
          skel.facing = angleToPlayer;
        } else {
          // Move toward player + gentle separation from sibling skeletons
          let dirX = (this.playerPos.x - skel.x) / Math.max(0.01, distToPlayer);
          let dirZ = (this.playerPos.z - skel.z) / Math.max(0.01, distToPlayer);

          for (const other of this.skeletons) {
            if (other.id === skel.id) continue;
            const sx = skel.x - other.x;
            const sz = skel.z - other.z;
            const sd = Math.hypot(sx, sz);
            const minSep = SKELETON_RADIUS * 2.4;
            if (sd > 0.001 && sd < minSep) {
              const push = ((minSep - sd) / minSep) * 1.4;
              dirX += (sx / sd) * push;
              dirZ += (sz / sd) * push;
            }
          }

          const len = Math.hypot(dirX, dirZ) || 1;
          const next = clampToArena({
            x: skel.x + (dirX / len) * chaseSpeed * dt,
            z: skel.z + (dirZ / len) * chaseSpeed * dt,
          });
          skel.x = next.x;
          skel.z = next.z;

          skel.walkCycle += dt * 9.5;
          const stride = Math.sin(skel.walkCycle) * 0.5;
          skel.rig.leftLeg.rotation.x = stride;
          skel.rig.rightLeg.rotation.x = -stride;
          skel.rig.leftArm.rotation.x = -stride * 0.55;
          skel.rig.rightArm.rotation.x = stride * 0.35;
          skel.rig.body.position.y = Math.abs(Math.cos(skel.walkCycle)) * 0.06;
        }
      } else if (skel.state === 'windup') {
        skel.stateTimer -= dt;
        const progress = Math.min(1, 1 - skel.stateTimer / 0.68);
        skel.facing = skel.attackAngle;

        // Raise cleaver & intensify readable ground telegraph cone
        skel.rig.rightArm.rotation.x = -1.65 * progress;
        skel.rig.telegraphMesh.visible = true;
        const maxAlpha = this.settings.highContrastTelegraphs ? 0.58 : 0.36;
        skel.rig.telegraphMat.opacity = 0.1 + progress * maxAlpha;
        const scale = 0.72 + progress * 0.28;
        skel.rig.telegraphMesh.scale.set(scale, scale, 1);

        if (skel.stateTimer <= 0) {
          skel.rig.telegraphMesh.visible = false;
          skel.state = 'recover';
          skel.stateTimer = 0.55;
          skel.rig.rightArm.rotation.x = 0.7;

          // Resolve melee strike against player
          this.spawnSlashArcEffect(skel.x, skel.z, skel.attackAngle, 0, 0xff2e4c);
          if (isTargetInArc(skel, skel.attackAngle, this.playerPos, 2.65 + PLAYER_RADIUS * 0.4, Math.PI / 3)) {
            this.damagePlayer(14);
          }
        }
      } else if (skel.state === 'recover') {
        skel.stateTimer -= dt;
        skel.rig.rightArm.rotation.x = THREE.MathUtils.lerp(skel.rig.rightArm.rotation.x, 0, dt * 8);
        if (skel.stateTimer <= 0) {
          skel.state = 'chase';
        }
      }

      // Highlight hovered skeleton ring
      const ringMat = skel.rig.groundRing.material as THREE.MeshBasicMaterial;
      const isHovered = this.hoveredEnemyId === skel.id;
      ringMat.color.setHex(isHovered ? 0xfcee0a : 0xff2e4c);
      ringMat.opacity = isHovered ? 0.9 : 0.45;

      skel.rig.root.position.set(skel.x, 0, skel.z);
      skel.rig.root.rotation.y = skel.facing;
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 1.15, p.z);

      for (const skel of [...this.skeletons]) {
        if (p.hitIds.has(skel.id)) continue;
        if (distance2D(p, skel) <= SKELETON_RADIUS + 0.55) {
          p.hitIds.add(skel.id);
          const roll = rollDamage(30, 0.25);
          this.damageSkeleton(skel, roll.amount, roll.isCrit, 3.6);
        }
      }

      const outOfBounds = Math.abs(p.x) > 16.4 || Math.abs(p.z) > 16.4;
      if (p.life <= 0 || outOfBounds) {
        if (outOfBounds) {
          this.spawnHitSparks(p.x, 1.1, p.z, 0x00e5ff);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);
      fx.update(t, dt);
      if (fx.age >= fx.duration) {
        this.scene.remove(fx.mesh);
        this.effects.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    // Smooth isometric follow with subtle cursor look-ahead
    const lookAheadFactor = this.settings.reducedMotion ? 0 : 0.08;
    const targetX = this.playerPos.x + (this.cursorWorld.x - this.playerPos.x) * lookAheadFactor;
    const targetZ = this.playerPos.z + (this.cursorWorld.z - this.playerPos.z) * lookAheadFactor;

    this.cameraTarget.x = THREE.MathUtils.lerp(this.cameraTarget.x, targetX, Math.min(1, dt * 8));
    this.cameraTarget.z = THREE.MathUtils.lerp(this.cameraTarget.z, targetZ, Math.min(1, dt * 8));

    const zoom = this.settings.cameraZoom;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      const mult = this.settings.reducedMotion ? 0 : this.settings.cameraShake;
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * mult * 1.4;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * mult * 1.0;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    }

    this.camera.position.set(
      this.cameraTarget.x + shakeX,
      16.2 * zoom + shakeY,
      this.cameraTarget.z + 13.4 * zoom,
    );
    this.camera.lookAt(this.cameraTarget.x, 0.5, this.cameraTarget.z);
  }

  private updateTelemetry(): void {
    const windowSeconds = 5;
    const cutoff = this.elapsedTime - windowSeconds;
    while (this.recentDamage.length > 0 && this.recentDamage[0].time < cutoff) {
      this.recentDamage.shift();
    }
    const sum = this.recentDamage.reduce((acc, r) => acc + r.amount, 0);
    this.telemetry.dps = Math.round(sum / windowSeconds);
    this.telemetry.activeEnemies = this.skeletons.length;
  }

  private addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.6, this.shakeIntensity + amount);
  }

  // ---- Visual Effects ----

  private spawnBeamEffect(x: number, z: number, colorHex: number): void {
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 7.5, 16, 1, true), beamMat);
    beam.position.set(x, 3.75, z);
    this.scene.add(beam);

    this.effects.push({
      mesh: beam,
      age: 0,
      duration: 0.45,
      update: (t) => {
        beamMat.opacity = (1 - t) * 0.55;
        const scale = 1 - t * 0.65;
        beam.scale.set(scale, 1, scale);
      },
    });
  }

  private spawnSlashArcEffect(
    x: number,
    z: number,
    facing: number,
    comboStep: number,
    overrideColor?: number,
  ): void {
    const color = overrideColor ?? (comboStep === 2 ? 0xfcee0a : 0x00e5ff);
    const arcMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const radius = comboStep === 2 ? 2.85 : 2.45;
    const arcGeo = new THREE.RingGeometry(radius - 0.55, radius, 22, 1, -Math.PI * 0.36, Math.PI * 0.72);
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.rotation.x = -Math.PI / 2;
    arc.rotation.z = -Math.PI / 2 + facing;
    arc.position.set(x, 1.05, z);
    this.scene.add(arc);

    this.effects.push({
      mesh: arc,
      age: 0,
      duration: 0.2,
      update: (t) => {
        arcMat.opacity = (1 - t) * 0.85;
        const s = 0.88 + t * 0.24;
        arc.scale.set(s, s, 1);
      },
    });
  }

  private spawnRingEffect(
    x: number,
    z: number,
    colorHex: number,
    maxRadius: number,
    duration: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.0, 36), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.14, z);
    this.scene.add(ring);

    this.effects.push({
      mesh: ring,
      age: 0,
      duration,
      update: (t) => {
        const s = 0.35 + t * maxRadius;
        ring.scale.set(s, s, 1);
        mat.opacity = (1 - t) * 0.8;
      },
    });
  }

  private spawnAfterimage(x: number, z: number, facing: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      wireframe: false,
      depthWrite: false,
    });
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.75, 0.42), mat);
    ghost.position.set(x, 0.92, z);
    ghost.rotation.y = facing;
    this.scene.add(ghost);

    this.effects.push({
      mesh: ghost,
      age: 0,
      duration: 0.28,
      update: (t) => {
        mat.opacity = (1 - t) * 0.42;
      },
    });
  }

  private spawnHitSparks(x: number, y: number, z: number, colorHex: number): void {
    const count = this.settings.quality === 'low' ? 4 : 7;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const spark = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.22), mat);
      spark.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 5.5;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;
      let vy = 2.4 + Math.random() * 3.0;
      spark.rotation.y = -angle;
      this.scene.add(spark);

      this.effects.push({
        mesh: spark,
        age: 0,
        duration: 0.26,
        update: (t, dt) => {
          vy -= 14 * dt;
          spark.position.x += vx * dt;
          spark.position.y = Math.max(0.06, spark.position.y + vy * dt);
          spark.position.z += vz * dt;
          mat.opacity = 1 - t;
        },
      });
    }
  }

  private spawnDeathShatter(x: number, z: number): void {
    const count = this.settings.quality === 'low' ? 6 : 12;
    this.spawnRingEffect(x, z, 0xff2e4c, 2.4, 0.35);

    for (let i = 0; i < count; i++) {
      const color = i % 3 === 0 ? 0xff2e4c : i % 2 === 0 ? 0xd8dee9 : 0x263142;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color === 0xff2e4c ? 0xff2e4c : 0x000000,
        emissiveIntensity: color === 0xff2e4c ? 1.5 : 0,
        transparent: true,
        opacity: 1,
      });
      const shard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.24), mat);
      shard.position.set(x, 0.8 + Math.random() * 0.9, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 2.8 + Math.random() * 4.5;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;
      let vy = 3.2 + Math.random() * 3.5;
      this.scene.add(shard);

      this.effects.push({
        mesh: shard,
        age: 0,
        duration: 0.72,
        update: (t, dt) => {
          vy -= 14 * dt;
          shard.position.x += vx * dt;
          shard.position.y = Math.max(0.08, shard.position.y + vy * dt);
          shard.position.z += vz * dt;
          shard.rotation.x += dt * 7;
          shard.rotation.y += dt * 5;
          mat.opacity = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
        },
      });
    }
  }

  // ---- Screen Projection & HUD Snapshots ----

  public projectWorldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.projVec.set(x, y, z).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * w,
      y: (-this.projVec.y * 0.5 + 0.5) * h,
      visible: this.projVec.z >= -1 && this.projVec.z <= 1,
    };
  }

  private emitFloatingNumber(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    kind: FloatingNumberEvent['kind'],
  ): void {
    if (!this.settings.damageNumbers && (kind === 'normal' || kind === 'crit' || kind === 'player-hit')) {
      return;
    }
    this.callbacks.onFloatingNumber({
      id: this.nextFloatId++,
      worldX,
      worldY,
      worldZ,
      text,
      kind,
    });
  }

  private emitHud(): void {
    const enemies: EnemyHudSnapshot[] = this.skeletons.map((skel) => {
      const pos = this.projectWorldToScreen(skel.x, 2.38, skel.z);
      return {
        id: skel.id,
        name: skel.name,
        level: skel.level,
        hp: skel.hp,
        maxHp: skel.maxHp,
        state: skel.state,
        screenX: pos.x,
        screenY: pos.y,
        visible: pos.visible,
        hovered: this.hoveredEnemyId === skel.id,
      };
    });

    const targetId = this.hoveredEnemyId ?? this.lastInteractedEnemyId;
    const targetEnemy = enemies.find((e) => e.id === targetId) ?? (enemies.length > 0 ? enemies[0] : null);

    this.callbacks.onHudUpdate({
      hp: Math.round(this.playerHp),
      maxHp: this.playerMaxHp,
      energy: Math.round(this.playerEnergy),
      maxEnergy: this.playerMaxEnergy,
      alive: this.playerAlive,
      cooldowns: { ...this.cooldowns },
      flasks: { ...this.flasks },
      telemetry: { ...this.telemetry },
      fps: this.currentFps,
      targetEnemy,
      enemies,
    });
  }
}
