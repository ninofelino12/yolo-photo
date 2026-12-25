package handlers

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"yolo-camera/internal/photos"
)

type createPhotoRequest struct {
	ID      string  `json:"id"`
	Tanggal string  `json:"tanggal"`
	GPS     *string `json:"gps"`
	Mode    *string `json:"mode"`
	Tag     *string `json:"tag"`
	Photo   string  `json:"photo"` // base64-encoded JPEG bytes (optional)
}

func isTextID(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" {
		return true
	}
	return len(s) <= 255
}

func (d *Deps) Photos(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/photos")
	path = strings.Trim(path, "/")
	if path == "" {
		switch r.Method {
		case http.MethodGet:
			d.listPhotos(w, r)
		case http.MethodPost:
			d.createPhoto(w, r)
		default:
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
		return
	}
	if len(path) > 255 {
		writeError(w, http.StatusBadRequest, "invalid photo id")
		return
	}
	switch r.Method {
	case http.MethodGet:
		d.getPhoto(w, r, path)
	case http.MethodDelete:
		d.deletePhoto(w, r, path)
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (d *Deps) listPhotos(w http.ResponseWriter, r *http.Request) {
	if d.Repo == nil {
		writeError(w, http.StatusServiceUnavailable, "database not available")
		return
	}
	limit := 50
	offset := 0
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 && n <= 200 {
			limit = n
		}
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n >= 0 {
			offset = n
		}
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	items, err := d.Repo.List(ctx, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list photos")
		return
	}
	if items == nil {
		items = []photos.Photo{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "limit": limit, "offset": offset})
}

func (d *Deps) createPhoto(w http.ResponseWriter, r *http.Request) {
	if d.Repo == nil {
		writeError(w, http.StatusServiceUnavailable, "database not available")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 10<<20)
	var req createPhotoRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if !isTextID(req.ID) {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	req.ID = strings.TrimSpace(req.ID)

	var tanggal time.Time
	if strings.TrimSpace(req.Tanggal) == "" {
		tanggal = time.Now().UTC()
	} else {
		t, err := time.Parse(time.RFC3339, req.Tanggal)
		if err != nil {
			writeError(w, http.StatusBadRequest, "tanggal must be RFC3339")
			return
		}
		tanggal = t.UTC()
	}

	if req.GPS != nil {
		v := strings.TrimSpace(*req.GPS)
		if v == "" {
			req.GPS = nil
		} else {
			req.GPS = &v
		}
	}
	if req.Mode != nil {
		v := strings.TrimSpace(*req.Mode)
		if v == "" {
			req.Mode = nil
		} else {
			req.Mode = &v
		}
	}
	if req.Tag != nil {
		v := strings.TrimSpace(*req.Tag)
		if v == "" {
			req.Tag = nil
		} else {
			req.Tag = &v
		}
	}

	var photoBytes []byte
	if strings.TrimSpace(req.Photo) != "" {
		b, err := base64.StdEncoding.DecodeString(req.Photo)
		if err != nil {
			writeError(w, http.StatusBadRequest, "photo must be base64")
			return
		}
		photoBytes = b
	}

	p := photos.Photo{
		ID:      req.ID,
		Tanggal: tanggal,
		GPS:     req.GPS,
		Mode:    req.Mode,
		Tag:     req.Tag,
		Photo:   photoBytes,
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	created, err := d.Repo.Create(ctx, p)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create photo")
		return
	}
	writeJSON(w, http.StatusCreated, created)
}

func (d *Deps) getPhoto(w http.ResponseWriter, r *http.Request, id string) {
	if d.Repo == nil {
		writeError(w, http.StatusServiceUnavailable, "database not available")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	p, err := d.Repo.Get(ctx, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get photo")
		return
	}
	if p == nil {
		writeError(w, http.StatusNotFound, "photo not found")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (d *Deps) deletePhoto(w http.ResponseWriter, r *http.Request, id string) {
	if d.Repo == nil {
		writeError(w, http.StatusServiceUnavailable, "database not available")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	ok, err := d.Repo.Delete(ctx, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete photo")
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "photo not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
