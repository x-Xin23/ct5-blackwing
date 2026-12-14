import * as T from "./lib/engine.js";
import { studio, stations } from "./studio.js";

export async function vehicle(host, state, progress, freeView, failed) {
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  host.replaceChildren(canvas);
  canvas.setAttribute("aria-label", "三维车辆，可拖动旋转、滚轮或双指缩放");
  canvas.addEventListener("webglcontextlost", failed);
  const small = matchMedia("(pointer:coarse)").matches;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const ao = studio(renderer, scene);
  const key = new T.DirectionalLight(0xfffaff, 1.35),
    rim = new T.DirectionalLight(0xc2dfff, 1.95);
  const ambient = new T.HemisphereLight(0xf7f8ff, 0x998573, 0),
    fill = new T.DirectionalLight(0xfff5e9, 0);
  fill.position.set(-0.3, 0.55, -1);
  scene.add(rim, key, ambient, fill);
  rim.position.set(4, 1, -2);
  const out = new T.PerspectiveCamera(20, 1, 0.01, 80),
    eye = new T.PerspectiveCamera(60, 1, 0.008, 20);
  const controls = new T.OrbitControls(out, canvas);
  controls.enablePan = false;
  controls.rotateSpeed = 0.78;
  controls.minDistance = 1.08;
  controls.maxDistance = 11;
  controls.maxPolarAngle = Math.PI * 0.506;
  const response = await fetch("./ct5.bin");
  if (!response.ok) throw Error("Model HTTP " + response.status);
  const total = Number(response.headers.get("Content-Length")) || 14722492;
  const chunks = [],
    reader = response.body.getReader();
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.byteLength;
    progress(Math.min(89, Math.round((bytes / total) * 89)));
  }
  progress(90);
  const src = new Blob(chunks);
  chunks.length = 0;
  const data = await new Response(
    src.stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  progress(94);
  const gltf = await new T.GLTFLoader()
    .setMeshoptDecoder(T.MeshoptDecoder)
    .parseAsync(data, "");
  const root = gltf.scene;
  const bounds = new T.Box3().setFromObject(root),
    center = bounds.getCenter(new T.Vector3());
  const size = 2 / bounds.getSize(new T.Vector3()).length();
  root.position.copy(center).multiplyScalar(-size);
  root.scale.setScalar(size);
  scene.add(root);
  ao.position.y = -center.y * size + 0.0005;
  const mats = new Map();
  let triangles = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    triangles += o.geometry.index.count / 3;
    const m = o.material;
    mats.set(m, m.clone());
    for (const t of [m.map, m.normalMap, m.emissiveMap])
      if (t)
        t.anisotropy = Math.min(
          small ? 4 : 8,
          renderer.capabilities.getMaxAnisotropy(),
        );
  });
  if (triangles !== 1352212) throw Error("Model incomplete");
  progress(98);
  let locked = false,
    orbit = 0,
    at = 0,
    frame = 0,
    drag = new Map(),
    focal = 18,
    cam = out,
    zoom = 1,
    yaw = 0,
    pitch = 0;
  const carPoint = ([x, y, z]) =>
    new T.Vector3(-y / 1000, z / 1000, 2.47523 - x / 1000)
      .sub(center)
      .multiplyScalar(size);
  const positions = [
    [[1.22, 0.318, 1.89], [0, -0.023, 0.111], 4.58, 0.92],
    [[0, 0.091, 1], [0, -0.023, 0], 5.2, 0.69],
    [[1, 0.088, 0.018], [0, -0.02, 0], 5, 0.98],
    [[1.28, 0.32, -1.66], [0, -0.023, -0.092], 4.58, 0.94],
    [[0, 0.09, -1], [0, -0.023, 0], 5.2, 0.69],
    [[0.216, 0.08, 1], null, 2.23, 0.465],
  ];
  const render = () => {
    frame = 0;
    if (!locked && state.tab !== "gallery") renderer.render(scene, cam);
  };
  const draw = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };
  controls.addEventListener("change", draw);
  controls.addEventListener("start", () => {
    spin(false);
    freeView();
  });
  function spin(on) {
    if (orbit) cancelAnimationFrame(orbit);
    orbit = 0;
    if (!on || cam !== out) return;
    at = performance.now();
    const pos = new T.Vector3(),
      up = new T.Vector3(0, 1, 0);
    function loop(time) {
      const diff = Math.min(80, time - at);
      at = time;
      pos
        .subVectors(out.position, controls.target)
        .applyAxisAngle(up, diff * 0.00024);
      out.position.copy(controls.target).add(pos);
      controls.update();
      orbit = requestAnimationFrame(loop);
    }
    orbit = requestAnimationFrame(loop);
  }
  function projection() {
    const w = host.clientWidth,
      h = host.clientHeight,
      aspect = w / h;
    cam.aspect = aspect;
    if (cam === out) {
      const dim = positions[state.angle][3];
      let vertical =
        state.angle === 5
          ? 0.235
          : state.angle === 1 || state.angle === 4
            ? 0.452
            : 0.466;
      if (h < 395) vertical += 0.034;
      const clean = document.body.classList.contains("clean");
      if (clean) vertical *= 0.89;
      const compact = aspect < 1.06 && w <= 800;
      const horizontal = compact
        ? [0.798, 0.485, 1, 0.845, 0.485, 0.403][state.angle]
        : dim * (state.angle === 5 ? 0.96 : 1.047);
      out.fov = T.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.max(vertical, horizontal / aspect) / positions[state.angle][2],
          ),
      );
      out.setViewOffset(
        w,
        h,
        0,
        clean || compact ? 0 : Math.min(32, h * 0.05),
        w,
        h,
      );
    } else {
      eye.fov = T.MathUtils.radToDeg(
        2 * Math.atan(18 / (focal * T.MathUtils.clamp(aspect, 0.86, 1.78))),
      );
    }
    cam.updateProjectionMatrix();
  }
  function resize() {
    let w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(
      Math.min(
        Math.max(small ? 1 : 1.28, devicePixelRatio),
        small ? 1.7 : 2,
        Math.sqrt(3600000 / (w * h)),
      ),
    );
    renderer.setSize(w, h, false);
    projection();
    draw();
  }
  function view(reset = true) {
    spin(false);
    drag.clear();
    controls.enabled = state.tab === "exterior";
    cam = state.tab === "interior" ? eye : out;
    if (cam === eye) {
      const [, , from, to, lens] = stations[state.station];
      focal = lens;
      zoom = 1;
      eye.position.copy(carPoint(from));
      eye.lookAt(carPoint(to));
      eye.rotation.reorder("YXZ");
      eye.zoom = 1;
      yaw = eye.rotation.y;
      pitch = eye.rotation.x;
    } else if (reset || out.position.length() < 0.8) {
      const [dir, focus, dist] = positions[state.angle];
      controls.target.copy(
        focus ? new T.Vector3(...focus) : carPoint([223, -60, 564]),
      );
      out.position
        .set(...dir)
        .setLength(dist)
        .add(controls.target);
      out.zoom = 1;
      controls.update();
    }
    projection();
    materials();
  }
  function materials() {
    const cabin = cam === eye;
    const env = state.env;
    const [k, r, e, angle, exposure] = [
      [1.35, 1.95, 1.05, 290, 1.05],
      [2.1, 1.73, 1.52, 324, 1.16],
      [0.56, 3.25, 0.62, 247, 0.86],
    ][env];
    key.intensity = k * (cabin ? 0.65 : 1);
    rim.intensity = r * (cabin ? 0.4 : 1);
    key.color.setHex([0xfffaff, 0xffe9d7, 0xffd1b8][env]);
    rim.color.setHex([0xc2dfff, 0xe6efff, 0x699fff][env]);
    scene.environmentIntensity = e * (cabin ? 0.76 : 1);
    scene.environmentRotation.y = (angle * Math.PI) / 180;
    const a = scene.environmentRotation.y;
    key.position.set(Math.sin(a) * 1.6, 5, Math.cos(a) * 1.6);
    renderer.toneMappingExposure = exposure;
    ao.visible = !cabin;
    ambient.intensity = cabin ? 0.0062 * state.fill : 0;
    fill.intensity = cabin ? 0.0063 * state.fill : 0;
    for (const [m, base] of mats) {
      const n = m.name;
      if (n.startsWith("CT5_PAINT")) {
        const v = state.shine / 100;
        m.color.set(state.hex);
        m.roughness = 0.5 - 0.365 * v;
        m.metalness = state.metal / 100;
        m.clearcoat = 0.16 + 0.71 * v;
        m.clearcoatRoughness = 0.445 - 0.39 * v;
      } else if (
        /Daytime running|Light guide|Matrix projector|Scarlet light pipe|Ruby lens|Reflex red|Side reflector/.test(
          n,
        )
      ) {
        m.color
          .copy(base.color)
          .multiplyScalar(
            state.lamps ? 1 : /Scarlet|Ruby|Reflex/.test(n) ? 0.42 : 0.16,
          );
        m.emissiveIntensity = state.lamps ? base.emissiveIntensity : 0;
      } else if (n.startsWith("33 inch")) {
        m.emissiveIntensity = (base.emissiveIntensity * state.screen) / 100;
        m.roughness = cabin ? 0.53 : base.roughness;
        m.clearcoat = cabin ? 0 : base.clearcoat;
      } else if (
        m.transparent &&
        /Solar control|UltraView|Rear privacy/.test(n)
      ) {
        m.opacity = base.opacity * (cabin ? 0.65 : 1);
        m.roughness = cabin ? 0.42 : base.roughness;
        m.depthWrite = cabin ? false : base.depthWrite;
        m.clearcoat = cabin ? 0.1 : base.clearcoat;
      }
    }
    draw();
  }
  function magnify(v) {
    eye.zoom = zoom = T.MathUtils.clamp(v, 0.75, 3.8);
    eye.updateProjectionMatrix();
    draw();
  }
  const gap = () => {
    let [a, b] = drag.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (ev) => {
    if (cam !== eye || ev.button !== 0) return;
    canvas.setPointerCapture(ev.pointerId);
    drag.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  });
  canvas.addEventListener("pointermove", (ev) => {
    const prev = drag.get(ev.pointerId);
    if (!prev || cam !== eye) return;
    const base = drag.size === 2 ? gap() : 0;
    drag.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (base > 4) magnify((zoom * gap()) / base);
    if (drag.size !== 1) return;
    const step =
      (2 * Math.tan((eye.fov * Math.PI) / 360)) / (host.clientHeight * zoom);
    yaw += (ev.clientX - prev.x) * step;
    pitch = T.MathUtils.clamp(
      pitch + (ev.clientY - prev.y) * step,
      -1.54,
      1.54,
    );
    eye.rotation.set(pitch, yaw, 0, "YXZ");
    draw();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    canvas.addEventListener(name, (e) => drag.delete(e.pointerId));
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (cam === eye) {
        e.preventDefault();
        magnify(
          zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.025 : 0.0016)),
        );
      }
    },
    { passive: false },
  );
  function orientation() {
    const v = cam === out ? [...out.position.toArray()] : [yaw, pitch, zoom];
    return v.map((a) => a.toFixed(4)).join(",");
  }
  function restore(value) {
    const a = value.split(",").map(Number);
    if (
      a.length !== 3 ||
      a.some((x) => !Number.isFinite(x) || Math.abs(x) > 200)
    )
      return;
    if (cam === out) {
      const pos = new T.Vector3(...a);
      if (
        pos.distanceTo(controls.target) < 1 ||
        pos.distanceTo(controls.target) > 11
      )
        return;
      out.position.copy(pos);
      controls.update();
    } else {
      yaw = a[0];
      pitch = T.MathUtils.clamp(a[1], -1.54, 1.54);
      eye.rotation.set(pitch, yaw, 0, "YXZ");
      magnify(a[2]);
    }
    draw();
  }
  async function capture() {
    spin(false);
    const bg = new Image();
    bg.src = "./img/set" + state.env + ".webp";
    await bg.decode();
    const box = document.createElement("canvas");
    const limit = small ? 2560 : 3840;
    box.width = Math.round(limit * Math.min(1, cam.aspect));
    box.height = Math.round(limit * Math.min(1, 1 / cam.aspect));
    locked = true;
    try {
      const ctx = box.getContext("2d");
      ctx.drawImage(bg, 0, 0, box.width, box.height);
      renderer.setPixelRatio(1);
      renderer.setSize(box.width, box.height, false);
      renderer.render(scene, cam);
      ctx.drawImage(canvas, 0, 0);
      return new Promise((resolve, reject) =>
        box.toBlob((blob) => (blob ? resolve(blob) : reject(Error("export")))),
      );
    } finally {
      locked = false;
      resize();
    }
  }
  view();
  resize();
  new ResizeObserver(resize).observe(host);
  render();
  return { spin, view, materials, resize, orientation, restore, capture };
}
