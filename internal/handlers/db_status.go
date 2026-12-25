package handlers

import (
	"context"
	"net/http"
	"time"
)

func (d *Deps) DBStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	status := map[string]any{
		"database_configured": d.DB != nil,
		"database_connected":  false,
		"storage":             "photos are stored locally on the device (IndexedDB)",
	}
	if d.DB != nil {
		if err := d.DB.Ping(ctx); err == nil {
			status["database_connected"] = true
		} else {
			status["database_error"] = "unable to reach database"
		}
	}
	writeJSON(w, http.StatusOK, status)
}
