# PRD: YOLO Camera

## 1. Ringkasan Produk

YOLO Camera adalah aplikasi web mobile-first untuk mengambil, mengelola, dan menyiapkan foto sebagai dataset analisis objek YOLO. Backend menggunakan Golang dan di-deploy ke Vercel. Metadata foto disimpan pada Neon PostgreSQL, schema `yolo`, tabel `photos`.

Versi pertama menerapkan pendekatan **local-first**: foto asli disimpan di perangkat pengguna melalui IndexedDB. Database Neon hanya menyimpan metadata dan status sinkronisasi. Sinkronisasi file ke server bukan bagian dari MVP dan akan dikerjakan pada tahap berikutnya.

## 2. Tujuan

- Menyediakan antarmuka kamera yang nyaman digunakan dari ponsel.
- Memungkinkan pengguna mengambil foto dan langsung melihatnya di album lokal.
- Menyediakan album grid tiga kolom untuk foto yang tersimpan di perangkat.
- Menyiapkan alur pemilihan foto untuk analisis YOLO.
- Menyediakan backend Golang di Vercel yang terhubung ke Neon.
- Memisahkan penyimpanan foto lokal dari metadata database agar penggunaan awal ringan dan hemat bandwidth.

## 3. Target Pengguna dan Platform

- Pengguna utama: pengguna ponsel yang mengumpulkan foto untuk dataset computer vision.
- Platform MVP: browser mobile modern.
- Layout: mobile-first dan responsive untuk tablet/desktop.
- Akses kamera memerlukan HTTPS dan izin kamera dari browser.
- Aplikasi harus memberikan pesan yang jelas jika browser tidak mendukung kamera atau pengguna menolak izin.

## 4. Ruang Lingkup MVP

### 4.1 Halaman utama: Camera

- Halaman awal langsung menampilkan area camera preview.
- Meminta izin kamera ketika diperlukan.
- Menggunakan kamera belakang sebagai pilihan awal jika tersedia.
- Menampilkan preview kamera dengan rasio yang responsif.
- Tombol capture berbentuk bulat, besar, dan mudah dijangkau ibu jari.
- Tombol-tombol pendukung berbentuk bulat/floating dengan ikon:
  - Buka album.
  - Ganti kamera depan/belakang.
  - Ambil foto.
- Setelah capture, foto disimpan ke IndexedDB dan album diperbarui.
- Tampilkan indikator singkat bahwa foto berhasil disimpan.
- Hentikan media stream ketika kamera ditutup atau halaman berpindah agar kamera tidak terus aktif di latar belakang.

### 4.2 Album lokal

- Album tampil di bawah area kamera pada halaman utama.
- Grid foto terdiri dari tiga kolom pada viewport mobile.
- Foto terbaru ditampilkan paling awal.
- Thumbnail menggunakan rasio persegi dan crop yang konsisten.
- Foto diambil dari IndexedDB, bukan dari server.
- Pengguna dapat membuka foto dalam tampilan detail.
- Pengguna dapat menghapus foto dengan konfirmasi.
- Tampilkan empty state ketika belum ada foto.
- Tampilkan loading state ketika daftar foto sedang dimuat.
- Jika sebuah foto gagal dibaca, tampilkan placeholder dan jangan membuat seluruh album gagal dimuat.

### 4.3 Detail foto

- Menampilkan foto ukuran besar dengan proporsi asli.
- Menampilkan nama file, ukuran file, dan waktu pengambilan jika tersedia.
- Menyediakan aksi hapus.
- Menyediakan aksi memilih foto untuk tahap analisis YOLO berikutnya.
- MVP belum mengharuskan hasil deteksi disimpan ke database.

### 4.4 Hamburger menu

Menu navigasi minimal:
- Camera
- Album
- YOLO Analysis (placeholder untuk tahap berikutnya)
- Settings
- Database Status
- About

Menu harus mudah digunakan pada layar kecil dan dapat ditutup setelah pilihan dibuat.

### 4.5 Database Status

- Menampilkan status koneksi API dan Neon jika endpoint pemeriksaan tersedia.
- Menampilkan keterangan bahwa foto asli masih tersimpan lokal.
- Menampilkan status metadata/sinkronisasi secara informatif.
- Jangan menampilkan connection string, password, atau secret environment variable.

## 5. Prinsip Desain UI/UX

- Minimalis, modern, bersih, dan berorientasi pada kamera.
- Tampilan gelap dapat digunakan sebagai tema awal agar preview kamera menonjol.
- Hamburger menu berada di area header.
- Camera preview menjadi elemen visual utama.
- Tombol capture bulat dan paling menonjol.
- Tombol pendukung menggunakan ikon dalam tombol circular/floating.
- Album berada tepat di bawah kontrol kamera.
- Jarak antar elemen cukup untuk interaksi sentuh.
- Gunakan animasi ringan saja; hindari efek berat yang mengganggu perangkat kelas bawah.
- Berikan feedback visual untuk capture, penyimpanan, penghapusan, dan error.

