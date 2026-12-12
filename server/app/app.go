// Package app is the Repertus HTTP API (contract: docs/SPLIT.md).
package app

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const Prefix = "/api/v1"

// Version is the deployed commit, set with -ldflags "-X regasit/server/app.Version=<sha>".
var Version = "dev"

// Config comes from the environment; see README.
type Config struct {
	Root      string // repo root (python engine lives in Root/regasit)
	DataDir   string // db + uploads
	DBPath    string
	Python    string
	Secret    []byte
	PublicURL string
	CORS      []string
}

func ConfigFromEnv() Config {
	root := env("REGASIT_ROOT", "")
	if root == "" {
		wd, _ := os.Getwd()
		root = wd
		for d := wd; d != filepath.Dir(d); d = filepath.Dir(d) {
			if _, err := os.Stat(filepath.Join(d, "regasit", "bridge.py")); err == nil {
				root = d
				break
			}
		}
	}
	data := env("REGASIT_DATA", filepath.Join(root, "var"))
	py := env("REGASIT_PYTHON", "")
	if py == "" {
		py = "python3"
		for _, c := range []string{filepath.Join(root, ".venv", "bin", "python"), filepath.Join(root, ".venv", "Scripts", "python.exe")} {
			if _, err := os.Stat(c); err == nil {
				py = c
				break
			}
		}
	}
	var cors []string
	for _, o := range strings.Split(env("REGASIT_CORS", "http://localhost:3000"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			cors = append(cors, o)
		}
	}
	return Config{
		Root: root, DataDir: data, DBPath: env("REGASIT_DB", filepath.Join(data, "regasit.db")),
		Python: py, PublicURL: strings.TrimRight(env("REGASIT_PUBLIC_URL", "http://localhost:3000"), "/"),
		CORS: cors,
	}
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

type App struct {
	Cfg  Config
	DB   *sql.DB
	jobs chan struct{} // background job slots
	mux  *http.ServeMux
}

func New(cfg Config) (*App, error) {
	if err := os.MkdirAll(filepath.Join(cfg.DataDir, "uploads"), 0o755); err != nil {
		return nil, err
	}
	if len(cfg.Secret) == 0 {
		s, err := loadSecret(cfg.DataDir)
		if err != nil {
			return nil, err
		}
		cfg.Secret = s
	}
	db, err := openDB(cfg.DBPath)
	if err != nil {
		return nil, err
	}
	a := &App{Cfg: cfg, DB: db, jobs: make(chan struct{}, 2), mux: http.NewServeMux()}
	a.routes()
	return a, nil
}

// go runs fn in the background, at most cap(a.jobs) at once.
func (a *App) goJob(name string, fn func()) {
	go func() {
		a.jobs <- struct{}{}
		defer func() {
			<-a.jobs
			if r := recover(); r != nil {
				log.Printf("job %s panicked: %v", name, r)
			}
		}()
		fn()
	}()
}

// ---- errors and JSON ---------------------------------------------------------

type apiError struct {
	Status int
	Code   string
	Msg    string
	Extra  map[string]any
}

func (e *apiError) Error() string { return e.Code + ": " + e.Msg }

func fail(status int, code, msg string) error { return &apiError{Status: status, Code: code, Msg: msg} }

var errNotFound = func(what string) error { return fail(404, "not_found", what+" nu a fost găsită.") }

type handler func(w http.ResponseWriter, r *http.Request) error

func (a *App) h(fn handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic %s %s: %v", r.Method, r.URL.Path, rec)
				writeErr(w, &apiError{Status: 500, Code: "internal", Msg: "Eroare internă. Încearcă din nou."})
			}
		}()
		if err := fn(w, r); err != nil {
			var ae *apiError
			if !errors.As(err, &ae) {
				log.Printf("error %s %s: %v", r.Method, r.URL.Path, err)
				ae = &apiError{Status: 500, Code: "internal", Msg: "Eroare internă. Încearcă din nou."}
			}
			writeErr(w, ae)
		}
	}
}

func writeErr(w http.ResponseWriter, e *apiError) {
	body := map[string]any{"code": e.Code, "message_ro": e.Msg}
	for k, v := range e.Extra {
		body[k] = v
	}
	writeJSON(w, e.Status, map[string]any{"error": body})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(buf.Bytes())
}

func ok(w http.ResponseWriter, v any) error { writeJSON(w, 200, v); return nil }

func readJSON(r *http.Request, v any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 2<<20))
	if err := dec.Decode(v); err != nil {
		return &apiError{Status: 422, Code: "validation", Msg: "Date invalide: " + err.Error()}
	}
	return nil
}

func invalid(fields ...string) error {
	return &apiError{Status: 422, Code: "validation", Msg: "Date invalide: " + strings.Join(fields, ", "),
		Extra: map[string]any{"fields": fields}}
}

// js / unjs store JSON in TEXT columns.
func js(v any) string {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
	return strings.TrimRight(buf.String(), "\n")
}

func unjs[T any](s string) T {
	var v T
	if s != "" {
		_ = json.Unmarshal([]byte(s), &v)
	}
	return v
}

func nowISO() string { return time.Now().UTC().Format("2006-01-02T15:04:05.000000Z07:00") }

func pathID(r *http.Request, name string) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue(name), 10, 64)
	if err != nil {
		return 0, fail(404, "not_found", "Resursa nu a fost găsită.")
	}
	return id, nil
}

type page struct{ Page, Size int }

