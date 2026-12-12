package app

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

const maxUpload = 50 << 20

type Source struct {
	ID, AccountID                                int64
	CMO, Code, Kind, Filename, Path, SHA, Status string
	Pages, Rows                                  int
	Checks                                       string
	Error                                        sql.NullString
	UploadedAt, UploadedBy                       string
}

const sourceCols = "id, account_id, cmo, code, kind, filename, path, sha256, status, pages, rows, checks, error, uploaded_at, uploaded_by"

func scanSource(row interface{ Scan(...any) error }) (*Source, error) {
	var s Source
	err := row.Scan(&s.ID, &s.AccountID, &s.CMO, &s.Code, &s.Kind, &s.Filename, &s.Path, &s.SHA, &s.Status,
		&s.Pages, &s.Rows, &s.Checks, &s.Error, &s.UploadedAt, &s.UploadedBy)
	return &s, err
}

func (s *Source) out() map[string]any {
	var e any
	if s.Error.Valid {
		e = s.Error.String
	}
	checks := unjs[[]Check](s.Checks)
	if checks == nil {
		checks = []Check{}
	}
	return map[string]any{"id": s.ID, "cmo": s.CMO, "code": s.Code, "kind": s.Kind, "filename": s.Filename,
		"sha256": s.SHA, "pages": s.Pages, "rows": s.Rows, "status": s.Status, "checks": checks, "error": e,
		"uploaded_at": s.UploadedAt, "uploaded_by": s.UploadedBy}
}

func (a *App) uploadSource(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxUpload+(1<<20))
	f, hdr, err := r.FormFile("file")
	if err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			return fail(413, "too_large", "Fișierul depășește 50 MB.")
		}
		return invalid("file")
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, maxUpload+1))
	if err != nil {
		return err
	}
	if len(data) > maxUpload {
		return fail(413, "too_large", "Fișierul depășește 50 MB.")
	}
	name := filepath.Base(strings.ReplaceAll(hdr.Filename, "\\", "/"))
	if name == "." || name == "/" || name == "" {
		name = "lista"
	}
	isPDF := bytes.HasPrefix(data, []byte("%PDF-"))
	isCSV := strings.HasSuffix(strings.ToLower(name), ".csv")
	if !isPDF && !isCSV {
		return fail(415, "unsupported", "Sunt acceptate doar liste UCMR-ADA în format PDF sau CSV.")
	}
	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])
	if ex, err := scanSource(a.DB.QueryRow("SELECT "+sourceCols+" FROM sources WHERE account_id=? AND sha256=?",
		s.AccountID(), sha)); err == nil {
		return ok(w, ex.out())
	}
	ext := ".csv"
	if isPDF {
		ext = ".pdf"
	}
	path := filepath.Join(a.Cfg.DataDir, "uploads", sha+ext)
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return err
	}
	stem := strings.TrimSuffix(name, filepath.Ext(name))
	code := ""
	if strings.HasPrefix(stem, "20") {
		code = stem
	}
	res, err := a.DB.Exec(`INSERT INTO sources(account_id, filename, path, sha256, code, status, uploaded_at, uploaded_by)
		VALUES(?,?,?,?,?,'parsing',?,?)`, s.AccountID(), name, path, sha, code, nowISO(), s.Actor())
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	a.goJob("parse", func() { a.parseSource(id) })
	src, err := a.source(id)
	if err != nil {
		return err
	}
	return ok(w, src.out())
}

func (a *App) source(id int64) (*Source, error) {
	return scanSource(a.DB.QueryRow("SELECT "+sourceCols+" FROM sources WHERE id=?", id))
}

