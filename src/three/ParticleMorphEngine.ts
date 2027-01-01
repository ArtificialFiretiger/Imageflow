import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {
  BACKGROUND_CONFIG,
  COLOR_MODE_META,
  DENSITY_CONFIG,
  DIRECTION_META,
  EASING_META,
  MORPH_MODE_META,
  SHAPE_META,
} from '../data/defaults';
import {
  BackgroundTone,
  DensityTier,
  TransitionPreset,
} from '../types/slideshow';
import {SampledSlide} from '../utils/imageSampler';

const VERTEX_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uMode;
  uniform float uEasing;
  uniform float uDirection;
  uniform float uSpread;
  uniform float uDepth;
  uniform float uTurbulence;
  uniform float uStagger;
  uniform float uPointSize;
  uniform float uDensityScale;
  uniform float uPixelRatio;

  attribute vec3 aTargetPos;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute vec4 aSeed;

  varying vec3 vColor;
  varying float vArch;
  varying float vAlpha;

  const float PI = 3.14159265359;

  float easeInOutCubic(float t) {
    return t < 0.5
      ? 4.0 * t * t * t
      : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  float easeInOutExpo(float t) {
    if (t <= 0.0) return 0.0;
    if (t >= 1.0) return 1.0;
    return t < 0.5
      ? pow(2.0, 20.0 * t - 10.0) * 0.5
      : (2.0 - pow(2.0, -20.0 * t + 10.0)) * 0.5;
  }

  float easeSpring(float t) {
    float c1 = 1.70158;
    float c2 = c1 * 1.525;
    return t < 0.5
      ? (pow(2.0 * t, 2.0) * ((c2 + 1.0) * 2.0 * t - c2)) * 0.5
      : (pow(2.0 * t - 2.0, 2.0) * ((c2 + 1.0) * (t * 2.0 - 2.0) + c2) + 2.0) * 0.5;
  }

  float applyEasing(float t, float mode) {
    float ct = clamp(t, 0.0, 1.0);
    if (mode < 0.5) return ct * ct * (3.0 - 2.0 * ct);
    if (mode < 1.5) return easeInOutCubic(ct);
    if (mode < 2.5) return easeInOutExpo(ct);
    if (mode < 3.5) return clamp(easeSpring(ct), -0.08, 1.08);
    return ct;
  }

  float computeDelay(vec3 pA, vec3 pB, float seedW) {
    vec2 mid = (pA.xy + pB.xy) * 0.5;
    float normX = clamp((mid.x + 4.2) / 8.4, 0.0, 1.0);
    float normY = clamp((mid.y + 2.5) / 5.0, 0.0, 1.0);
    float radial = clamp(length(mid / vec2(4.2, 2.5)), 0.0, 1.0);

    float d = radial;
    if (uDirection > 0.5 && uDirection < 1.5) d = normX;
    else if (uDirection >= 1.5 && uDirection < 2.5) d = 1.0 - normY;
    else if (uDirection >= 2.5 && uDirection < 3.5) d = normY;
    else if (uDirection >= 3.5) d = 1.0 - radial;

    return mix(d, seedW, 0.22);
  }

  vec3 trigNoise(vec3 p, float time) {
    return vec3(
      sin(p.y * 1.45 + time * 0.9) * cos(p.z * 1.15 - time * 0.6),
      cos(p.x * 1.35 - time * 0.7) * sin(p.z * 1.25 + time * 0.8),
      sin(p.x * 1.25 + p.y * 1.05 + time * 0.65)
    );
  }

  void main() {
    // Apply luminance-based Z relief
    vec3 pA = vec3(position.xy, position.z * uDepth);
    vec3 pB = vec3(aTargetPos.xy, aTargetPos.z * uDepth);

    float delay = computeDelay(pA, pB, aSeed.w) * uStagger;
    float span = max(0.22, 1.0 - uStagger);
    float localRaw = clamp((uProgress - delay) / span, 0.0, 1.0);
    float t = applyEasing(localRaw, uEasing);

    // Ensure endpoints rest crisply on the exact target photo
    float arch = sin(clamp(localRaw, 0.0, 1.0) * PI);
    float archSoft = pow(arch, 0.85);

    vec3 pos = mix(pA, pB, t);

    // Base deterministic direction per particle
    vec3 randDir = normalize(vec3(aSeed.x - 0.5, aSeed.y - 0.5, (aSeed.z - 0.5) * 1.4) + vec3(0.0001));
    vec3 flow = trigNoise(pos * 0.75 + aSeed.xyz * 2.1, uTime * 0.8 + aSeed.w * 6.28318);

    vec3 offset = vec3(0.0);

    if (uMode < 0.5) {
      // 0: Vortex — orbital spiral swirl around Z axis
      float angle = archSoft * (2.6 + uTurbulence * 2.4) * (0.45 + 0.55 * aSeed.w);
      float ca = cos(angle);
      float sa = sin(angle);
      vec2 spun = vec2(pos.x * ca - pos.y * sa, pos.x * sa + pos.y * ca);
      float radialExpand = 1.0 + arch * (0.28 * uSpread + 0.25 * (aSeed.x - 0.35));
      pos.xy = spun * radialExpand;
      offset.z = arch * (uSpread * 1.9 * (aSeed.z - 0.25) + sin(length(pA.xy) * 1.4 - uProgress * PI * 2.0) * uTurbulence * 0.85);
      offset.xy += flow.xy * arch * uTurbulence * 0.45;
    } else if (uMode < 1.5) {
      // 1: Burst — radial explosion and magnetic reassembly
      vec3 fromCenter = normalize(vec3(pos.xy, (aSeed.z - 0.5) * 1.8) + vec3(0.0001));
      float burstMag = archSoft * uSpread * (1.8 + aSeed.x * 2.6);
      offset = mix(fromCenter, randDir, 0.45) * burstMag;
      offset += flow * arch * uTurbulence * 0.65;
    } else if (uMode < 2.5) {
      // 2: Wave — sweeping cinematic 3D sine ribbon
      float phase = pos.x * 0.72 + pos.y * 0.35 - uProgress * PI * 2.0;
      float ribbon = sin(phase) * (0.9 + uTurbulence * 0.9);
      float crest = cos(pos.y * 0.9 + uProgress * PI * 2.0) * 0.65;
      offset.z = archSoft * (ribbon * uSpread * 1.55 + (aSeed.z - 0.5) * 0.9 * uSpread);
      offset.y = archSoft * crest * uSpread * 0.65;
      offset.x = arch * sin(pos.y * 1.15 + aSeed.w * 6.28318) * uTurbulence * 0.45;
    } else if (uMode < 3.5) {
      // 3: Cascade — lifting tumbling arcs across the frame
      float arcLift = sin(clamp(localRaw, 0.0, 1.0) * PI);
      offset.y = arcLift * (uSpread * 1.45 * (aSeed.y * 1.6 - 0.55));
      offset.x = arcLift * (aSeed.x - 0.5) * uSpread * 1.35;
      offset.z = arcLift * (uSpread * 2.4 * (0.3 + aSeed.z * 0.9));
      offset += flow * arch * uTurbulence * 0.55;
    } else if (uMode < 4.5) {
      // 4: Twist — helical double-ribbon flip
      float stripFreq = 1.15 + uTurbulence * 0.65;
      float twistAngle = archSoft * PI * 1.65 * sign(sin(pos.x * stripFreq + 0.01));
      float ct = cos(twistAngle);
      float st = sin(twistAngle);
      float y = pos.y * ct - pos.z * st;
      float z = pos.y * st + pos.z * ct;
      pos.y = y;
      pos.z = z;
      offset.z += arch * (sin(pos.x * 1.8) * uSpread * 1.35 + (aSeed.z - 0.5) * 0.6 * uSpread);
      offset.x += arch * flow.x * uTurbulence * 0.5;
    } else {
      // 5: Drift — organic curl-like starlight dispersion
      vec3 driftVec = trigNoise(pA * 0.55 + vec3(0.0, 0.0, uProgress * 2.2), uTime * 0.35 + aSeed.w * 6.28318);
      vec3 driftVec2 = trigNoise(pB * 0.72 + driftVec * 1.35, uTime * 0.45);
      offset = (driftVec * 0.65 + driftVec2 * 0.55) * archSoft * uSpread * (1.2 + uTurbulence * 0.75);
      offset += randDir * arch * uSpread * 0.6;
    }

    // Subtle organic breathing motion on resting slide
    float idleAmp = (1.0 - arch) * 0.018;
    vec3 idle = vec3(
      sin(uTime * 0.7 + aSeed.x * 12.0 + pos.y * 0.8),
      cos(uTime * 0.6 + aSeed.y * 10.0 + pos.x * 0.8),
      sin(uTime * 0.85 + aSeed.z * 14.0)
    ) * idleAmp;

    pos += offset + idle;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Color blend with smooth stagger
    float colorT = clamp(t, 0.0, 1.0);
    vColor = mix(aColorA, aColorB, colorT);
    vArch = arch;
    vAlpha = 1.0;

    float sizeJitter = 0.78 + aSeed.x * 0.48;
    float morphBoost = 1.0 + arch * 0.42;
    float dist = max(1.6, -mvPosition.z);
    gl_PointSize = clamp(uPointSize * uDensityScale * sizeJitter * morphBoost * uPixelRatio * (18.0 / dist), 1.0, 42.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uShape;
  uniform float uColorMode;
  uniform float uIsLightBg;

  varying vec3 vColor;
  varying float vArch;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    float alpha = 1.0;

    if (uShape < 0.5) {
      // Soft glow dot
      alpha = smoothstep(0.5, 0.08, d);
      alpha = pow(alpha, 1.25);
    } else if (uShape < 1.5) {
      // Crisp disc
      alpha = 1.0 - smoothstep(0.42, 0.5, d);
    } else if (uShape < 2.5) {
      // Diamond crystal
      float manhattan = abs(uv.x) + abs(uv.y);
      alpha = 1.0 - smoothstep(0.42, 0.5, manhattan);
    } else {
      // Bokeh ring
      float outer = 1.0 - smoothstep(0.42, 0.5, d);
      float inner = smoothstep(0.18, 0.28, d);
      float core = smoothstep(0.22, 0.0, d) * 0.35;
      alpha = outer * max(inner, core);
    }

    if (alpha < 0.02) discard;

    vec3 col = vColor;
    if (uColorMode > 0.5 && uColorMode < 1.5) {
      // Vibrant: subtle saturation & brightness boost
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.22);
      col = clamp(col * 1.08 + vArch * vec3(0.06, 0.05, 0.04), 0.0, 1.0);
    } else if (uColorMode >= 1.5) {
      // Additive bloom mode: luminous mid-morph energy without blowing out resting frame
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.28);
      float energy = uIsLightBg > 0.5 ? 1.0 : (0.92 + vArch * 0.28);
      col = clamp(col * energy, 0.0, 1.0);
    }

    // Subtle lift for additive blending so dense spots stay crisp
    float outAlpha = uColorMode >= 1.5 && uIsLightBg < 0.5
      ? alpha * (0.72 + vArch * 0.16)
      : alpha * 0.96;

    gl_FragColor = vec4(col, outAlpha * vAlpha);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aPhase;
  varying float vFade;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.14 + aPhase * 6.28318) * 0.4;
    p.y += cos(uTime * 0.11 + aPhase * 9.42477) * 0.35;
    p.z += sin(uTime * 0.09 + aPhase * 12.5663) * 0.35;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    vFade = 0.25 + 0.35 * sin(uTime * 0.45 + aPhase * 6.28318);
    gl_PointSize = clamp((1.6 + aPhase * 1.4) * uPixelRatio * (12.0 / max(2.0, -mvPos.z)), 1.0, 5.0);
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.05, d) * vFade * 0.45;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 0.08, 7.6);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ParticleMorphEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;

  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private points: THREE.Points | null = null;
  private seedArray: Float32Array | null = null;
  private particleCount = 0;

  private dustPoints: THREE.Points | null = null;
  private dustMaterial: THREE.ShaderMaterial | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTickTime = 0;
  private elapsedTime = 0;

  private autoDrift = true;
  private isUserInteracting = false;
  private isResettingCamera = false;
  private currentProgress = 0;
  private currentDensity: DensityTier = 'medium';
  private currentBgTone: BackgroundTone = 'obsidian';
  private currentPreset: TransitionPreset;

  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;
  private onFrameTickCb?: (dt: number) => void;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialPreset: TransitionPreset,
    initialBgTone: BackgroundTone,
    initialDensity: DensityTier,
    callbacks?: {
      onContextLost?: () => void;
      onContextRestored?: () => void;
      onFrameTick?: (dt: number) => void;
    }
  ) {
    this.container = container;
    this.currentPreset = initialPreset;
    this.currentBgTone = initialBgTone;
    this.currentDensity = initialDensity;
    this.onContextLostCb = callbacks?.onContextLost;
    this.onContextRestoredCb = callbacks?.onContextRestored;
    this.onFrameTickCb = callbacks?.onFrameTick;

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    const bgCfg = BACKGROUND_CONFIG[initialBgTone];
    this.scene.background = new THREE.Color(bgCfg.hex);
    this.scene.fog = new THREE.FogExp2(bgCfg.fogHex, 0.032);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    this.camera.position.copy(DEFAULT_CAMERA_POS);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 18;
    this.controls.maxPolarAngle = Math.PI * 0.86;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.target.copy(DEFAULT_TARGET);

    this.controls.addEventListener('start', () => {
      this.isUserInteracting = true;
      this.isResettingCamera = false;
    });
    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
    });

    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost,
      false
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false
    );

    this.initAmbientDust(bgCfg.dustHex);
    this.allocateParticleSystem(DENSITY_CONFIG[initialDensity].count);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTickTime = performance.now();
    this.tick();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.onContextLostCb?.();
  };

  private handleContextRestored = () => {
    this.onContextRestoredCb?.();
  };

  private initAmbientDust(colorHex: string) {
    const dustCount = 420;
    const positions = new Float32Array(dustCount * 3);
    const phases = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      const r = 5.5 + Math.random() * 10;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 11;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r * 0.65 - 2.0;
      phases[i] = Math.random();
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.dustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: {value: 0},
        uColor: {value: new THREE.Color(colorHex)},
        uPixelRatio: {value: this.renderer.getPixelRatio()},
      },
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });

    this.dustPoints = new THREE.Points(dustGeo, this.dustMaterial);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  private allocateParticleSystem(count: number) {
    if (this.points) {
      this.scene.remove(this.points);
      this.geometry?.dispose();
      this.material?.dispose();
    }

    this.particleCount = count;
    this.geometry = new THREE.BufferGeometry();

    const posA = new Float32Array(count * 3);
    const posB = new Float32Array(count * 3);
    const colA = new Float32Array(count * 3);
    const colB = new Float32Array(count * 3);
    this.seedArray = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const o = i * 4;
      this.seedArray[o] = Math.random();
      this.seedArray[o + 1] = Math.random();
      this.seedArray[o + 2] = Math.random();
      this.seedArray[o + 3] = Math.random();
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    this.geometry.setAttribute('aTargetPos', new THREE.BufferAttribute(posB, 3));
    this.geometry.setAttribute('aColorA', new THREE.BufferAttribute(colA, 3));
    this.geometry.setAttribute('aColorB', new THREE.BufferAttribute(colB, 3));
    this.geometry.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(this.seedArray, 4)
    );

    const bgCfg = BACKGROUND_CONFIG[this.currentBgTone];
    const preset = this.currentPreset;
    const densityCfg = DENSITY_CONFIG[this.currentDensity];

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: {value: this.currentProgress},
        uTime: {value: this.elapsedTime},
        uMode: {value: MORPH_MODE_META[preset.mode].index},
        uEasing: {value: EASING_META[preset.easing].index},
        uDirection: {value: DIRECTION_META[preset.direction].index},
        uSpread: {value: preset.spread},
        uDepth: {value: preset.depth},
        uTurbulence: {value: preset.turbulence},
        uStagger: {value: preset.stagger},
        uPointSize: {value: preset.particleSize},
        uDensityScale: {value: densityCfg.sizeScale},
        uPixelRatio: {value: this.renderer.getPixelRatio()},
        uShape: {value: SHAPE_META[preset.shape].index},
        uColorMode: {value: COLOR_MODE_META[preset.colorMode].index},
        uIsLightBg: {value: bgCfg.isLight ? 1 : 0},
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending:
        preset.colorMode === 'bloom' && !bgCfg.isLight
          ? THREE.AdditiveBlending
          : THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  public setDensity(density: DensityTier) {
    if (density === this.currentDensity) return;
    this.currentDensity = density;
    this.allocateParticleSystem(DENSITY_CONFIG[density].count);
  }

  public setSlidesData(slideA: SampledSlide, slideB: SampledSlide) {
    if (!this.geometry) return;
    if (slideA.count !== this.particleCount || slideB.count !== this.particleCount) {
      this.allocateParticleSystem(slideA.count);
    }

    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const tgtAttr = this.geometry.getAttribute('aTargetPos') as THREE.BufferAttribute;
    const colAAttr = this.geometry.getAttribute('aColorA') as THREE.BufferAttribute;
    const colBAttr = this.geometry.getAttribute('aColorB') as THREE.BufferAttribute;

    (posAttr.array as Float32Array).set(slideA.positions);
    (tgtAttr.array as Float32Array).set(slideB.positions);
    (colAAttr.array as Float32Array).set(slideA.colors);
    (colBAttr.array as Float32Array).set(slideB.colors);

    posAttr.needsUpdate = true;
    tgtAttr.needsUpdate = true;
    colAAttr.needsUpdate = true;
    colBAttr.needsUpdate = true;
  }

  public setProgress(progress: number) {
    this.currentProgress = THREE.MathUtils.clamp(progress, 0, 1);
    if (this.material) {
      this.material.uniforms.uProgress.value = this.currentProgress;
    }
  }

  public updatePreset(preset: TransitionPreset) {
    this.currentPreset = preset;
    if (!this.material) return;
    const bgCfg = BACKGROUND_CONFIG[this.currentBgTone];
    const u = this.material.uniforms;
    u.uMode.value = MORPH_MODE_META[preset.mode].index;
    u.uEasing.value = EASING_META[preset.easing].index;
    u.uDirection.value = DIRECTION_META[preset.direction].index;
    u.uSpread.value = preset.spread;
    u.uDepth.value = preset.depth;
    u.uTurbulence.value = preset.turbulence;
    u.uStagger.value = preset.stagger;
    u.uPointSize.value = preset.particleSize;
    u.uShape.value = SHAPE_META[preset.shape].index;
    u.uColorMode.value = COLOR_MODE_META[preset.colorMode].index;

    const targetBlending =
      preset.colorMode === 'bloom' && !bgCfg.isLight
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
    if (this.material.blending !== targetBlending) {
      this.material.blending = targetBlending;
      this.material.needsUpdate = true;
    }
  }

  public setBackgroundTone(tone: BackgroundTone) {
    this.currentBgTone = tone;
    const cfg = BACKGROUND_CONFIG[tone];
    this.scene.background = new THREE.Color(cfg.hex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(cfg.fogHex);
    }
    if (this.dustMaterial) {
      this.dustMaterial.uniforms.uColor.value.set(cfg.dustHex);
    }
    if (this.material) {
      this.material.uniforms.uIsLightBg.value = cfg.isLight ? 1 : 0;
      const targetBlending =
        this.currentPreset.colorMode === 'bloom' && !cfg.isLight
          ? THREE.AdditiveBlending
          : THREE.NormalBlending;
      if (this.material.blending !== targetBlending) {
        this.material.blending = targetBlending;
        this.material.needsUpdate = true;
      }
    }
  }

  public setAmbientDustVisible(visible: boolean) {
    if (this.dustPoints) {
      this.dustPoints.visible = visible;
    }
  }

  public setAutoDrift(enabled: boolean) {
    this.autoDrift = enabled;
  }

  public resetCamera() {
    this.isResettingCamera = true;
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    if (this.material) {
      this.material.uniforms.uPixelRatio.value = pixelRatio;
    }
    if (this.dustMaterial) {
      this.dustMaterial.uniforms.uPixelRatio.value = pixelRatio;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;
    this.elapsedTime += dt;

    this.onFrameTickCb?.(dt);

    if (this.material) {
      this.material.uniforms.uTime.value = this.elapsedTime;
    }
    if (this.dustMaterial) {
      this.dustMaterial.uniforms.uTime.value = this.elapsedTime;
    }

    if (this.isResettingCamera) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        DEFAULT_CAMERA_POS.x,
        5.5,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        DEFAULT_CAMERA_POS.y,
        5.5,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        DEFAULT_CAMERA_POS.z,
        5.5,
        dt
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        DEFAULT_TARGET.x,
        5.5,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        DEFAULT_TARGET.y,
        5.5,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        DEFAULT_TARGET.z,
        5.5,
        dt
      );
      if (this.camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.02) {
        this.camera.position.copy(DEFAULT_CAMERA_POS);
        this.controls.target.copy(DEFAULT_TARGET);
        this.isResettingCamera = false;
      }
    } else if (this.autoDrift && !this.isUserInteracting && this.points) {
      // Gentle breathing tilt on the particle stage so OrbitControls never fights user
      this.points.rotation.y = Math.sin(this.elapsedTime * 0.28) * 0.095;
      this.points.rotation.x = Math.cos(this.elapsedTime * 0.21) * 0.032;
    } else if (this.points && !this.autoDrift) {
      this.points.rotation.y = THREE.MathUtils.damp(
        this.points.rotation.y,
        0,
        4.0,
        dt
      );
      this.points.rotation.x = THREE.MathUtils.damp(
        this.points.rotation.x,
        0,
        4.0,
        dt
      );
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );
    if (this.points) {
      this.scene.remove(this.points);
    }
    if (this.dustPoints) {
      this.scene.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
    }
    this.geometry?.dispose();
    this.material?.dispose();
    this.dustMaterial?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