## 6. Arsitektur Teknis

### Frontend

- HTML, CSS, dan JavaScript.
- Camera API: `navigator.mediaDevices.getUserMedia()`.
- Penyimpanan foto: IndexedDB.
- Thumbnail dibuat di sisi browser.
- Frontend berkomunikasi dengan backend melalui HTTP API.
- Frontend dapat disajikan bersama deployment aplikasi Vercel.

### Backend

- Bahasa: Go.
- Hosting: Vercel Functions dengan runtime Go yang didukung Vercel.
- Menyediakan endpoint API untuk metadata dan pemeriksaan status.
- Menggunakan environment variable untuk konfigurasi database.
- Tidak menyimpan foto binary pada filesystem function karena filesystem deployment/function bukan penyimpanan permanen.

### Database

- PostgreSQL pada Neon.
- Schema: `yolo`.
- Tabel utama: `photos`.
- Koneksi menggunakan `DATABASE_URL` dari environment variable Vercel.
- Gunakan parameterized query untuk seluruh input SQL.
- Pastikan schema dan tabel dibuat melalui migration atau SQL setup yang terdokumentasi.

## 7. Penyimpanan Lokal

IndexedDB menjadi sumber utama file foto pada MVP.

Setiap foto lokal minimal memiliki:
- ID unik.
- Blob foto.
- Nama file.
- MIME type.
- Ukuran file.
- Waktu dibuat.
- Status analisis lokal.
- Status sinkronisasi metadata.

Ketentuan:
- Foto tetap tersedia setelah halaman ditutup dan dibuka kembali selama data browser tidak dihapus.
- Jangan menganggap penyimpanan browser sebagai backup permanen.
- Berikan informasi bahwa menghapus data situs/browser dapat menghapus foto lokal.
- Tangani kuota penyimpanan yang penuh dengan pesan yang mudah dipahami.
- Jangan mengunggah foto secara otomatis.

## 8. Database Schema

Buat schema PostgreSQL bernama `yolo`. Struktur data mengikuti `database.md`.

### 8.1 Tabel `yolo.photos`

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| id | TEXT | PRIMARY KEY | ID foto dari perangkat (localId) |
| tanggal | TIMESTAMPTZ | NOT NULL | Waktu pengambilan foto |
| gps | TEXT | nullable | Koordinat "lat,lon" (opsional) |
| mode | TEXT | nullable | `camera` atau `gallery` |
| tag | TEXT | nullable | Tag foto |
| photo | BYTEA | nullable | Bytes gambar JPEG |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | Waktu insert |

### 8.2 Tabel `yolo.labels`

Menyimpan atribut label/deteksi per foto di Neon.

| Kolom | Tipe | Batasan | Keterangan |
|---|---|---|---|
| id | BIGSERIAL | PRIMARY KEY | ID unik label |
| photo_id | TEXT | NOT NULL, FK -> yolo.photos(id) ON DELETE CASCADE | Foto pemilik label |
| class_id | INTEGER | NOT NULL | Indeks kelas COCO (0-79) |
| label | TEXT | NOT NULL | Nama kelas |
| confidence | REAL | NOT NULL | Skor confidence |
| x_min | INTEGER | NOT NULL | Batas kiri box |
| y_min | INTEGER | NOT NULL | Batas atas box |
| x_max | INTEGER | NOT NULL | Batas kanan box |
| y_max | INTEGER | NOT NULL | Batas bawah box |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | Waktu insert |

Indeks: `idx_labels_photo_id` pada `yolo.labels(photo_id)`.

Catatan:
- ID berasal dari perangkat (localId), bukan UUID.
- `photo` menyimpan bytes gambar JPEG (opsional, nullable).
- Tidak ada foreign key ke SQLite karena beda sistem.
- Tambahkan index pada `created_at` dan `tanggal`.

## 9. API Awal

Prefix API: `/api`.

### Health

- `GET /api/health`
- Memeriksa aplikasi API berjalan.
- Tidak membocorkan detail rahasia konfigurasi.

### Database status

- `GET /api/db/status`
- Memeriksa koneksi database secara aman.
- Mengembalikan status ringkas, bukan credential atau connection string.

### Photos metadata

- `GET /api/photos`
- Mengambil daftar foto dari schema `yolo`, tabel `photos`.
- Mendukung pagination sederhana.

- `POST /api/photos`
- Membuat foto. Menerima `id`, `tanggal`, `gps`, `mode`, `tag`, dan `photo` (base64, opsional).
- Dapat menyimpan bytes gambar JPEG pada kolom `photo` (BYTEA).

- `GET /api/photos/{id}`
- Mengambil satu foto.

- `DELETE /api/photos/{id}`
- Menghapus foto jika diperlukan (cascade ke `yolo.labels`).

