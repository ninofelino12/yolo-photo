# Database dan Penyimpanan Data - YOLO Inventory

Dokumen ini menjelaskan struktur database, tabel pendukung, dan penyimpanan
file yang dipakai aplikasi YOLO Inventory.

## 1. Ringkasan

Aplikasi memakai dua lapisan penyimpanan:

1. **SQLite lokal** di `data/inventory.db` (file tunggal).
   - Menyimpan metadata gambar (`images`) dan deteksi (`detections`).
   - Mode WAL, foreign key aktif, timeout 5 detik.
   - Hanya satu koneksi terbuka (mencegah "database is locked").
2. **Filesystem lokal** di bawah `data/` untuk gambar asli, crop objek,
   dan metadata JSON per gambar.
3. **Neon (Postgres) opsional** untuk menyimpan foto yang disinkronkan
   dari perangkat (tabel `yolo.photos`). Jika `DATABASE_URL` tidak ada,
   aplikasi tetap jalan dalam mode lokal.

Lokasi file database ditentukan oleh `DATA_DIR` (default `data`).

## 2. SQLite: Skema Tabel

### 2.1 Tabel `images`

Menyimpan satu baris per gambar yang diunggah/disimpan.

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | ID unik gambar. |
| `filename` | TEXT | NOT NULL | Nama file asli di folder `images/`. |
| `original_path` | TEXT | NOT NULL | Path relatif file gambar, contoh `images/123_ab.jpg`. |
| `width` | INTEGER | NOT NULL | Lebar gambar (piksel). |
| `height` | INTEGER | NOT NULL | Tinggi gambar (piksel). |
| `tag` | TEXT | NOT NULL DEFAULT 'photo' | Tag foto (photo, ocr, face, barcode, qrcode). |
| `created_at` | TEXT | NOT NULL | Waktu pembuatan (UTC, format RFC3339). |

Catatan:
- Jumlah objek (`object_count`) **tidak disimpan** di tabel ini.
  Nilai dihitung dari jumlah baris `detections` dengan `image_id` yang sama.
- Kolom `tag` ditambahkan lewat migrasi `ALTER TABLE` pada database lama.
  Jika kolom sudah ada, error "duplicate column" diabaikan.

### 2.2 Tabel `detections`

Menyimpan satu baris per objek terdeteksi (bounding box + crop).

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | ID unik deteksi. |
| `image_id` | INTEGER | NOT NULL, FK -> images(id) ON DELETE CASCADE | Gambar pemilik deteksi. |
| `class_id` | INTEGER | NOT NULL | Indeks kelas COCO (0-79). |
| `label` | TEXT | NOT NULL | Nama kelas, contoh `person`. |
| `confidence` | REAL | NOT NULL | Skor confidence (0.0-1.0). |
| `x_min` | INTEGER | NOT NULL | Batas kiri box (piksel). |
| `y_min` | INTEGER | NOT NULL | Batas atas box (piksel). |
| `x_max` | INTEGER | NOT NULL | Batas kanan box (piksel). |
| `y_max` | INTEGER | NOT NULL | Batas bawah box (piksel). |
| `crop_path` | TEXT | NOT NULL | Path relatif file crop, contoh `objects/1_01_person.png`. |
| `created_at` | TEXT | NOT NULL | Waktu pembuatan (UTC, format RFC3339). |

Relasi:
- Satu `images` memiliki banyak `detections`.
- Hapus gambar akan menghapus deteksinya otomatis (CASCADE) dan file
  terkait dihapus oleh handler.

Indeks:
- `idx_detections_image_id` pada `detections(image_id)` untuk query cepat.

## 3. Neon (Postgres) Opsional

Jika `DATABASE_URL` (atau variabel serupa) ada, aplikasi membuat skema
`yolo` dan tabel berikut.

