import { paints, stations } from "./studio.js";
const $ = (s) => document.querySelector(s);
const all = (s) => Array.from(document.querySelectorAll(s));
const icon = (id) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="./lib/icons.svg#' +
  id +
  '"/></svg>';
for (const b of all("[data-icon]"))
  b.insertAdjacentHTML("afterbegin", icon(b.dataset.icon));
const tabs = ["exterior", "interior", "gallery"];
const pictures = [
  ["hero", "前侧全景"],
  ["head", "正面"],
  ["back", "后侧全景"],
  ["face", "前脸"],
  ["detail", "灯组"],
  ["wheel", "前轮"],
  ["tailwide", "尾灯"],
  ["driverwide", "座舱全景"],
  ["pilot", "驾驶席"],
  ["tour", "曲面屏"],
  ["console", "中控台"],
  ["selector", "换挡杆"],
  ["seats", "前排座椅"],
  ["rearbench", "后排座椅"],
  ["door", "车门饰板"],
];
const presets = [78, 8, 48, 98];
const envNames = ["影棚", "日光", "夜幕"];
const query = new URLSearchParams(location.search);
function integer(key, def, max) {
  const v = query.get(key);
  return v !== null && /^\d+$/.test(v) && +v <= max ? +v : def;
}
const color = paints.find((p) => p.code === query.get("paint")) || paints[0];
const hex = query.get("rgb");
const state = {
  tab: tabs.includes(query.get("view")) ? query.get("view") : "exterior",
  angle: integer("a", 0, 5),
  station: integer("s", 0, stations.length - 1),
  photo: integer("p", 0, pictures.length - 1),
  lamps: query.get("lights") !== "0",
  env: integer("env", 0, 2),
  hex: /^[\da-f]{6}$/i.test(hex) ? "#" + hex.toLowerCase() : color.color,
  shine: integer("gloss", 48, 100),
  metal: integer("metal", Math.round(color.metal * 100), 100),
  fill: integer("fill", 100, 200),
  screen: integer("screen", 100, 200),
};
let model = null,
  loading = false,
  broken = false,
  spinning = false,
  toastTime,
  snapshotURL,
  restore = query.get("pos");
