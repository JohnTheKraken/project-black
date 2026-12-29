import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import type { GameSettings } from '../config/settings';
import { AssetLoader } from './assetLoader';
import {
  clampToArena,
  distance2D,
  DROP_POD_POS,
  isTargetInArc,
  PLAYER_RADIUS,
  PLAYER_SPAWN,
  POD_RECHARGE_RADIUS,
  resolveWorldObstacles,
  rollDamage,
  SKILLS,
  STALKER_RADIUS,
  type CombatTelemetry,
  type EnemyHudSnapshot,
  type FlaskState,
  type FloatingNumberEvent,
  type HudStateSnapshot,
  type LootPickupSnapshot,
  type SkillCooldownState,
  type SkillId,
  type Vec2,
} from './entities';
import { createForestWorld, type ForestWorld } from './forestWorld';
import {
  computeCharacterStats,
  computeItemPower,
  createStarterEquipment,
  GEAR_SLOTS,
  MAX_BACKPACK_SLOTS,
  RARITY_COLORS,
  rollMonsterLootDrop,
  SLOT_LABELS,
  type CharacterStats,
  type EquippedGear,
  type GearItem,
  type GearSlot,
  type InventorySnapshot,
} from './items';
import {
  createPlayerRig,
  createStalkerRig,
  setPlayerWeaponVisual,
  type PlayerRig,
  type StalkerRig,
} from './models';

interface StalkerRuntime {
  id: number;
  name: string;
  level: number;
  rarity: 'normal' | 'rare';
  modifier?: string;
  rig: StalkerRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'spawning' | 'chase' | 'windup' | 'recover';
  stateTimer: number;
  hitFlashTimer: number;
  staggerTimer: number;
  walkCycle: number;
  attackAngle: number;
  aggroed: boolean;
}

interface LaserProjectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  hitIds: Set<number>;
}

interface GroundPickup {
  id: number;
  kind: 'cell' | 'gear';
  mesh: THREE.Group;
  x: number;
  z: number;
  chargeAmount?: number;
  item?: GearItem;
  age: number;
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
  onInventoryChange?: (snapshot: InventorySnapshot) => void;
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
  private world: ForestWorld;
  private playerRig: PlayerRig;

  // Ground raycast & cursor markers
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(0, 0);
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private cursorWorld = new THREE.Vector3(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z - 4);
  private cursorMarker: THREE.Mesh;
  private moveMarker: THREE.Mesh;
  private moveMarkerTimer = 0;

  // Player gear & derived live stats
  private equipped: EquippedGear = createStarterEquipment();
  private backpack: GearItem[] = [];
  private scrap = 0;
  private unreadLootCount = 0;
  private computedStats: CharacterStats = computeCharacterStats(this.equipped);