func (a *App) parseSource(id int64) {
	src, err := a.source(id)
	if err != nil {
		log.Printf("parse %d: %v", id, err)
		return
	}
	var p parsedList
	if err := a.bridge(context.Background(), nil, &p, "parse", src.Path); err != nil {
		msg := tail(err.Error(), 300)
		_, _ = a.DB.Exec("UPDATE sources SET status='failed', error=?, checks=? WHERE id=?", msg,
			js([]Check{{Name: "parse", OK: false, Blocking: true, Detail: msg}}), id)
		return
	}
	code := src.Code
	if p.Code != "" {
		code = p.Code
	}
	tx, err := a.DB.Begin()
	if err != nil {
		log.Printf("parse %d: %v", id, err)
		return
	}
	defer tx.Rollback()
	status := "quarantined"
	if p.OK {
		status = "parsed"
		stmt, err := tx.Prepare("INSERT INTO lines(source_id, cmo_line_id, page, raw, flags) VALUES(?,?,?,?,?)")
		if err != nil {
			log.Printf("parse %d: %v", id, err)
			return
		}
		defer stmt.Close()
		for _, l := range p.Lines {
			flags := l.Flags
			if flags == nil {
				flags = []string{}
			}
			if _, err := stmt.Exec(id, l.Raw["ID"], l.Page, js(l.Raw), js(flags)); err != nil {
				log.Printf("parse %d: %v", id, err)
				return
			}
		}
	}
	rows := len(p.Lines)
	if !p.OK {
		rows = 0
	}
	if _, err := tx.Exec("UPDATE sources SET status=?, pages=?, rows=?, checks=?, code=?, kind=? WHERE id=?",
		status, p.Pages, rows, js(p.Checks), code, p.Kind, id); err != nil {
		log.Printf("parse %d: %v", id, err)
		return
	}
	_ = tx.Commit()
}

func (a *App) listSources(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	return a.pagedSources(w, "account_id=?", []any{s.AccountID()}, p, nil)
}

func (a *App) pagedSources(w http.ResponseWriter, where string, args []any, p page, extra func(*Source, map[string]any)) error {
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM sources WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT "+sourceCols+" FROM sources WHERE "+where+" ORDER BY id DESC LIMIT ? OFFSET ?",
		append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		src, err := scanSource(rows)
		if err != nil {
			return err
		}
		m := src.out()
		if extra != nil {
			extra(src, m)
		}
		out = append(out, m)
	}
	return ok(w, list(out, total, p))
}

func (a *App) ownSource(r *http.Request, write bool) (*Source, error) {
	var s *Scope
	var err error
	if write {
		s, err = a.writeScope(r)
	} else {
		s, err = a.scope(r)
	}
	if err != nil {
		return nil, err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return nil, err
	}
	src, err := a.source(id)
	if err != nil || src.AccountID != s.AccountID() {
		return nil, fail(404, "not_found", "Lista nu a fost găsită.")
	}
	return src, nil
}

func (a *App) getSource(w http.ResponseWriter, r *http.Request) error {
	src, err := a.ownSource(r, false)
	if err != nil {
		return err
	}
	return ok(w, src.out())
}

func (a *App) deleteSource(w http.ResponseWriter, r *http.Request) error {
	src, err := a.ownSource(r, true)
	if err != nil {
		return err
	}
	if _, err := a.DB.Exec("DELETE FROM sources WHERE id=?", src.ID); err != nil {
		return err
	}
	return ok(w, map[string]any{"ok": true})
}

func (a *App) sourceLines(w http.ResponseWriter, r *http.Request) error {
	src, err := a.ownSource(r, false)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM lines WHERE source_id=?", src.ID).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT cmo_line_id, page, raw, flags FROM lines WHERE source_id=? ORDER BY id LIMIT ? OFFSET ?",
		src.ID, p.Size, p.offset())
	if err != nil {
		return err
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var id, raw, flags string
		var pg int
		if err := rows.Scan(&id, &pg, &raw, &flags); err != nil {
			return err
		}
		out = append(out, map[string]any{"cmo_line_id": id, "page": pg,
			"raw": unjs[map[string]string](raw), "flags": unjs[[]string](flags)})
	}
	return ok(w, list(out, total, p))
}
