import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CubeRotationMove } from './automata';

const CUBIE_SIZE = 0.94;
const CUBIE_SPACING = 1.015;
const DEFAULT_CAMERA_POS = new THREE.Vector3(4.2, 3.35, 4.75);
const DEFAULT_TARGET = new THREE.Vector3(0, -0.05, 0);

const MOVE_SPECS: Record<
  CubeRotationMove,
  { axis: 'x' | 'y' | 'z'; layer: 1 | -1; angle: number }
> = {
  U2: { axis: 'y', layer: 1, angle: -Math.PI },
  R2: { axis: 'x', layer: 1, angle: -Math.PI },
  F2: { axis: 'z', layer: 1, angle: -Math.PI },
  L2: { axis: 'x', layer: -1, angle: Math.PI },
  D2: { axis: 'y', layer: -1, angle: Math.PI },
  B2: { axis: 'z', layer: -1, angle: Math.PI },
  U: { axis: 'y', layer: 1, angle: -Math.PI / 2 },
  "U'": { axis: 'y', layer: 1, angle: Math.PI / 2 },
  D: { axis: 'y', layer: -1, angle: Math.PI / 2 },
  "D'": { axis: 'y', layer: -1, angle: -Math.PI / 2 },
  R: { axis: 'x', layer: 1, angle: -Math.PI / 2 },
  "R'": { axis: 'x', layer: 1, angle: Math.PI / 2 },
  L: { axis: 'x', layer: -1, angle: Math.PI / 2 },
  "L'": { axis: 'x', layer: -1, angle: -Math.PI / 2 },
  F: { axis: 'z', layer: 1, angle: -Math.PI / 2 },
  "F'": { axis: 'z', layer: 1, angle: Math.PI / 2 },
  B: { axis: 'z', layer: -1, angle: Math.PI / 2 },
  "B'": { axis: 'z', layer: -1, angle: -Math.PI / 2 },
};

// Pre-allocated math helpers (zero GC inside animation frames)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();

export interface QueuedMove {
  move: CubeRotationMove;
  durationMs: number;
  tag?: 'manual' | 'scramble' | 'solve';
  stepIndex?: number;
}

export interface RubikSceneCallbacks {
  onMoveStart?: (item: QueuedMove) => void;
  onMoveComplete?: (item: QueuedMove) => void;
  onQueueEmpty?: () => void;
  onContextLost?: (lost: boolean) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function createStickerGeometry(): THREE.ExtrudeGeometry {
  const size = 0.76;
  const radius = 0.085;
  const half = size / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(0.8, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RubikScene {
  private container: HTMLElement;
  private callbacks: RubikSceneCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private cubeGroup: THREE.Group;
  private pivotGroup: THREE.Group;
  private cubies: THREE.Group[] = [];

  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableTextures: THREE.Texture[] = [];

  private moveQueue: QueuedMove[] = [];
  private activeMove: {
    item: QueuedMove;
    axis: 'x' | 'y' | 'z';
    targetAngle: number;
    startTime: number;
    affected: THREE.Group[];
  } | null = null;

  private cameraResetting = false;
  private lastTickTime = performance.now();

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement, callbacks: RubikSceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f17);
    this.scene.fog = new THREE.FogExp2(0x0b0f17, 0.028);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposableTextures.push(envTex);
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    this.camera.position.copy(DEFAULT_CAMERA_POS);
    this.camera.lookAt(DEFAULT_TARGET);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 12.5;
    this.controls.rotateSpeed = 0.85;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraResetting = false;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this.setupLighting();
    this.setupGroundShadow();

    this.cubeGroup = new THREE.Group();
    this.pivotGroup = new THREE.Group();
    this.cubeGroup.add(this.pivotGroup);
    this.scene.add(this.cubeGroup);

    this.buildRubiksCube();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.(true);
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextLost?.(false);
      this.requestRender();
    };
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLostBound,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound,
    );

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(container);

