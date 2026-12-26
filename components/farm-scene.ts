import { farmHabitats, type FarmAnimal } from "./farm-animals";

const vertexSource = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  // Full-screen triangle without vertex buffers.
  vec2 pos = vec2(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform float uTime;
uniform float uAspect;
uniform float uImgAspect;
uniform vec2 uFocal;
uniform vec2 uLook;
uniform vec2 uParallax;
uniform vec2 uSunOrigin;
uniform vec2 uTouch;
uniform float uTouchAge;
uniform float uPivot;
uniform float uZoom;
uniform float uHover;
uniform float uFlipX;
uniform int uMode;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Compute CSS object-fit: cover UV with gentle overscan for parallax safety.
vec2 coverUv(vec2 screenUv, float zoomAmount) {
  vec2 uv = vec2(screenUv.x, 1.0 - screenUv.y); // top-down image space
  float safeZoom = 1.0 - 0.048 - 0.042 * zoomAmount;
  vec2 scale = vec2(1.0);
  if (uAspect > uImgAspect) {
    scale.y = uImgAspect / uAspect;
  } else {
    scale.x = uAspect / uImgAspect;
  }
  scale *= safeZoom;
  vec2 focal = uFocal;
  if (uFlipX > 0.5) {
    uv.x = 1.0 - uv.x;
  }
  vec2 mapped = focal * (1.0 - scale) + uv * scale;
  return clamp(mapped, vec2(0.002), vec2(0.998));
}

// Multi-step Parallax Occlusion Mapping (POM) pivoted around uPivot
// so foreground grass/reeds/animals shift cleanly in front of distant fences/trees
// without background halo bleed.
vec2 parallaxUv(vec2 baseUv, vec2 shift) {
  const int STEPS = 14;
  vec2 stepUv = -shift / float(STEPS);
  // True window-parallax ray: start at depth = 1.0 (closest foreground) and march back to depth = 0.0.
  vec2 currUv = baseUv + shift * (1.0 - uPivot);
  float layerDepth = 1.0;
  float stepDepth = 1.0 / float(STEPS);

  float prevDiff = -1.0;
  vec2 prevUv = currUv;
  float sampledDepth = texture(uDepth, clamp(currUv, vec2(0.002), vec2(0.998))).r;

  for (int i = 0; i < STEPS; i++) {
    float diff = sampledDepth - layerDepth;
    if (diff >= 0.0) {
      // Linearly interpolate exact surface intersection between previous and current ray step.
      float denom = diff - prevDiff;
      float weight = denom > 0.0001 ? clamp(diff / denom, 0.0, 1.0) : 0.0;
      return clamp(mix(currUv, prevUv, weight), vec2(0.002), vec2(0.998));
    }
    prevUv = currUv;
    prevDiff = diff;
    currUv += stepUv;
    layerDepth -= stepDepth;
    sampledDepth = texture(uDepth, clamp(currUv, vec2(0.002), vec2(0.998))).r;
  }
  return clamp(currUv, vec2(0.002), vec2(0.998));
}

float headMask(vec2 uv, vec2 center, vec2 radius) {
  return 1.0 - smoothstep(0.25, 1.0, length((uv - center) / radius));
}

// A short shower scatters, bounces, then settles into the yard.
vec3 scatterGrain(vec2 ground, float age, vec3 color) {
  if (abs(ground.x) > 0.37 || ground.y < -0.12 || ground.y > 0.49) return color;
  float fade = 1.0 - smoothstep(1.28, 1.9, age);
  for (int i = 0; i < 22; i++) {
    float id = float(i);
    float random = hash21(vec2(id, 9.0));
    float time = age - random * 0.18;
    if (time < 0.0) continue;
    float spread = min(time * 1.65, 1.0);
    vec2 rest = vec2((random - 0.5) * 0.6, (hash21(vec2(id, 31.0)) - 0.5) * 0.19) * spread;
    float arc = max(0.0, 0.19 + time * (1.16 + random * 0.26) - 3.45 * time * time);
    arc += max(0.0, sin((time - 0.52) * 14.0)) * exp(-5.0 * abs(time - 0.52))
      * 0.05 * step(0.52, time);
    float shadow = 1.0 - smoothstep(0.004, 0.019, length((ground - rest) * vec2(1.0, 2.0)));
    color *= 1.0 - 0.35 * shadow * fade;
    vec2 grain = ground - rest - vec2(0.0, arc);
    float rotation = id + min(time, 0.74) * 8.0;
    grain = mat2(cos(rotation), sin(rotation), -sin(rotation), cos(rotation)) * grain;
    float seed = 1.0 - smoothstep(0.009, 0.016, length(grain * vec2(1.0, 1.75)));
    vec3 gold = mix(vec3(0.66, 0.34, 0.075), vec3(1.0, 0.88, 0.48), smoothstep(-0.008, 0.008, grain.y));
    color = mix(color, gold, seed * fade);
  }
  return color;
}

void main() {
  vec2 baseUv = coverUv(vUv, uZoom);
  vec2 shift = vec2(uLook.x * uParallax.x, uLook.y * uParallax.y);
  if (uFlipX > 0.5) shift.x = -shift.x;

  vec2 uv = parallaxUv(baseUv, shift);
  vec3 maps = texture(uDepth, uv).rgb;
  float depth = maps.r;
  float ambientMask = maps.g;
  float subjectMask = maps.b;

  float t = uTime;
  vec2 finalUv = uv;
  vec3 lightAdd = vec3(0.0);
  vec2 touchUv = coverUv(uTouch, uZoom);
  vec2 fromTouch = (vUv - uTouch) * vec2(uAspect, 1.0);
  bool reacting = uTouchAge < 2.3;

  if (uMode == 2) {
    // ===== POND HABITAT (DUCKS): Photorealistic masked water ripples & sunlit glints =====
    float water = smoothstep(0.08, 0.72, ambientMask) * (1.0 - smoothstep(0.15, 0.55, subjectMask));
    // Perspective scaling: finer ripples near the distant bank, wider closer to the viewer.
    float persp = mix(1.75, 0.65, smoothstep(0.26, 0.92, uv.y));
    float w1 = sin(uv.y * 155.0 * persp + uv.x * 26.0 - t * 1.45);
    float w2 = sin(uv.y * 245.0 * persp - uv.x * 41.0 + t * 1.15 + 1.3);
    float w3 = sin((uv.x * 62.0 + uv.y * 110.0 * persp) + t * 0.9);
    float wave = (w1 * 0.48 + w2 * 0.32 + w3 * 0.20);

    // Tactile expanding water ring when user clicks the duck banner.
    float ringWave = 0.0;
    if (reacting) {
      float distance = length(fromTouch * vec2(1.0, 2.1));
      float front = distance - uTouchAge * 0.82;
      float envelope = exp(-13.0 * abs(front)) * (1.0 - smoothstep(0.65, 2.3, uTouchAge));
      ringWave = cos(front * 69.0) * envelope;
    }

    vec2 rippleOffset = vec2(
      (w3 * 0.0011 + ringWave * 0.007),
      (wave * 0.0017 + ringWave * 0.012)
    ) * water;
    vec2 waterUv = clamp(uv + rippleOffset, vec2(0.002), vec2(0.998));

    // Re-check subjectMask at refracted coordinate so water never pulls white duck feathers into ripples.
    float dstSubject = texture(uDepth, waterUv).b;
    finalUv = mix(uv, waterUv, 1.0 - smoothstep(0.08, 0.35, dstSubject));

    // Subtle sunlit specular highlights dancing across water wave crests.
    float glintBand = smoothstep(0.24, 0.62, uv.y) * (1.0 - smoothstep(0.75, 0.98, uv.y));
    float crest = pow(max(0.0, wave * 0.5 + 0.5), 7.5);
    float shimmer = pow(max(0.0, w1 * w2), 3.0);
    float spec = ((crest * 0.048 + shimmer * 0.036) * glintBand + max(0.0, ringWave) * 0.24) * water;
    lightAdd += vec3(0.94, 0.98, 0.91) * spec;

    // Gentle synchronized buoyancy breath on floating ducks only (imperceptibly natural).
    if (subjectMask > 0.25) {
      float lift = reacting ? sin(uTouchAge * 7.0) * exp(-length(fromTouch) * 2.0 - uTouchAge * 2.3) * 0.009 : 0.0;
      float bob = (sin(t * 1.4 + uv.x * 7.5) * 0.0011 + lift) * smoothstep(0.25, 0.85, subjectMask);
      vec2 bobUv = clamp(uv + vec2(0.0, bob), vec2(0.002), vec2(0.998));
      if (texture(uDepth, bobUv).b > 0.2) finalUv = bobUv;
    }
  } else {
    // ===== PASTURE (PIGS) & COURTYARD (CHICKENS): Delicate foliage breeze & golden-hour air =====
    float foliage = smoothstep(0.15, 0.85, ambientMask) * (1.0 - smoothstep(0.1, 0.45, subjectMask));
    float gust = sin(t * 1.15 + uv.x * 11.0 + uv.y * 5.0) * 0.6 + sin(t * 2.1 - uv.x * 19.0) * 0.4;
    vec2 sway = vec2(gust * 0.00125, abs(gust) * 0.00045) * foliage;
    if (uMode == 0 && reacting) {
      float grassDistance = length(fromTouch * vec2(1.0, 1.45));
      float front = grassDistance - uTouchAge * 0.66;
      float rustle = sin(front * 41.0) * exp(-8.0 * abs(front) - uTouchAge * 1.7);
      sway += rustle * vec2(0.012, 0.006) * foliage;
      lightAdd += vec3(0.2, 0.25, 0.09) * max(rustle, 0.0) * foliage;
    }
    vec2 breezeUv = clamp(uv + sway, vec2(0.002), vec2(0.998));
    // Guard against bleeding into hero animals or wooden fence.
    if (texture(uDepth, breezeUv).b < 0.15) {
      finalUv = breezeUv;
    }

    if (reacting && subjectMask > 0.35) {
      // Local masks follow the heads in the source photographs.
      float response = sin(uTouchAge * 7.5) * exp(-uTouchAge * 1.55) * smoothstep(0.0, 0.13, uTouchAge);
      float direction = clamp((touchUv.x - uv.x) * 9.0, -1.0, 1.0);
      vec2 motion;
      if (uMode == 0) {
        float heads = max(headMask(uv, vec2(.607, .51), vec2(.054, .13)),
          max(headMask(uv, vec2(.693, .69), vec2(.056, .14)), headMask(uv, vec2(.8, .54), vec2(.057, .16))));
        motion = vec2(direction * 0.012, -0.026) * heads * response;
      } else {
        float chicks = max(headMask(uv, vec2(.29, .69), vec2(.031, .075)),
          headMask(uv, vec2(.325, .68), vec2(.032, .09)));
        motion = vec2(direction * 0.005, 0.025) * chicks * abs(response);
      }
      vec2 poseUv = uv - motion;
      finalUv = mix(uv, poseUv, smoothstep(0.28, 0.8, texture(uDepth, poseUv).b));
    }

    // Subtle sunlit golden motes drifting slowly through the warm backlight.
    vec2 moteGrid = uv * vec2(18.0, 7.5) + vec2(-t * 0.14, t * 0.05);
    vec2 cell = floor(moteGrid);
    vec2 f = fract(moteGrid) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.78) {
      vec2 drift = vec2(sin(t * 0.7 + rnd * 25.0), cos(t * 0.6 + rnd * 19.0)) * 0.26;
      float dMote = length(f - drift);
      float mote = (1.0 - smoothstep(0.02, 0.16, dMote)) * (0.45 + 0.55 * sin(t * 1.8 + rnd * 40.0));
      float airZone = (1.0 - smoothstep(0.12, 0.75, uv.y)) * (1.0 - depth * 0.55);
      lightAdd += vec3(1.0, 0.92, 0.72) * mote * airZone * 0.095;
    }
  }

  vec3 color = texture(uColor, finalUv).rgb;

  // Dynamic golden-hour atmospheric sunlight bloom shifting subtly with camera look & hover.
  vec2 sunPos = uSunOrigin + vec2(uLook.x * 0.05, uLook.y * 0.03);
  float sunDist = length((uv - sunPos) * vec2(uImgAspect * 0.55, 1.0));
  float sunGlow = exp(-sunDist * 2.35) * (0.065 + 0.05 * uHover + 0.03 * uZoom);
  vec3 sunTint = uMode == 2 ? vec3(0.92, 1.0, 0.94) : vec3(1.0, 0.91, 0.72);
  color += sunTint * sunGlow * (1.0 - depth * 0.35);

  // Subtle editorial highlight lift on hero animals when hovered or expanded.
  float heroFocus = subjectMask * (0.028 * uHover + 0.035 * uZoom);
  color = color * (1.0 + heroFocus) + lightAdd;
  if (uMode == 1 && uTouchAge < 1.9) color = scatterGrain(fromTouch, uTouchAge, color);

  // Preserve filmic highlight roll-off without crushing natural photography tones.
  color = clamp(color, 0.0, 1.0);
  fragColor = vec4(color, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to allocate shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Shader compile error";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function createTexture(gl: WebGL2RenderingContext, image: HTMLImageElement, unit: number) {
  const texture = gl.createTexture();
  if (!texture) throw new Error("Unable to allocate texture");
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return texture;
}

export async function createFarmScene(canvas: HTMLCanvasElement, kind: FarmAnimal) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const spec = farmHabitats[kind];
  const [colorImage, depthImage] = await Promise.all([
    loadImage(spec.image),
    loadImage(spec.depthMap),
  ]);

  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "Program link error";
    gl.deleteProgram(program);
    throw new Error(info);
  }

  const colorTexture = createTexture(gl, colorImage, 0);
  const depthTexture = createTexture(gl, depthImage, 1);
  const vao = gl.createVertexArray();
  const imgAspect = colorImage.naturalWidth / Math.max(1, colorImage.naturalHeight);

  const loc = {
    uColor: gl.getUniformLocation(program, "uColor"),
    uDepth: gl.getUniformLocation(program, "uDepth"),
    uTime: gl.getUniformLocation(program, "uTime"),
    uAspect: gl.getUniformLocation(program, "uAspect"),
    uImgAspect: gl.getUniformLocation(program, "uImgAspect"),
    uFocal: gl.getUniformLocation(program, "uFocal"),
    uLook: gl.getUniformLocation(program, "uLook"),
    uParallax: gl.getUniformLocation(program, "uParallax"),
    uSunOrigin: gl.getUniformLocation(program, "uSunOrigin"),
    uTouch: gl.getUniformLocation(program, "uTouch"),
    uTouchAge: gl.getUniformLocation(program, "uTouchAge"),
    uPivot: gl.getUniformLocation(program, "uPivot"),
    uZoom: gl.getUniformLocation(program, "uZoom"),
    uHover: gl.getUniformLocation(program, "uHover"),
    uFlipX: gl.getUniformLocation(program, "uFlipX"),
    uMode: gl.getUniformLocation(program, "uMode"),
  };

  gl.useProgram(program);
  gl.uniform1i(loc.uColor, 0);
  gl.uniform1i(loc.uDepth, 1);
  gl.uniform1f(loc.uImgAspect, imgAspect);
  gl.uniform2f(loc.uParallax, spec.parallax[0], spec.parallax[1]);
  gl.uniform2f(loc.uSunOrigin, spec.sunOrigin[0], spec.sunOrigin[1]);
  gl.uniform1f(loc.uPivot, spec.pivotDepth);
  gl.uniform1i(loc.uMode, spec.mode);

  const narrowQuery = matchMedia("(max-width: 780px)");
  let aspect = 1;
  let elapsed = 0;
  let touchAge = 10;
  let touchX = 0.5;
  let touchY = 0.5;
  let targetX = 0;
  let targetY = 0;
  let lookX = 0;
  let lookY = 0;
  let targetHover = 0;
  let hover = 0;
  let zoom = 0;

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, width < 780 ? 1.75 : 1.5);
    const pxW = Math.max(1, Math.round(width * dpr));
    const pxH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    aspect = width / height;
    gl!.viewport(0, 0, pxW, pxH);
  }

  function draw(dt: number, travel: number, opened: boolean) {
    elapsed += dt;
    touchAge += dt;

    const ease = Math.min(1, dt * 5.2);
    const hoverEase = Math.min(1, dt * 4.5);
    hover += (targetHover - hover) * (dt ? hoverEase : 1);
    zoom += (Number(opened) - zoom) * (dt ? ease : 1);

    // Combine subtle autonomous breathing with pointer look and vertical scroll depth parallax.
    const idleX = Math.sin(elapsed * 0.42 + spec.mode * 1.9) * 0.16 * (1 - hover * 0.75);
    const idleY = Math.cos(elapsed * 0.31 + spec.mode * 1.1) * 0.11 * (1 - hover * 0.75);
    const scrollY = Math.max(-1, Math.min(1, travel)) * 0.58;
    const desiredX = targetX * hover + idleX;
    const desiredY = Math.max(-1.15, Math.min(1.15, targetY * hover + idleY + scrollY));

    lookX += (desiredX - lookX) * (dt ? ease : 1);
    lookY += (desiredY - lookY) * (dt ? ease : 1);

    const isNarrow = narrowQuery.matches;
    const focal = isNarrow ? spec.focalMobile : spec.focalDesktop;
    const flipX = isNarrow && spec.flipOnMobile ? 1 : 0;

    gl!.useProgram(program);
    gl!.bindVertexArray(vao);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, colorTexture);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, depthTexture);

    gl!.uniform1f(loc.uTime, elapsed);
    gl!.uniform1f(loc.uAspect, aspect);
    gl!.uniform2f(loc.uFocal, focal[0], focal[1]);
    gl!.uniform2f(loc.uLook, lookX, lookY);
    gl!.uniform2f(loc.uTouch, touchX, touchY);
    gl!.uniform1f(loc.uTouchAge, touchAge);
    gl!.uniform1f(loc.uZoom, zoom);
    gl!.uniform1f(loc.uHover, hover);
    gl!.uniform1f(loc.uFlipX, flipX);

    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  return {
    resize,
    draw,
    look(nx: number, ny: number) {
      targetX = Math.max(-1, Math.min(1, (nx - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, (ny - 0.5) * 2));
      targetHover = 1;
    },
    leave() {
      targetHover = 0;
    },
    pulse(nx: number, ny: number) {
      touchAge = 0;
      touchX = Math.max(0.05, Math.min(0.95, nx));
      const ground = kind === "ga" ? Math.max(0.62, ny) : ny;
      touchY = Math.max(0.09, Math.min(0.95, 1 - ground));
    },
    dispose() {
      gl.deleteTexture(colorTexture);
      gl.deleteTexture(depthTexture);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    },
  };
}
