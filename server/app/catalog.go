package app

import (
	"bytes"
	"database/sql"
	"encoding/csv"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"
)

var CatalogColumns = []string{"work_no", "title", "alt_titles", "iswc", "writer_last_name",
	"writer_first_name", "writer_role", "writer_ipi", "pr_share", "performers", "label", "nota"}

const shareTolerance = 0.06

type WriterJ struct {
	ID        int64    `json:"id"`
	LastName  string   `json:"last_name"`
	FirstName string   `json:"first_name"`
	Role      string   `json:"role"`
	IPI       string   `json:"ipi"`
	PRShare   *float64 `json:"pr_share"`
}

type WorkJ struct {
	ID         int64     `json:"id"`
	WorkNo     string    `json:"work_no"`
	Title      string    `json:"title"`
	AltTitles  []string  `json:"alt_titles"`
	ISWC       string    `json:"iswc"`
	Writers    []WriterJ `json:"writers"`
	Performers []string  `json:"performers"`
	Label      string    `json:"label"`
	Nota       string    `json:"nota"`
	accountID  int64
}

func nn[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

// loadWorks returns works matching where (on table works) with their writers.
func (a *App) loadWorks(where string, args ...any) ([]WorkJ, error) {
	rows, err := a.DB.Query("SELECT id, account_id, work_no, title, alt_titles, iswc, performers, label, nota FROM works WHERE "+where, args...)
	if err != nil {
		return nil, err
	}
	var works []WorkJ
	idx := map[int64]int{}
	for rows.Next() {
		var w WorkJ
		var alt, perf string
		if err := rows.Scan(&w.ID, &w.accountID, &w.WorkNo, &w.Title, &alt, &w.ISWC, &perf, &w.Label, &w.Nota); err != nil {
			rows.Close()
			return nil, err
		}
		w.AltTitles, w.Performers, w.Writers = nn(unjs[[]string](alt)), nn(unjs[[]string](perf)), []WriterJ{}
		idx[w.ID] = len(works)
		works = append(works, w)
	}
	rows.Close()
	if len(works) == 0 {
		return works, nil
	}
	ids := make([]string, 0, len(works))
	for _, w := range works {
		ids = append(ids, strconv.FormatInt(w.ID, 10))
	}
	wr, err := a.DB.Query("SELECT id, work_id, last_name, first_name, role, ipi, pr_share FROM work_writers WHERE work_id IN (" +
		strings.Join(ids, ",") + ") ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer wr.Close()
	for wr.Next() {
		var x WriterJ
		var wid int64
		var share sql.NullFloat64
		if err := wr.Scan(&x.ID, &wid, &x.LastName, &x.FirstName, &x.Role, &x.IPI, &share); err != nil {
			return nil, err
		}
		if share.Valid {
			v := share.Float64
			x.PRShare = &v
		}
		i := idx[wid]
		works[i].Writers = append(works[i].Writers, x)
	}
	return works, nil
}

func (a *App) work(id int64) (*WorkJ, error) {
	ws, err := a.loadWorks("id=?", id)
	if err != nil || len(ws) == 0 {
		return nil, fail(404, "not_found", "Lucrarea nu a fost găsită.")
	}
	return &ws[0], nil
}

func (a *App) ownWork(s *Scope, id int64) (*WorkJ, error) {
	w, err := a.work(id)
	if err != nil || w.accountID != s.AccountID() {
		return nil, fail(404, "not_found", "Lucrarea nu a fost găsită.")
	}
	return w, nil
}

func idsIn(ids []int64) string {
	if len(ids) == 0 {
		return "(-1)"
	}
	s := make([]string, len(ids))
	for i, id := range ids {
		s[i] = strconv.FormatInt(id, 10)
	}
	return "(" + strings.Join(s, ",") + ")"
}

func (a *App) catalogTemplate(w http.ResponseWriter, _ *http.Request) error {
	var buf bytes.Buffer
	cw := csv.NewWriter(&buf)
	_ = cw.Write(CatalogColumns)
	_ = cw.Write([]string{"W0001", "Exemplu titlu", "Titlu alternativ", "T-034524680-1", "Popescu", "Ion", "CA",
		"00012345678", "100", "Interpret Exemplu", "Casa de discuri", ""})
	cw.Flush()
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="catalog_template.csv"`)
	_, err := w.Write(buf.Bytes())
	return err
}

func multi(s string) []string {
	out := []string{}
	for _, p := range strings.Split(s, "|") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// ImportCSV upserts works by work_no; a re-imported work replaces its writers.
func (a *App) ImportCSV(accountID int64, data []byte) (int, []string, error) {
	data = bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))
	if !utf8.Valid(data) {
		return 0, nil, fail(422, "encoding", "Fișierul CSV trebuie să fie în UTF-8.")
	}
	cr := csv.NewReader(bytes.NewReader(data))
	cr.FieldsPerRecord = -1
	header, err := cr.Read()
	if err != nil {
		return 0, nil, fail(422, "bad_columns", "Fișierul CSV este gol sau invalid.")
	}
	col := map[string]int{}
	for i, h := range header {
		col[strings.TrimSpace(h)] = i
	}
	var missing []string
	for _, c := range []string{"work_no", "title", "writer_last_name"} {
		if _, ok := col[c]; !ok {
			missing = append(missing, c)
		}
	}
	if len(missing) > 0 {
		return 0, nil, fail(422, "bad_columns", "Lipsesc coloanele: "+strings.Join(missing, ", ")+".")
	}
	get := func(rec []string, c string) string {
		if i, ok := col[c]; ok && i < len(rec) {
			return strings.TrimSpace(rec[i])
		}
		return ""
	}
	type wk struct {
		w     WorkJ
		order int
	}
	works := map[string]*wk{}
	var order []string
	var warnings []string
	for n := 2; ; n++ {
		rec, err := cr.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return 0, nil, fail(422, "bad_csv", fmt.Sprintf("CSV invalid la rândul %d.", n))
		}
		no := get(rec, "work_no")
		if no == "" {
			warnings = append(warnings, fmt.Sprintf("rândul %d: lipsește work_no, ignorat", n))
			continue
		}
		cur := works[no]
		if cur == nil {
			if get(rec, "title") == "" {
				warnings = append(warnings, fmt.Sprintf("rândul %d: lucrarea %s nu are titlu", n, no))
			}
			cur = &wk{w: WorkJ{WorkNo: no, Title: get(rec, "title"), AltTitles: multi(get(rec, "alt_titles")),
				ISWC: get(rec, "iswc"), Performers: multi(get(rec, "performers")), Label: get(rec, "label"),
				Nota: get(rec, "nota")}}
			works[no] = cur
			order = append(order, no)
		}
		if ln := get(rec, "writer_last_name"); ln != "" {
			var share *float64
			if s := get(rec, "pr_share"); s != "" {
				v, err := strconv.ParseFloat(strings.ReplaceAll(s, ",", "."), 64)
				if err != nil {
					warnings = append(warnings, fmt.Sprintf("rândul %d: pr_share %q nu este un număr", n, s))
				} else {
					share = &v
				}
			}
			cur.w.Writers = append(cur.w.Writers, WriterJ{LastName: ln, FirstName: get(rec, "writer_first_name"),
				Role: get(rec, "writer_role"), IPI: get(rec, "writer_ipi"), PRShare: share})
		}
	}
	tx, err := a.DB.Begin()
	if err != nil {
		return 0, nil, err
	}
	defer tx.Rollback()
	for _, no := range order {
		w := works[no].w
		if err := upsertWork(tx, accountID, &w); err != nil {
			return 0, nil, err
		}
		if len(w.Writers) == 0 {
			warnings = append(warnings, fmt.Sprintf("lucrarea %s: fără autori", no))
		}
		total, all := 0.0, len(w.Writers) > 0
		for _, x := range w.Writers {
			if x.PRShare == nil {
				all = false
				break
			}
			total += *x.PRShare
		}
		if all && total != 0 && math.Abs(total-100) > shareTolerance {
			warnings = append(warnings, fmt.Sprintf("lucrarea %s: cotele autorilor totalizează %g, nu 100", no, total))
		}
	}
	if err := tx.Commit(); err != nil {
		return 0, nil, err
	}
	return len(order), nn(warnings), nil
}

type execer interface {
	Exec(string, ...any) (sql.Result, error)
	QueryRow(string, ...any) *sql.Row
}

// upsertWork inserts or updates (by account + work_no, or by w.ID when set) and replaces writers.
func upsertWork(tx execer, accountID int64, w *WorkJ) error {
	if w.ID == 0 {
		_ = tx.QueryRow("SELECT id FROM works WHERE account_id=? AND work_no=?", accountID, w.WorkNo).Scan(&w.ID)
	}
	if w.ID == 0 {
		res, err := tx.Exec(`INSERT INTO works(account_id, work_no, title, alt_titles, iswc, performers, label, nota)
			VALUES(?,?,?,?,?,?,?,?)`, accountID, w.WorkNo, w.Title, js(nn(w.AltTitles)), w.ISWC, js(nn(w.Performers)), w.Label, w.Nota)
		if err != nil {
			return err
		}
		w.ID, _ = res.LastInsertId()
	} else {
		if _, err := tx.Exec(`UPDATE works SET work_no=?, title=?, alt_titles=?, iswc=?, performers=?, label=?, nota=? WHERE id=?`,
			w.WorkNo, w.Title, js(nn(w.AltTitles)), w.ISWC, js(nn(w.Performers)), w.Label, w.Nota, w.ID); err != nil {
			return err
		}
		if _, err := tx.Exec("DELETE FROM work_writers WHERE work_id=?", w.ID); err != nil {
			return err
		}
	}
	for i := range w.Writers {
		x := &w.Writers[i]
		res, err := tx.Exec(`INSERT INTO work_writers(work_id, last_name, first_name, role, ipi, pr_share) VALUES(?,?,?,?,?,?)`,
			w.ID, x.LastName, x.FirstName, x.Role, x.IPI, x.PRShare)
		if err != nil {
			return err
		}
		x.ID, _ = res.LastInsertId()
	}
	return nil
}

func (a *App) catalogImport(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxUpload)
	f, _, err := r.FormFile("file")
	if err != nil {
		return invalid("file")
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		return err
	}
	n, warnings, err := a.ImportCSV(s.AccountID(), data)
	if err != nil {
		return err
	}
	return ok(w, map[string]any{"works": n, "warnings": warnings})
}

func (a *App) listWorks(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	where, args := "account_id=?", []any{s.AccountID()}
	if q := strings.TrimSpace(r.URL.Query().Get("q")); q != "" {
		like := "%" + q + "%"
		where += ` AND (title LIKE ? OR work_no LIKE ? OR iswc LIKE ? OR id IN
			(SELECT work_id FROM work_writers WHERE last_name LIKE ?))`
		args = append(args, like, like, like, like)
	}
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM works WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	works, err := a.loadWorks(where+" ORDER BY work_no LIMIT ? OFFSET ?", append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	return ok(w, list(works, total, p))
}

type workIn struct {
	WorkNo    *string  `json:"work_no"`
	Title     string   `json:"title"`
	AltTitles []string `json:"alt_titles"`
	ISWC      string   `json:"iswc"`
	Writers   []struct {
		LastName  string   `json:"last_name"`
		FirstName string   `json:"first_name"`
		Role      string   `json:"role"`
		IPI       string   `json:"ipi"`
		PRShare   *float64 `json:"pr_share"`
	} `json:"writers"`
	Performers []string `json:"performers"`
	Label      string   `json:"label"`
	Nota       string   `json:"nota"`
}

func (b *workIn) check() error {
	var bad []string
	if strings.TrimSpace(b.Title) == "" {
		bad = append(bad, "title")
	}
	for i, x := range b.Writers {
		if strings.TrimSpace(x.LastName) == "" {
			bad = append(bad, fmt.Sprintf("writers.%d.last_name", i))
		}
	}
	if len(bad) > 0 {
		return invalid(bad...)
	}
	return nil
}

func clean(ss []string) []string {
	out := []string{}
	for _, s := range ss {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func (b *workIn) toWork() WorkJ {
	w := WorkJ{Title: strings.TrimSpace(b.Title), AltTitles: clean(b.AltTitles), ISWC: strings.TrimSpace(b.ISWC),
		Performers: clean(b.Performers), Label: strings.TrimSpace(b.Label), Nota: b.Nota, Writers: []WriterJ{}}
	for _, x := range b.Writers {
		w.Writers = append(w.Writers, WriterJ{LastName: x.LastName, FirstName: x.FirstName, Role: x.Role,
			IPI: x.IPI, PRShare: x.PRShare})
	}
	return w
}

func (a *App) workNoTaken(accountID int64, no string, except int64) bool {
	var id int64
	err := a.DB.QueryRow("SELECT id FROM works WHERE account_id=? AND work_no=? AND id<>?", accountID, no, except).Scan(&id)
	return err == nil
}

func (a *App) createWork(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	var b workIn
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if err := b.check(); err != nil {
		return err
	}
	work := b.toWork()
	if b.WorkNo != nil {
		work.WorkNo = strings.TrimSpace(*b.WorkNo)
	}
	if work.WorkNo == "" {
		var n int
		_ = a.DB.QueryRow("SELECT count(*) FROM works WHERE account_id=?", s.AccountID()).Scan(&n)
		for n++; ; n++ {
			work.WorkNo = fmt.Sprintf("W%05d", n)
			if !a.workNoTaken(s.AccountID(), work.WorkNo, 0) {
				break
			}
		}
	} else if a.workNoTaken(s.AccountID(), work.WorkNo, 0) {
		return fail(409, "duplicate", "Există deja o lucrare cu numărul "+work.WorkNo+".")
	}
	if err := upsertWork(a.DB, s.AccountID(), &work); err != nil {
		return err
	}
	out, err := a.work(work.ID)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func (a *App) getWork(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	work, err := a.ownWork(s, id)
	if err != nil {
		return err
	}
	return ok(w, work)
}

func (a *App) updateWork(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	cur, err := a.ownWork(s, id)
	if err != nil {
		return err
	}
	var b workIn
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if err := b.check(); err != nil {
		return err
	}
	work := b.toWork()
	work.ID, work.WorkNo = cur.ID, cur.WorkNo
	if b.WorkNo != nil && strings.TrimSpace(*b.WorkNo) != "" && strings.TrimSpace(*b.WorkNo) != cur.WorkNo {
		work.WorkNo = strings.TrimSpace(*b.WorkNo)
		if a.workNoTaken(s.AccountID(), work.WorkNo, cur.ID) {
			return fail(409, "duplicate", "Există deja o lucrare cu numărul "+work.WorkNo+".")
		}
	}
	tx, err := a.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := upsertWork(tx, s.AccountID(), &work); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	out, err := a.work(work.ID)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func (a *App) deleteWork(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	if _, err := a.ownWork(s, id); err != nil {
		return err
	}
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM claims WHERE work_id=?", id).Scan(&n)
	if n > 0 {
		return fail(409, "has_claims", "Lucrarea are revendicări și nu poate fi ștearsă.")
	}
	if _, err := a.DB.Exec("DELETE FROM works WHERE id=?", id); err != nil {
		return err
	}
	return ok(w, map[string]any{"ok": true})
}
