import * as T from "./lib/engine.js";
export function studio(renderer, scene) {
  let customEnv;
  function carEnvironment() {
    if (customEnv) return customEnv;
    const w = 1024,
      h = 512,
      data = new Float32Array(w * h * 4);
    const sigmoid = (t) => Math.max(0, Math.min(1, t));
    const card = (a, b, x, y, hw, hh, tilt, feather) => {
      let d = a - x;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      return (
        sigmoid((hw - Math.abs(d)) / feather + 0.5) *
        sigmoid((hh - Math.abs(b - y - tilt * d)) / feather + 0.5)
      );
    };
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = (i / w) * 360 - 180,
          b = (j / h) * 180 - 90,
          k = (i + w * j) * 4;
        const base =
          b > 0
            ? 0.11 + 0.13 * Math.cos((b * Math.PI) / 130)
            : 0.11 + 0.08 * Math.cos((b * Math.PI) / 110);
        const soft =
          card(a, b, 27, 33, 52, 6, 0.12, 5) * 2.45 +
          card(a, b, -116, 53, 47, 8, -0.08, 8) * 2.94;
        const edge =
          card(a, b, 144, 14, 49, 3.2, -0.016, 2) * 4.8 +
          card(a, b, -36, 3, 36, 1.1, 0.05, 0.8) * 4.1;
        const white =
          card(a, b, 36, 78, 118, 3.9, 0.032, 3) * 2.3 +
          card(a, b, -72, 16, 30, 4.2, -0.04, 2) * 2.2;
        const strip =
          card(a, b, 95, 1, 5, 22, 0.1, 3) * 1.3 +
          card(a, b, -162, -5, 18, 10, 0, 5) * 1.2;
        data[k] = base * 0.96 + soft * 0.99 + edge * 0.82 + white + strip;
        data[k + 1] = base + soft + edge * 0.92 + white + strip * 0.98;
        data[k + 2] = base * 1.13 + soft * 1.03 + edge + white + strip * 0.91;
        data[k + 3] = 1;
      }
    const tex = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.needsUpdate = true;
    const generator = new T.PMREMGenerator(renderer);
    customEnv = generator.fromEquirectangular(tex).texture;
    tex.dispose();
    generator.dispose();
    return customEnv;
  }
  function groundShadow() {
    const w = 384,
      h = 768,
      canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d"),
      buf = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = Math.abs((i / w - 0.5) * 1.54),
          z = (j / h - 0.5) * 3.08;
        let ink =
          0.72 * Math.exp(-((x / 0.371) ** 3.3) - Math.abs(z / 0.858) ** 4.4) +
          0.31 * Math.exp(-((x / 0.445) ** 2) - (z / 0.89) ** 2);
        for (const axle of [-0.56, 0.485])
          ink +=
            0.83 *
            Math.exp(-((x - 0.287) ** 2) / 0.0022 - (z - axle) ** 2 / 0.006);
        buf.data[(j * w + i) * 4 + 3] = 255 * Math.min(0.98, ink);
      }
    ctx.putImageData(buf, 0, 0);
    const sh = new T.Mesh(
      new T.PlaneGeometry(1.54, 3.08),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(canvas),
        depthWrite: false,
        transparent: true,
        toneMapped: false,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.visible = false;
    sh.renderOrder = -2;
    scene.add(sh);
    return sh;
  }

  scene.environment = carEnvironment();
  return groundShadow();
}
export const stations = [
  ["全景", "cockpit", [2700, 0, 1060], [1760, -5, 721], 18.4],
  ["驾驶席", "pilot", [2568, -409, 1024], [1810, -285, 800], 19.6],
  ["中控台", "console", [2632, -153, 1195], [2136, 0, 586], 24.5],
  ["前排", "seats", [1814, 0, 1067], [2600, 0, 813], 15.1],
  ["后排", "rear", [2762, 0, 1047], [3550, 0, 719], 14.4],
  ["方向盘", "steering", [2575, -223, 1019], [1970, -363, 817], 29],
  ["曲面屏", "display", [2111, -79, 1073], [1800, -203, 893], 12.8],
  ["换挡杆", "gear", [2440, -195, 866], [2150, -9, 559], 35],
  ["运动座椅", "driver", [1876, 300, 1098], [2510, -341, 811], 20.4],
  ["车门饰板", "door", [2470, -474, 985], [1983, -726, 675], 23],
  ["后排出风口", "rearair", [3259, 15, 663], [2760, 0, 372], 29],
  ["天窗", "roof", [3050, 0, 664], [2530, 0, 1273], 14],
];
export const paints = [
  {
    code: "GBA",
    name: "Black Raven",
    zh: "曜黑",
    color: "#191b1e",
    metal: 0.2,
    package: false,
  },
  {
    code: "GAI",
    name: "Deep Space Metallic",
    zh: "深空灰",
    color: "#414754",
    metal: 0.66,
    package: false,
  },
  {
    code: "GXD",
    name: "Argent Silver Metallic",
    zh: "银灰",
    color: "#aeb2b6",
    metal: 0.78,
    package: false,
  },
  {
    code: "GAZ",
    name: "Summit White",
    zh: "峰白",
    color: "#ebeff1",
    metal: 0.12,
    package: false,
  },
  {
    code: "GQE",
    name: "Drift Metallic",
    zh: "雾蓝",
    color: "#80a6b8",
    metal: 0.62,
    package: false,
  },
  {
    code: "GBW",
    name: "Typhoon Metallic",
    zh: "台风绿",
    color: "#12574f",
    metal: 0.67,
    package: false,
  },
  {
    code: "GJV",
    name: "Coastal Blue Metallic",
    zh: "海岸蓝",
    color: "#075595",
    metal: 0.57,
    package: false,
  },
  {
    code: "GNT",
    name: "Radiant Red Tintcoat",
    zh: "焰红",
    color: "#a7111c",
    metal: 0.46,
    package: false,
  },
  {
    code: "G3Y",
    name: "Deep Ocean Tintcoat",
    zh: "深海蓝",
    color: "#152986",
    metal: 0.51,
    package: true,
  },
];
