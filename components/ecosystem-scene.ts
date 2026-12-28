import * as T from "three";
import { ECOSYSTEM_SLOTS, type EcosystemNodeId } from "@/lib/home-ecosystem";
import {
  ISLAND_CENTER,
  TAU,
  makeAnimal,
  makeBase,
  makeBridge,
  makeHub,
  makeIsland,
  makeSprout,
  makeTruck,
  makeVisitor,
} from "./ecosystem-models";

const smooth = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;

function waterSurface() {
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      varying vec2 shore;
      void main(){
        shore = position.xy;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 shore;
      uniform float clock;
      void main() {
        float d=length(shore);
        float a=atan(shore.x,shore.y);
        float stream=sin(shore.x*11.+sin(shore.y*6.)+clock*1.6);
        float waves=sin(d*38.+stream*1.8-clock*2.)*.5+.5;
        float shine=pow(waves,12.)*(.45+.35*sin(a*16.+clock));
        vec3 water=mix(vec3(.015,.28,.28),vec3(.13,.66,.59),.4+.3*stream+.2*sin(d*3.+clock));
        gl_FragColor=vec4(water+vec3(.42,.48,.38)*shine,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.CircleGeometry(5.49, 96), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.098;
  return mesh;
}

function nameplate(text: string, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#14533e";
  ctx.fillRect(0, 0, 512, 112);
  ctx.fillStyle = "#fff9d2";
  ctx.font = "bold 65px Arial";
  ctx.textAlign = "center";
  ctx.fillText(text, 256, 80, 478);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }));
}