const currentPaint = () => paints.find((p) => p.color === state.hex);
function mark(list, n) {
  list.forEach((b, i) => {
    b.classList.toggle("on", i === n);
    b.setAttribute("aria-pressed", String(i === n));
  });
}
function button(parent, label, title, fn) {
  const b = document.createElement("button");
  b.innerHTML = label;
  b.title = title;
  b.setAttribute("aria-label", title);
  b.onclick = fn;
  $(parent).append(b);
  return b;
}
function notify(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTime);
  toastTime = setTimeout(() => t.classList.remove("show"), 1850);
}
function thumb(src) {
  return '<img alt="" draggable="false" src="./img/' + src + '-s.webp">';
}
function update() {
  const p = currentPaint();
  mark(all("#paint button"), p ? paints.indexOf(p) : 9);
  mark(all("#surface button"), presets.indexOf(state.shine));
  mark(all("#env button"), state.env);
  document.body.dataset.env = state.env;
  $("#paintText").textContent = p
    ? p.zh + " · " + p.name
    : "自选色 · " + state.hex.toUpperCase();
  $("#sampleText").textContent = p ? p.zh + " · " + p.code : "自选色";
  $("#color").value = state.hex;
  $("#hex").textContent = state.hex.toUpperCase();
  $("#fine").lastChild.textContent = presets.includes(state.shine)
    ? "微调"
    : "自调 " + state.shine + "%";
  for (const k of ["metal", "shine", "fill", "screen"]) {
    $("#" + k).value = state[k];
    $("#" + k).nextElementSibling.textContent = state[k] + "%";
  }
  $("#light").classList.toggle("on", state.lamps);
  $("#light").setAttribute("aria-pressed", String(state.lamps));
  $("#light").setAttribute("aria-label", state.lamps ? "关闭车灯" : "开启车灯");
  $("#light").title = $("#light").getAttribute("aria-label");
  model?.materials();
}
function spin(on) {
  spinning = on;
  model?.spin(on);
  $("#spin").setAttribute("aria-pressed", String(on));
  $("#spin").classList.toggle("on", on);
  $("#spin").innerHTML =
    icon(on ? "pause" : "play") + (on ? "暂停环绕" : "360° 环绕");
  if (on) mark(all("#shots button"), -1);
}
function freeView() {
  if (spinning) spin(false);
  if (state.tab === "exterior") mark(all("#shots button"), -1);
}
function view(id, reset = true) {
  spin(false);
  const cabin = state.tab === "interior";
  state[cabin ? "station" : "angle"] = id;
  mark(all("#shots button"), id);
  mark(all("#positions button"), state.station);
  model?.view(reset);
}
function step(delta) {
  if (state.tab === "gallery")
    return showPhoto((state.photo + delta + pictures.length) % pictures.length);
  const isCab = state.tab === "interior",
    n = isCab ? stations.length : 6;
  view(((isCab ? state.station : state.angle) + n + delta) % n);
}
function mode(tab) {
  const old = state.tab;
  if (old !== tab) restore = null;
  spin(false);
  state.tab = tab;
  const isCab = tab === "interior",
    gallery = tab === "gallery";
  document.body.classList.toggle("inside", isCab);
  $("#gallery").hidden = !gallery;
  $("#settings").hidden = $("#stage").hidden = gallery;
  mark(all("nav button"), tabs.indexOf(tab));
  if (gallery) {
    showPhoto(state.photo);
    return;
  }
  $("#shots").replaceChildren();
  const views = isCab
    ? ["driverwide", "pilot", "console", "seats", "rearbench"]
    : ["hero", "head", "side", "back", "tail", "face"];
  views.forEach((s, i) =>
    button(
      "#shots",
      thumb(s),
      isCab
        ? stations[i][0]
        : ["前侧", "正面", "侧面", "后侧", "车尾", "前脸特写"][i],
      () => view(i),
    ),
  );
  $("#spin").hidden = isCab;
  view(isCab ? state.station : state.angle, old === tab);
  model?.resize();
  if (!model && !loading && !broken) loadModel();
}
function showPhoto(i) {
  state.photo = i;
  if (!$("#film").childElementCount)
    pictures.forEach(([file, label], k) =>
      button("#film", thumb(file), label, () => showPhoto(k)),
    );
  const [file, label] = pictures[i];
  $("#photo").src = "./img/" + file + ".webp";
  $("#photo").alt = label;
  $("#download").href = $("#photo").src;
  $("#download").download = "CT5-" + file + ".webp";
  $("#caption").textContent = label;
  $("#index").textContent =
    String(i + 1).padStart(2, "0") + " / " + pictures.length;
  mark(all("#film button"), i);
  $("#film .on").scrollIntoView({
    behavior: "instant",
    inline: "center",
    block: "nearest",
  });
}
function fail() {
  broken = true;
  spin(false);
  $("#load").hidden = false;
  $("#phase").textContent = "3D 加载失败，请检查网络或 WebGL 支持";
  $("#pct").textContent = "";
  $("progress").hidden = true;
  $("#fallback").hidden = false;
}
async function loadModel() {
  loading = true;
  try {
    const { vehicle } = await import("./vehicle.js");
    model = await vehicle(
      $("#scene"),
      state,
      (v) => {
        $("#phase").textContent = v >= 90 ? "准备 3D 场景" : "加载 3D 模型";
        $("#pct").textContent = v + "%";
        $("progress").value = v;
      },
      freeView,
      fail,
    );
    if (restore) model.restore(restore);
    $("#load").hidden = true;
  } catch (e) {
    console.error(e);
    fail();
  } finally {
    loading = false;
  }
}
function shareURL() {
  const url = new URL(location.pathname, location.origin);
  const p = url.searchParams;
  p.set("view", state.tab);
  if (state.tab === "gallery") {
    p.set("p", state.photo);
    return url.href;
  }
  const paint = currentPaint();
  if (paint) p.set("paint", paint.code);
  else p.set("rgb", state.hex.slice(1));
  p.set("gloss", state.shine);
  p.set("metal", state.metal);
  p.set("env", state.env);
  if (!state.lamps) p.set("lights", 0);
  p.set("a", state.angle);
  if (state.tab === "interior") {
    p.set("s", state.station);
    p.set("screen", state.screen);
    p.set("fill", state.fill);
  }
  if (model) p.set("pos", model.orientation());
  return url.href;
}
$("#share").onclick = async () => {
  spin(false);
  const link = shareURL(),
    p = currentPaint();
  const finish =
    all("#surface .on")[0]?.textContent || "光泽 " + state.shine + "%";
  $("#summary").textContent =
    state.tab === "gallery"
      ? "CT5-V Blackwing · " + pictures[state.photo][1]
      : [
          p?.name || state.hex,
          finish,
          envNames[state.env],
          state.tab === "interior" ? stations[state.station][0] : "外观",
        ].join("  ·  ");
  $("#copy").innerHTML = icon("copy") + "复制链接";
  $("#url").value = link;
  $("#native").hidden = !navigator.share;
  $("#native").onclick = () =>
    navigator.share({ title: document.title, url: link }).catch(() => {});
  $("#qr").replaceChildren();
  $("#shareBox").showModal();
  try {
    const { default: QR } = await import("./lib/qr.js");
    const qr = QR(0, "M");
    qr.addData(link);
    qr.make();
    $("#qr").innerHTML = qr.createSvgTag({
      cellSize: 5,
      margin: 20,
      scalable: true,
    });
  } catch (e) {
    console.warn(e);
  }
};
$("#copy").onclick = async () => {
  const done = () => ($("#copy").innerHTML = icon("check") + "已复制");
  try {
    await navigator.clipboard.writeText($("#url").value);
    done();
  } catch {
    $("#url").select();
    if (document.execCommand("copy")) done();
    else $("#copy").textContent = "请手动复制";
  }
};
$("#url").onclick = (e) => e.target.select();
$("#capture").onclick = async () => {
  if (!model) return;
  spin(false);
  $("#capture").disabled = true;
  try {
    if (snapshotURL) URL.revokeObjectURL(snapshotURL);
    const blob = await model.capture();
    snapshotURL = URL.createObjectURL(blob);
    $("#preview").src = $("#save").href = snapshotURL;
    $("#snapshot").showModal();
  } catch (e) {
    console.error(e);
    notify("图片生成失败，请重试");
  } finally {
    $("#capture").disabled = false;
  }
};
for (const p of paints) {
  const b = button(
    "#paint",
    icon("check"),
    p.zh + " · " + p.name + " · " + p.code + (p.package ? " · 套件专属" : ""),
    () => {
      state.hex = p.color;
      state.metal = Math.round(p.metal * 100);
      update();
    },
  );
  b.style.setProperty("--color", p.color);
}
button("#paint", icon("plus"), "自选车色", () => {
  $("#adjust").showModal();
  $("#color").click();
}).classList.add("custom");
$("#color").oninput = (e) => {
  state.hex = e.target.value;
  update();
};
$("#factory").onclick = () => {
  Object.assign(state, { hex: paints[0].color, shine: 48, metal: 20 });
  update();
};
$("#fine").onclick = () => $("#adjust").showModal();
all("#surface button").forEach(
  (b, i) =>
    (b.onclick = () => {
      state.shine = presets[i];
      if (!i && currentPaint())
        state.metal = Math.round(currentPaint().metal * 100);
      update();
    }),
);
all("#env button").forEach(
  (b, i) =>
    (b.onclick = () => {
      state.env = i;
      update();
    }),
);
all("input[type=range]").forEach(
  (r) =>
    (r.oninput = () => {
      state[r.id] = +r.value;
      update();
    }),
);
stations.forEach(([label], i) =>
  button("#positions", label, label, () => view(i)),
);
for (const b of all("[data-tab]")) b.onclick = () => mode(b.dataset.tab);
for (const b of all("[data-close]"))
  b.onclick = () => b.closest("dialog").close();
