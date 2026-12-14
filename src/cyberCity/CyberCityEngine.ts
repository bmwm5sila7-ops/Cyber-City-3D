import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createProceduralTextures } from './textures';
import { buildCyberCity } from './cityBuilder';
import { createTrafficSystem } from './trafficSystem';
import { CyberAudioEngine } from './audio';
import {
  DISTRICTS,
  DistrictId,
  EngineTelemetry,
  LandmarkInfo,
  QualityPreference,
  ResolvedQuality,
  TimeMode,
} from './types';

export interface EngineCallbacks {
  onTelemetry: (telemetry: EngineTelemetry) => void;
  onSelectLandmark: (landmark: LandmarkInfo | null) => void;
  onContextLost: (lost: boolean) => void;
}

const NIGHT_SKY = new THREE.Color(0x040712);
const DAY_SKY = new THREE.Color(0x9ec5e6);
const NIGHT_FOG = new THREE.Color(0x060b1d);
const DAY_FOG = new THREE.Color(0xb6d4ec);

const MOON_COLOR = new THREE.Color(0x88b4ff);
const SUN_COLOR = new THREE.Color(0xfff1d6);

const NIGHT_HEMI_SKY = new THREE.Color(0x1e3a6e);
const DAY_HEMI_SKY = new THREE.Color(0xdbeafe);
const NIGHT_HEMI_GND = new THREE.Color(0x070a14);
const DAY_HEMI_GND = new THREE.Color(0x475569);

