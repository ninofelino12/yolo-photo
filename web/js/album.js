const Album = {
  container: null,
  emptyEl: null,
  loadingEl: null,

  init(container, emptyEl, loadingEl) {
    this.container = container;
    this.emptyEl = emptyEl;
    this.loadingEl = loadingEl;
  },

  async load() {
    this.showLoading(true);
    this.container.innerHTML = "";
    try {
      const items = await getAllPhotos();
      this.showLoading(false);
      if (!items || items.length === 0) {
        this.showEmpty(true);
        return;
      }
      this.showEmpty(false);
      items.forEach((p) => this.renderItem(p));
    } catch (e) {
      this.showLoading(false);
      this.showEmpty(true);
      console.error(e);
    }
  },

  renderItem(photo) {
    const cell = document.createElement("div");
    cell.className = "album-cell";
    cell.dataset.id = photo.id;

    const img = document.createElement("img");
    img.alt = photo.filename || "";
    try {
      img.src = URL.createObjectURL(photo.blob);
    } catch (e) {
      img.src = "";
      cell.classList.add("broken");
    }
    img.onload = () => URL.revokeObjectURL(img.src);

    cell.appendChild(img);
    const badge = document.createElement("span");
    badge.className = "sync-badge " + (photo.synced ? "synced" : "pending");
    badge.textContent = photo.synced ? "✓" : "…";
    cell.appendChild(badge);
    cell.addEventListener("click", () => {
      if (typeof openDetail === "function") openDetail(photo.id);
    });

    this.container.appendChild(cell);
  },

  showLoading(v) {
    if (this.loadingEl) this.loadingEl.style.display = v ? "block" : "none";
  },
  showEmpty(v) {
    if (this.emptyEl) this.emptyEl.style.display = v ? "block" : "none";
  },
};
