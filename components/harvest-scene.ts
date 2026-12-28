// Each seed keeps its position on the plant throughout the flight, so a reverse
// scroll reconstructs the same ear, spikelets and pods.
const vertex = `#version 300 es
precision highp float;
layout(location = 0) in vec2 uv;
layout(location = 1) in vec3 kernelShape;
layout(location = 2) in vec3 kernelNormal;
uniform float time, spin, burst, progress, aspect, bleed, columns, rows;
uniform int part;
out vec3 normal, position;
out vec2 tex;
out float variation, detached;

const float tau = 6.2831853;
mat2 rot(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}
float hash(float v) {
  return fract(sin(v * 37.45 + 2.13) * 10482.32);
}

vec3 pose(vec3 p) {
  p.xz = rot(spin) * p.xz;
  p.yz = rot(0.09 + 0.07*sin(time*0.8)) * p.yz;
  p.xy = rot(-0.49 + 0.048 * sin(time * 0.76) - progress * 1.15) * p.xy;
  return p;
}

vec3 sphere(vec2 st) {
  float latitude = (st.y-.5)*3.1415926;
  float longitude = st.x*tau;
  return vec3(cos(longitude)*cos(latitude),sin(latitude),sin(longitude)*cos(latitude));
}

// Three stems with alternating rows of kernels and tapered awns.
vec3 wheat(vec2 st, float id) {
  float stem = part == 5 ? id : floor(id / 44.);
  float rank = mod(id,44.);
  float level = floor(rank/4.) / 11.;
  float azimuth = rank*tau*.25 + .28*sin(spin) + .14*stem + .65;
  float height = 1.17 + .12*stem;
  vec3 p;
  if (part == 5) {
    p = vec3(.013*cos(st.x*tau), st.y*height, .013*sin(st.x*tau));
  } else {
    float width = .032*(1.-.44*level*level);
    if (part == 3) {
      p = sphere(st) * vec3(width,.078,width);
      p.xz *= 1.-.48*st.y;
    } else {
      float r = .0032*(1.-st.y);
      p = vec3(r*cos(st.x*tau), .044+st.y*(.13+.07*hash(id)), r*sin(st.x*tau));
    }
    p.xy = rot(-.49+.24*level)*p.xy;
    p.x += width;
    p.xz = rot(azimuth)*p.xz;
    p.y += height - .47 + .48*level + .016*mod(rank,2.);
  }
  p.xy = rot(.55-.246*stem+.045*sin(time*1.7+stem)+.055*sin(spin))*p.xy;
  p += vec3(-.28,-.71,-.14+.035*stem);
  return p;
}

// A split soybean pod. The two curved shells follow the outline of the beans.
vec3 soybean(vec2 st, float id) {
  float pod = part == 6 ? floor(id/2.) : floor(id/3.);
  vec3 p;
  if (part == 6) {
    float t = st.y;
    float side = mod(id,2.)*2.-1.;
    float arc = (st.x-.5)*2.25;
    float radius = .115 * pow(max(.0001,sin(3.14159*t)),.49) * (1.-.11*cos(t*tau*3.));
    p = vec3(side*radius*(.08+cos(arc)), t*.82, radius*sin(arc));
    p.x += .052*sin(3.14159*t);
  } else {
    p = sphere(st)*vec3(.087,.106,.085);
    p.y += .197+.214*mod(id,3.);
    p.x += .052*sin(3.14159*p.y/.82);
    p.z += .038;
  }
  p.xz = rot(.52*sin(spin+pod*2.)) * p.xz;
  p.xy = rot(-.5-.67*pod+.066*sin(time+pod))*p.xy;
  return p+vec3(.18,-.56-.095*pod,.2-.08*pod);
}

vec3 crop(vec2 st, float id) {
  return part < 6 ? wheat(st,id) : soybean(st,id);
}

// Longitudinal ribs, a folded centre vein and curled leaf tips.
vec3 husk(vec2 st, float id) {
  float t = st.y;
  float side = st.x * 2. - 1.;
  float seed = hash(id);
  float a = id * 2.4 + 0.35 + 0.36 * t;
  float length = 0.74 + 0.74 * seed;
  float spread = (0.42 + 0.42 * hash(id+12.)) * t*t;
  float width = pow(max(0.001, sin(3.14159*t)), 0.74) * (0.21 + 0.105*seed);
  float radius = .026 + .242*smoothstep(0.,.32,t) + spread;
  float bend = pow(t,3.) * (.34 + .81 * hash(id+3.));
  float y = -1.02 + t * length - bend * .71;
  float ridge = .09*side*side - .028*abs(side);
  vec3 p = vec3(radius - ridge*width*5., y, side * width);
  p.y += side * width * t * sin(id + 3.*t) + .025*t*sin(13.*t+id);
  p.xz = rot(a) * p.xz;
  p.x += .035*t*t*sin(time*1.5+id);
  return p;
}

void main() {
  float id = float(gl_InstanceID);
  float seed = hash(id);
  float angle = tau * (mod(id,columns) / columns);
  float row = floor(id/columns);
  float t = (row + 0.5) / rows;
  float flight = smoothstep(0.015 + .13*(1.-t), .42 + .08*seed, progress);
  float release = max(flight, smoothstep(0.03*seed, 1., burst));
  vec3 p;
  variation = seed;
  tex = uv;
  detached = release;
  if (part == 0) {
    float radius = .242 * (1. - .11*t - .17*pow(t,4.));
    radius *= sqrt(max(.04,1.-pow(max(0.,(t-.89)/.11),2.)));
    radius *= .76 + .24*smoothstep(0.,.09,t);
    angle += .14*sin(3.*t) + .024*(seed-.5);
    float wave = max(0., 1. - abs(mod(time*.88 - t*1.4 + seed*.21, 5.) - 2.) * 2.);
    float lift = wave*wave*(.045+.16*seed)*(1.-release);
    vec3 size = vec3(radius*3.32/columns,.86/rows,.051);
    size *= .97+.075*hash(id+34.);
    vec3 n = normalize(kernelNormal/size);
    vec3 grain = kernelShape*size;
    grain.yz = rot(.07*sin(id) + .55*smoothstep(.9,1.,t)) * grain.yz;
    vec3 onEar = grain + vec3(0.,-.72 + 1.61*t + .005*sin(id),radius + lift);
    onEar.xz = rot(angle) * onEar.xz;
    n.xz = rot(angle) * n.xz;
    onEar = pose(onEar);
    n = pose(n);
    p = onEar;
    normal = n;
    if (release > .0001) {
      // A wave first peels the kernels off, then winds them into two braided streams.
      float spiral = angle + spin + t*5.2 + progress*6. + release*1.7;
      float distance = .62 + .58*seed;
      vec3 loose = vec3(cos(spiral)*distance, (t-.5)*1.78, sin(spiral)*distance);
      loose.xy = rot(-.42 + .25*sin(time)) * loose.xy;
      float orbit = time*.79 + 9.6*t + id*tau*.5 + progress*6.8;
      float orbitRadius = .91 + .19*hash(id+19.);
      vec3 ring = vec3(orbitRadius*cos(orbit), .31*sin(orbit) + .15*(seed-.5), .72*sin(orbit));
      ring.xy = rot(.48 + .32*sin(3.*t)) * ring.xy;
      float gather = smoothstep(.27,.55,progress);
      vec3 destination = mix(loose,ring,gather);
      float turn = release*(time*2. + 50.*seed);
      vec3 piece = grain;
      piece.xy = rot(turn) * piece.xy;
      piece.yz = rot(turn*.7) * piece.yz;
      vec3 looseNormal = n;
      looseNormal.xy = rot(turn) * looseNormal.xy;
      looseNormal.yz = rot(turn*.7) * looseNormal.yz;
      normal = mix(n,looseNormal,release);
      float scale = mix(.44 + 1.1*seed,.18 + .49*seed,gather);
      float trail = 1. - smoothstep(.63,.94,progress);
      p = mix(onEar, destination + piece*scale,release) * trail;
      p.xy += .15 * sin(progress*6.28) * vec2(0.2,1.);
      p.xy *= 1. + .48 * sin(3.14*flight);
    }
    tex = kernelShape.xy;
  } else if (part == 1) {
    vec3 leaf = husk(uv,id);
    vec3 du = husk(uv+vec2(.002,0.),id)-leaf;
    vec3 dv = husk(uv+vec2(0.,.002),id)-leaf;
    normal = pose(normalize(cross(du,dv)));
    p = pose(leaf) * (1.-smoothstep(.03,.27,progress)) * (1.-.84*burst);
  } else if (part >= 3) {
    vec3 origin = crop(uv,id);
    // Sample inside the poles so the sphere's zero-area end caps have a stable normal.
    vec2 sampleUV = vec2(uv.x,clamp(uv.y,.01,.99));
    vec3 base = crop(sampleUV,id);
    vec3 du = crop(sampleUV+vec2(.002,0.),id)-base;
    vec3 dv = crop(sampleUV+vec2(0.,.002),id)-base;
    normal = part == 4 ? vec3(0.,.6,.8) : normalize(cross(du,dv));
    float detach = max(burst,smoothstep(.02,.34,progress));
    if (part == 3 || part == 7) {
      float a = tau*seed + spin + progress*7.;
      vec3 center = crop(vec2(.5,.5),id);
      vec3 orbit = vec3(1.08*cos(a),.51*sin(a*2.),.55*sin(a));
      vec3 grain = origin - center;
      grain.xy = rot(detach*a)*grain.xy;
      p = mix(origin,orbit+grain*.71,detach);
      p *= 1.-smoothstep(.63,.94,progress);
    } else {
      p = origin*(1.-detach);
    }
  } else {
    // A light scattering of sunlit pollen in the foreground.
    float phase = hash(id+2.)*tau;
    float a = phase + time*(.06 + seed*.21);
    float r = .47 + hash(id+15.)*.87;
    p = vec3(cos(a)*r, sin(a)*r, cos(phase)*.7);
    p.y += .095*sin(time+id);
    p.xy += (uv-.5)*(.005 + .021*seed*seed);
    normal = vec3(0.,0.,1.);
  }
  position = p;
  p.y += .032*sin(1.2*time) + .05;
  float depth = 1. - p.z*.22;
  float safeBleed = max(1., bleed);
  gl_Position = vec4(p.x / (aspect * safeBleed), p.y / safeBleed, -.34*p.z, depth*1.23);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
in vec3 normal, position;
in vec2 tex;
in float variation, detached;
out vec4 color;
void main() {
  vec3 n = normalize(normal);
  vec3 light = normalize(vec3(-.47,.69,.54));
  vec3 halfVector = normalize(light+vec3(0.,0.,1.));
  if (part == 2) {
    float d = length(tex-.5);
    if (d > .5) discard;
    color = vec4(1.,.96,.66,(1.-smoothstep(.1,.5,d))*(.4+.6*variation));
    return;
  }
  if (part >= 3) {
    if (n.z < 0.) n = -n;
    float shine = max(0.,dot(n,light));
    float rim = pow(1.-abs(n.z),2.);
    vec3 base = mix(vec3(.86,.47,.09),vec3(1.,.79,.32),variation);
    if (part == 6) {
      float stripe = .04*sin(116.*tex.x)+.02*sin(172.*tex.x+tex.y*6.);
      base = mix(vec3(.23,.50,.07),vec3(.76,.89,.29),tex.x+stripe);
      base += .12*smoothstep(.45,.5,abs(tex.x-.5));
    } else if (part == 7) {
      float hilum = 1.-smoothstep(.08,.15,length((tex-vec2(.29,.5))*vec2(3.,1.)));
      base = mix(vec3(1.,.84,.46),vec3(.46,.26,.075),hilum);
    }
    color = vec4(base*(.65+.45*shine) + .18*rim + .15*pow(shine,12.),1.);
    return;
  }
  if (part == 0) {
    float diffuse = max(0.,dot(light,n));
    float soft = .5+.5*dot(light,n);
    float gloss = pow(max(0.,dot(n,halfVector)),23.);
    float edge = smoothstep(.65,1.36,length(tex));
    vec3 amber = mix(vec3(.96,.40,.01),vec3(1.,.73,.055),variation);
    vec3 base = mix(amber,vec3(1.,.91,.48),soft*soft*.78);
    base *= mix(.75 + .27*smoothstep(-.21,.3,position.z),1.,detached);
    base *= (1.-edge*.34)*(.8 + .32*diffuse);
    color = vec4(base + gloss*vec3(.33,.31,.26),1.);
  } else {
    if (n.z < 0.) n = -n;
    float u = tex.x + .006*sin(tex.y*9.);
    float ribs = .04*sin(300.*u)+.025*sin(682.*u)+.08*sin(69.*u);
    float vein = .17*exp(-abs(tex.x-.5)*90.);
    float lightness = .46 + .42*dot(n,light) + .28*variation + ribs + vein;
    vec3 green = mix(vec3(.035,.19,.025),vec3(.72,.87,.18),lightness);
    green = mix(vec3(.93,.84,.37),green,smoothstep(.0,.43,tex.y));
    green += .1*pow(max(0.,dot(n,halfVector)),9.);
    color = vec4(green,1.);
  }
}`;