for (const d of all("dialog"))
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      d.close();
  });
$("#prev").onclick = $("#left").onclick = () => step(-1);
$("#next").onclick = $("#right").onclick = () => step(1);
$("#spin").onclick = () => {
  if (!spinning && [1, 4, 5].includes(state.angle))
    view(state.angle === 4 ? 3 : 0);
  spin(!spinning);
};
$("#light").onclick = () => {
  state.lamps = !state.lamps;
  update();
  notify(state.lamps ? "车灯已开启" : "车灯已关闭");
};
$("#spec").onclick = $("#about").onclick = () => $("#info").showModal();
$("#reset").onclick = () => view(state.tab === "exterior" ? 0 : state.station);
$("#focus").onclick = () => document.body.classList.add("clean");
$("#resume").onclick = () => document.body.classList.remove("clean");
$("#browse").onclick = () => mode("gallery");
$("#retry").onclick = () => location.reload();
if (!document.fullscreenEnabled) $("#full").hidden = true;
$("#full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify("当前浏览器不支持全屏");
  }
};
document.onfullscreenchange = () => {
  const active = !!document.fullscreenElement;
  $("#full").innerHTML = icon(active ? "minimize" : "maximize");
  $("#full").title = active ? "退出全屏" : "全屏";
  $("#full").setAttribute("aria-label", $("#full").title);
};
window.addEventListener("keydown", (e) => {
  if ($("dialog[open]") || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === "Escape") document.body.classList.remove("clean");
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
  }
});
let swipe;
$("#photo").addEventListener(
  "touchstart",
  (e) => (swipe = e.touches.length === 1 ? e.touches[0].clientX : null),
  { passive: true },
);
$("#photo").addEventListener(
  "touchend",
  (e) => {
    if (swipe === null || e.touches.length) return;
    const d = e.changedTouches[0].clientX - swipe;
    if (Math.abs(d) > 45) step(d < 0 ? 1 : -1);
  },
  { passive: true },
);
update();
mode(state.tab);
