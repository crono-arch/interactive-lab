import * as THREE from 'three';

export interface RailPortalMaterialHandle {
  material: THREE.ShaderMaterial;
  timeUniform: { value: number };
  pulseUniform: { value: number };
  dispose: () => void;
}

export interface RailPortalOptions {
  /** 'entry' = cyan/cobalt vortex (start chain hole), 'exit' = amber/solar vortex (end chain hole) */
  variant: 'entry' | 'exit';
  /** Physical height / width aspect ratio of the wall aperture (UV.x = vertical, UV.y = horizontal on Plane/Plane.001) */
  aspect?: number;
}

const PORTAL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PORTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uAspect;
  uniform float uSwirlDir;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uCoreColor;
  uniform vec3 uHighlightColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    // On Plane & Plane.001: vUv.x spans vertical height (0 bottom -> 1 top), vUv.y spans horizontal width
    vec2 uvCentered = vec2((vUv.y - 0.5) * 2.0, (vUv.x - 0.5) * 2.0);

    // Aspect-corrected coordinates so the dimensional vortex is well-proportioned inside the tall wall doorway
    vec2 p = vec2(uvCentered.x * 1.15, uvCentered.y * uAspect * 0.62);
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Subtle viewing-angle Fresnel shimmer
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.0);

    float t = uTime;
    float spin = t * (1.15 + uPulse * 0.65) * uSwirlDir;

    // Swirling dimensional tunnel distortion
    float swirlAngle = angle + spin - 3.2 * exp(-r * 0.95) * uSwirlDir + 0.35 * sin(r * 5.2 - t * 2.6);
    vec2 swirlUv = vec2(cos(swirlAngle), sin(swirlAngle)) * r;

    float n1 = fbm(swirlUv * 2.1 + vec2(t * 0.28 * uSwirlDir, -t * 0.22));
    float n2 = fbm(swirlUv * 4.2 - vec2(t * 0.45 * uSwirlDir, t * 0.34) + n1 * 0.85);

    // Vivid spiral energy arms radiating from the portal center
    float spiralArms = sin(angle * 5.0 + r * 9.0 * uSwirlDir - t * 3.4 + n1 * 3.8) * 0.5 + 0.5;
    spiralArms = pow(spiralArms, 1.75);

    // Concentric wormhole depth rings pulling smoothly through the aperture
    float depthRings = sin(r * 15.0 - t * 4.4 * uSwirlDir + n2 * 2.2) * 0.5 + 0.5;
    depthRings = pow(depthRings, 2.2) * smoothstep(1.35, 0.05, r);

    // Reactive ripple wave when a robot/carrier passes right through the portal
    float ripplePhase = fract(t * 1.7);
    float passageRipple = exp(-pow((r - ripplePhase * 1.3) * 8.5, 2.0)) * uPulse;

    // Bright glowing portal rim inset cleanly inside the visible wall opening (never hidden by framing walls)
    float boxDist = sdRoundedBox(uvCentered, vec2(0.80, 0.86), 0.18);
    float rimGlow = exp(-abs(boxDist) * 18.0);
    float outerEnergyWash = exp(-max(boxDist, 0.0) * 6.0);

    // Bright central event-horizon core & concentric oval halo
    float coreGlow = exp(-r * 1.9) * (0.75 + 0.35 * sin(t * 3.0 + n1 * 4.0));
    float horizonRing = exp(-pow((r - 0.62) * 5.2, 2.0)) * (0.75 + 0.35 * n2);

    // Floating plasma sparks swirling inside the portal field
    float sparkField = fbm(swirlUv * 8.5 + vec2(t * 0.9 * uSwirlDir, -t * 0.7));
    float sparks = smoothstep(0.68, 0.88, sparkField);

    // Subtle high-tech lab containment scanlines
    float scanline = 0.94 + 0.06 * sin(vUv.x * 140.0 - t * 8.0);

    // Luminous dimensional energy composition (zero black void: rich glowing plasma across the full aperture)
    vec3 col = mix(uCoreColor, uSecondaryColor, clamp(n1 * 0.75 + spiralArms * 0.45, 0.0, 1.0));
    col += uPrimaryColor * (depthRings * 0.65 + spiralArms * 0.38 + horizonRing * 0.95);
    col += uHighlightColor * (coreGlow * 0.75 + sparks * 0.95);
    col += mix(uPrimaryColor, uHighlightColor, 0.55) * (rimGlow * 1.15);
    col += uHighlightColor * (passageRipple * 1.15 + uPulse * 0.38 * horizonRing);
    col += uPrimaryColor * fresnel * 0.32;

    // Keep outer margin softly lit with portal plasma wash so there is never a black gap near the wall edges
    col *= mix(0.55, 1.0, outerEnergyWash) * scanline;

    // Gentle Filmic-style rolloff so bright highlights stay vivid and saturated
    col = col / (vec3(1.0) + col * 0.35);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createRailPortalMaterial(options: RailPortalOptions): RailPortalMaterialHandle {
  const isEntry = options.variant === 'entry';
  const timeUniform = { value: 0 };
  const pulseUniform = { value: 0 };

  const material = new THREE.ShaderMaterial({
    vertexShader: PORTAL_VERTEX_SHADER,
    fragmentShader: PORTAL_FRAGMENT_SHADER,
    uniforms: {
      uTime: timeUniform,
      uPulse: pulseUniform,
      uAspect: { value: options.aspect ?? 1.65 },
      uSwirlDir: { value: isEntry ? -1.0 : 1.0 },
      uPrimaryColor: {
        value: new THREE.Color(isEntry ? 0x22d3ee : 0xfbbf24), // Electric Cyan vs Radiant Amber
      },
      uSecondaryColor: {
        value: new THREE.Color(isEntry ? 0x0284c7 : 0xea580c), // Bright Cobalt-Cyan vs Solar Orange
      },
      uCoreColor: {
        value: new THREE.Color(isEntry ? 0x0c4a6e : 0x7c2d12), // Luminous Deep Cyan vs Warm Ember (no black)
      },
      uHighlightColor: {
        value: new THREE.Color(isEntry ? 0xe0f2fe : 0xfef3c7), // Ice-White Cyan vs Solar Gold-White
      },
    },
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    toneMapped: false,
  });

  material.name = isEntry ? 'rail_portal_entry_mat' : 'rail_portal_exit_mat';

  return {
    material,
    timeUniform,
    pulseUniform,
    dispose: () => {
      material.dispose();
    },
  };
}
