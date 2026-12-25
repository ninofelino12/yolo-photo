# YOLO Camera

Aplikasi web mobile-first untuk mengambil, mengelola, dan menyiapkan foto sebagai dataset analisis objek YOLO. Foto asli disimpan lokal di perangkat (IndexedDB). Backend Go berjalan di Vercel dan terhubung ke Neon PostgreSQL untuk metadata.

## Menjalankan secara lokal

Prasyarat: Go 1.23+, Node tidak diperlukan.

1. Salin environment:
   ```bash
   cp .env.example .env
   ```
   Isi `DATABASE_URL` jika ingin terhubung ke Neon (opsional).
2. Jalankan:
   ```bash
   ./run.sh
   ```
   Atau:
   ```bash
   go run .
   ```
3. Buka `http://localhost:8080`.

## Environment variables

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Connection string Neon PostgreSQL (opsional) |
| `PORT` | Port server (default 8080) |

## Struktur project

```
yolo-camera/
├── main.go
├── internal/
│   ├── config/
│   ├── database/
│   ├── handlers/
│   └── photos/
├── web/
│   ├── index.html
│   ├── css/style.css
│   └── js/
├── migrations/
│   └── 001_create_yolo_photos.sql
├── run.sh
├── vercel.json
├── .env.example
└── prd.md
```

## Database

Jalankan migration di `migrations/001_create_yolo_photos.sql` pada Neon. Schema: `yolo`, tabel `photos` dan `labels`.

## Deployment (Vercel)

1. Import repository ke Vercel.
2. Set environment variable `DATABASE_URL`.
3. Deploy. Vercel mendeteksi `main.go` dan menjalankan server Go.

## Catatan

- Foto asli tidak diunggah otomatis; tersimpan lokal via IndexedDB.
- Akses kamera memerlukan HTTPS (Vercel menyediakan) dan izin browser.
- Menghapus data situs/browser dapat menghapus foto lokal.