### Tabel `yolo.photos`

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| `id` | TEXT | PRIMARY KEY | ID foto dari perangkat (localId). |
| `tanggal` | TIMESTAMPTZ | NOT NULL | Waktu pengambilan foto. |
| `gps` | TEXT | nullable | Koordinat "lat,lon" (opsional). |
| `mode` | TEXT | nullable | `camera` atau `gallery`. |
| `tag` | TEXT | nullable | Tag foto. |
| `photo` | BYTEA | nullable | Bytes gambar JPEG. |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | Waktu insert. |

### Tabel `yolo.labels`

Menyimpan atribut label/deteksi per foto di Neon.

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| `id` | BIGSERIAL | PRIMARY KEY | ID unik label. |
| `photo_id` | TEXT | NOT NULL, FK -> yolo.photos(id) ON DELETE CASCADE | Foto pemilik label. |
| `class_id` | INTEGER | NOT NULL | Indeks kelas COCO (0-79). |
| `label` | TEXT | NOT NULL | Nama kelas. |
| `confidence` | REAL | NOT NULL | Skor confidence. |
| `x_min` | INTEGER | NOT NULL | Batas kiri box. |
| `y_min` | INTEGER | NOT NULL | Batas atas box. |
| `x_max` | INTEGER | NOT NULL | Batas kanan box. |
| `y_max` | INTEGER | NOT NULL | Batas bawah box. |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | Waktu insert. |

Indeks: `idx_labels_photo_id` pada `yolo.labels(photo_id)`.

Catatan: tabel ini dipakai untuk sinkronisasi foto dari perangkat (camera page).
Tidak ada foreign key ke SQLite karena beda sistem.

## 4. Penyimpanan File (Filesystem)

Di bawah `data/` (DATA_DIR):

```
data/
├── inventory.db          # SQLite
├── inventory.db-wal      # WAL
├── inventory.db-shm      # Shared memory
├── images/               # Gambar asli (JPEG/PNG)
├── detections/           # Metadata JSON per gambar: <imageID>.json
└── objects/              # Crop objek (PNG)
```

Path yang disimpan di database adalah **relatif** terhadap `data/`.
Path absolut dibentuk dengan `Store.Abs(relPath)`.

## 5. Migrasi

Fungsi `migrate()` di `internal/database/database.go`:
1. `CREATE TABLE IF NOT EXISTS` untuk `images` dan `detections`.
2. `CREATE INDEX IF NOT EXISTS` untuk `idx_detections_image_id`.
3. `ALTER TABLE images ADD COLUMN tag ...` (diabaikan jika sudah ada).

Migrasi aman untuk database lama.

## 6. Alur Data Utama

### Upload gambar (POST /api/images)
1. Simpan file asli ke `images/`.
2. Baca dimensi gambar.
3. Insert row `images`.
4. Jalankan deteksi YOLO.
5. Untuk tiap deteksi: crop gambar, simpan ke `objects/`, insert row `detections`.
6. Simpan metadata JSON ke `detections/<id>.json`.

### Label manual (PUT /api/images/:id/labels)
1. Hapus semua deteksi lama + file crop lama.
2. Untuk tiap box baru: crop, simpan crop, insert `detections`.
3. Tulis ulang `detections/<id>.json`.

### Hapus gambar (DELETE /api/images/:id)
1. Ambil data gambar dan deteksi.
2. Transaksi: hapus `detections` lalu `images`.
3. Hapus file: gambar asli, crop, dan `detections/<id>.json`.

## 8. Alur Data End-to-End (dari awal sampai akhir)

### 8.1 Alur Kamera (halaman /camera)

1. Pengguna membuka `/camera`.
2. Browser meminta izin kamera (`getUserMedia`).
3. Setiap 700 ms, frame video dikirim ke `POST /api/detect`.
   - Backend mendeteksi objek, mengembalikan bounding box.
   - Frontend menggambar box di atas video (overlay).
4. Pengguna mengambil foto (tombol shutter) atau memilih file galeri.
5. Foto dikompresi (max 1280 px, JPEG 0.82) dan disimpan di
   `localStorage` (key `yoloInventoryPhotos`).
   - Status foto: `pending`.
   - Data: dataUrl, width, height, tag, createdAt, userId, gps.
