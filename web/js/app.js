const views = ["camera", "album", "detail", "yolo", "settings", "dbstatus", "about"];
let currentView = "camera";

function $(id) { return document.getElementById(id); }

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

async function capturePhoto() {
  const btn = $("btn-capture");
  btn.disabled = true;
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
    // best-effort metadata sync (structure mengikuti database.md)
    try {
      await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: photo.id,
          tanggal: new Date(photo.createdAt).toISOString(),
          mode: "camera",
          tag: "photo",
        }),
      });
    } catch (e) {}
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

  showView("camera");
});