func pageParams(r *http.Request) (page, error) {
	p := page{1, 50}
	q := r.URL.Query()
	if s := q.Get("page"); s != "" {
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 {
			return p, invalid("page")
		}
		p.Page = n
	}
	if s := q.Get("page_size"); s != "" {
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 || n > 500 {
			return p, invalid("page_size")
		}
		p.Size = n
	}
	return p, nil
}

func (p page) offset() int { return (p.Page - 1) * p.Size }

func list[T any](items []T, total int, p page) map[string]any {
	if items == nil {
		items = []T{}
	}
	return map[string]any{"items": items, "total": total, "page": p.Page, "page_size": p.Size}
}

func slice[T any](all []T, p page) []T {
	lo, hi := p.offset(), p.offset()+p.Size
	if lo > len(all) {
		lo = len(all)
	}
	if hi > len(all) {
		hi = len(all)
	}
	return all[lo:hi]
}

// ---- routing ------------------------------------------------------------------

func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	origin := r.Header.Get("Origin")
	if origin != "" {
		for _, o := range a.Cfg.CORS {
			if o == origin || o == "*" {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition")
				w.Header().Set("Vary", "Origin")
				break
			}
		}
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", r.Header.Get("Access-Control-Request-Headers"))
			w.Header().Set("Access-Control-Max-Age", "600")
			w.WriteHeader(204)
			return
		}
	}
	w.Header().Set("Cache-Control", "private, no-store")
	sw := &requestStatus{ResponseWriter: w, code: 200}
	start := time.Now()
	a.mux.ServeHTTP(sw, r)
	a.recordRequest(r, sw.code, time.Since(start))
}

func (a *App) routes() {
	m := a.mux
	r := func(pattern string, fn handler) {
		sp := strings.SplitN(pattern, " ", 2)
		m.HandleFunc(sp[0]+" "+Prefix+sp[1], a.h(fn))
	}
	r("GET /health", func(w http.ResponseWriter, _ *http.Request) error {
		return ok(w, map[string]any{"ok": true, "version": Version})
	})

	loginLimit := newLimiter(env2int("REGASIT_LOGIN_PER_MIN", 10), time.Minute)
	registerLimit := newLimiter(env2int("REGASIT_REGISTER_PER_10MIN", 5), 10*time.Minute)
	r("POST /auth/register", a.limit(registerLimit, a.register))
	r("POST /auth/login", a.limit(loginLimit, a.login))
	r("GET /me", a.me)
	r("POST /auth/logout", a.logout)
	r("GET /support", a.myTickets)
	r("POST /support", a.openTicket)
	r("GET /admin/platform/overview", a.platform(a.overview))
	r("GET /admin/platform/records/{kind}", a.platform(a.records))
	r("POST /admin/platform/ledger", a.platform(a.addLedger))
	r("POST /admin/platform/users/{id}", a.platform(a.manageUser))
	r("PUT /admin/platform/accounts/{id}", a.platform(a.thresholds))
	r("PUT /admin/platform/tickets/{id}", a.platform(a.answerTicket))
	r("DELETE /me", a.deleteMe)
	r("GET /me/export", a.exportMe)
	r("GET /roster", a.roster)
	r("POST /roster", a.rosterAdd)

	r("GET /stats", a.stats)

	r("POST /sources", a.uploadSource)
	r("GET /sources", a.listSources)
	r("GET /sources/{id}", a.getSource)
	r("DELETE /sources/{id}", a.deleteSource)
	r("GET /sources/{id}/lines", a.sourceLines)

	r("GET /catalog/template.csv", a.catalogTemplate)
	r("POST /catalog/import", a.catalogImport)
	r("GET /catalog/works", a.listWorks)
	r("POST /catalog/works", a.createWork)
	r("GET /catalog/works/{id}", a.getWork)
	r("PUT /catalog/works/{id}", a.updateWork)
	r("DELETE /catalog/works/{id}", a.deleteWork)

	r("POST /runs", a.startRun)
	r("GET /runs", a.listRuns)
	r("GET /runs/{id}", a.getRun)
	r("GET /review/queue", a.queue)
	r("GET /review/groups/{id}", a.getGroup)
	r("POST /review/groups/{id}/decision", a.decide)

	r("GET /claims", a.listClaims)
	r("POST /claims", a.createClaim)
	r("GET /claims/{id}", a.getClaim)
	r("PATCH /claims/{id}/checklist", a.tickClaim)
	r("PATCH /claims/{id}/status", a.claimStatus)
	r("GET /claims/{id}/download", a.downloadClaim)
	r("POST /claims/{id}/confirmations", a.createConfirmation)
	r("GET /confirm/{token}", a.publicConfirmGet)
	r("POST /confirm/{token}", a.publicConfirmPost)

	r("POST /validate", a.validate)
	r("GET /validate/catalog", a.validateCatalog)

	r("GET /admin/users", a.adminUsers)
	r("POST /admin/users", a.adminAddUser)
	r("PATCH /admin/users/{id}", a.adminPatchUser)
	r("GET /admin/sources", a.adminSources)
	r("GET /admin/runs", a.adminRuns)
	r("GET /admin/audit", a.adminAudit)
	r("GET /admin/audit/verify", a.adminAuditVerify)
	r("GET /admin/settings", a.getSettings)
	r("PUT /admin/settings", a.putSettings)

	m.HandleFunc("/", a.h(func(w http.ResponseWriter, r *http.Request) error {
		return fail(404, "http_error", "Resursa nu a fost găsită.")
	}))
}

func wrapf(err error, f string, args ...any) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf(f+": %w", append(args, err)...)
}

func env2int(k string, def int) int {
	if n, err := strconv.Atoi(os.Getenv(k)); err == nil && n > 0 {
		return n
	}
	return def
}