  // Player state
  private playerPos: Vec2 = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z };
  private playerFacing = Math.PI; // Facing north up the forest trail
  private playerHp = this.computedStats.maxHp;
  private playerMaxHp = this.computedStats.maxHp;
  private playerEnergy = this.computedStats.maxEnergy;
  private playerMaxEnergy = this.computedStats.maxEnergy;
  private pistolCharge = this.computedStats.pistolMaxCharge;
  private pistolMaxCharge = this.computedStats.pistolMaxCharge;
  private activeWeapon: 'pistol' | 'blade' = 'pistol';
  private podRechargeTimer = 0;
  private emptyClickNoticeCooldown = 0;

  private playerAlive = true;
  private playerWalkCycle = 0;
  private playerMoveBlend = 0;
  private playerSlashTimer = 0;
  private playerSlashDuration = 0.28;
  private playerSlashStage = 0;
  private playerComboStep = 0;
  private playerComboResetTimer = 0;
  private playerCycloneTimer = 0;
  private playerPistolRecoil = 0;
  private playerPistolHoldTimer = 1.8;
  private playerHitFlash = 0;
  private playerInvulnTimer = 0;
  private playerDashVelocity: Vec2 = { x: 0, z: 0 };
  private playerDashTimer = 0;

  private moveTarget: Vec2 | null = null;
  private attackTargetId: number | null = null;
  private lastInteractedEnemyId: number | null = null;
  private hoveredEnemyId: number | null = null;

  private cooldowns: SkillCooldownState = {
    blade: 0,
    pistol: 0,
    cyclone: 0,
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

  // World entities
  private stalkers: StalkerRuntime[] = [];
  private projectiles: LaserProjectile[] = [];
  private pickups: GroundPickup[] = [];
  private effects: TransientEffect[] = [];
  private nextEntityId = 1;
  private nextFloatId = 1;

  // Telemetry & camera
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

  // Loop
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private paused = false;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;
  private disposed = false;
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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    this.container.appendChild(this.renderer.domElement);

    // Twilight Cyberpunk Forest Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071014);
    this.scene.fog = new THREE.FogExp2(0x071014, 0.0175);

    // Path of Exile Isometric Camera
    const aspect =
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(41, aspect, 0.5, 160);
    this.camera.position.set(PLAYER_SPAWN.x, 16.5, PLAYER_SPAWN.z + 13.8);
    this.camera.lookAt(PLAYER_SPAWN.x, 0.5, PLAYER_SPAWN.z);

    // Twilight moonlight + bioluminescent teal forest bounce + warm sunset/amber edge rim
    const hemi = new THREE.HemisphereLight(0x74b6cc, 0x0d1b16, 0.92);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xd9f0ff, 1.85);
    this.keyLight.position.set(18, 28, 18);
    this.keyLight.castShadow = this.settings.shadows;
    this.keyLight.shadow.camera.left = -28;
    this.keyLight.shadow.camera.right = 28;
    this.keyLight.shadow.camera.top = 28;
    this.keyLight.shadow.camera.bottom = -28;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 80;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x00e5c8, 0.72);
    rimLight.position.set(-20, 12, -20);
    this.scene.add(rimLight);

    const amberRim = new THREE.DirectionalLight(0xff8c24, 0.35);
    amberRim.position.set(18, 9, -18);
    this.scene.add(amberRim);

    // Forest World
    this.world = createForestWorld();
    this.scene.add(this.world.group);

    // Player Rig (hydrated cleanly once cyber_runner.glb finishes loading)
    this.playerRig = createPlayerRig(null);
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.playerFacing;
    this.scene.add(this.playerRig.root);

    // Ground aim reticle
    this.cursorMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.32, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfcee0a,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.cursorMarker.rotation.x = -Math.PI / 2;
    this.cursorMarker.position.y = 0.05;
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
    this.moveMarker.position.y = 0.055;
    this.scene.add(this.moveMarker);

    this.applySettings(this.settings);
    this.bindEvents();
    this.emitHud();

    // Preload ALL 6 Blender .glb assets, then populate the forest & spawn the initial PoE packs
    void this.assets.preloadAll().then(() => {
      if (this.disposed) return;

      // Mount Blender Cyber-Runner Player
      const runnerGlb = this.assets.instantiate('cyber_runner', true);
      if (runnerGlb) {
        const nextRig = createPlayerRig(runnerGlb);
        nextRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
        nextRig.root.rotation.y = this.playerFacing;
        setPlayerWeaponVisual(nextRig, this.activeWeapon);
        this.scene.remove(this.playerRig.root);
        this.scene.add(nextRig.root);
        this.playerRig = nextRig;
      }

      // Mount Blender Drop Pod, Cyber Pines, Moss Rocks, and Frontier Beacons
      this.world.populateBlenderProps(this.assets);

      // Populate Path of Exile forest monster packs across the dropzone
      this.spawnAreaPacks();
      this.spawnBeamEffect(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0x00e5ff);
      this.emitHud();
    });

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public getObstacles() {
    return this.world.obstacles;
  }

  public getInventorySnapshot(): InventorySnapshot {
    return {
      equipped: { ...this.equipped },
      backpack: [...this.backpack],
      maxBackpack: MAX_BACKPACK_SLOTS,
      scrap: this.scrap,
      stats: { ...this.computedStats },
    };
  }

  public clearUnreadLoot(): void {
    this.unreadLootCount = 0;
    this.emitHud();
  }

  private recalculateGearStats(): void {
    const prevMaxHp = this.playerMaxHp;
    const prevMaxEnergy = this.playerMaxEnergy;
    this.computedStats = computeCharacterStats(this.equipped);
    this.playerMaxHp = this.computedStats.maxHp;
    this.playerMaxEnergy = this.computedStats.maxEnergy;
    this.pistolMaxCharge = this.computedStats.pistolMaxCharge;

    // Scale current vitals cleanly when gear increases max pools
    if (this.playerMaxHp > prevMaxHp) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + (this.playerMaxHp - prevMaxHp));
    } else {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp);
    }
    if (this.playerMaxEnergy > prevMaxEnergy) {
      this.playerEnergy = Math.min(
        this.playerMaxEnergy,
        this.playerEnergy + (this.playerMaxEnergy - prevMaxEnergy),
      );
    } else {
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy);
    }
    this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge);

    this.callbacks.onInventoryChange?.(this.getInventorySnapshot());
    this.emitHud();
  }

  public equipFromBackpack(itemId: string): void {
    const idx = this.backpack.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const nextItem = this.backpack[idx];
    const current = this.equipped[nextItem.slot];

    this.backpack.splice(idx, 1);
    if (current) {
      this.backpack.push(current);
    }
    this.equipped[nextItem.slot] = nextItem;
    this.sound.playEquip();
    this.recalculateGearStats();
  }

  public unequipSlot(slot: GearSlot): void {
    const current = this.equipped[slot];
    if (!current || this.backpack.length >= MAX_BACKPACK_SLOTS) return;
    this.equipped[slot] = null;
    this.backpack.push(current);
    this.sound.playEquip();
    this.recalculateGearStats();
  }

  public salvageFromBackpack(itemId: string): void {
    const idx = this.backpack.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const [removed] = this.backpack.splice(idx, 1);
    const yieldMap = { common: 6, magic: 14, rare: 30, iconic: 65 } as const;
    this.scrap += yieldMap[removed.rarity];
    this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + 2);
    this.sound.playEquip();
    this.callbacks.onInventoryChange?.(this.getInventorySnapshot());
    this.emitHud();
  }

  public equipBestGear(): void {
    let changed = false;
    for (const slot of GEAR_SLOTS) {
      let bestIdx = -1;
      let bestPower = computeItemPower(this.equipped[slot]);
      this.backpack.forEach((item, idx) => {
        if (item.slot !== slot) return;
        const p = computeItemPower(item);
        if (p > bestPower) {
          bestPower = p;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) {
        const nextItem = this.backpack.splice(bestIdx, 1)[0];
        const prev = this.equipped[slot];
        if (prev) this.backpack.push(prev);
        this.equipped[slot] = nextItem;
        changed = true;
      }
    }
    if (changed) {
      this.sound.playEquip();
      this.recalculateGearStats();
    }
  }

  public salvageCommons(): void {
    const before = this.backpack.length;
    const kept: GearItem[] = [];
    let gainedScrap = 0;
    let gainedCells = 0;
    for (const item of this.backpack) {
      if (item.rarity === 'common') {
        gainedScrap += 6;
        gainedCells += 1;
      } else {
        kept.push(item);
      }
    }
    if (kept.length !== before) {
      this.backpack = kept;
      this.scrap += gainedScrap;
      this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + gainedCells);
      this.sound.playEquip();
      this.callbacks.onInventoryChange?.(this.getInventorySnapshot());
      this.emitHud();
    }
  }

  public pickupLootById(pickupId: number): void {
    const idx = this.pickups.findIndex((p) => p.id === pickupId);
    if (idx < 0) return;
    this.collectPickupAtIndex(idx);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.applySettings(this.settings);

    const maxDpr =
      this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.5 : 2;
    const targetPixelRatio =
      Math.min(window.devicePixelRatio || 1, maxDpr) * this.settings.renderScale;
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

    for (const s of this.stalkers) {
      s.rig.telegraphMat.color.setHex(
        this.settings.highContrastTelegraphs ? 0xfcee0a : s.rarity === 'rare' ? 0xffaa1d : 0xff2e4c,
      );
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

  private spawnAreaPacks(): void {
    for (const pack of this.world.packs) {
      if (pack.hasAlpha) {
        this.spawnStalkerAt(pack.centerX, pack.centerZ, 'rare', pack.alphaModifier);
      }
      for (let i = 0; i < pack.normalCount; i++) {
        const angle = (i / Math.max(1, pack.normalCount)) * Math.PI * 2 + 0.5;
        const r = pack.hasAlpha ? 3.0 : 2.1;
        const pos = resolveWorldObstacles(
          { x: pack.centerX + Math.cos(angle) * r, z: pack.centerZ + Math.sin(angle) * r },
          STALKER_RADIUS,
          this.world.obstacles,
        );
        this.spawnStalkerAt(pos.x, pos.z, 'normal');
      }
    }
    this.telemetry.activeEnemies = this.stalkers.length;
  }

  private spawnStalkerAt(
    x: number,
    z: number,
    rarity: 'normal' | 'rare',
    modifier?: string,
    aggroImmediately = false,
  ): void {
    const glb = this.assets.instantiate('stalker', true);
    const rig = createStalkerRig(glb, rarity);
    rig.root.position.set(x, 0, z);
    rig.telegraphMat.color.setHex(
      this.settings.highContrastTelegraphs ? 0xfcee0a : rarity === 'rare' ? 0xffaa1d : 0xff2e4c,
    );

    const facing = Math.atan2(this.playerPos.x - x, this.playerPos.z - z);
    rig.root.rotation.y = facing;
    this.scene.add(rig.root);

    const id = this.nextEntityId++;
    const isRare = rarity === 'rare';
    this.stalkers.push({
      id,
      name: isRare ? 'VENOM ALPHA STALKER' : 'MYCELIAL STALKER',
      level: isRare ? 3 : 1,
      rarity,
      modifier,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      facing,
      homeX: x,
      homeZ: z,
      hp: isRare ? 240 : 95,
      maxHp: isRare ? 240 : 95,
      state: aggroImmediately ? 'spawning' : 'idle',
      stateTimer: aggroImmediately ? 0.35 : 0,
      hitFlashTimer: 0,
      staggerTimer: 0,
      walkCycle: Math.random() * Math.PI * 2,
      attackAngle: facing,
      aggroed: aggroImmediately,
    });
  }

  /**
   * Spawns a fresh prowling pack of Forest Stalkers ahead of the player for combat practice.
   */
  public spawnForestPack(): void {
    this.sound.unlock();
    const aheadDist = 8.5;
    const base = resolveWorldObstacles(
      {
        x: this.playerPos.x + Math.sin(this.playerFacing) * aheadDist,
        z: this.playerPos.z + Math.cos(this.playerFacing) * aheadDist,
      },
      2.2,
      this.world.obstacles,
    );

    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const p = resolveWorldObstacles(
        { x: base.x + Math.cos(ang) * 2.2, z: base.z + Math.sin(ang) * 2.2 },
        STALKER_RADIUS,
        this.world.obstacles,
      );
      this.spawnStalkerAt(p.x, p.z, 'normal', undefined, true);
      this.spawnRingEffect(p.x, p.z, 0x05f5ad, 1.8, 0.32);
    }

    this.telemetry.activeEnemies = this.stalkers.length;
    this.sound.playStalkerTelegraph();
    this.emitHud();
  }

  public resetZone(): void {
    this.sound.unlock();
    for (const s of this.stalkers) this.scene.remove(s.rig.root);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.stalkers = [];
    this.pickups = [];
    this.attackTargetId = null;
    this.hoveredEnemyId = null;
    this.lastInteractedEnemyId = null;

    this.resetPlayer();
    this.spawnAreaPacks();
    this.emitHud();
  }

  public resetPlayer(): void {
    this.playerPos = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z };
    this.playerFacing = Math.PI;
    this.playerHp = this.playerMaxHp;
    this.playerEnergy = this.playerMaxEnergy;
    this.pistolCharge = this.pistolMaxCharge;
    this.setActiveWeapon('pistol');
    this.playerAlive = true;
    this.playerInvulnTimer = 0.6;
    this.playerDashTimer = 0;
    this.playerSlashTimer = 0;
    this.playerCycloneTimer = 0;
    this.moveTarget = null;
    this.attackTargetId = null;

    this.cooldowns = {
      blade: 0,
      pistol: 0,
      cyclone: 0,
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

    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.playerRig.root.rotation.y = this.playerFacing;
    this.spawnBeamEffect(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0x00e5ff);
    this.sound.playCellRecharge();
    this.emitFloatingNumber(this.playerPos.x, 2.2, this.playerPos.z, 'POD DEPLOYED', 'status');
    this.emitHud();
  }

  private setActiveWeapon(next: 'pistol' | 'blade'): void {
    if (this.activeWeapon === next) return;
    this.activeWeapon = next;
    setPlayerWeaponVisual(this.playerRig, next);
  }

  public triggerSkill(skillId: SkillId): void {
    if (!this.playerAlive || this.paused) return;
    this.sound.unlock();
    switch (skillId) {
      case 'blade':
        this.performBladeCleave();
        break;
      case 'pistol':
        this.performLaserPistolShot();
        break;
      case 'cyclone':
        this.performThermalCyclone();
        break;
      case 'lunge':
        this.performBlinkCleave();
        break;
      case 'dash':
        this.performThrusterDash();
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
      const heal = 48;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + heal);
      this.sound.playFlask();
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0x22c55e, 1.7, 0.3);
      this.emitFloatingNumber(this.playerPos.x, 2.1, this.playerPos.z, `+${heal} LIFE`, 'heal');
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
      const restore = 52;
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + restore);
      this.sound.playFlask();
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0x00e5ff, 1.7, 0.3);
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
        this.faceCursor();
        this.performBladeCleave();
        return;
      }

      const clickedEnemy = this.pickEnemyUnderCursor();
      if (clickedEnemy) {
        this.attackTargetId = clickedEnemy.id;
        this.lastInteractedEnemyId = clickedEnemy.id;
        const dist = distance2D(this.playerPos, clickedEnemy);
        if (dist <= 3.05) {
          this.playerFacing = Math.atan2(
            clickedEnemy.x - this.playerPos.x,
            clickedEnemy.z - this.playerPos.z,
          );
          this.moveTarget = null;
          this.performBladeCleave();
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
      this.performLaserPistolShot();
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
      this.triggerSkill('cyclone');
    } else if (key === 'e') {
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
      this.spawnForestPack();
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

  private updateCursorWorld(): void {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.cursorWorld.copy(hit);
      const clamped = clampToArena({ x: hit.x, z: hit.z }, 0.5);
      this.cursorMarker.position.set(clamped.x, 0.05, clamped.z);
    }
    const hovered = this.pickEnemyUnderCursor();
    this.hoveredEnemyId = hovered ? hovered.id : null;
  }

  private pickEnemyUnderCursor(): StalkerRuntime | null {
    let best: StalkerRuntime | null = null;
    let bestDist = 1.55;
    for (const s of this.stalkers) {
      const d = Math.hypot(s.x - this.cursorWorld.x, s.z - this.cursorWorld.z);
      if (d < bestDist) {
        bestDist = d;
        best = s;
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
    this.moveMarker.position.set(x, 0.055, z);
    this.moveMarkerTimer = 0.34;
  }

  // ---- Combat Skills: Laser Pistol (Limited Charge) + Large Thermal Blade ----

  private performLaserPistolShot(): void {
    if (this.cooldowns.pistol > 0) return;

    if (this.pistolCharge <= 0) {
      // Unmistakable dry-fire click + draw Large Blade automatically so flow never stalls!
      this.cooldowns.pistol = 0.36;
      this.sound.playPistolEmpty();
      this.setActiveWeapon('blade');
      if (this.emptyClickNoticeCooldown <= 0) {
        this.emptyClickNoticeCooldown = 1.2;
        this.emitFloatingNumber(
          this.playerPos.x,
          2.25,
          this.playerPos.z,
          'CELL DRY — USE BLADE',
          'status',
        );
      }
      this.emitHud();
      return;
    }

    this.faceCursor();
    this.setActiveWeapon('pistol');
    this.pistolCharge -= 1;
    this.cooldowns.pistol = SKILLS.pistol.cooldown;
    this.playerPistolRecoil = 1.0;
    this.playerPistolHoldTimer = 2.0;

    this.sound.playLaserShot();

    const dirX = Math.sin(this.playerFacing);
    const dirZ = Math.cos(this.playerFacing);
    const speed = 34;

    // Crisp laser bolt beam from right-hand pistol muzzle
    const rightX = -Math.cos(this.playerFacing) * 0.28;
    const rightZ = Math.sin(this.playerFacing) * 0.28;
    const spawnX = this.playerPos.x + dirX * 0.95 + rightX;
    const spawnZ = this.playerPos.z + dirZ * 0.95 + rightZ;

    const bolt = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.09, 1.55),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
    );
    bolt.position.set(spawnX, 1.28, spawnZ);
    bolt.rotation.y = this.playerFacing;
    this.scene.add(bolt);

    // Subtle muzzle flash ring
    this.spawnMuzzleFlash(spawnX, 1.28, spawnZ);

    this.projectiles.push({
      mesh: bolt,
      x: spawnX,
      z: spawnZ,
      vx: dirX * speed,
      vz: dirZ * speed,
      life: 0.95,
      hitIds: new Set<number>(),
    });

    this.addCameraShake(0.06);

    // If that was the final charge, smoothly switch active blade ready after brief recoil
    if (this.pistolCharge === 0) {
      this.emitFloatingNumber(this.playerPos.x, 2.25, this.playerPos.z, 'PISTOL EMPTY', 'status');
    }
    this.emitHud();
  }

  private performBladeCleave(): void {
    if (this.cooldowns.blade > 0) return;

    this.setActiveWeapon('blade');

    if (this.settings.autoTarget && this.stalkers.length > 0) {
      let nearest: StalkerRuntime | null = null;
      let nearestDist = 3.4;
      for (const s of this.stalkers) {
        const d = distance2D(this.playerPos, s);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = s;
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

    const stage = this.playerComboStep;
    this.playerComboStep = (this.playerComboStep + 1) % 3;
    this.playerComboResetTimer = 1.25;
    this.playerSlashStage = stage;
    this.playerSlashDuration = stage === 2 ? 0.34 : 0.26;
    this.playerSlashTimer = this.playerSlashDuration;
    this.cooldowns.blade = stage === 2 ? SKILLS.blade.cooldown + 0.1 : SKILLS.blade.cooldown;

    this.sound.playBladeSwing(stage);
    this.spawnSlashArcEffect(this.playerPos.x, this.playerPos.z, this.playerFacing, stage);

    // Weighty lunge micro-step forward into the swing
    this.playerPos = resolveWorldObstacles(
      {
        x: this.playerPos.x + Math.sin(this.playerFacing) * (stage === 2 ? 0.36 : 0.22),
        z: this.playerPos.z + Math.cos(this.playerFacing) * (stage === 2 ? 0.36 : 0.22),
      },
      PLAYER_RADIUS,
      this.world.obstacles,
    );

    const baseDamage =
      stage === 2
        ? Math.round(this.computedStats.bladeDamage * 1.48)
        : this.computedStats.bladeDamage;
    const critChance = Math.min(0.85, this.computedStats.critChance + (stage === 2 ? 0.12 : 0));
    const cleaveRange = stage === 2 ? 3.55 : 3.25;
    let landedHit = false;

    for (const stalker of [...this.stalkers]) {
      if (isTargetInArc(this.playerPos, this.playerFacing, stalker, cleaveRange, Math.PI * 0.48)) {
        const roll = rollDamage(baseDamage, critChance);
        this.damageStalker(stalker, roll.amount, roll.isCrit, stage === 2 ? 6.4 : 4.2, 'blade');
        landedHit = true;
      }
    }

    if (landedHit) {
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + 8);
      // Heavy 3rd-hit greatsword finisher siphons +1 Laser Pistol charge on hit!
      if (stage === 2 && this.pistolCharge < this.pistolMaxCharge) {
        this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + 1);
        this.emitFloatingNumber(this.playerPos.x, 2.3, this.playerPos.z, '+1 CELL', 'charge');
      }
      this.addCameraShake(stage === 2 ? 0.24 : 0.12);
      if (!this.settings.reducedMotion) {
        this.hitStopTimer = stage === 2 ? 0.036 : 0.018;
      }
    }
  }

  private performThermalCyclone(): void {
    const def = SKILLS.cyclone;
    if (this.cooldowns.cyclone > 0 || this.playerEnergy < def.energyCost) return;

    this.setActiveWeapon('blade');
    this.playerEnergy -= def.energyCost;
    this.cooldowns.cyclone = def.cooldown;
    this.playerCycloneTimer = 0.42;

    this.sound.playCyclone();
    this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0xff7718, 4.7, 0.38);
    this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0xfcee0a, 3.4, 0.28);

    const cycloneDamage = Math.round(this.computedStats.bladeDamage * 1.65);
    const cycloneCrit = Math.min(0.85, this.computedStats.critChance + 0.08);
    let hits = 0;
    for (const s of [...this.stalkers]) {
      if (distance2D(this.playerPos, s) <= 4.75) {
        const roll = rollDamage(cycloneDamage, cycloneCrit);
        this.damageStalker(s, roll.amount, roll.isCrit, 8.2, 'blade');
        hits += 1;
      }
    }
    if (hits > 0 && this.pistolCharge < this.pistolMaxCharge) {
      this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + 1);
    }

    this.addCameraShake(0.28);
  }

  private performBlinkCleave(): void {
    const def = SKILLS.lunge;
    if (this.cooldowns.lunge > 0 || this.playerEnergy < def.energyCost) return;

    this.faceCursor();
    this.setActiveWeapon('blade');
    this.playerEnergy -= def.energyCost;
    this.cooldowns.lunge = def.cooldown;
    this.playerInvulnTimer = Math.max(this.playerInvulnTimer, 0.26);
    this.sound.playBlinkCleave();

    const startX = this.playerPos.x;
    const startZ = this.playerPos.z;
    const dirX = Math.sin(this.playerFacing);
    const dirZ = Math.cos(this.playerFacing);

    // Step along the dash path resolving obstacles cleanly
    let cur = { x: startX, z: startZ };
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const next = resolveWorldObstacles(
        { x: cur.x + dirX * (6.4 / steps), z: cur.z + dirZ * (6.4 / steps) },
        PLAYER_RADIUS,
        this.world.obstacles,
      );
      if (i % 2 === 0) {
        this.spawnAfterimage(next.x, next.z, this.playerFacing, 0xff8c24);
      }
      cur = next;
    }

    this.playerPos = cur;
    this.moveTarget = null;
    this.playerSlashStage = 2;
    this.playerSlashDuration = 0.28;
    this.playerSlashTimer = 0.28;
    this.spawnSlashArcEffect(cur.x, cur.z, this.playerFacing, 2);

    const segDx = cur.x - startX;
    const segDz = cur.z - startZ;
    const segLenSq = Math.max(0.001, segDx * segDx + segDz * segDz);
    const lungeDamage = Math.round(this.computedStats.bladeDamage * 1.9);
    const lungeCrit = Math.min(0.85, this.computedStats.critChance + 0.16);

    for (const s of [...this.stalkers]) {
      const t = Math.max(
        0,
        Math.min(1, ((s.x - startX) * segDx + (s.z - startZ) * segDz) / segLenSq),
      );
      const cx = startX + segDx * t;
      const cz = startZ + segDz * t;
      if (Math.hypot(s.x - cx, s.z - cz) <= 1.75) {
        const roll = rollDamage(lungeDamage, lungeCrit);
        this.damageStalker(s, roll.amount, roll.isCrit, 5.4, 'blade');
      }
    }

    this.addCameraShake(0.24);
  }

  private performThrusterDash(): void {
    if (this.cooldowns.dashCharges <= 0 || this.playerDashTimer > 0) return;

    this.cooldowns.dashCharges -= 1;
    if (this.cooldowns.dashRecharge <= 0) {
      this.cooldowns.dashRecharge = SKILLS.dash.cooldown;
    }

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

  // ---- Damage, Loot Drops & Monster Lifecycle ----

  private damageStalker(
    stalker: StalkerRuntime,
    amount: number,
    isCrit: boolean,
    knockbackSpeed: number,
    weapon: 'pistol' | 'blade',
  ): void {
    stalker.hp = Math.max(0, stalker.hp - amount);
    stalker.hitFlashTimer = this.settings.hitFlash ? 0.11 : 0;
    stalker.staggerTimer = 0.16;
    stalker.aggroed = true;
    if (stalker.state === 'idle') stalker.state = 'chase';
    this.lastInteractedEnemyId = stalker.id;

    // Alert nearby packmates (classic Path of Exile pack aggro!)
    for (const mate of this.stalkers) {
      if (!mate.aggroed && distance2D(stalker, mate) <= 7.5) {
        mate.aggroed = true;
        if (mate.state === 'idle') mate.state = 'chase';
      }
    }

    const dx = stalker.x - this.playerPos.x;
    const dz = stalker.z - this.playerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const kbResist = stalker.rarity === 'rare' ? 0.5 : 1.0;
    stalker.vx += (dx / len) * knockbackSpeed * kbResist;
    stalker.vz += (dz / len) * knockbackSpeed * kbResist;

    this.telemetry.totalDamageDealt += amount;
    this.telemetry.lastHitDamage = amount;
    this.telemetry.lastHitCrit = isCrit;
    this.recentDamage.push({ time: this.elapsedTime, amount });

    this.sound.playHit(isCrit, weapon);
    this.spawnHitSparks(
      stalker.x,
      1.05,
      stalker.z,
      isCrit ? 0xfcee0a : weapon === 'pistol' ? 0x00f0ff : 0xff8c24,
    );
    this.emitFloatingNumber(
      stalker.x + (Math.random() - 0.5) * 0.4,
      stalker.rarity === 'rare' ? 2.4 : 1.95,
      stalker.z,
      isCrit ? `${amount}!` : `${amount}`,
      isCrit ? 'crit' : 'normal',
    );

    if (stalker.hp <= 0) {
      this.killStalker(stalker);
    }
  }

  private killStalker(stalker: StalkerRuntime): void {
    this.scene.remove(stalker.rig.root);
    this.stalkers = this.stalkers.filter((item) => item.id !== stalker.id);
    if (this.attackTargetId === stalker.id) this.attackTargetId = null;
    if (this.hoveredEnemyId === stalker.id) this.hoveredEnemyId = null;

    this.telemetry.defeatedCount += 1;
    this.telemetry.activeEnemies = this.stalkers.length;

    // Refill PoE flasks on kills
    if (this.flasks.hpCharges < this.flasks.hpMaxCharges) this.flasks.hpCharges += 1;
    if (this.flasks.energyCharges < this.flasks.energyMaxCharges) this.flasks.energyCharges += 1;

    // Drop glowing PoE-style Energy Cell Pickup on the forest floor!
    if (stalker.rarity === 'rare' || this.pistolCharge < this.pistolMaxCharge || Math.random() < 0.65) {
      this.spawnEnergyCellPickup(stalker.x, stalker.z, stalker.rarity === 'rare' ? 5 : 3);
    }

    // Roll Path of Exile / Cyberpunk gear drops from defeated monsters
    const gearDrops: GearItem[] = [];
    if (stalker.rarity === 'rare') {
      gearDrops.push(rollMonsterLootDrop(stalker.level, 'rare'));
      gearDrops.push(rollMonsterLootDrop(stalker.level, 'rare'));
    } else if (Math.random() < 0.78) {
      gearDrops.push(rollMonsterLootDrop(stalker.level, 'normal'));
    }

    gearDrops.forEach((item, idx) => {
      const spreadAngle = Math.random() * Math.PI * 2 + idx * Math.PI;
      const spreadDist = 0.75 + idx * 0.55;
      const dropPos = resolveWorldObstacles(
        {
          x: stalker.x + Math.cos(spreadAngle) * spreadDist,
          z: stalker.z + Math.sin(spreadAngle) * spreadDist,
        },
        0.5,
        this.world.obstacles,
      );
      this.spawnGearPickup(dropPos.x, dropPos.z, item);
    });

    this.sound.playStalkerDeath();
    this.spawnDeathShatter(stalker.x, stalker.z, stalker.rarity === 'rare');
    this.addCameraShake(stalker.rarity === 'rare' ? 0.3 : 0.18);
    this.emitHud();
  }

  private spawnEnergyCellPickup(x: number, z: number, chargeAmount: number): void {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
    );
    core.position.y = 0.42;
    group.add(core);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 20),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    group.position.set(x, 0, z);
    this.scene.add(group);

    this.pickups.push({
      id: this.nextEntityId++,
      kind: 'cell',
      mesh: group,
      x,
      z,
      chargeAmount,
      age: 0,
    });
  }

  private spawnGearPickup(x: number, z: number, item: GearItem): void {
    const color = new THREE.Color(RARITY_COLORS[item.rarity]);
    const group = new THREE.Group();

    // Stylized floating gear data-case / cyber-module
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x161f29,
      metalness: 0.62,
      roughness: 0.32,
      emissive: color,
      emissiveIntensity: item.rarity === 'iconic' ? 0.65 : item.rarity === 'rare' ? 0.45 : 0.25,
    });
    const crate = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crateMat);
    crate.scale.set(1.15, 0.85, 1.15);
    crate.position.y = 0.48;
    group.add(crate);

    // Ground rarity halo
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.54, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: item.rarity === 'common' ? 0.48 : 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    // Path of Exile vertical rarity loot beam
    const beamHeight =
      item.rarity === 'iconic' ? 6.2 : item.rarity === 'rare' ? 4.8 : item.rarity === 'magic' ? 2.6 : 1.1;
    const beamRadius = item.rarity === 'iconic' ? 0.2 : item.rarity === 'rare' ? 0.16 : 0.11;
    const beamOpacity =
      item.rarity === 'iconic' ? 0.34 : item.rarity === 'rare' ? 0.26 : item.rarity === 'magic' ? 0.18 : 0.1;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(beamRadius * 0.55, beamRadius, beamHeight, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: beamOpacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = beamHeight * 0.5 + 0.04;
    group.add(beam);

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.sound.playLootDrop(item.rarity);

    this.pickups.push({
      id: this.nextEntityId++,
      kind: 'gear',
      mesh: group,
      x,
      z,
      item,
      age: 0,
    });
  }

  private damagePlayer(amount: number): void {
    if (!this.playerAlive || this.playerInvulnTimer > 0) return;

    const mitigated = Math.max(1, Math.round(amount * (1 - this.computedStats.damageReduction)));
    this.playerHp = Math.max(0, this.playerHp - mitigated);
    this.playerHitFlash = this.settings.hitFlash ? 0.15 : 0;
    this.sound.playPlayerHit();
    this.addCameraShake(0.25);
    this.emitFloatingNumber(this.playerPos.x, 2.2, this.playerPos.z, `-${mitigated}`, 'player-hit');

    if (this.playerHp <= 0) {
      this.playerAlive = false;
      this.moveTarget = null;
      this.attackTargetId = null;
      this.spawnRingEffect(this.playerPos.x, this.playerPos.z, 0xff2e4c, 3.0, 0.45);
      this.emitHud();
    }
  }

  // ---- Main Simulation Tick ----

  private readonly tick = (timestamp: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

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
    this.world.update(this.elapsedTime, rawDt);
    this.updateCooldowns(rawDt);
    this.updatePlayer(rawDt);
    this.updatePickups(rawDt);
    this.updateStalkers(rawDt);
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
    this.cooldowns.blade = Math.max(0, this.cooldowns.blade - dt);
    this.cooldowns.pistol = Math.max(0, this.cooldowns.pistol - dt);
    this.cooldowns.cyclone = Math.max(0, this.cooldowns.cyclone - dt);
    this.cooldowns.lunge = Math.max(0, this.cooldowns.lunge - dt);
    this.emptyClickNoticeCooldown = Math.max(0, this.emptyClickNoticeCooldown - dt);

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
      this.playerEnergy = Math.min(this.playerMaxEnergy, this.playerEnergy + dt * 9.5);

      // Standing near the Drop Pod recharges your Laser Pistol cells slowly!
      if (distance2D(this.playerPos, DROP_POD_POS) <= POD_RECHARGE_RADIUS) {
        if (this.pistolCharge < this.pistolMaxCharge) {
          this.podRechargeTimer += dt;
          if (this.podRechargeTimer >= 0.65) {
            this.podRechargeTimer = 0;
            this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + 1);
            this.sound.playCellRecharge();
            this.emitFloatingNumber(this.playerPos.x, 2.25, this.playerPos.z, '+1 POD CELL', 'charge');
          }
        }
      } else {
        this.podRechargeTimer = 0;
      }
    }

    if (this.playerComboResetTimer > 0) {
      this.playerComboResetTimer -= dt;
      if (this.playerComboResetTimer <= 0) {
        this.playerComboStep = 0;
      }
    }
  }

  private updatePlayer(dt: number): void {
    const smooth = (cur: number, target: number, rate: number) =>
      THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-rate * dt));

    if (!this.playerAlive) {
      this.playerRig.body.rotation.x = smooth(this.playerRig.body.rotation.x, -Math.PI / 2, 7);
      this.playerRig.body.position.y = smooth(this.playerRig.body.position.y, 0.2, 7);
      return;
    }

    this.playerRig.body.rotation.x = smooth(this.playerRig.body.rotation.x, 0, 12);
    this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);

    if (this.moveMarkerTimer > 0) {
      this.moveMarkerTimer -= dt;
      const mat = this.moveMarker.material as THREE.MeshBasicMaterial;
      const p = Math.max(0, this.moveMarkerTimer / 0.34);
      mat.opacity = p * 0.72;
      const s = 1 + (1 - p) * 0.85;
      this.moveMarker.scale.set(s, s, 1);
    }

    let moving = false;
    const moveSpeed = this.computedStats.moveSpeed;

    if (this.playerDashTimer > 0) {
      this.playerDashTimer -= dt;
      this.playerPos = resolveWorldObstacles(
        {
          x: this.playerPos.x + this.playerDashVelocity.x * dt,
          z: this.playerPos.z + this.playerDashVelocity.z * dt,
        },
        PLAYER_RADIUS,
        this.world.obstacles,
      );
      moving = true;
    } else {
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
        this.playerPos = resolveWorldObstacles(
          {
            x: this.playerPos.x + wasdX * moveSpeed * dt,
            z: this.playerPos.z + wasdZ * moveSpeed * dt,
          },
          PLAYER_RADIUS,
          this.world.obstacles,
        );
        this.moveTarget = null;
        this.attackTargetId = null;
        if (this.playerSlashTimer <= 0 && this.playerPistolRecoil <= 0.1) {
          this.playerFacing = Math.atan2(wasdX, wasdZ);
        }
        moving = true;
      } else if (this.settings.movementMode !== 'wasd') {
        if (this.lmbHeld && !this.keysDown.has('shift')) {
          if (this.attackTargetId !== null) {
            const target = this.stalkers.find((s) => s.id === this.attackTargetId);
            if (target) {
              this.moveTarget = { x: target.x, z: target.z };
            } else {
              this.attackTargetId = null;
            }
          } else {
            this.moveTarget = clampToArena({ x: this.cursorWorld.x, z: this.cursorWorld.z });
          }
        }

        if (this.attackTargetId !== null) {
          const target = this.stalkers.find((s) => s.id === this.attackTargetId);
          if (!target) {
            this.attackTargetId = null;
            this.moveTarget = null;
          } else {
            const dist = distance2D(this.playerPos, target);
            if (dist <= 2.95) {
              this.moveTarget = null;
              this.playerFacing = Math.atan2(
                target.x - this.playerPos.x,
                target.z - this.playerPos.z,
              );
              this.performBladeCleave();
            } else {
              this.moveTarget = { x: target.x, z: target.z };
            }
          }
        }

        if (this.moveTarget) {
          const dx = this.moveTarget.x - this.playerPos.x;
          const dz = this.moveTarget.z - this.playerPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.25) {
            const step = Math.min(dist, moveSpeed * dt);
            this.playerPos = resolveWorldObstacles(
              {
                x: this.playerPos.x + (dx / dist) * step,
                z: this.playerPos.z + (dz / dist) * step,
              },
              PLAYER_RADIUS,
              this.world.obstacles,
            );
            this.playerFacing = Math.atan2(dx, dz);
            moving = true;
          } else {
            this.moveTarget = null;
          }
        }
      }

      if (this.lmbHeld && (this.settings.movementMode === 'wasd' || this.keysDown.has('shift'))) {
        this.performBladeCleave();
      }
      if (this.rmbHeld) {
        this.performLaserPistolShot();
      }
    }

    // ---- Refined Procedural Skeletal Animation ----
    this.playerRig.root.position.set(this.playerPos.x, 0, this.playerPos.z);

    // Smooth yaw turn (unless Cyclone is spinning 360°)
    if (this.playerCycloneTimer > 0) {
      this.playerCycloneTimer = Math.max(0, this.playerCycloneTimer - dt);
      const p = 1 - this.playerCycloneTimer / 0.42;
      this.playerRig.root.rotation.y = this.playerFacing + p * Math.PI * 2;
    } else {
      const currentYaw = this.playerRig.root.rotation.y;
      let diff = this.playerFacing - currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRig.root.rotation.y = currentYaw + diff * Math.min(1, dt * 18);
    }

    // Blend idle <-> sprint smoothly
    this.playerMoveBlend = smooth(this.playerMoveBlend, moving ? 1 : 0, 14);
    if (moving) {
      this.playerWalkCycle += dt * 13.5;
    }

    const stride = Math.sin(this.playerWalkCycle) * 0.62 * this.playerMoveBlend;
    const bounce = Math.abs(Math.cos(this.playerWalkCycle)) * 0.075 * this.playerMoveBlend;
    const idleBreath = Math.sin(this.elapsedTime * 2.6) * 0.025 * (1 - this.playerMoveBlend);

    this.playerRig.leftLeg.rotation.x = stride;
    this.playerRig.rightLeg.rotation.x = -stride;
    this.playerRig.body.position.y = bounce + idleBreath;

    // Dash crouch lean vs. run lean vs. idle poise
    const dashLean = this.playerDashTimer > 0 ? 0.38 : 0.14 * this.playerMoveBlend;
    let targetTorsoX = dashLean;
    let targetTorsoY = Math.sin(this.playerWalkCycle) * 0.12 * this.playerMoveBlend;
    let targetLeftArmX = -stride * 0.72;
    let targetLeftArmY = 0;
    let targetRightArmX = stride * 0.52;
    let targetRightArmY = 0;
    let targetRightArmZ = 0;

    // Decay pistol recoil & hold timers
    if (this.playerPistolRecoil > 0) {
      this.playerPistolRecoil = Math.max(0, this.playerPistolRecoil - dt * 5.8);
    }
    if (this.playerPistolHoldTimer > 0) {
      this.playerPistolHoldTimer = Math.max(0, this.playerPistolHoldTimer - dt);
    }

    if (this.playerCycloneTimer > 0) {
      // Extended horizontal greatsword cyclone stance
      targetTorsoX = 0.24;
      targetRightArmX = -1.25;
      targetRightArmZ = -0.85;
      targetLeftArmX = -0.7;
    } else if (this.playerSlashTimer > 0) {
      // 3-Stage Refined Heavy Thermal Greatsword Animation (anticipation -> fast cleave -> follow-through)
      this.playerSlashTimer = Math.max(0, this.playerSlashTimer - dt);
      const rawT = 1 - this.playerSlashTimer / this.playerSlashDuration;
      // Ease-out snappy swing curve
      const swing = rawT < 0.22 ? (rawT / 0.22) * 0.15 : 0.15 + Math.pow((rawT - 0.22) / 0.78, 0.55) * 0.85;

      if (this.playerSlashStage === 0) {
        // Stage 0: Heavy Right-to-Left Forehand Cleave
        targetTorsoY = THREE.MathUtils.lerp(-0.62, 0.58, swing);
        targetTorsoX = 0.22;
        targetRightArmX = -1.05;
        targetRightArmY = THREE.MathUtils.lerp(-1.35, 1.45, swing);
        targetRightArmZ = -0.25;
        targetLeftArmX = -0.65;
      } else if (this.playerSlashStage === 1) {
        // Stage 1: Aggressive Backhand Return Cleave
        targetTorsoY = THREE.MathUtils.lerp(0.60, -0.58, swing);
        targetTorsoX = 0.20;
        targetRightArmX = -0.95;
        targetRightArmY = THREE.MathUtils.lerp(1.45, -1.35, swing);
        targetRightArmZ = 0.22;
        targetLeftArmX = -0.55;
      } else {
        // Stage 2: Heavy Overhead Thermal Slam
        targetTorsoX = THREE.MathUtils.lerp(-0.28, 0.42, swing);
        targetTorsoY = THREE.MathUtils.lerp(-0.2, 0.18, swing);
        targetRightArmX = THREE.MathUtils.lerp(-2.55, 0.35, swing);
        targetRightArmY = 0.08;
        targetLeftArmX = THREE.MathUtils.lerp(-1.6, -0.2, swing);
      }
    } else if (this.activeWeapon === 'pistol' && (this.playerPistolHoldTimer > 0 || this.playerPistolRecoil > 0)) {
      // Tactical Cyberpunk Laser Pistol Aim + Crisp Recoil Kick
      const kick = Math.sin(this.playerPistolRecoil * Math.PI) * 0.38;
      targetTorsoY = -0.24;
      targetRightArmX = -1.18 - kick;
      targetRightArmY = 0.14;
      targetLeftArmX = -0.62;
      targetLeftArmY = 0.28;
    } else if (this.activeWeapon === 'blade') {
      // Weighty ready stance carrying Large Thermal Greatsword at side-low angle
      targetRightArmX = -0.28 + stride * 0.25;
      targetRightArmZ = -0.14;
    }

    this.playerRig.torso.rotation.x = smooth(this.playerRig.torso.rotation.x, targetTorsoX, 20);
    this.playerRig.torso.rotation.y = smooth(this.playerRig.torso.rotation.y, targetTorsoY, 20);
    this.playerRig.leftArm.rotation.x = smooth(this.playerRig.leftArm.rotation.x, targetLeftArmX, 22);
    this.playerRig.leftArm.rotation.y = smooth(this.playerRig.leftArm.rotation.y, targetLeftArmY, 22);
    this.playerRig.rightArm.rotation.x = smooth(this.playerRig.rightArm.rotation.x, targetRightArmX, 26);
    this.playerRig.rightArm.rotation.y = smooth(this.playerRig.rightArm.rotation.y, targetRightArmY, 26);
    this.playerRig.rightArm.rotation.z = smooth(this.playerRig.rightArm.rotation.z, targetRightArmZ, 22);

    if (this.playerHitFlash > 0) {
      this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);
      for (const m of this.playerRig.hitFlashMaterials) {
        m.emissive.setHex(this.playerHitFlash > 0 ? 0xff2e4c : 0x000000);
        m.emissiveIntensity = this.playerHitFlash > 0 ? 0.85 : 0;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      const crystal = p.mesh.children[0];
      if (crystal) {
        crystal.rotation.y += dt * (p.kind === 'gear' ? 1.9 : 2.4);
        crystal.position.y = (p.kind === 'gear' ? 0.48 : 0.42) + Math.sin(this.elapsedTime * 3.2 + p.id) * 0.08;
      }

      if (this.playerAlive && distance2D(this.playerPos, p) <= 1.8) {
        this.collectPickupAtIndex(i);
      }
    }
  }

  private collectPickupAtIndex(index: number): void {
    const p = this.pickups[index];
    if (!p) return;

    if (p.kind === 'cell') {
      const amount = p.chargeAmount ?? 3;
      const added = Math.min(this.pistolMaxCharge - this.pistolCharge, amount);
      this.pistolCharge = Math.min(this.pistolMaxCharge, this.pistolCharge + amount);
      this.sound.playCellRecharge();
      this.spawnRingEffect(p.x, p.z, 0x00f0ff, 1.5, 0.25);
      this.emitFloatingNumber(
        this.playerPos.x,
        2.25,
        this.playerPos.z,
        added > 0 ? `+${added} PISTOL CHARGE` : 'CHARGE FULL',
        'charge',
      );
      this.scene.remove(p.mesh);
      this.pickups.splice(index, 1);
      this.emitHud();
      return;
    }

    if (p.item) {
      if (this.backpack.length >= MAX_BACKPACK_SLOTS) {
        if (this.emptyClickNoticeCooldown <= 0) {
          this.emptyClickNoticeCooldown = 1.4;
          this.emitFloatingNumber(this.playerPos.x, 2.35, this.playerPos.z, 'BACKPACK FULL [I]', 'status');
        }
        return;
      }
      this.backpack.push(p.item);
      this.unreadLootCount += 1;
      const hex = new THREE.Color(RARITY_COLORS[p.item.rarity]).getHex();
      this.sound.playEquip();
      this.spawnRingEffect(p.x, p.z, hex, 1.75, 0.28);
      this.emitFloatingNumber(
        this.playerPos.x,
        2.3,
        this.playerPos.z,
        `+ ${p.item.name.toUpperCase()}`,
        p.item.rarity === 'rare' || p.item.rarity === 'iconic' ? 'crit' : 'status',
      );
      this.scene.remove(p.mesh);
      this.pickups.splice(index, 1);
      this.callbacks.onInventoryChange?.(this.getInventorySnapshot());
      this.emitHud();
    }
  }

  private updateStalkers(dt: number): void {
    const smooth = (cur: number, target: number, rate: number) =>
      THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-rate * dt));

    for (const s of this.stalkers) {
      const isRare = s.rarity === 'rare';
      const chaseSpeed = isRare ? 4.85 : 4.6;
      const aggroRadius = 11.5;

      // Knockback velocity decay with obstacle sliding
      if (Math.hypot(s.vx, s.vz) > 0.05) {
        const next = resolveWorldObstacles(
          { x: s.x + s.vx * dt, z: s.z + s.vz * dt },
          STALKER_RADIUS,
          this.world.obstacles,
        );
        s.x = next.x;
        s.z = next.z;
        const drag = Math.exp(-9 * dt);
        s.vx *= drag;
        s.vz *= drag;
      }

      if (s.hitFlashTimer > 0) {
        s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
        for (const m of s.rig.hitFlashMaterials) {
          m.emissive.setHex(s.hitFlashTimer > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = s.hitFlashTimer > 0 ? 0.8 : 0;
        }
      }

      if (s.staggerTimer > 0) {
        s.staggerTimer = Math.max(0, s.staggerTimer - dt);
      }

      const distToPlayer = distance2D(s, this.playerPos);
      const angleToPlayer = Math.atan2(this.playerPos.x - s.x, this.playerPos.z - s.z);

      // Organic idle tail sway
      s.rig.tail.rotation.y = Math.sin(this.elapsedTime * 3.4 + s.id) * 0.36;
      s.rig.tail.rotation.x = Math.cos(this.elapsedTime * 2.1 + s.id) * 0.12;

      if (s.state === 'spawning') {
        s.stateTimer -= dt;
        const p = Math.min(1, 1 - s.stateTimer / 0.35);
        s.rig.body.scale.setScalar(0.2 + 0.8 * p);
        if (s.stateTimer <= 0) {
          s.rig.body.scale.setScalar(1);
          s.state = 'chase';
        }
      } else if (s.state === 'idle') {
        s.rig.telegraphMesh.visible = false;
        // Subtle predatory breathing & head scanning
        s.rig.body.position.y = Math.sin(this.elapsedTime * 2.6 + s.id) * 0.03;
        s.rig.head.rotation.y = Math.sin(this.elapsedTime * 1.1 + s.id * 2) * 0.32;
        s.rig.jaw.rotation.x = 0.06 + Math.sin(this.elapsedTime * 3 + s.id) * 0.04;

        if (this.playerAlive && distToPlayer <= aggroRadius) {
          s.aggroed = true;
          s.state = 'chase';
          // Pack aggro!
          for (const mate of this.stalkers) {
            if (!mate.aggroed && distance2D(s, mate) <= 7.5) {
              mate.aggroed = true;
              if (mate.state === 'idle') mate.state = 'chase';
            }
          }
        }
      } else if (!this.playerAlive) {
        s.rig.telegraphMesh.visible = false;
        s.state = 'idle';
      } else if (s.state === 'chase') {
        s.rig.telegraphMesh.visible = false;
        s.facing = angleToPlayer;
        s.rig.head.rotation.y = smooth(s.rig.head.rotation.y, 0, 10);

        const strikeRange = isRare ? 2.55 : 2.2;
        if (distToPlayer <= strikeRange) {
          s.state = 'windup';
          s.stateTimer = isRare ? 0.72 : 0.62;
          s.attackAngle = angleToPlayer;
          s.facing = angleToPlayer;
          this.sound.playStalkerTelegraph();
        } else {
          let dirX = (this.playerPos.x - s.x) / Math.max(0.01, distToPlayer);
          let dirZ = (this.playerPos.z - s.z) / Math.max(0.01, distToPlayer);

          // Separation steering among forest packmates
          for (const other of this.stalkers) {
            if (other.id === s.id) continue;
            const sx = s.x - other.x;
            const sz = s.z - other.z;
            const sd = Math.hypot(sx, sz);
            const minSep = STALKER_RADIUS * 2.5;
            if (sd > 0.001 && sd < minSep) {
              const push = ((minSep - sd) / minSep) * 1.5;
              dirX += (sx / sd) * push;
              dirZ += (sz / sd) * push;
            }
          }

          const len = Math.hypot(dirX, dirZ) || 1;
          const next = resolveWorldObstacles(
            { x: s.x + (dirX / len) * chaseSpeed * dt, z: s.z + (dirZ / len) * chaseSpeed * dt },
            STALKER_RADIUS,
            this.world.obstacles,
          );
          s.x = next.x;
          s.z = next.z;

          // Refined predatory gallop cycle
          s.walkCycle += dt * 11.5;
          const stride = Math.sin(s.walkCycle) * 0.58;
          s.rig.leftLeg.rotation.x = stride;
          s.rig.rightLeg.rotation.x = -stride;
          s.rig.leftArm.rotation.x = -stride * 0.7;
          s.rig.rightArm.rotation.x = stride * 0.7;
          s.rig.body.position.y = Math.abs(Math.cos(s.walkCycle)) * 0.08;
          s.rig.body.rotation.x = smooth(s.rig.body.rotation.x, 0.14 - s.staggerTimer * 1.4, 14);
          s.rig.jaw.rotation.x = smooth(s.rig.jaw.rotation.x, 0.14, 10);
        }
      } else if (s.state === 'windup') {
        s.stateTimer -= dt;
        const duration = isRare ? 0.72 : 0.62;
        const progress = Math.min(1, 1 - s.stateTimer / duration);
        s.facing = s.attackAngle;

        // Predatory coil crouch + raised slashing claws + snapping jaws open!
        s.rig.body.position.y = smooth(s.rig.body.position.y, -0.14 * progress, 14);
        s.rig.body.rotation.x = smooth(s.rig.body.rotation.x, -0.18 * progress, 14);
        s.rig.leftArm.rotation.x = smooth(s.rig.leftArm.rotation.x, -1.45 * progress, 16);
        s.rig.rightArm.rotation.x = smooth(s.rig.rightArm.rotation.x, -1.45 * progress, 16);
        s.rig.jaw.rotation.x = smooth(s.rig.jaw.rotation.x, 0.48 * progress, 16);

        s.rig.telegraphMesh.visible = true;
        const maxAlpha = this.settings.highContrastTelegraphs ? 0.58 : 0.36;
        s.rig.telegraphMat.opacity = 0.12 + progress * maxAlpha;
        const sc = 0.7 + progress * 0.3;
        s.rig.telegraphMesh.scale.set(sc, sc, 1);

        if (s.stateTimer <= 0) {
          s.rig.telegraphMesh.visible = false;
          s.state = 'recover';
          s.stateTimer = 0.52;

          // Explosive pounce lunge forward!
          const pounce = resolveWorldObstacles(
            {
              x: s.x + Math.sin(s.attackAngle) * 0.85,
              z: s.z + Math.cos(s.attackAngle) * 0.85,
            },
            STALKER_RADIUS,
            this.world.obstacles,
          );
          s.x = pounce.x;
          s.z = pounce.z;

          s.rig.leftArm.rotation.x = 0.65;
          s.rig.rightArm.rotation.x = 0.65;
          s.rig.jaw.rotation.x = 0.04;

          this.spawnSlashArcEffect(
            s.x,
            s.z,
            s.attackAngle,
            0,
            isRare ? 0xffaa1d : 0x05f5ad,
          );
          const hitRange = (isRare ? 3.2 : 2.7) + PLAYER_RADIUS * 0.4;
          if (isTargetInArc(s, s.attackAngle, this.playerPos, hitRange, Math.PI / 3)) {
            this.damagePlayer(isRare ? 22 : 13);
          }
        }
      } else if (s.state === 'recover') {
        s.stateTimer -= dt;
        s.rig.body.position.y = smooth(s.rig.body.position.y, 0, 10);
        s.rig.body.rotation.x = smooth(s.rig.body.rotation.x, 0.08, 10);
        s.rig.leftArm.rotation.x = smooth(s.rig.leftArm.rotation.x, 0, 10);
        s.rig.rightArm.rotation.x = smooth(s.rig.rightArm.rotation.x, 0, 10);
        if (s.stateTimer <= 0) {
          s.state = 'chase';
        }
      }

      const ringMat = s.rig.groundRing.material as THREE.MeshBasicMaterial;
      const isHovered = this.hoveredEnemyId === s.id;
      ringMat.color.setHex(isHovered ? 0x00e5ff : isRare ? 0xfcee0a : 0xff2e4c);
      ringMat.opacity = isHovered ? 0.92 : isRare ? 0.72 : 0.44;

      s.rig.root.position.set(s.x, 0, s.z);
      s.rig.root.rotation.y = s.facing;
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 1.28, p.z);

      let hitWall = false;
      for (const obs of this.world.obstacles) {
        if (obs.kind === 'pod' || obs.kind === 'rock') {
          if (distance2D(p, obs) <= obs.radius) {
            hitWall = true;
            break;
          }
        }
      }

      if (!hitWall) {
        for (const s of [...this.stalkers]) {
          if (p.hitIds.has(s.id)) continue;
          const hitRadius = (s.rarity === 'rare' ? 1.05 : 0.8) + 0.35;
          if (distance2D(p, s) <= hitRadius) {
            p.hitIds.add(s.id);
            const roll = rollDamage(
              this.computedStats.pistolDamage,
              Math.min(0.85, this.computedStats.critChance + 0.08),
            );
            this.damageStalker(s, roll.amount, roll.isCrit, 2.8, 'pistol');
            hitWall = true; // Crisp single-target laser impact
            break;
          }
        }
      }

      const outOfBounds = Math.abs(p.x) > 28 || Math.abs(p.z) > 28;
      if (p.life <= 0 || outOfBounds || hitWall) {
        this.spawnHitSparks(p.x, 1.2, p.z, 0x00f0ff);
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
    const lookAhead = this.settings.reducedMotion ? 0 : 0.085;
    const targetX = this.playerPos.x + (this.cursorWorld.x - this.playerPos.x) * lookAhead;
    const targetZ = this.playerPos.z + (this.cursorWorld.z - this.playerPos.z) * lookAhead;

    this.cameraTarget.x = THREE.MathUtils.lerp(this.cameraTarget.x, targetX, Math.min(1, dt * 8));
    this.cameraTarget.z = THREE.MathUtils.lerp(this.cameraTarget.z, targetZ, Math.min(1, dt * 8));

    const zoom = this.settings.cameraZoom;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      const mult = this.settings.reducedMotion ? 0 : this.settings.cameraShake;
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * mult * 1.3;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * mult * 0.9;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    }

    this.camera.position.set(
      this.cameraTarget.x + shakeX,
      16.4 * zoom + shakeY,
      this.cameraTarget.z + 13.6 * zoom,
    );
    this.camera.lookAt(this.cameraTarget.x, 0.6, this.cameraTarget.z);
  }

  private updateTelemetry(): void {
    const windowSeconds = 5;
    const cutoff = this.elapsedTime - windowSeconds;
    while (this.recentDamage.length > 0 && this.recentDamage[0].time < cutoff) {
      this.recentDamage.shift();
    }
    const sum = this.recentDamage.reduce((acc, r) => acc + r.amount, 0);
    this.telemetry.dps = Math.round(sum / windowSeconds);
    this.telemetry.activeEnemies = this.stalkers.length;
  }

  private addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.55, this.shakeIntensity + amount);
  }

  // ---- Crisp Visual Effects ----

  private spawnMuzzleFlash(x: number, y: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.95 });
    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mat);
    flash.position.set(x, y, z);
    this.scene.add(flash);
    this.effects.push({
      mesh: flash,
      age: 0,
      duration: 0.09,
      update: (t) => {
        flash.scale.setScalar(1 + t * 1.1);
        mat.opacity = 1 - t;
      },
    });
  }

  private spawnBeamEffect(x: number, z: number, colorHex: number): void {
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 7.2, 16, 1, true), beamMat);
    beam.position.set(x, 3.6, z);
    this.scene.add(beam);

    this.effects.push({
      mesh: beam,
      age: 0,
      duration: 0.45,
      update: (t) => {
        beamMat.opacity = (1 - t) * 0.45;
        const scale = 1 - t * 0.65;
        beam.scale.set(scale, 1, scale);
      },
    });
  }

  private spawnSlashArcEffect(
    x: number,
    z: number,
    facing: number,
    stage: number,
    overrideColor?: number,
  ): void {
    // Glowing superheated thermal amber-orange blade arc (golden on 3rd finisher!)
    const color = overrideColor ?? (stage === 2 ? 0xfcee0a : 0xff7b1a);
    const arcMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const radius = stage === 2 ? 3.25 : 2.85;
    const arcGeo = new THREE.RingGeometry(
      radius - 0.65,
      radius,
      24,
      1,
      -Math.PI * 0.4,
      Math.PI * 0.8,
    );
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.rotation.x = -Math.PI / 2;
    arc.rotation.z = -Math.PI / 2 + facing;
    arc.position.set(x, 1.1, z);
    this.scene.add(arc);

    this.effects.push({
      mesh: arc,
      age: 0,
      duration: 0.22,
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
      opacity: 0.78,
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
        mat.opacity = (1 - t) * 0.78;
      },
    });
  }

  private spawnAfterimage(x: number, z: number, facing: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.72, 8), mat);
    ghost.position.set(x, 0.9, z);
    ghost.rotation.y = facing;
    this.scene.add(ghost);

    this.effects.push({
      mesh: ghost,
      age: 0,
      duration: 0.26,
      update: (t) => {
        mat.opacity = (1 - t) * 0.34;
      },
    });
  }

  private spawnHitSparks(x: number, y: number, z: number, colorHex: number): void {
    const count = this.settings.quality === 'low' ? 4 : 7;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const spark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.2), mat);
      spark.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.2 + Math.random() * 5.0;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;
      let vy = 2.0 + Math.random() * 2.8;
      spark.rotation.y = -angle;
      this.scene.add(spark);

      this.effects.push({
        mesh: spark,
        age: 0,
        duration: 0.24,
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

  private spawnDeathShatter(x: number, z: number, isRare: boolean): void {
    const count = this.settings.quality === 'low' ? 6 : 11;
    this.spawnRingEffect(x, z, isRare ? 0xfcee0a : 0x05f5ad, isRare ? 3.0 : 2.1, 0.34);

    for (let i = 0; i < count; i++) {
      const color = i % 3 === 0 ? (isRare ? 0xffb01f : 0x05f5ad) : 0x1a2426;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: i % 3 === 0 ? color : 0x000000,
        emissiveIntensity: i % 3 === 0 ? 1.4 : 0,
        transparent: true,
        opacity: 1,
      });
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat);
      shard.position.set(x, 0.7 + Math.random() * 0.7, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 2.6 + Math.random() * 4.2;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;
      let vy = 2.8 + Math.random() * 3.0;
      this.scene.add(shard);

      this.effects.push({
        mesh: shard,
        age: 0,
        duration: 0.65,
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
    const enemies: EnemyHudSnapshot[] = this.stalkers.map((s) => {
      const pos = this.projectWorldToScreen(s.x, s.rarity === 'rare' ? 2.45 : 1.95, s.z);
      return {
        id: s.id,
        name: s.name,
        level: s.level,
        rarity: s.rarity,
        modifier: s.modifier,
        hp: s.hp,
        maxHp: s.maxHp,
        state: s.state,
        worldX: s.x,
        worldZ: s.z,
        screenX: pos.x,
        screenY: pos.y,
        visible: pos.visible,
        hovered: this.hoveredEnemyId === s.id,
      };
    });

    const pickups: LootPickupSnapshot[] = this.pickups.map((p) => {
      const pos = this.projectWorldToScreen(p.x, p.kind === 'gear' ? 1.15 : 0.85, p.z);
      return {
        id: p.id,
        kind: p.kind,
        label:
          p.kind === 'cell'
            ? `ENERGY CELL +${p.chargeAmount ?? 0}`
            : (p.item?.name.toUpperCase() ?? 'CYBER GEAR'),
        rarity: p.item?.rarity,
        slotLabel: p.item ? SLOT_LABELS[p.item.slot] : undefined,
        worldX: p.x,
        worldZ: p.z,
        screenX: pos.x,
        screenY: pos.y,
        visible: pos.visible,
      };
    });

    const targetId = this.hoveredEnemyId ?? this.lastInteractedEnemyId;
    const targetEnemy =
      enemies.find((e) => e.id === targetId) ??
      enemies.find((e) => e.state !== 'idle') ??
      null;

    this.callbacks.onHudUpdate({
      zoneName: 'SECTOR 01 // VERDANT DROPZONE',
      hp: Math.round(this.playerHp),
      maxHp: this.playerMaxHp,
      energy: Math.round(this.playerEnergy),
      maxEnergy: this.playerMaxEnergy,
      pistolCharge: this.pistolCharge,
      pistolMaxCharge: this.pistolMaxCharge,
      activeWeapon: this.activeWeapon,
      nearDropPod: distance2D(this.playerPos, DROP_POD_POS) <= POD_RECHARGE_RADIUS,
      alive: this.playerAlive,
      bagCount: this.backpack.length,
      unreadLootCount: this.unreadLootCount,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerFacing: this.playerFacing,
      cooldowns: { ...this.cooldowns },
      flasks: { ...this.flasks },
      telemetry: { ...this.telemetry },
      fps: this.currentFps,
      targetEnemy,
      enemies,
      pickups,
    });
  }
}