export function harvestRenderer(canvas: HTMLCanvasElement, compact: boolean) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!context) return null;
  const gl = context;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Harvest shader", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const uniform = (key: string) => gl.getUniformLocation(program, key);
  const clock = uniform("time"), spin = uniform("spin"), burst = uniform("burst");
  const progress = uniform("progress"), aspect = uniform("aspect"), bleed = uniform("bleed"), part = uniform("part");
  const columns = 16, rows = 33;
  gl.uniform1f(uniform("columns"), columns);
  gl.uniform1f(uniform("rows"), rows);

  function grid(xCount: number, yCount: number, kernel = false) {
    const vertices = [], indices = [];
    for (let y = 0; y <= yCount; y++) {
      for (let x = 0; x <= xCount; x++) {
        const u = x/xCount, v = y/yCount;
        vertices.push(u, v);
        if (kernel) {
          // All 528 kernels share the same surface and normals across frames.
          const phi = (v - .5) * Math.PI, theta = u * 2 * Math.PI;
          const unit = [Math.cos(theta)*Math.cos(phi), Math.sin(phi), Math.sin(theta)*Math.cos(phi)];
          for (const power of [.64, 1.36]) {
            for (const axis of unit) vertices.push(Math.sign(axis) * Math.abs(axis) ** power);
          }
        }
        if (x && y) {
          const i = y*(xCount+1)+x;
          indices.push(i-xCount-2, i-xCount-1, i, i-xCount-2, i, i-1);
        }
      }
    }
    const vao = gl.createVertexArray();
    const points = gl.createBuffer(), triangles = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    const stride = kernel ? 8 * Float32Array.BYTES_PER_ELEMENT : 0;
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    if (kernel) {
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 2 * Float32Array.BYTES_PER_ELEMENT);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 5 * Float32Array.BYTES_PER_ELEMENT);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { vao, points, triangles, count: indices.length };
  }
  const meshes = [
    { ...grid(compact ? 8 : 10, 6, true), countInstances: columns*rows },
    { ...grid(12, 28), countInstances: 7 },
    { ...grid(1, 1), countInstances: 105 },
    { ...grid(8, 6), countInstances: 3*44 }, // wheat grains
    { ...grid(3, 1), countInstances: 3*44 }, // awns
    { ...grid(6, 2), countInstances: 3 }, // stems
    { ...grid(12, 32), countInstances: 4 }, // pod halves
    { ...grid(16, 12), countInstances: 6 }, // soybeans
  ];
  return {
    resize(left: number, bottom: number, width: number, height: number, canvasBleed: number) {
      gl.viewport(Math.round(left), Math.round(bottom), Math.round(width), Math.round(height));
      gl.uniform1f(aspect, width / height);
      gl.uniform1f(bleed, canvasBleed);
    },
    draw(seconds: number, rotation: number, scatter: number, scroll: number) {
      gl.uniform1f(clock,seconds);
      gl.uniform1f(spin,rotation);
      gl.uniform1f(burst,scatter);
      gl.uniform1f(progress,scroll);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const [index, mesh] of meshes.entries()) {
        if (index === 1 && scroll >= .27) continue;
        if (index >= 4 && index <= 6 && scroll >= .34) continue;
        if (index === 2) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        } else gl.disable(gl.BLEND);
        gl.uniform1i(part,index);
        gl.bindVertexArray(mesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, mesh.countInstances);
      }
      gl.disable(gl.BLEND);
    },
    dispose() {
      for (const mesh of meshes) {
        gl.deleteBuffer(mesh.points);
        gl.deleteBuffer(mesh.triangles);
        gl.deleteVertexArray(mesh.vao);
      }
      gl.deleteProgram(program);
    },
  };
}
