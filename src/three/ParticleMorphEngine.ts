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
  normalizeShapes,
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
  uniform float uCellSizeA;
  uniform float uCellSizeB;
  uniform float uViewportHeight;
  uniform float uShapes[9];
  uniform float uShapeCount;

  attribute vec3 aTargetPos;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute vec4 aSeed;

  varying vec3 vColor;
  varying float vArch;
  varying float vAlpha;
  varying float vShape;
  varying float vMorphMix;

  const float PI = 3.14159265359;

  float easeInOutCubic(float t) {
    float ct = clamp(t, 0.0, 1.0);
    if (ct < 0.5) return 4.0 * ct * ct * ct;
    float u = 2.0 - 2.0 * ct;
    return 1.0 - (u * u * u) * 0.5;
  }

  float easeInOutExpo(float t) {
    float ct = clamp(t, 0.0, 1.0);
    if (ct <= 0.0) return 0.0;
    if (ct >= 1.0) return 1.0;
    return ct < 0.5
      ? pow(2.0, 20.0 * ct - 10.0) * 0.5
      : (2.0 - pow(2.0, -20.0 * ct + 10.0)) * 0.5;
  }

  float easeSpring(float t) {
    float ct = clamp(t, 0.0, 1.0);
    float c1 = 1.70158;
    float c2 = c1 * 1.525;
    if (ct < 0.5) {
      float u = 2.0 * ct;
      return (u * u * ((c2 + 1.0) * u - c2)) * 0.5;
    }
    float v = 2.0 * ct - 2.0;
    return (v * v * ((c2 + 1.0) * v + c2) + 2.0) * 0.5;
  }

  float applyEasing(float t, float mode) {
    float ct = clamp(t, 0.0, 1.0);
    if (mode < 0.5) return ct * ct * (3.0 - 2.0 * ct);
    if (mode < 1.5) return easeInOutCubic(ct);
    if (mode < 2.5) return easeInOutExpo(ct);
    if (mode < 3.5) return clamp(easeSpring(ct), -0.08, 1.08);
    return ct;
  }

  vec3 safeNormalize(vec3 v) {
    float len = length(v);
    return len > 0.0001 ? v / len : vec3(0.0, 0.0, 1.0);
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
    // Compute local morph timing before lifting particles out of Z=0 plane
    float delay = computeDelay(position, aTargetPos, aSeed.w) * uStagger;
    float span = max(0.22, 1.0 - uStagger);
    float localRaw = clamp((uProgress - delay) / span, 0.0, 1.0);
    float t = applyEasing(localRaw, uEasing);

    // Ensure endpoints rest crisply on the exact target photo with zero pow(0/-eps) NaNs
    float arch = max(0.0, sin(clamp(localRaw, 0.0, 1.0) * PI));
    float archSoft = arch > 0.0001 ? pow(arch, 0.85) : 0.0;
    // Smoothly transition from flat, pixel-exact photo grid to full 3D particles
    float morphMix = smoothstep(0.0, 0.24, arch);

    // Ramp luminance-based Z relief from 0 at flat photo endpoints to full uDepth mid-morph
    vec3 pA = vec3(position.xy, position.z * uDepth * morphMix);
    vec3 pB = vec3(aTargetPos.xy, aTargetPos.z * uDepth * morphMix);

    vec3 pos = mix(pA, pB, t);

    // Base deterministic direction per particle
    vec3 randDir = safeNormalize(vec3(aSeed.x - 0.5, aSeed.y - 0.5, (aSeed.z - 0.5) * 1.4));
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
      vec3 fromCenter = safeNormalize(vec3(pos.xy, (aSeed.z - 0.5) * 1.8));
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

    // Keep stationary particles locked accurately with zero unwanted idle wobble
    pos += offset;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Color blend with smooth stagger
    float colorT = clamp(t, 0.0, 1.0);
    vColor = mix(aColorA, aColorB, colorT);
    vArch = arch;
    vAlpha = 1.0;
    vMorphMix = morphMix;

    // Deterministically mix selected particle shapes (constant array indices for WebGL1 safety)
    float shapeHash = fract(aSeed.y * 13.37 + aSeed.z * 7.91 + aSeed.w * 3.17);
    float pick = floor(clamp(shapeHash, 0.0, 0.9999) * max(1.0, uShapeCount));
    float shapeIdx = uShapes[0];
    if (pick >= 1.0 && pick < 2.0) shapeIdx = uShapes[1];
    else if (pick >= 2.0 && pick < 3.0) shapeIdx = uShapes[2];
    else if (pick >= 3.0 && pick < 4.0) shapeIdx = uShapes[3];
    else if (pick >= 4.0 && pick < 5.0) shapeIdx = uShapes[4];
    else if (pick >= 5.0 && pick < 6.0) shapeIdx = uShapes[5];
    else if (pick >= 6.0 && pick < 7.0) shapeIdx = uShapes[6];
    else if (pick >= 7.0 && pick < 8.0) shapeIdx = uShapes[7];
    else if (pick >= 8.0) shapeIdx = uShapes[8];
    vShape = shapeIdx;

    float sizeJitter = 0.78 + aSeed.x * 0.48;
    float morphBoost = 1.0 + arch * 0.42;
    float dist = max(1.6, -mvPosition.z);
    gl_PointSize = clamp(uPointSize * uDensityScale * sizeJitter * morphBoost * uPixelRatio * (18.0 / dist), 1.0, 42.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uColorMode;
  uniform float uIsLightBg;

  varying vec3 vColor;
  varying float vArch;
  varying float vAlpha;
  varying float vShape;
  varying float vMorphMix;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    float alpha = 1.0;

    if (vShape < 0.5) {
      // 0: Soft glow dot (NaN-safe falloff)
      alpha = smoothstep(0.5, 0.08, d);
      alpha = alpha > 0.001 ? pow(alpha, 1.25) : 0.0;
    } else if (vShape < 1.5) {
      // 1: Crisp disc
      alpha = 1.0 - smoothstep(0.42, 0.5, d);
    } else if (vShape < 2.5) {
      // 2: Diamond crystal
      float manhattan = abs(uv.x) + abs(uv.y);
      alpha = 1.0 - smoothstep(0.42, 0.5, manhattan);
    } else if (vShape < 3.5) {
      // 3: Bokeh ring
      float outer = 1.0 - smoothstep(0.42, 0.5, d);
      float inner = smoothstep(0.18, 0.28, d);
      float core = smoothstep(0.22, 0.0, d) * 0.35;
      alpha = outer * max(inner, core);
    } else if (vShape < 4.5) {
      // 4: Softly beveled square
      vec2 sq = abs(uv);
      float box = max(sq.x, sq.y);
      alpha = 1.0 - smoothstep(0.36, 0.44, box);
    } else if (vShape < 5.5) {
      // 5: Hexagon aperture crystal
      vec2 hp = abs(uv);
      float hex = max(hp.x, dot(hp, vec2(0.5, 0.8660254)));
      alpha = 1.0 - smoothstep(0.39, 0.45, hex);
    } else if (vShape < 6.5) {
      // 6: 4-point optical starburst
      vec2 ap = abs(uv);
      float star = min(ap.x, ap.y) * 2.3 + max(ap.x, ap.y) * 0.85;
      float bound = 1.0 - smoothstep(0.42, 0.5, max(ap.x, ap.y));
      alpha = (1.0 - smoothstep(0.34, 0.43, star)) * bound;
    } else if (vShape < 7.5) {
      // 7: Crisp plus cross
      vec2 ap = abs(uv);
      float barH = (1.0 - smoothstep(0.11, 0.16, ap.y)) * (1.0 - smoothstep(0.39, 0.45, ap.x));
      float barV = (1.0 - smoothstep(0.11, 0.16, ap.x)) * (1.0 - smoothstep(0.39, 0.45, ap.y));
      alpha = max(barH, barV);
    } else {
      // 8: Upright heart
      vec2 p = vec2(uv.x, -uv.y) * 2.5;
      p.y += 0.14;
      p.x = abs(p.x);
      float h = p.x * p.x + p.y * p.y - 1.0;
      float heartVal = h * h * h - p.x * p.x * p.y * p.y * p.y;
      alpha = 1.0 - smoothstep(-0.08, 0.12, heartVal);
    }

    if (alpha < 0.02) discard;

    vec3 col = vColor;
    if (uColorMode > 0.5 && uColorMode < 1.5) {
      // Vibrant: ramp saturation & brightness smoothly from exact photo color
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 boosted = clamp(mix(vec3(lum), col, 1.22) * 1.08 + vArch * vec3(0.06, 0.05, 0.04), 0.0, 1.0);
      col = mix(col, boosted, vMorphMix);
    } else if (uColorMode >= 1.5) {
      // Additive bloom mode: ramp energy smoothly from exact photo color
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float energy = uIsLightBg > 0.5 ? 1.0 : (0.92 + vArch * 0.28);
      vec3 boosted = clamp(mix(vec3(lum), col, 1.28) * energy, 0.0, 1.0);
      col = mix(col, boosted, vMorphMix);
    }

    // Subtle lift for additive blending so dense spots stay crisp without popping at endpoints
    float outAlpha = uColorMode >= 1.5 && uIsLightBg < 0.5
      ? alpha * mix(0.86, 0.72 + vArch * 0.16, vMorphMix)
      : alpha * mix(1.0, 0.96, vMorphMix);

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

const FRAME_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAME_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uUvScale;
  uniform vec2 uUvOffset;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv * uUvScale + uUvOffset;
    gl_FragColor = texture2D(uMap, uv);
  }
`;

const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 0.06, 8.6);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

function computeIdealCameraZ(width: number, height: number): number {
  const aspect = Math.max(0.5, width / Math.max(1, height));
  const fovRad = THREE.MathUtils.degToRad(44);
  const tanHalfFov = Math.tan(fovRad / 2);
  // Ensure 8.4x4.9 stage fits comfortably with breathing margin even when side panel narrows viewport
  const zForWidth = 4.9 / (tanHalfFov * aspect);
  const zForHeight = 3.1 / tanHalfFov;
  return THREE.MathUtils.clamp(Math.max(zForWidth, zForHeight), 7.6, 13.5);
}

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

  private stageGroup: THREE.Group;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private points: THREE.Points | null = null;
  private seedArray: Float32Array | null = null;
  private particleCount = 0;
  private idealCameraZ = DEFAULT_CAMERA_POS.z;

  private frameGeo: THREE.PlaneGeometry;
  private frameMatA: THREE.ShaderMaterial;
  private frameMatB: THREE.ShaderMaterial;
  private frameMeshA: THREE.Mesh;
  private frameMeshB: THREE.Mesh;
  private frameTextureCache = new Map<HTMLImageElement, THREE.Texture>();
  private hasSlideData = false;
  private shadersWarmed = false;
  private cellSizeA = 0.014;
  private cellSizeB = 0.014;

  private dustPoints: THREE.Points | null = null;
  private dustMaterial: THREE.ShaderMaterial | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTickTime = 0;
  private elapsedTime = 0;

  private isExporting = false;
  private savedExportState: {
    width: number;
    height: number;
    pixelRatio: number;
    camPos: THREE.Vector3;
    target: THREE.Vector3;
    rotX: number;
    rotY: number;
    elapsedTime: number;
    progress: number;
  } | null = null;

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
    this.idealCameraZ = computeIdealCameraZ(width, height);
    this.camera.position.set(0, DEFAULT_CAMERA_POS.y, this.idealCameraZ);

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

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    this.frameGeo = new THREE.PlaneGeometry(1, 1);
    const makeFrameMat = () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: {value: null},
          uUvScale: {value: new THREE.Vector2(1, 1)},
          uUvOffset: {value: new THREE.Vector2(0, 0)},
        },
        vertexShader: FRAME_VERTEX_SHADER,
        fragmentShader: FRAME_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        depthWrite: true,
        depthTest: true,
        transparent: false,
      });

    this.frameMatA = makeFrameMat();
    this.frameMatB = makeFrameMat();
    this.frameMeshA = new THREE.Mesh(this.frameGeo, this.frameMatA);
    this.frameMeshB = new THREE.Mesh(this.frameGeo, this.frameMatB);
    this.frameMeshA.visible = false;
    this.frameMeshB.visible = false;
    this.frameMeshA.frustumCulled = false;
    this.frameMeshB.frustumCulled = false;
    this.frameMeshA.renderOrder = 1;
    this.frameMeshB.renderOrder = 1;
    this.stageGroup.add(this.frameMeshA);
    this.stageGroup.add(this.frameMeshB);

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
      this.stageGroup.remove(this.points);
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

    const shapeList = this.buildShapeUniformArray(preset);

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
        uCellSizeA: {value: this.cellSizeA},
        uCellSizeB: {value: this.cellSizeB},
        uViewportHeight: {
          value: Math.max(1, this.container.clientHeight) * this.renderer.getPixelRatio(),
        },
        uShapes: {value: shapeList.values},
        uShapeCount: {value: shapeList.count},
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
    this.points.renderOrder = 2;
    this.stageGroup.add(this.points);
    this.updateFrameVisibility();
  }

  private getOrCreateFrameTexture(img: HTMLImageElement): THREE.Texture {
    const existing = this.frameTextureCache.get(img);
    if (existing) {
      // Refresh LRU ordering
      this.frameTextureCache.delete(img);
      this.frameTextureCache.set(img, existing);
      return existing;
    }

    const tex = new THREE.Texture(img);
    // Keep raw sRGB values to match particle shader output exactly
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.frameTextureCache.set(img, tex);

    if (this.frameTextureCache.size > 12) {
      const texA = this.frameMatA.uniforms.uMap.value as THREE.Texture | null;
      const texB = this.frameMatB.uniforms.uMap.value as THREE.Texture | null;
      for (const [key, val] of this.frameTextureCache) {
        if (val !== texA && val !== texB) {
          val.dispose();
          this.frameTextureCache.delete(key);
          if (this.frameTextureCache.size <= 12) break;
        }
      }
    }

    return tex;
  }

  private applyFrameSlide(
    mesh: THREE.Mesh,
    mat: THREE.ShaderMaterial,
    slide: SampledSlide
  ) {
    const tex = this.getOrCreateFrameTexture(slide.image);
    mat.uniforms.uMap.value = tex;
    (mat.uniforms.uUvScale.value as THREE.Vector2).set(
      slide.uvScale[0],
      slide.uvScale[1]
    );
    (mat.uniforms.uUvOffset.value as THREE.Vector2).set(
      slide.uvOffset[0],
      slide.uvOffset[1]
    );
    mesh.scale.set(slide.width, slide.height, 1);
  }

  private updateFrameVisibility() {
    if (!this.hasSlideData) {
      this.frameMeshA.visible = false;
      this.frameMeshB.visible = false;
      if (this.points) this.points.visible = false;
      return;
    }

    const atStart = this.currentProgress <= 0.0005;
    const atEnd = this.currentProgress >= 0.9995;

    this.frameMeshA.visible = atStart;
    this.frameMeshB.visible = !atStart && atEnd;
    if (this.points) {
      this.points.visible = !atStart && !atEnd;
    }
  }

  public setDensity(density: DensityTier) {
    if (density === this.currentDensity) return;
    this.currentDensity = density;
    this.allocateParticleSystem(DENSITY_CONFIG[density].count);
  }

  public setSlidesData(
    slideA: SampledSlide,
    slideB: SampledSlide,
    nextProgress?: number
  ) {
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

    this.cellSizeA = slideA.cellSize;
    this.cellSizeB = slideB.cellSize;
    if (this.material) {
      this.material.uniforms.uCellSizeA.value = slideA.cellSize;
      this.material.uniforms.uCellSizeB.value = slideB.cellSize;
    }

    this.applyFrameSlide(this.frameMeshA, this.frameMatA, slideA);
    this.applyFrameSlide(this.frameMeshB, this.frameMatB, slideB);
    this.hasSlideData = true;

    if (!this.shadersWarmed) {
      this.shadersWarmed = true;
      // Pre-compile particle shader before first visible morph frame to prevent hitching
      const prevVis = this.points ? this.points.visible : false;
      if (this.points) this.points.visible = true;
      this.renderer.compile(this.scene, this.camera);
      if (this.points) this.points.visible = prevVis;
    }

    if (typeof nextProgress === 'number') {
      this.setProgress(nextProgress);
    } else {
      this.updateFrameVisibility();
    }
  }

  public setProgress(progress: number) {
    this.currentProgress = THREE.MathUtils.clamp(progress, 0, 1);
    if (this.material) {
      this.material.uniforms.uProgress.value = this.currentProgress;
    }
    this.updateFrameVisibility();
  }

  private buildShapeUniformArray(preset: TransitionPreset): {
    values: number[];
    count: number;
  } {
    const selected = normalizeShapes(preset);
    const values = new Array<number>(9).fill(SHAPE_META[selected[0]].index);
    for (let i = 0; i < Math.min(9, selected.length); i++) {
      values[i] = SHAPE_META[selected[i]].index;
    }
    return {values, count: Math.min(9, selected.length)};
  }

  public updatePreset(preset: TransitionPreset) {
    this.currentPreset = preset;
    if (!this.material) return;
    const bgCfg = BACKGROUND_CONFIG[this.currentBgTone];
    const u = this.material.uniforms;
    const shapeList = this.buildShapeUniformArray(preset);
    u.uMode.value = MORPH_MODE_META[preset.mode].index;
    u.uEasing.value = EASING_META[preset.easing].index;
    u.uDirection.value = DIRECTION_META[preset.direction].index;
    u.uSpread.value = preset.spread;
    u.uDepth.value = preset.depth;
    u.uTurbulence.value = preset.turbulence;
    u.uStagger.value = preset.stagger;
    u.uPointSize.value = preset.particleSize;
    u.uShapes.value = shapeList.values;
    u.uShapeCount.value = shapeList.count;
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

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public beginExport(width: number, height: number): HTMLCanvasElement {
    if (!this.isExporting) {
      this.isExporting = true;
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.savedExportState = {
        width: Math.max(1, this.container.clientWidth),
        height: Math.max(1, this.container.clientHeight),
        pixelRatio: this.renderer.getPixelRatio(),
        camPos: this.camera.position.clone(),
        target: this.controls.target.clone(),
        rotX: this.stageGroup.rotation.x,
        rotY: this.stageGroup.rotation.y,
        elapsedTime: this.elapsedTime,
        progress: this.currentProgress,
      };
    }

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    const exportZ = computeIdealCameraZ(width, height);
    this.camera.position.set(0, DEFAULT_CAMERA_POS.y, exportZ);
    this.controls.target.copy(DEFAULT_TARGET);
    this.camera.lookAt(DEFAULT_TARGET);
    if (this.material) {
      this.material.uniforms.uPixelRatio.value = 1;
      this.material.uniforms.uViewportHeight.value = height;
    }
    if (this.dustMaterial) {
      this.dustMaterial.uniforms.uPixelRatio.value = 1;
    }
    return this.renderer.domElement;
  }

  public renderExportFrame(progress: number, timeSec: number) {
    this.elapsedTime = timeSec;
    if (this.material) {
      this.material.uniforms.uTime.value = timeSec;
    }
    if (this.dustMaterial) {
      this.dustMaterial.uniforms.uTime.value = timeSec;
    }
    this.setProgress(progress);

    if (this.autoDrift) {
      this.stageGroup.rotation.y = Math.sin(timeSec * 0.28) * 0.095;
      this.stageGroup.rotation.x = Math.cos(timeSec * 0.21) * 0.032;
    } else {
      this.stageGroup.rotation.set(0, 0, 0);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public endExport() {
    if (!this.isExporting) return;
    this.isExporting = false;
    const saved = this.savedExportState;
    this.savedExportState = null;

    if (saved) {
      this.renderer.setPixelRatio(saved.pixelRatio);
      this.renderer.setSize(saved.width, saved.height, true);
      this.camera.aspect = saved.width / Math.max(1, saved.height);
      this.camera.updateProjectionMatrix();
      this.idealCameraZ = computeIdealCameraZ(saved.width, saved.height);
      this.camera.position.copy(saved.camPos);
      this.controls.target.copy(saved.target);
      this.stageGroup.rotation.set(saved.rotX, saved.rotY, 0);
      this.elapsedTime = saved.elapsedTime;
      this.setProgress(saved.progress);
      if (this.material) {
        this.material.uniforms.uPixelRatio.value = saved.pixelRatio;
        this.material.uniforms.uViewportHeight.value = saved.height * saved.pixelRatio;
      }
      if (this.dustMaterial) {
        this.dustMaterial.uniforms.uPixelRatio.value = saved.pixelRatio;
      }
      this.controls.update();
    } else {
      this.handleResize();
    }

    if (!this.disposed) {
      this.lastTickTime = performance.now();
      this.tick();
    }
  }

  private handleResize() {
    if (this.disposed || this.isExporting) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.idealCameraZ = computeIdealCameraZ(width, height);
    this.renderer.setSize(width, height);
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    if (this.material) {
      this.material.uniforms.uPixelRatio.value = pixelRatio;
      this.material.uniforms.uViewportHeight.value = height * pixelRatio;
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
    if (this.disposed || this.isExporting) return;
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
        this.idealCameraZ,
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
      if (
        Math.abs(this.camera.position.x - DEFAULT_CAMERA_POS.x) < 0.02 &&
        Math.abs(this.camera.position.y - DEFAULT_CAMERA_POS.y) < 0.02 &&
        Math.abs(this.camera.position.z - this.idealCameraZ) < 0.02
      ) {
        this.camera.position.set(
          DEFAULT_CAMERA_POS.x,
          DEFAULT_CAMERA_POS.y,
          this.idealCameraZ
        );
        this.controls.target.copy(DEFAULT_TARGET);
        this.isResettingCamera = false;
      }
    } else if (this.autoDrift && !this.isUserInteracting) {
      // Gentle breathing tilt on stage group keeps particles and base photos locked together
      this.stageGroup.rotation.y = Math.sin(this.elapsedTime * 0.28) * 0.095;
      this.stageGroup.rotation.x = Math.cos(this.elapsedTime * 0.21) * 0.032;
    } else if (!this.autoDrift) {
      this.stageGroup.rotation.y = THREE.MathUtils.damp(
        this.stageGroup.rotation.y,
        0,
        4.0,
        dt
      );
      this.stageGroup.rotation.x = THREE.MathUtils.damp(
        this.stageGroup.rotation.x,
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
      this.stageGroup.remove(this.points);
    }
    this.stageGroup.remove(this.frameMeshA);
    this.stageGroup.remove(this.frameMeshB);
    this.scene.remove(this.stageGroup);
    if (this.dustPoints) {
      this.scene.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
    }
    for (const tex of this.frameTextureCache.values()) {
      tex.dispose();
    }
    this.frameTextureCache.clear();
    this.frameGeo.dispose();
    this.frameMatA.dispose();
    this.frameMatB.dispose();
    this.geometry?.dispose();
    this.material?.dispose();
    this.dustMaterial?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
