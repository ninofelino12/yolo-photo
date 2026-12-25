package photos

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Photo mirrors the yolo.photos table described in database.md.
type Photo struct {
	ID        string     `json:"id"`
	Tanggal   time.Time  `json:"tanggal"`
	GPS       *string    `json:"gps"`
	Mode      *string    `json:"mode"`
	Tag       *string    `json:"tag"`
	Photo     []byte     `json:"photo,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
}

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) List(ctx context.Context, limit, offset int) ([]Photo, error) {
	if r == nil || r.pool == nil {
		return nil, errors.New("database not connected")
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id, tanggal, gps, mode, tag, photo, created_at
		FROM yolo.photos
		ORDER BY created_at DESC
		LIMIT $1 OFFSET $2`, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Photo
	for rows.Next() {
		var p Photo
		var gps, mode, tag sql.NullString
		var photo []byte
		if err := rows.Scan(&p.ID, &p.Tanggal, &gps, &mode, &tag, &photo, &p.CreatedAt); err != nil {
			return nil, err
		}
		if gps.Valid {
			v := gps.String
			p.GPS = &v
		}
		if mode.Valid {
			v := mode.String
			p.Mode = &v
		}
		if tag.Valid {
			v := tag.String
			p.Tag = &v
		}
		if len(photo) > 0 {
			p.Photo = photo
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *Repository) Get(ctx context.Context, id string) (*Photo, error) {
	if r == nil || r.pool == nil {
		return nil, errors.New("database not connected")
	}
	var p Photo
	var gps, mode, tag sql.NullString
	var photo []byte
	err := r.pool.QueryRow(ctx, `
		SELECT id, tanggal, gps, mode, tag, photo, created_at
		FROM yolo.photos WHERE id = $1`, id).Scan(
		&p.ID, &p.Tanggal, &gps, &mode, &tag, &photo, &p.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	if gps.Valid {
		v := gps.String
		p.GPS = &v
	}
	if mode.Valid {
		v := mode.String
		p.Mode = &v
	}
	if tag.Valid {
		v := tag.String
		p.Tag = &v
	}
	if len(photo) > 0 {
		p.Photo = photo
	}
	return &p, nil
}

func (r *Repository) Create(ctx context.Context, p Photo) (*Photo, error) {
	if r == nil || r.pool == nil {
		return nil, errors.New("database not connected")
	}
	if p.ID == "" {
		p.ID = newLocalID()
	}
	if p.Tanggal.IsZero() {
		p.Tanggal = time.Now().UTC()
	}
	_, err := r.pool.Exec(ctx, `
		INSERT INTO yolo.photos (id, tanggal, gps, mode, tag, photo, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, now())`,
		p.ID, p.Tanggal, nullString(p.GPS), nullString(p.Mode), nullString(p.Tag), p.Photo)
	if err != nil {
		return nil, err
	}
	// fetch created_at
	var created time.Time
	err = r.pool.QueryRow(ctx, `SELECT created_at FROM yolo.photos WHERE id = $1`, p.ID).Scan(&created)
	if err == nil {
		p.CreatedAt = created
	} else {
		p.CreatedAt = time.Now().UTC()
	}
	return &p, nil
}

func (r *Repository) Delete(ctx context.Context, id string) (bool, error) {
	if r == nil || r.pool == nil {
		return false, errors.New("database not connected")
	}
	tag, err := r.pool.Exec(ctx, `DELETE FROM yolo.photos WHERE id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func nullString(s *string) interface{} {
	if s == nil {
		return nil
	}
	return *s
}

func newLocalID() string {
	return "srv-" + time.Now().UTC().Format("20060102150405.000000000")
}
