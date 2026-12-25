CREATE SCHEMA IF NOT EXISTS yolo;

CREATE TABLE IF NOT EXISTS yolo.photos (
    id TEXT PRIMARY KEY,
    tanggal TIMESTAMPTZ NOT NULL,
    gps TEXT,
    mode TEXT,
    tag TEXT,
    photo BYTEA,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS yolo.labels (
    id BIGSERIAL PRIMARY KEY,
    photo_id TEXT NOT NULL REFERENCES yolo.photos(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    confidence REAL NOT NULL,
    x_min INTEGER NOT NULL,
    y_min INTEGER NOT NULL,
    x_max INTEGER NOT NULL,
    y_max INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_labels_photo_id ON yolo.labels (photo_id);
CREATE INDEX IF NOT EXISTS idx_yolo_photos_created_at ON yolo.photos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_yolo_photos_tanggal ON yolo.photos (tanggal DESC);