export function createEcosystemScene(canvas: HTMLCanvasElement, compact: boolean) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-7, 7, 5, -5, 0.1, 70);
  const sun = new T.DirectionalLight(0xfff0d6, 2.65);
  sun.position.set(-7, 11, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 32 });
  sun.shadow.mapSize.setScalar(compact ? 768 : 1280);
  sun.shadow.normalBias = 0.011;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 3;
  const rim = new T.DirectionalLight(0xfff4d3, 0.62);
  rim.position.set(3, 4, -6);
  scene.add(sun, rim, new T.HemisphereLight(0xe8f4ff, 0xcab293, 1.32));

  const material = new T.MeshLambertMaterial({ vertexColors: true });
  const breeze = { value: 0 };
  // Sway the crowns without moving the foundations or issuing separate tree draws.
  const landMaterial = material.clone();
  landMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze;
    shader.vertexShader =
      "uniform float breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      transformed.x += .035 * max(position.y,0.) * sin(2.3*breeze + 2.*position.x + position.z);
    `,
      );
  };
  const base = new T.Group();
  const water = waterSurface();
  const hub = makeHub(material);
  const sprout = makeSprout(material);
  const brand = nameplate("Organic Green", 1.62, 0.35);
  brand.position.set(0, -0.18, 0.36);
  brand.rotation.x = -0.32;
  sprout.add(brand);
  const foundation = makeBase(material);
  const trucks = [makeTruck(material, 0x29704e), makeTruck(material, 0xca4d29)];
  for (const part of [sprout, ...trucks]) part.castShadow = false;
  const hitMeshes: T.Mesh[] = [];
  base.add(foundation, hub, sprout, water, ...trucks);
  scene.add(base);
  const logo = new T.TextureLoader().load("/assets/home/nt-vina-outro.webp");
  logo.colorSpace = T.SRGBColorSpace;
  const islands = ECOSYSTEM_SLOTS.map(({ id }, index) => {
    const angle = Math.PI - (index * TAU) / 5;
    const pivot = new T.Group();
    pivot.rotation.y = angle;
    scene.add(pivot);
    const island = new T.Group();
    const { ground, building } = makeIsland(id, material);
    ground.position.z = building.position.z = -ISLAND_CENTER;
    ground.material = landMaterial;
    island.add(ground, building);
    pivot.add(island);
    const bridge = makeBridge(material);
    pivot.add(bridge);
    if (id === "feed") {
      for (const side of [1, -1]) {
        const sign = new T.Mesh(
          new T.PlaneGeometry(0.65, 0.4),
          new T.MeshBasicMaterial({ map: logo, alphaTest: 0.45 }),
        );
        sign.rotation.y = side === 1 ? 0 : Math.PI;
        sign.position.set(-0.55, 1.659, 3.21 + side * 0.437);
        building.add(sign);
      }
    }
    if (id === "mart" || id === "food") {
      const sign = nameplate(id === "mart" ? "Organic Green Mart" : "WINFOOD", id === "mart" ? 1.54 : 0.9, 0.21);
      sign.position.set(0, id === "mart" ? 0.984 : 1, id === "mart" ? 4.104 : 4.069);
      building.add(sign);
    }
    if (id === "farm") {
      const sign = nameplate("FARM", 0.45, 0.105);
      sign.position.set(0, 0.62, 3.401);
      building.add(sign);
    }
    for (const mesh of [ground, building]) {
      mesh.userData.unit = id;
      hitMeshes.push(mesh);
    }
    return { id, angle, pivot, island, ground, building, bridge };
  });
  const section = (id: EcosystemNodeId) => islands.find((i) => i.id === id)!.island;
  const animalMaterial = material.clone();
  animalMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze;
    shader.vertexShader =
      "uniform float breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      float foot = 1.-smoothstep(.01,.108,position.y);
      float stride = sin(breeze*7.+modelMatrix[3].z);
      transformed.x += foot*.037*sign(position.x*position.z)*stride;
      transformed.y += foot*.02*max(0.,stride*sign(position.x*position.z));
    `,
      );
  };
  const animals = Array.from({ length: 6 }, (_, i) => makeAnimal(animalMaterial, i < 2));
  section("farm").add(...animals);
  // A single reusable radial texture gives moving objects a contact shadow.
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = 64;
  const ctx = stamp.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, "#13291cb0");
  gradient.addColorStop(0.6, "#15281055");
  gradient.addColorStop(1, "#15281000");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const shade = new T.MeshBasicMaterial({ map: new T.CanvasTexture(stamp), transparent: true, depthWrite: false });
  function contact(parent: T.Object3D, w: number, d: number, y: number, x = 0, z = 0) {
    const patch = new T.Mesh(new T.PlaneGeometry(w, d), shade);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, y, z);
    parent.add(patch);
    return patch;
  }
  for (const truck of trucks) contact(truck, 1.18, 0.51, 0.001);
  const footmarks = animals.map((_, i) =>
    contact(section("farm"), i < 2 ? 0.52 : 0.23, i < 2 ? 0.28 : 0.16, 0.008),
  );
  const footprints = islands.map(({ id, island }) =>
    contact(island, 3.32, id === "farm" ? 1.39 : 2.12, 0.054, 0, id === "farm" ? -0.66 : -0.17),
  );
  const visitors = [makeVisitor(material, 0xce613b), makeVisitor(material, 0x367f72)];
  section("mart").add(...visitors);
  const conveyor = makeTruck(material, 0x358660);
  section("food").add(conveyor);
  for (const part of [...animals, ...visitors, conveyor]) part.castShadow = false;
  const crates = Array.from({ length: 4 }, () => {
    const crate = new T.Mesh(new T.BoxGeometry(0.17, 0.14, 0.18), new T.MeshLambertMaterial({ color: 0xe3ad58 }));
    section("feed").add(crate);
    return crate;
  });
  const bubbles = Array.from({ length: 9 }, () => {
    const bubble = new T.Mesh(new T.SphereGeometry(0.042, 6, 4), new T.MeshBasicMaterial({ color: 0xe9ffc7 }));
    section("bio").add(bubble);
    return bubble;
  });
  // Small brass inlays travel from the plaza along the bridges.
  const lights = islands.map(({ bridge }) => {
    const light = new T.Mesh(new T.BoxGeometry(0.45, 0.012, 0.088), new T.MeshBasicMaterial({ color: 0xffef88 }));
    bridge.add(light);
    return light;
  });

  let time = 0,
    yaw = -1.14,
    pitch = 0.6,
    focus = 0,
    orbit = 0,
    velocity = 0;
  let target: EcosystemNodeId = "hub",
    active: EcosystemNodeId = "hub";
  let width = 1,
    height = 1,
    resolution = 1,
    quality = 1,
    dragging = false;
  let previousShadow = -1,
    lastShadowTime = -1;
  const center = new T.Vector3();
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    resolution = Math.min(window.devicePixelRatio || 1, compact ? 2 : 1.6, Math.sqrt(970_000 / (width * height)));
    renderer.setSize(Math.round(width * resolution * quality), Math.round(height * resolution * quality), false);
  }
  function livingWorld() {
    trucks.forEach((truck, i) => {
      const a = time * (i ? -0.142 : 0.174) + i * 2.8;
      const radius = i ? 5.7 : 5.97;
      truck.position.set(radius * Math.sin(a), -0.113, radius * Math.cos(a));
      truck.rotation.y = a + (i ? Math.PI : 0);
    });
    animals.forEach((animal, i) => {
      const phase = time * (i < 2 ? 0.81 : 1.46) + i * 2;
      const travel = Math.sin(phase);
      animal.position.set(
        (i % 2 ? 1 : -1) * 0.59 + travel * 0.31,
        0.018 + 0.009 * Math.abs(Math.sin(phase * 7)),
        0.29 + Math.floor(i / 2) * 0.315 + 0.055 * Math.cos(phase),
      );
      animal.rotation.y = Math.atan2(0.19 * Math.sin(phase), Math.cos(phase));
      animal.rotation.z = 0.052 * Math.sin(phase * 4);
      footmarks[i].position.x = animal.position.x;
      footmarks[i].position.z = animal.position.z;
      footmarks[i].rotation.z = animal.rotation.y;
    });
    visitors.forEach((person, i) => {
      person.position.set(
        Math.sin(time * 0.73 + i * 2.6) * 0.55,
        0.052,
        0.95 + i * 0.1 + 0.026 * Math.sin(time * 2),
      );
      person.rotation.z = 0.058 * Math.sin(time * 7 + i);
    });
    conveyor.position.set(0.58 + 0.47 * Math.sin(time * 0.65), 0.049, 0.79);
    conveyor.rotation.y = Math.PI;
    crates.forEach((crate, i) => crate.position.set(0.37 + ((time * 0.28 + i * 0.25) % 1), 0.14, 0.19));
    bubbles.forEach((bubble, i) => {
      const f = (time * 0.55 + i * 0.31) % 1;
      bubble.position.set(
        0.71 + (i % 2) * 0.44 + 0.08 * Math.cos(time * 3 + i),
        0.87 + f * 0.58,
        -0.29 + 0.065 * Math.sin(i),
      );
      bubble.scale.setScalar(Math.sin(Math.PI * f));
    });
    lights.forEach((light, i) =>
      light.position.set(0, 0.086, ((((time * 0.6 - i * 0.13) % 1) + 1) % 1) * 0.76 - 0.38),
    );
    breeze.value = time;
    water.material.uniforms.clock.value = time;
    sprout.rotation.y = yaw + 0.16 * Math.sin(time * 0.86);
    sprout.position.y = 0.61 + 0.078 * Math.sin(time * 1.8);
  }

  function draw(dt: number) {
    time += dt;
    if (target !== active && focus === 0) active = target;
    const opening = target === active && active !== "hub";
    focus = T.MathUtils.clamp(focus + dt * (opening ? 0.94 : -1.24), 0, 1);
    const zoom = smooth(focus, 0, 1);
    const chosen = islands.find((i) => i.id === active);
    const entrance = smooth(time, 0, 3.55);
    if (!dragging) {
      yaw += velocity * dt;
      velocity *= Math.exp(-5 * dt);
      if (chosen && opening) {
        const delta = chosen.angle + orbit - 0.32 - yaw;
        yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 5.3));
        orbit += dt * 0.105;
      } else yaw += dt * (0.05 + 0.59 * (1 - entrance));
    }
    pitch = mix(0.996, 0.577, entrance) - 0.071 * zoom;
    const settle = 1 - smooth(zoom, 0.38, 1);
    base.scale.setScalar(Math.max(0.001, settle));
    base.position.y = -1.2 * (1 - settle);
    base.visible = settle > 0.003;
    const logoScale = smooth(time, 2.62, 3.39);
    sprout.scale.setScalar(Math.max(0.001, logoScale));
    center.set(0, 0.32 + 0.12 * entrance, 0);
    islands.forEach(({ island, building, bridge, id, angle }, i) => {
      const grow = smooth(time, 0.69 + i * 0.31, 1.89 + i * 0.31);
      const join = smooth(time, 2.22 + i * 0.115, 2.96 + i * 0.115);
      const selected = active === id;
      const separate = smooth(time, 0.08, 1.54);
      const distance =
        ISLAND_CENTER - 0.32 * (1 - separate) + 0.18 * Math.sin(Math.PI * separate) + (selected ? 1.23 * zoom : 0);
      island.position.set(0, selected ? zoom * 1.39 : -1.2 * (1 - settle), distance);
      island.scale.setScalar(selected ? 1 : Math.max(0.001, settle));
      island.visible = selected || base.visible;
      if (!selected) island.position.z *= settle;
      building.scale.y = Math.max(0.002, grow + 0.07 * Math.sin(grow * Math.PI));
      footprints[i].scale.setScalar(grow);
      if (id === "farm") {
        for (const animal of animals) animal.scale.setScalar(grow);
        for (const footmark of footmarks) footmark.scale.setScalar(grow);
      } else if (id === "food") {
        conveyor.scale.setScalar(grow);
      } else if (id === "mart") {
        for (const visitor of visitors) visitor.scale.setScalar(grow);
      } else if (id === "feed") {
        for (const crate of crates) crate.visible = grow > 0.8;
      } else {
        for (const bubble of bubbles) bubble.visible = grow > 0.8;
      }
      bridge.visible = join > 0 && zoom < 0.52;
      bridge.position.z = 1.405 + 0.39 * join;
      bridge.scale.z = Math.max(0.001, join * (1 - smooth(zoom, 0, 0.52)));
      if (selected) {
        center.x = zoom * Math.sin(angle) * distance;
        center.z = zoom * Math.cos(angle) * distance;
        center.y = mix(center.y, 1.86, zoom);
      }
    });
    livingWorld();
    const radius = mix(6.94 + 0.68 * (1 - entrance), 3.39, zoom);
    const halfHeight = Math.max((radius * height) / width, radius * (0.76 + 0.25 * (1 - entrance)));
    const halfWidth = (halfHeight * width) / height;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(21)
      .add(center);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    const changing = time < 3.5 || previousShadow !== zoom;
    const settled =
      (time >= 3.5 && lastShadowTime < 3.5) || (previousShadow !== zoom && (zoom === 0 || zoom === 1));
    if ((changing && time - lastShadowTime > 0.08) || settled) {
      lastShadowTime = time;
      renderer.shadowMap.needsUpdate = true;
      previousShadow = zoom;
    }
    renderer.render(scene, camera);
  }

  return {
    resize,
    draw,
    select(id: EcosystemNodeId) {
      target = id;
      orbit = velocity = 0;
      time = Math.max(time, 3.55);
      if (id === "hub" && focus === 0) active = "hub";
    },
    drag(delta: number) {
      dragging = true;
      const turn = (-delta / width) * 5.5;
      yaw += turn;
      orbit += turn;
      velocity = T.MathUtils.clamp(turn * 28, -3, 3);
    },
    release() {
      dragging = false;
      if (focus > 0) velocity = 0;
    },
    replay() {
      time = focus = orbit = velocity = 0;
      lastShadowTime = -1;
      yaw = -1.14;
      active = target = "hub";
    },
    pick(u: number, v: number) {
      if (active !== "hub") return "hub";
      ray.setFromCamera(pointer.set(u * 2 - 1, 1 - v * 2), camera);
      const hit = ray.intersectObjects(hitMeshes, false)[0];
      return hit?.object.userData.unit as EcosystemNodeId | undefined;
    },
    lowerResolution() {
      if (quality > 0.72) {
        quality *= 0.82;
        resize();
      }
    },
    dispose() {
      scene.traverse((object) => {
        if (object instanceof T.Mesh) {
          object.geometry.dispose();
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