export class CyberCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRT: THREE.WebGLRenderTarget;

  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private textures: ReturnType<typeof createProceduralTextures>;
  private city: ReturnType<typeof buildCyberCity>;
  private traffic: ReturnType<typeof createTrafficSystem>;
  private audio: CyberAudioEngine;

  private particles: THREE.Points;
  private particleCountMax = 1400;
  private particlePositions: Float32Array;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private pointerNDC = new THREE.Vector2();

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Camera transition state
  private transitionActive = false;
  private desiredCamPos = new THREE.Vector3(108, 66, 118);
  private desiredTarget = new THREE.Vector3(0, 12, 0);

  // Day/Night smooth blend state (1 = night, 0 = day)
  private timeMode: TimeMode = 'night';
  private nightFactor = 1;

  // Performance & quality optimization state
  private qualityPref: QualityPreference = 'auto';
  private resolvedQuality: ResolvedQuality = 'high';
  private fpsSamples: number[] = [];
  private lastTelemetryTime = 0;
  private lowFpsStreak = 0;
  private highFpsStreak = 0;
  private autoRotate = false;

  // Reusable scratch vectors (zero GC in loop)
  private _tempColor = new THREE.Color();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = CyberCityEngine.detectSoftwareWebGL();
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || navigator.maxTouchPoints > 0);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer setup with Software-WebGL guard & ACESFilmic pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);

    container.appendChild(this.renderer.domElement);

    // 2. Scene, Fog & Studio Environment Reflection (RoomEnvironment)
    this.scene = new THREE.Scene();
    this.scene.background = NIGHT_SKY.clone();
    this.fog = new THREE.FogExp2(NIGHT_FOG.getHex(), 0.0042);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // 3. Camera & Touch-Friendly OrbitControls
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.5, 650);
    this.camera.position.copy(this.desiredCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.desiredTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 0.95;
    this.controls.panSpeed = 0.8;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 240;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Yield scripted camera transition immediately when user interacts
    this.controls.addEventListener('start', () => {
      this.transitionActive = false;
    });

    // 4. Lighting Rig (Warm/Cool Key + Fill + Hemisphere)
    this.hemiLight = new THREE.HemisphereLight(
      NIGHT_HEMI_SKY.getHex(),
      NIGHT_HEMI_GND.getHex(),
      0.85
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(MOON_COLOR.getHex(), 1.25);
    this.keyLight.position.set(75, 110, 65);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 320;
    const d = 105;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x22d3ee, 0.55);
    this.fillLight.position.set(-70, 48, -60);
    this.scene.add(this.fillLight);

    // 5. Procedural Textures, City Geometry & Traffic
    this.textures = createProceduralTextures(this.renderer);
    this.city = buildCyberCity(this.scene, this.textures, this.isSoftwareGl);
    this.traffic = createTrafficSystem(this.scene);
    this.audio = new CyberAudioEngine();

    // 6. Atmospheric Neon Rain / Energy Motes
    const pGeo = new THREE.BufferGeometry();
    this.particlePositions = new Float32Array(this.particleCountMax * 3);
    for (let i = 0; i < this.particleCountMax; i++) {
      this.particlePositions[i * 3] = (Math.random() - 0.5) * 200;
      this.particlePositions[i * 3 + 1] = Math.random() * 88;
      this.particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 200;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.9,
      map: this.textures.particleMap,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(pGeo, pMat);
    this.scene.add(this.particles);

    // 7. Post-Processing Bloom (GPU only)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.52,
        0.42,
        0.82
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // 8. Pick initial hardware-aware quality tier
    const initialTier = this.detectInitialQuality();
    this.applyQualityTier(initialTier);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 9. Bind DOM listeners
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Start loop
    this.tick();
  }

  private static detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private detectInitialQuality(): ResolvedQuality {
    if (this.isSoftwareGl) return 'low';
    const cores = navigator.hardwareConcurrency || 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
    if (this.isMobileDevice) {
      return cores >= 6 && mem >= 6 ? 'medium' : 'low';
    }
    if (cores <= 2 || mem <= 2) return 'medium';
    return 'high';
  }

  private applyQualityTier(tier: ResolvedQuality) {
    this.resolvedQuality = tier;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.particles.geometry.setDrawRange(0, 450);
      this.traffic.setActiveFraction(1.0);
    } else if (tier === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      if (this.bloomPass) this.bloomPass.enabled = true;
      this.particles.geometry.setDrawRange(0, this.particleCountMax);
      this.traffic.setActiveFraction(1.0);
    } else if (tier === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      if (this.bloomPass) this.bloomPass.enabled = !this.isMobileDevice;
      this.particles.geometry.setDrawRange(0, Math.floor(this.particleCountMax * 0.65));
      this.traffic.setActiveFraction(0.75);
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.particles.geometry.setDrawRange(0, Math.floor(this.particleCountMax * 0.35));
      this.traffic.setActiveFraction(0.5);
    }

    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        tier === 'high' ? width : width * 0.5,
        tier === 'high' ? height : height * 0.5
      );
    }
  }

  public setDistrict(districtId: DistrictId) {
    const preset = DISTRICTS.find((d) => d.id === districtId);
    if (!preset) return;
    this.desiredCamPos.set(...preset.cameraPos);
    this.desiredTarget.set(...preset.target);
    this.transitionActive = true;
    this.audio.playChime(540);
  }

  public focusLandmark(landmark: LandmarkInfo) {
    this.desiredCamPos.set(...landmark.focusPos);
    this.desiredTarget.set(...landmark.focusTarget);
    this.transitionActive = true;
    this.audio.playChime(680);
  }

  public setTimeMode(mode: TimeMode) {
    this.timeMode = mode;
    this.audio.playChime(mode === 'day' ? 720 : 420);
  }

  public setTrafficEnabled(enabled: boolean) {
    this.traffic.setEnabled(enabled);
    this.audio.playChime(enabled ? 580 : 380);
  }

  public setTrafficSpeed(mult: number) {
    this.traffic.setSpeedMultiplier(mult);
  }

  public setQualityPreference(pref: QualityPreference) {
    this.qualityPref = pref;
    this.lowFpsStreak = 0;
    this.highFpsStreak = 0;
    if (pref === 'auto') {
      this.applyQualityTier(this.detectInitialQuality());
    } else {
      this.applyQualityTier(pref);
    }
    this.audio.playChime(500);
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.7;
  }

  public async toggleAudio(next: boolean): Promise<boolean> {
    return this.audio.setEnabled(next);
  }

  public resetCamera() {
    this.setDistrict('panorama');
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return; // Was dragging/orbiting, ignore click

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.city.landmarkHitTargets, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.landmarkId as string | undefined;
      if (id && this.city.landmarks[id]) {
        const lm = this.city.landmarks[id];
        this.callbacks.onSelectLandmark(lm);
        this.focusLandmark(lm);
        return;
      }
    }
    this.callbacks.onSelectLandmark(null);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
    this.tick();
  };

  private updateAtmosphereAndLighting(delta: number, elapsed: number) {
    const targetNight = this.timeMode === 'night' ? 1 : 0;
    this.nightFactor = THREE.MathUtils.damp(this.nightFactor, targetNight, 3.2, delta);
    const nf = this.nightFactor;

    // Sky & Fog colors
    this._tempColor.copy(DAY_SKY).lerp(NIGHT_SKY, nf);
    (this.scene.background as THREE.Color).copy(this._tempColor);

    this._tempColor.copy(DAY_FOG).lerp(NIGHT_FOG, nf);
    this.fog.color.copy(this._tempColor);
    this.fog.density = THREE.MathUtils.lerp(0.0024, 0.0044, nf);

    // Key Sun / Moon Light
    this._tempColor.copy(SUN_COLOR).lerp(MOON_COLOR, nf);
    this.keyLight.color.copy(this._tempColor);
    this.keyLight.intensity = THREE.MathUtils.lerp(2.4, 1.25, nf);
    this.keyLight.position.set(
      THREE.MathUtils.lerp(90, 75, nf),
      THREE.MathUtils.lerp(130, 110, nf),
      THREE.MathUtils.lerp(80, 65, nf)
    );

    // Hemisphere Sky/Ground Fill
    this._tempColor.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, nf);
    this.hemiLight.color.copy(this._tempColor);
    this._tempColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, nf);
    this.hemiLight.groundColor.copy(this._tempColor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.05, 0.82, nf);

    // Fill light & exposure
    this.fillLight.intensity = THREE.MathUtils.lerp(0.25, 0.65, nf);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.02, 1.15, nf);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(1.0, 0.55, nf);

    // Building windows, neon ribs, streetlights & billboards
    for (let i = 0; i < this.city.emissiveMaterials.length; i++) {
      const item = this.city.emissiveMaterials[i];
      item.material.emissiveIntensity = THREE.MathUtils.lerp(
        item.dayIntensity,
        item.nightIntensity,
        nf
      );
    }

    // Subtle aviation beacon blink
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.4);
    for (let i = 0; i < this.city.beaconMaterials.length; i++) {
      this.city.beaconMaterials[i].emissiveIntensity =
        THREE.MathUtils.lerp(0.5, 3.4, nf) * (0.4 + 0.6 * pulse);
    }

    // Rotate central holographic energy rings
    if (this.city.holoRings.length >= 2) {
      this.city.holoRings[0].rotation.z = elapsed * 0.42;
      this.city.holoRings[1].rotation.z = -elapsed * 0.58;
    }

    // Bloom strength scales down in daylight
    if (this.bloomPass) {
      this.bloomPass.strength = THREE.MathUtils.lerp(0.14, 0.52, nf);
    }

    // Atmospheric rain / cyber motes
    const pMat = this.particles.material as THREE.PointsMaterial;
    pMat.opacity = THREE.MathUtils.lerp(0.08, 0.45, nf);
    const posAttr = this.particles.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const fallSpeed = 14 * delta;
    const activeDraw = this.particles.geometry.drawRange.count;
    const count = activeDraw === Infinity ? this.particleCountMax : activeDraw;
    for (let i = 0; i < count; i++) {
      const idx = i * 3 + 1;
      arr[idx] -= fallSpeed;
      if (arr[idx] < 0) arr[idx] = 88;
    }
    posAttr.needsUpdate = true;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.1); // Cap delta on tab-switch
    const elapsed = this.clock.elapsedTime;

    // 1. Smooth scripted camera transitions (yield on arrival or user grab)
    if (this.transitionActive) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 4.2, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 4.2, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 4.2, delta);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, 4.6, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, 4.6, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, 4.6, delta);

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.25 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.2
      ) {
        this.transitionActive = false;
      }
    }

    this.controls.update();

    // 2. Update Day/Night, Vehicles, and Procedural Audio
    this.updateAtmosphereAndLighting(delta, elapsed);
    this.traffic.update(delta, elapsed);
    this.audio.update(this.traffic.getActiveCount() > 0, this.timeMode);

    // 3. Render (EffectComposer when GPU + bloom enabled, direct renderer on software/low)
    if (this.composer && !this.isSoftwareGl && this.bloomPass?.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 4. Rolling FPS Telemetry & Adaptive Optimizer
    if (rawDelta > 0) {
      const instantFps = Math.min(120, 1 / rawDelta);
      this.fpsSamples.push(instantFps);
      if (this.fpsSamples.length > 24) this.fpsSamples.shift();
    }

    const now = performance.now();
    if (now - this.lastTelemetryTime > 650) {
      this.lastTelemetryTime = now;
      const avgFps =
        this.fpsSamples.length > 0
          ? Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length)
          : 60;

      // Auto-adaptive optimization on real GPUs
      if (this.qualityPref === 'auto' && !this.isSoftwareGl) {
        if (avgFps < 28) {
          this.lowFpsStreak++;
          this.highFpsStreak = 0;
          if (this.lowFpsStreak >= 3) {
            this.lowFpsStreak = 0;
            if (this.resolvedQuality === 'high') this.applyQualityTier('medium');
            else if (this.resolvedQuality === 'medium') this.applyQualityTier('low');
          }
        } else if (avgFps >= 54) {
          this.highFpsStreak++;
          this.lowFpsStreak = 0;
          if (this.highFpsStreak >= 6 && !this.isMobileDevice) {
            this.highFpsStreak = 0;
            if (this.resolvedQuality === 'low') this.applyQualityTier('medium');
          }
        } else {
          this.lowFpsStreak = 0;
          this.highFpsStreak = 0;
        }
      }

      this.callbacks.onTelemetry({
        fps: avgFps,
        resolvedQuality: this.resolvedQuality,
        isSoftwareGl: this.isSoftwareGl,
        isMobileDevice: this.isMobileDevice,
        activeVehicles: this.traffic.getActiveCount(),
      });
    }

    // 5. Schedule next frame
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.traffic.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.city.disposables.geometries.forEach((g) => g.dispose());
    this.city.disposables.materials.forEach((m) => m.dispose());
    this.particles.geometry.dispose();
    (this.particles.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
