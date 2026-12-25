package main

import (
	"context"
	"embed"
	"io/fs"
	"log"
	"net/http"
	"strings"
	"time"

	"yolo-camera/internal/config"
	"yolo-camera/internal/database"
	"yolo-camera/internal/handlers"
	"yolo-camera/internal/photos"
)

//go:embed all:web
var webFS embed.FS

func main() {
	cfg := config.Load()

	var db *database.DB
	var repo *photos.Repository
	if cfg.DatabaseURL != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		d, err := database.Connect(ctx, cfg.DatabaseURL)
		cancel()
		if err != nil {
			log.Printf("database connect failed: %v", err)
		} else {
			db = d
			repo = photos.NewRepository(db.Pool)
		}
	}

	deps := &handlers.Deps{DB: db, Repo: repo}

	mux := http.NewServeMux()

	mux.HandleFunc("/api/health", deps.Health)
	mux.HandleFunc("/api/db/status", deps.DBStatus)
	mux.HandleFunc("/api/photos", deps.Photos)
	mux.HandleFunc("/api/photos/", deps.Photos)

	sub, err := fs.Sub(webFS, "web")
	if err != nil {
		log.Fatal(err)
	}
	fileServer := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/")
		if path == "" {
			path = "index.html"
		}
		if _, err := fs.Stat(sub, path); err != nil {
			r.URL.Path = "/"
		}
		fileServer.ServeHTTP(w, r)
	})

	defer func() {
		if db != nil {
			db.Close()
		}
	}()

	log.Printf("listening on :%s", cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, mux); err != nil {
		log.Fatal(err)
	}
}