    this.requestRender();
  }

  private setupLighting(): void {
    // Cool sky / deep slate ground hemisphere fill
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x111827, 0.85);
    hemiLight.position.set(0, 12, 0);
    this.scene.add(hemiLight);

    // Warm primary key light
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.0);
    keyLight.position.set(5.5, 8.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    const d = 3.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Crisp cool rim light from back-left
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
    rimLight.position.set(-6, 4.5, -6);
    this.scene.add(rimLight);

    // Subtle under-fill to keep bottom yellow stickers readable when orbiting
    const underLight = new THREE.DirectionalLight(0xe2e8f0, 0.45);
    underLight.position.set(-2, -6, 3);
    this.scene.add(underLight);
  }

  private setupGroundShadow(): void {
    const shadowTex = createContactShadowTexture();
    this.disposableTextures.push(shadowTex);

    const shadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.disposableGeometries.push(shadowGeo);
    this.disposableMaterials.push(shadowMat);

    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.28;
    this.scene.add(shadowPlane);

    // Subtle precision hairline ring around the contact shadow
    const ringGeo = new THREE.RingGeometry(2.12, 2.145, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposableGeometries.push(ringGeo);
    this.disposableMaterials.push(ringMat);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -2.275;
    this.scene.add(ring);
  }

  private buildRubiksCube(): void {
    // 1. Internal metallic mechanical core (sphere + 3 axial shafts)
    const coreGroup = new THREE.Group();
    const coreSphereGeo = new THREE.SphereGeometry(0.66, 24, 24);
    const coreAxleGeo = new THREE.CylinderGeometry(0.13, 0.13, 2.05, 16);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.88,
      roughness: 0.22,
    });
    this.disposableGeometries.push(coreSphereGeo, coreAxleGeo);
    this.disposableMaterials.push(coreMat);

    const coreSphere = new THREE.Mesh(coreSphereGeo, coreMat);
    coreGroup.add(coreSphere);

    const axleY = new THREE.Mesh(coreAxleGeo, coreMat);
    const axleX = new THREE.Mesh(coreAxleGeo, coreMat);
    axleX.rotation.z = Math.PI / 2;
    const axleZ = new THREE.Mesh(coreAxleGeo, coreMat);
    axleZ.rotation.x = Math.PI / 2;
    coreGroup.add(axleY, axleX, axleZ);
    this.cubeGroup.add(coreGroup);

    // 2. Shared geometries & materials for 26 cubies
    const bodyGeo = new RoundedBoxGeometry(
      CUBIE_SIZE,
      CUBIE_SIZE,
      CUBIE_SIZE,
      4,
      0.085,
    );
    const stickerGeo = createStickerGeometry();
    this.disposableGeometries.push(bodyGeo, stickerGeo);

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x151922,
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.15,
      clearcoatRoughness: 0.35,
    });
    this.disposableMaterials.push(bodyMat);

    const makeStickerMat = (hex: number) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.16,
        metalness: 0.02,
        clearcoat: 0.78,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.15,
      });
      this.disposableMaterials.push(mat);
      return mat;
    };

    const stickerMats = {
      up: makeStickerMat(0xf8fafc), // +Y White
      down: makeStickerMat(0xfacc15), // -Y Yellow
      right: makeStickerMat(0xdc2626), // +X Red
      left: makeStickerMat(0xea580c), // -X Orange
      front: makeStickerMat(0x16a34a), // +Z Green
      back: makeStickerMat(0x2563eb), // -Z Blue
    };

    const stickerOffset = CUBIE_SIZE / 2 + 0.002;

    for (let ix = -1; ix <= 1; ix++) {
      for (let iy = -1; iy <= 1; iy++) {
        for (let iz = -1; iz <= 1; iz++) {
          if (ix === 0 && iy === 0 && iz === 0) continue;

          const cubie = new THREE.Group();
          const homePos = new THREE.Vector3(
            ix * CUBIE_SPACING,
            iy * CUBIE_SPACING,
            iz * CUBIE_SPACING,
          );
          cubie.position.copy(homePos);
          cubie.userData.homePos = homePos;

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.castShadow = !this.isSoftwareGl;
          bodyMesh.receiveShadow = !this.isSoftwareGl;
          cubie.add(bodyMesh);

          // Add exterior beveled sticker plates
          if (iy === 1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.up);
            tile.position.y = stickerOffset;
            tile.rotation.x = -Math.PI / 2;
            cubie.add(tile);
          }
          if (iy === -1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.down);
            tile.position.y = -stickerOffset;
            tile.rotation.x = Math.PI / 2;
            cubie.add(tile);
          }
          if (ix === 1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.right);
            tile.position.x = stickerOffset;
            tile.rotation.y = Math.PI / 2;
            cubie.add(tile);
          }
          if (ix === -1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.left);
            tile.position.x = -stickerOffset;
            tile.rotation.y = -Math.PI / 2;
            cubie.add(tile);
          }
          if (iz === 1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.front);
            tile.position.z = stickerOffset;
            cubie.add(tile);
          }
          if (iz === -1) {
            const tile = new THREE.Mesh(stickerGeo, stickerMats.back);
            tile.position.z = -stickerOffset;
            tile.rotation.y = Math.PI;
            cubie.add(tile);
          }

          this.cubeGroup.add(cubie);
          this.cubies.push(cubie);
        }
      }
    }
  }

  public enqueueMove(item: QueuedMove): void {
    if (this.disposed) return;
    this.moveQueue.push(item);
    if (!this.activeMove) {
      this.startNextMove();
    }
    this.requestRender();
  }

  public enqueueMoves(items: QueuedMove[]): void {
    if (this.disposed || items.length === 0) return;
    this.moveQueue.push(...items);
    if (!this.activeMove) {
      this.startNextMove();
    }
    this.requestRender();
  }

  public resetCamera(): void {
    if (this.disposed) return;
    this.cameraResetting = true;
    this.requestRender();
  }

  public resetCube(): void {
    if (this.disposed) return;
    this.moveQueue = [];

    if (this.activeMove) {
      for (const cubie of this.activeMove.affected) {
        this.cubeGroup.attach(cubie);
      }
      this.activeMove = null;
    }

    this.pivotGroup.rotation.set(0, 0, 0);
    this.pivotGroup.updateMatrixWorld(true);

    for (const cubie of this.cubies) {
      const homePos = cubie.userData.homePos as THREE.Vector3 | undefined;
      if (homePos) {
        cubie.position.copy(homePos);
      }
      cubie.quaternion.identity();
      cubie.updateMatrix();
    }

    this.requestRender();
  }

  private startNextMove(): void {
    const next = this.moveQueue.shift();
    if (!next) {
      this.callbacks.onQueueEmpty?.();
      return;
    }

    const spec = MOVE_SPECS[next.move];
    const axis = spec.axis;
    const targetAngle = spec.angle;

    this.pivotGroup.rotation.set(0, 0, 0);
    this.pivotGroup.updateMatrixWorld(true);

    const affected = this.cubies.filter((cubie) => {
      const coord = Math.round(cubie.position[axis] / CUBIE_SPACING);
      return coord === spec.layer;
    });

    for (const cubie of affected) {
      this.pivotGroup.attach(cubie);
    }

    this.activeMove = {
      item: next,
      axis,
      targetAngle,
      startTime: performance.now(),
      affected,
    };

    this.callbacks.onMoveStart?.(next);
  }

  private finishActiveMove(): void {
    if (!this.activeMove) return;
    const { item, axis, targetAngle, affected } = this.activeMove;

    this.pivotGroup.rotation[axis] = targetAngle;
    this.pivotGroup.updateMatrixWorld(true);

    for (const cubie of affected) {
      this.cubeGroup.attach(cubie);

      // Snap position to exact grid coordinates to eliminate floating-point drift
      cubie.position.set(
        Math.round(cubie.position.x / CUBIE_SPACING) * CUBIE_SPACING,
        Math.round(cubie.position.y / CUBIE_SPACING) * CUBIE_SPACING,
        Math.round(cubie.position.z / CUBIE_SPACING) * CUBIE_SPACING,
      );

      // Snap rotation matrix entries to exact orthogonal {-1, 0, 1}
      _mat4.makeRotationFromQuaternion(cubie.quaternion);
      const e = _mat4.elements;
      e[0] = Math.round(e[0]);
      e[1] = Math.round(e[1]);
      e[2] = Math.round(e[2]);
      e[4] = Math.round(e[4]);
      e[5] = Math.round(e[5]);
      e[6] = Math.round(e[6]);
      e[8] = Math.round(e[8]);
      e[9] = Math.round(e[9]);
      e[10] = Math.round(e[10]);
      cubie.quaternion.setFromRotationMatrix(_mat4);
      cubie.updateMatrix();
    }

    this.pivotGroup.rotation.set(0, 0, 0);
    this.activeMove = null;

    this.callbacks.onMoveComplete?.(item);
    this.startNextMove();
  }

  private stepScene(now: number): boolean {
    const dt = Math.min((now - this.lastTickTime) / 1000, 0.05);
    this.lastTickTime = now;

    let needsMoreFrames = false;

    // 1. Advance active layer rotation
    if (this.activeMove) {
      const elapsed = now - this.activeMove.startTime;
      const progress = Math.min(1, elapsed / this.activeMove.item.durationMs);
      const eased = easeInOutCubic(progress);

      this.pivotGroup.rotation[this.activeMove.axis] =
        this.activeMove.targetAngle * eased;

      if (progress >= 1) {
        this.finishActiveMove();
      }
      if (this.activeMove || this.moveQueue.length > 0) {
        needsMoreFrames = true;
      }
    }

    // 2. Smooth exponential camera reset
    if (this.cameraResetting) {
      const lambda = 9;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        DEFAULT_CAMERA_POS.x,
        lambda,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        DEFAULT_CAMERA_POS.y,
        lambda,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        DEFAULT_CAMERA_POS.z,
        lambda,
        dt,
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        DEFAULT_TARGET.x,
        lambda,
        dt,
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        DEFAULT_TARGET.y,
        lambda,
        dt,
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        DEFAULT_TARGET.z,
        lambda,
        dt,
      );

      if (
        _vec3.copy(this.camera.position).distanceTo(DEFAULT_CAMERA_POS) < 0.015
      ) {
        this.camera.position.copy(DEFAULT_CAMERA_POS);
        this.controls.target.copy(DEFAULT_TARGET);
        this.cameraResetting = false;
      } else {
        needsMoreFrames = true;
      }
    }

    // 3. Advance OrbitControls damping
    const controlsChanged = this.controls.update();
    if (controlsChanged && this.controls.enableDamping) {
      needsMoreFrames = true;
    }

    return needsMoreFrames;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : null;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const keepAnimating = this.stepScene(performance.now());
      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (keepAnimating || this.renderDirty) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 100);
    const height = Math.max(this.container.clientHeight, 100);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver.disconnect();
    this.controls.dispose();

    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLostBound,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound,
    );

    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    for (const tex of this.disposableTextures) tex.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
