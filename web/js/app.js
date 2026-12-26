const views = ["camera", "album", "detail", "yolo", "settings", "dbstatus", "about"];
let currentView = "camera";

function $(id) { return document.getElementById(id); }

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = reader.result || "";
      const comma = s.indexOf(",");
      resolve(comma >= 0 ? s.slice(comma + 1) : s);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let isOnline = navigator.onLine;
function updateNetStatus() {
  isOnline = navigator.onLine;
  const el = $("net-status");
  if (el) {
    el.textContent = isOnline ? "Online" : "Offline";
    el.className = "net-status " + (isOnline ? "online" : "offline");
  }
}

async function syncPhoto(photo) {
  if (!photo || photo.synced) return true;
  if (!navigator.onLine) return false;
  try {
    const base64 = await blobToBase64(photo.blob);
    const res = await fetch("/api/photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: photo.id,
        tanggal: new Date(photo.createdAt).toISOString(),
        mode: "camera",
        tag: "photo",
        photo: base64,
      }),
    });
    if (!res.ok) return false;
    await deletePhoto(photo.id);
    return true;
  } catch (e) {
    return false;
  }
}

async function syncPending() {
  if (!navigator.onLine) return;
  try {
    const items = await getAllPhotos();
    const pending = items.filter((p) => !p.synced);
    if (pending.length === 0) return;
    let done = 0;
    for (const p of pending) {
      if (await syncPhoto(p)) done++;
    }
    if (done > 0) {
      showToast(done + " foto tersinkron");
      Album.load();
    }
  } catch (e) {}
}

function showView(name) {
  if (name === "album") {
    showView("camera");
    setTimeout(() => {
      const s = document.getElementById("album-section");
      if (s) s.scrollIntoView({ behavior: "smooth" });
    }, 50);
    return;
  }
  currentView = name;
  views.forEach((v) => {
    const el = $("view-" + v);
    if (el) el.style.display = (v === name) ? "block" : "none";
  });
  // camera lifecycle
  if (name === "camera") {
    Camera.start().catch((e) => showToast("Tidak dapat membuka kamera: " + (e.message || e), true));
    Album.load();
  } else {
    Camera.stop();
  }
  if (name === "album") Album.load();
  if (name === "dbstatus") loadDbStatus();
  closeMenu();
}

function toggleMenu() {
  const m = $("menu");
  m.classList.toggle("open");
}
function closeMenu() {
  const m = $("menu");
  if (m) m.classList.remove("open");
}

function showToast(msg, isError) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show" + (isError ? " error" : "");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.className = "toast"; }, 2200);
}

function playShutter() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    // short noise burst
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.02));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.08);
    setTimeout(() => ctx.close(), 200);
  } catch (e) {}
}

function vibrateShutter() {
  try {
    if (navigator.vibrate) navigator.vibrate(40);
  } catch (e) {}
}

async function capturePhoto() {
  const btn = $("btn-capture");
  btn.disabled = true;
  playShutter();
  vibrateShutter();
  try {
    const blob = await Camera.capture();
    const id = "local-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    const photo = {
      id,
      blob,
      filename: "photo-" + new Date().toISOString().replace(/[:.]/g, "-") + ".jpg",
      mimeType: blob.type || "image/jpeg",
      size: blob.size,
      createdAt: Date.now(),
      analysisStatus: "pending",
      synced: false,
    };
    await addPhoto(photo);
    showToast("Foto tersimpan");
    Album.load();
  } catch (e) {
    showToast("Gagal mengambil foto: " + (e.message || e), true);
  } finally {
    btn.disabled = false;
  }
}

async function openDetail(id) {
  const photo = await getPhoto(id);
  if (!photo) { showToast("Foto tidak ditemukan", true); return; }
  const img = $("detail-img");
  img.src = URL.createObjectURL(photo.blob);
  $("detail-filename").textContent = photo.filename || "-";
  $("detail-size").textContent = formatBytes(photo.size || (photo.blob && photo.blob.size) || 0);
  $("detail-date").textContent = new Date(photo.createdAt).toLocaleString();
  $("detail-status").textContent = photo.analysisStatus || "pending";
  const delBtn = $("detail-delete");
  delBtn.onclick = async () => {
    if (!confirm("Hapus foto ini?")) return;
    await deletePhoto(photo.id);
    URL.revokeObjectURL(img.src);
    showToast("Foto dihapus");
    showView("album");
  };
  const analyzeBtn = $("detail-analyze");
  analyzeBtn.onclick = async () => {
    photo.analysisStatus = "selected";
    // update in IndexedDB by re-add? delete+add
    await deletePhoto(photo.id);
    photo.analysisStatus = "selected";
    await addPhoto(photo);
    $("detail-status").textContent = "selected";
    showToast("Foto dipilih untuk analisis YOLO");
  };
  showView("detail");
}
window.openDetail = openDetail;

function formatBytes(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / (1024 * 1024)).toFixed(2) + " MB";
}

async function loadDbStatus() {
  const box = $("dbstatus-content");
  box.innerHTML = "Memuat...";
  try {
    const h = await fetch("/api/health");
    const health = await h.json();
    const d = await fetch("/api/db/status");
    const db = await d.json();
    box.innerHTML = "";
    const lines = [
      ["API", health.status || "unknown"],
      ["Database configured", String(db.database_configured)],
      ["Database connected", String(db.database_connected)],
      ["Penyimpanan foto", db.storage || "lokal"],
    ];
    if (db.database_error) lines.push(["Database error", db.database_error]);
    lines.forEach(([k, v]) => {
      const row = document.createElement("div");
      row.className = "status-row";
      row.innerHTML = "<span>" + k + "</span><span>" + v + "</span>";
      box.appendChild(row);
    });
  } catch (e) {
    box.textContent = "Gagal memuat status: " + (e.message || e);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateNetStatus();
  window.addEventListener("online", updateNetStatus);
  window.addEventListener("offline", updateNetStatus);
  Camera.init($("camera-video"));
  Album.init($("album-grid"), $("album-empty"), $("album-loading"));

  // hamburger
  $("btn-menu").addEventListener("click", toggleMenu);
  document.querySelectorAll("#menu a").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const v = a.dataset.view;
      if (v) showView(v);
    });
  });

  $("btn-capture").addEventListener("click", capturePhoto);
  $("btn-switch").addEventListener("click", () => {
    Camera.switchCamera().catch((e) => showToast("Gagal ganti kamera: " + (e.message || e), true));
  });
  $("btn-album").addEventListener("click", () => showView("album"));
  const syncBtn = $("btn-sync");
  if (syncBtn) syncBtn.addEventListener("click", async () => {
    syncBtn.disabled = true;
    try { await syncPending(); } finally { syncBtn.disabled = false; }
  });

  showView("camera");
});