6. Grid "Foto Lokal" menampilkan thumbnail + badge "Belum sync".

### 8.2 Alur Sync (lokal -> server)

1. Pengguna menekan "Sync ke Database" atau online otomatis sync.
2. Untuk tiap foto `pending`:
   - `dataUrl` diubah menjadi Blob.
   - `POST /api/images` dengan field: image, user_id, gps, mode, tag, taken_at.
3. Backend (`cam.Upload`):
   - Simpan file asli ke `data/images/<timestamp>_<rand>.<ext>`.
   - Baca dimensi gambar.
   - Insert row `images` (filename, original_path, width, height, tag, created_at).
   - Jalankan deteksi YOLO.
   - Untuk tiap deteksi: crop objek, simpan ke `data/objects/`, insert `detections`.
   - Simpan metadata JSON ke `data/detections/<imageID>.json`.
   - (Opsional) Jika Neon aktif, simpan foto ke `yolo.photos`.
4. Respons JSON: `{ image, detections }`.
5. Frontend menandai foto `synced`, simpan `serverId` dan `objectCount`.
   - Update localStorage.
   - Badge berubah jadi jumlah objek.

### 8.3 Alur Album (halaman /album)

1. `GET /api/images` -> daftar gambar + object_count.
2. Frontend tampilkan grid thumbnail.
3. Klik thumbnail -> `GET /api/images/:id` -> detail + deteksi.
4. Tampilkan gambar asli + overlay box + daftar crop objek.
5. Tombol hapus (di detail atau thumbnail):
   - `DELETE /api/images/:id`.
   - Backend hapus rows + file.
   - Frontend reload grid.

### 8.4 Alur Labeling (halaman /label)

1. Pilih gambar dari dropdown.
2. `GET /api/images/:id` memuat box yang ada.
3. Pengguna bisa:
   - Auto Detect: kirim gambar ke `POST /api/detect`, hasil jadi box.
   - Gambar box manual di canvas.
   - Ubah kelas box via dropdown.
   - Hapus box.
4. Simpan: `PUT /api/images/:id/labels` dengan array box.
5. Backend ganti semua deteksi + crop + JSON.
6. Frontend reload daftar gambar.

### 8.5 Alur Training Export

1. `GET /api/training` -> JSON semua gambar + deteksi + box YOLO.
2. `GET /api/training/download` -> file zip:
   - `images/`, `labels/`, `classes.txt`, `data.yaml`, `README.txt`.
3. `GET /api/dataset` -> JSON format Dataset API (image_url, box_2d).

### 8.6 Alur Penghapusan Data

1. User konfirmasi hapus.
2. `DELETE /api/images/:id`.
3. Backend:
   - Ambil metadata gambar + deteksi.
   - Transaksi DB: hapus detections lalu images.
   - Hapus file: original, crop, `detections/<id>.json`.
4. Respons `{ deleted: id }`.
5. Frontend hapus dari grid/detail.

### 8.7 Ringkasan Alur Keseluruhan

```
[Kamera/Galeri] -> [localStorage pending]
        | Sync
        v
[POST /api/images] -> [SQLite images/detections] + [Filesystem] + [Neon opsional]
        |                      |
        v                      v
[Album view]            [Labeling]
        |                      |
        v                      v
[Detail/Hapus]        [PUT labels -> update DB/files]
        |
        v
[Training export: /api/training, /api/training/download, /api/dataset]
```

## 7. Catatan Desain

- `object_count` dihitung via subquery `COUNT(*)` (bukan kolom).
- Urutan deteksi: confidence DESC, lalu id ASC.
- Urutan gambar: id DESC (terbaru duluan).
- Foreign key `ON DELETE CASCADE` + penghapusan manual di transaksi
  untuk jaga konsistensi file.
- SQLite dibuka dengan `_foreign_keys=on&_busy_timeout=5000&_journal_mode=WAL`.