Catatan: MVP dapat menjalankan fitur kamera dan album lokal tanpa koneksi database. API metadata digunakan untuk pengujian koneksi dan fondasi sinkronisasi tahap berikutnya.

## 10. Keamanan dan Privasi

- Jangan menaruh `DATABASE_URL` di frontend.
- Semua akses Neon hanya dilakukan dari backend.
- Validasi UUID, panjang string, MIME type, dan nilai input API.
- Gunakan query parameterized.
- Batasi ukuran request dan pagination.
- Jangan mengirim foto ke server tanpa aksi eksplisit pengguna.
- Jangan mencatat credential atau data sensitif pada log.
- Sediakan penanganan error yang tidak membocorkan detail internal.

MVP belum memiliki autentikasi. Jika aplikasi akan digunakan oleh banyak pengguna atau menyimpan data privat di server, autentikasi dan otorisasi harus ditambahkan sebelum penggunaan publik.

## 11. Struktur Project yang Disarankan

```
yolo-camera/
├── api/
│   ├── index.go
│   ├── health.go
│   ├── db_status.go
│   └── photos.go
├── internal/
│   ├── config/
│   ├── database/
│   └── photos/
├── web/
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── app.js
│       ├── camera.js
│       ├── album.js
│       └── storage.js
├── migrations/
│   └── 001_create_yolo_photos.sql
├── go.mod
├── vercel.json
├── .env.example
└── prd.md
```

Struktur akhir harus disesuaikan dengan format routing dan runtime Go yang didukung Vercel saat implementasi.

## 12. Environment Variables

Contoh `.env.example`:

```env
DATABASE_URL=
```

Di Vercel, isi environment variable melalui pengaturan project. Jangan commit file `.env` yang berisi credential.

## 13. Tahapan Pengerjaan

### Tahap 1: UI dan Camera
- Buat layout mobile-first.
- Buat hamburger menu.
- Implementasi camera preview.
- Implementasi capture dan switch camera.
- Uji izin kamera dan kondisi error.

### Tahap 2: Album Lokal
- Implementasi IndexedDB.
- Simpan hasil capture sebagai Blob.
- Tampilkan album tiga kolom.
- Buat detail foto dan penghapusan.
- Uji persistensi setelah browser ditutup dan dibuka kembali.

### Tahap 3: Golang dan Vercel
- Buat backend Go.
- Buat endpoint health.
- Siapkan deployment Vercel.
- Pastikan frontend dan API berjalan melalui HTTPS.

### Tahap 4: Neon
- Hubungkan backend ke Neon.
- Buat schema `yolo` dan tabel `photos`.
- Implementasi API metadata.
- Buat halaman Database Status.

### Tahap 5: Persiapan YOLO
- Pilih foto dari album lokal.
- Siapkan interface untuk proses analisis.
- Simpan status analisis.
- Integrasi model YOLO dilakukan sebagai tahap terpisah.

### Tahap 6: Sinkronisasi (Future)
- Upload foto berdasarkan aksi pengguna.
- Simpan file pada object storage yang sesuai.
- Sinkronkan metadata dengan Neon.
- Tampilkan status upload dan retry.

## 14. Acceptance Criteria

MVP dinyatakan berhasil apabila:

1. Aplikasi dapat di-deploy ke Vercel.
2. Halaman utama nyaman digunakan pada layar ponsel.
3. Kamera dapat dibuka melalui HTTPS setelah izin diberikan.
4. Tombol capture dapat mengambil foto.
5. Foto tersimpan ke IndexedDB.
6. Foto tetap tampil setelah halaman dimuat ulang.
7. Album menampilkan foto dalam grid tiga kolom.
8. Foto dapat dibuka dan dihapus.
9. Hamburger menu dapat dibuka dan navigasinya berfungsi.
10. Backend Go menyediakan health endpoint.
11. Backend dapat memeriksa koneksi Neon.
12. Metadata dapat dibuat dan dibaca dari schema `yolo`, tabel `photos`.
13. Foto asli tidak diunggah otomatis ke server.
14. Error kamera, database, dan penyimpanan lokal ditangani dengan pesan yang jelas.

## 15. Di Luar Ruang Lingkup MVP

- Model YOLO berjalan di backend.
- Training model.
- Sinkronisasi otomatis file foto.
- Multi-user dan autentikasi.
- Object storage.
- Dashboard manajemen dataset lanjutan.
- Ekspor dataset ke format YOLO.

## 16. Keputusan Produk

- Nama aplikasi: YOLO Camera.
- Backend: Golang.
- Deployment: Vercel.
- Database: Neon PostgreSQL.
- Database schema: `yolo`.
- Database table: `photos`.
- UI: HTML, CSS, JavaScript.
- Target utama: mobile browser.
- Penyimpanan foto MVP: IndexedDB pada perangkat.
- Database menyimpan metadata, bukan binary foto.
- YOLO inference dan sinkronisasi file menjadi tahap pengembangan berikutnya.
