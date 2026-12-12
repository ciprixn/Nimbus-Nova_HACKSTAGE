package app

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
)

// ---- runs -------------------------------------------------------------------

type Run struct {
	ID, AccountID      int64
	Status, StartedAt  string
	FinishedAt, Error  sql.NullString
	Groups, Candidates int
	Stats, StartedBy   string
}

const runCols = "id, account_id, status, started_at, finished_at, groups_n, candidates_n, stats, error, started_by"

func scanRun(row interface{ Scan(...any) error }) (*Run, error) {
	var r Run
	err := row.Scan(&r.ID, &r.AccountID, &r.Status, &r.StartedAt, &r.FinishedAt, &r.Groups, &r.Candidates,
		&r.Stats, &r.Error, &r.StartedBy)
	return &r, err
}

func nullStr(s sql.NullString) any {
	if s.Valid {
		return s.String
	}
	return nil
}

func (r *Run) out() map[string]any {
	st := unjs[map[string]any](r.Stats)
	if st == nil {
		st = map[string]any{}
	}
	return map[string]any{"id": r.ID, "status": r.Status, "started_at": r.StartedAt, "finished_at": nullStr(r.FinishedAt),
		"groups": r.Groups, "candidates": r.Candidates, "stats": st, "error": nullStr(r.Error), "started_by": r.StartedBy}
}

func (a *App) startRun(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	if busy, err := scanRun(a.DB.QueryRow("SELECT "+runCols+" FROM runs WHERE account_id=? AND status='running'", s.AccountID())); err == nil {
		return ok(w, busy.out())
	}
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM works WHERE account_id=?", s.AccountID()).Scan(&n)
	if n == 0 {
		return fail(409, "empty_catalog", "Catalogul este gol. Importă lucrările înainte de potrivire.")
	}
	_ = a.DB.QueryRow("SELECT count(*) FROM sources WHERE account_id=? AND status='parsed'", s.AccountID()).Scan(&n)
	if n == 0 {
		return fail(409, "no_sources", "Nu există nicio listă procesată.")
	}
	res, err := a.DB.Exec("INSERT INTO runs(account_id, started_at, started_by) VALUES(?,?,?)", s.AccountID(), nowISO(), s.Actor())
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	a.goJob("match", func() { a.runMatch(id) })
	run, err := scanRun(a.DB.QueryRow("SELECT "+runCols+" FROM runs WHERE id=?", id))
	if err != nil {
		return err
	}
	return ok(w, run.out())
}

func groupKey(title string, writers, performers []string) string {
	sum := sha256.Sum256([]byte(js([]any{title, nn(writers), nn(performers)})))
	return hex.EncodeToString(sum[:])
}

func (a *App) runMatch(runID int64) {
	finish := func(err error) {
		log.Printf("run %d failed: %v", runID, err)
		_, _ = a.DB.Exec("UPDATE runs SET status='failed', error=?, finished_at=? WHERE id=?", tail(err.Error(), 800), nowISO(), runID)
	}
	run, err := scanRun(a.DB.QueryRow("SELECT "+runCols+" FROM runs WHERE id=?", runID))
	if err != nil {
		finish(err)
		return
	}
	acc, err := a.account(run.AccountID)
	if err != nil {
		finish(err)
		return
	}
	works, err := a.loadWorks("account_id=?", acc.ID)
	if err != nil {
		finish(err)
		return
	}
	codes := map[int64]string{}
	type lineIn struct {
		ID  int64             `json:"id"`
		Raw map[string]string `json:"raw"`
	}
	var lines []lineIn
	lineSrc := map[int64]int64{}
	rows, err := a.DB.Query(`SELECT l.id, l.source_id, l.raw, s.code FROM lines l JOIN sources s ON s.id=l.source_id
		WHERE s.account_id=? AND s.status='parsed' ORDER BY l.id`, acc.ID)
	if err != nil {
		finish(err)
		return
	}
	for rows.Next() {
		var id, sid int64
		var raw, code string
		if err := rows.Scan(&id, &sid, &raw, &code); err != nil {
			rows.Close()
			finish(err)
			return
		}
		lines = append(lines, lineIn{id, unjs[map[string]string](raw)})
		lineSrc[id], codes[sid] = sid, code
	}
	rows.Close()

	var res matchResult
	req := map[string]any{"strong_min": acc.StrongMin, "review_min": acc.ReviewMin, "works": works, "lines": nn(lines)}
	if err := a.bridge(context.Background(), req, &res, "match"); err != nil {
		finish(err)
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		finish(err)
		return
	}
	defer tx.Rollback()
	existing := map[string]int64{}
	er, err := tx.Query("SELECT key, id FROM groups_ WHERE account_id=?", acc.ID)
	if err != nil {
		finish(err)
		return
	}
	for er.Next() {
		var k string
		var id int64
		_ = er.Scan(&k, &id)
		existing[k] = id
	}
	er.Close()
	if _, err := tx.Exec("UPDATE groups_ SET active=0 WHERE account_id=?", acc.ID); err != nil {
		finish(err)
		return
	}
	nCand, withCand, strong, review := 0, 0, 0, 0
	for _, g := range res.Groups {
		key := groupKey(g.Title, g.Writers, g.Performers)
		srcSet := map[int64]bool{}
		for _, l := range g.LineIDs {
			srcSet[lineSrc[l]] = true
		}
		var srcIDs []int64
		codeSet := map[string]bool{}
		for sid := range srcSet {
			srcIDs = append(srcIDs, sid)
			if c := codes[sid]; c != "" {
				codeSet[c] = true
			}
		}
		sort.Slice(srcIDs, func(i, j int) bool { return srcIDs[i] < srcIDs[j] })
		var srcCodes []string
		for c := range codeSet {
			srcCodes = append(srcCodes, c)
		}
		sort.Strings(srcCodes)
		var topTotal, topBand any
		if len(g.Candidates) > 0 {
			topTotal, topBand = g.Candidates[0].Total, g.Candidates[0].Band
			withCand++
			if g.Candidates[0].Band == "STRONG" {
				strong++
			} else {
				review++
			}
		}
		nCand += len(g.Candidates)
		for i := range g.Candidates {
			g.Candidates[i].Gates = nn(g.Candidates[i].Gates)
		}
		vals := []any{runID, g.Title, js(nn(g.Writers)), js(nn(g.Performers)), g.Kind, js(nn(srcIDs)), js(nn(srcCodes)),
			js(nn(g.LineIDs)), g.UsageUnits, g.UsageIndex, js(nn(g.Flags)), js(nn(g.Candidates)), topTotal, topBand, g.PerformerOnly}
		if id, ok := existing[key]; ok {
			_, err = tx.Exec(`UPDATE groups_ SET run_id=?, active=1, title=?, writers=?, performers=?, kind=?, source_ids=?,
				source_codes=?, line_ids=?, usage_units=?, usage_index=?, flags=?, candidates=?, top_total=?, top_band=?,
				performer_only=? WHERE id=?`, append(vals, id)...)
		} else {
			_, err = tx.Exec(`INSERT INTO groups_(run_id, title, writers, performers, kind, source_ids, source_codes, line_ids,
				usage_units, usage_index, flags, candidates, top_total, top_band, performer_only, account_id, key, active, status)
				VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,'pending')`, append(vals, acc.ID, key)...)
		}
		if err != nil {
			finish(err)
			return
		}
	}
	stats := map[string]any{"lines": res.Lines, "lines_insufficient": res.LinesInsufficient,
		"groups_with_candidate": withCand, "strong": strong, "review": review,
		"performer_only_refused": res.PerformerOnlyRefused}
	if _, err := tx.Exec("UPDATE runs SET status='done', finished_at=?, groups_n=?, candidates_n=?, stats=? WHERE id=?",
		nowISO(), len(res.Groups), nCand, js(stats), runID); err != nil {
		finish(err)
		return
	}
	if err := tx.Commit(); err != nil {
		finish(err)
	}
}

func (a *App) listRuns(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	return a.pagedRuns(w, "account_id=?", []any{s.AccountID()}, page{1, 50}, false)
}

func (a *App) pagedRuns(w http.ResponseWriter, where string, args []any, p page, withAccount bool) error {
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM runs WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT "+runCols+" FROM runs WHERE "+where+" ORDER BY id DESC LIMIT ? OFFSET ?",
		append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		run, err := scanRun(rows)
		if err != nil {
			return err
		}
		m := run.out()
		if withAccount {
			m["account_id"] = run.AccountID
		}
		out = append(out, m)
	}
	if !withAccount && total > len(out) {
		total = len(out)
	}
	return ok(w, list(out, total, p))
}

func (a *App) getRun(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	run, err := scanRun(a.DB.QueryRow("SELECT "+runCols+" FROM runs WHERE id=?", id))
	if err != nil || run.AccountID != s.AccountID() {
		return fail(404, "not_found", "Rularea nu a fost găsită.")
	}
	return ok(w, run.out())
}

// ---- groups and queue -----------------------------------------------------------

type Group struct {
	ID, AccountID                           int64
	Title, Kind, Status                     string
	Writers, Performers, SourceCodes, Flags []string
	SourceIDs, LineIDs                      []int64
	UsageUnits                              float64
	UsageIndex, PerformerOnly               int
	Candidates                              []Candidate
	ConfirmedWorkID                         sql.NullInt64
}

const groupCols = `id, account_id, title, kind, status, writers, performers, source_codes, flags, source_ids, line_ids,
	usage_units, usage_index, performer_only, candidates, confirmed_work_id`

func scanGroup(row interface{ Scan(...any) error }) (*Group, error) {
	var g Group
	var wr, pf, sc, fl, si, li, cd string
	err := row.Scan(&g.ID, &g.AccountID, &g.Title, &g.Kind, &g.Status, &wr, &pf, &sc, &fl, &si, &li,
		&g.UsageUnits, &g.UsageIndex, &g.PerformerOnly, &cd, &g.ConfirmedWorkID)
	if err != nil {
		return nil, err
	}
	g.Writers, g.Performers, g.SourceCodes, g.Flags = nn(unjs[[]string](wr)), nn(unjs[[]string](pf)), nn(unjs[[]string](sc)), nn(unjs[[]string](fl))
	g.SourceIDs, g.LineIDs, g.Candidates = nn(unjs[[]int64](si)), nn(unjs[[]int64](li)), nn(unjs[[]Candidate](cd))
	return &g, nil
}

func round2(f float64) float64 { return float64(int64(f*100+0.5)) / 100 }

func (g *Group) queueItem(titles map[int64]string) map[string]any {
	var top any
	if len(g.Candidates) > 0 {
		c := g.Candidates[0]
		top = map[string]any{"work_id": c.WorkID, "title": titles[c.WorkID], "total": c.Total, "band": c.Band}
	}
	return map[string]any{"group_id": g.ID, "title": g.Title, "writers": g.Writers, "performers": g.Performers,
		"kind": g.Kind, "source_codes": g.SourceCodes, "line_count": len(g.LineIDs), "usage_units": round2(g.UsageUnits),
		"usage_index": g.UsageIndex, "flags": g.Flags, "status": g.Status, "top": top}
}

func (a *App) workTitles(ids []int64) map[int64]string {
	out := map[int64]string{}
	rows, err := a.DB.Query("SELECT id, title FROM works WHERE id IN " + idsIn(ids))
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var t string
		_ = rows.Scan(&id, &t)
		out[id] = t
	}
	return out
}

func (a *App) queue(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	q := r.URL.Query()
	where, args := "account_id=? AND active=1 AND top_band IS NOT NULL", []any{s.AccountID()}
	if b := q.Get("band"); b != "" {
		if b != "STRONG" && b != "REVIEW" {
			return invalid("band")
		}
		where += " AND top_band=?"
		args = append(args, b)
	}
	if st := q.Get("status"); st != "" {
		if !map[string]bool{"pending": true, "confirmed": true, "rejected": true, "unsure": true}[st] {
			return invalid("status")
		}
		where += " AND status=?"
		args = append(args, st)
	}
	if t := strings.TrimSpace(q.Get("q")); t != "" {
		where += " AND title LIKE ?"
		args = append(args, "%"+t+"%")
	}
	if s := q.Get("source_id"); s != "" {
		sid, err := strconv.ParseInt(s, 10, 64)
		if err != nil {
			return invalid("source_id")
		}
		where += " AND EXISTS (SELECT 1 FROM json_each(source_ids) WHERE value=?)"
		args = append(args, sid)
	}
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM groups_ WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT "+groupCols+" FROM groups_ WHERE "+where+
		" ORDER BY top_total DESC, usage_units DESC, id LIMIT ? OFFSET ?", append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	var groups []*Group
	var ids []int64
	for rows.Next() {
		g, err := scanGroup(rows)
		if err != nil {
			rows.Close()
			return err
		}
		groups = append(groups, g)
		if len(g.Candidates) > 0 {
			ids = append(ids, g.Candidates[0].WorkID)
		}
	}
	rows.Close()
	titles := a.workTitles(ids)
	var out []map[string]any
	for _, g := range groups {
		out = append(out, g.queueItem(titles))
	}
	return ok(w, list(out, total, p))
}

func (a *App) ownGroup(s *Scope, r *http.Request) (*Group, error) {
	id, err := pathID(r, "id")
	if err != nil {
		return nil, err
	}
	g, err := scanGroup(a.DB.QueryRow("SELECT "+groupCols+" FROM groups_ WHERE id=?", id))
	if err != nil || g.AccountID != s.AccountID() {
		return nil, fail(404, "not_found", "Grupul nu a fost găsit.")
	}
	return g, nil
}

type lineOut struct {
	CMOLineID  string            `json:"cmo_line_id"`
	SourceCode string            `json:"source_code"`
	Page       int               `json:"page"`
	Raw        map[string]string `json:"raw"`
	Flags      []string          `json:"flags"`
}

func (a *App) linesOf(ids []int64) ([]lineOut, error) {
	rows, err := a.DB.Query(`SELECT l.cmo_line_id, s.code, l.page, l.raw, l.flags FROM lines l JOIN sources s ON s.id=l.source_id
		WHERE l.id IN ` + idsIn(ids) + " ORDER BY l.id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []lineOut{}
	for rows.Next() {
		var l lineOut
		var raw, flags string
		if err := rows.Scan(&l.CMOLineID, &l.SourceCode, &l.Page, &raw, &flags); err != nil {
			return nil, err
		}
		l.Raw, l.Flags = unjs[map[string]string](raw), nn(unjs[[]string](flags))
		out = append(out, l)
	}
	return out, nil
}

func (a *App) getGroup(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	g, err := a.ownGroup(s, r)
	if err != nil {
		return err
	}
	var wids []int64
	for _, c := range g.Candidates {
		wids = append(wids, c.WorkID)
	}
	works, err := a.loadWorks("id IN " + idsIn(wids))
	if err != nil {
		return err
	}
	byID := map[int64]WorkJ{}
	titles := map[int64]string{}
	for _, x := range works {
		byID[x.ID], titles[x.ID] = x, x.Title
	}
	cands := []map[string]any{}
	for _, c := range g.Candidates {
		if wk, ok := byID[c.WorkID]; ok {
			cands = append(cands, map[string]any{"work": wk, "total": c.Total, "band": c.Band, "gates": nn(c.Gates),
				"evidence": nn(c.Evidence)})
		}
	}
	lines, err := a.linesOf(g.LineIDs)
	if err != nil {
		return err
	}
	evs, err := a.events("group_id=? ORDER BY id", g.ID)
	if err != nil {
		return err
	}
	decisions := []map[string]any{}
	for _, e := range evs {
		m := e.out()
		delete(m, "prev_hash")
		delete(m, "hash")
		decisions = append(decisions, m)
	}
	var conf any
	if g.ConfirmedWorkID.Valid {
		conf = g.ConfirmedWorkID.Int64
	}
	return ok(w, map[string]any{"group": g.queueItem(titles), "lines": lines, "candidates": cands,
		"decisions": decisions, "confirmed_work_id": conf, "performer_only_refused": g.PerformerOnly})
}

// ---- decisions and audit ------------------------------------------------------

type Event struct {
	ID, AccountID, GroupID int64
	Action, Actor, TS      string
	WorkID                 sql.NullInt64
	ReasonCode, Note       sql.NullString
	PrevHash, Hash         string
	Display                string // actor as shown; not hashed
}

const eventCols = "id, account_id, group_id, action, work_id, actor, ts, reason_code, note, prev_hash, hash"

func (a *App) events(where string, args ...any) ([]Event, error) {
	rows, err := a.DB.Query("SELECT "+eventCols+" FROM decision_events WHERE "+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Event
	for rows.Next() {
		var e Event
		if err := rows.Scan(&e.ID, &e.AccountID, &e.GroupID, &e.Action, &e.WorkID, &e.Actor, &e.TS, &e.ReasonCode,
			&e.Note, &e.PrevHash, &e.Hash); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	names := map[string]string{}
	for i := range out {
		ref := out[i].Actor
		if _, ok := names[ref]; !ok {
			names[ref] = a.actorName(ref)
		}
		out[i].Display = names[ref]
	}
	return out, nil
}

func nullInt(n sql.NullInt64) any {
	if n.Valid {
		return n.Int64
	}
	return nil
}

func (e *Event) out() map[string]any {
	return map[string]any{"id": e.ID, "group_id": e.GroupID, "action": e.Action, "work_id": nullInt(e.WorkID),
		"actor": e.shownActor(), "ts": e.TS, "reason_code": nullStr(e.ReasonCode), "note": nullStr(e.Note),
		"prev_hash": e.PrevHash, "hash": e.Hash}
}

const genesis = "0000000000000000000000000000000000000000000000000000000000000000"

// digest = sha256(prev + canonical JSON of the event fields, keys sorted).
func digest(prev string, e *Event) string {
	body := js(map[string]any{"account_id": e.AccountID, "group_id": e.GroupID, "action": e.Action,
		"work_id": nullInt(e.WorkID), "actor": e.Actor, "ts": e.TS, "reason_code": nullStr(e.ReasonCode),
		"note": nullStr(e.Note)})
	sum := sha256.Sum256([]byte(prev + body))
	return hex.EncodeToString(sum[:])
}

var auditMu sync.Mutex

func (a *App) appendEvent(e *Event) error {
	auditMu.Lock()
	defer auditMu.Unlock()
	prev := genesis
	// one chain per account, so deleting an account (GDPR) leaves the others intact
	_ = a.DB.QueryRow("SELECT hash FROM decision_events WHERE account_id=? ORDER BY id DESC LIMIT 1", e.AccountID).Scan(&prev)
	e.TS = nowISO()
	e.PrevHash = prev
	e.Hash = digest(prev, e)
	res, err := a.DB.Exec("INSERT INTO decision_events(account_id, group_id, action, work_id, actor, ts, reason_code, note, prev_hash, hash) VALUES(?,?,?,?,?,?,?,?,?,?)",
		e.AccountID, e.GroupID, e.Action, e.WorkID, e.Actor, e.TS, e.ReasonCode, e.Note, e.PrevHash, e.Hash)
	if err != nil {
		return err
	}
	e.ID, _ = res.LastInsertId()
	return nil
}

func (a *App) verifyAudit() (map[string]any, error) {
	evs, err := a.events("1=1 ORDER BY id")
	if err != nil {
		return nil, err
	}
	prev := map[int64]string{}
	for i := range evs {
		e := &evs[i]
		p, seen := prev[e.AccountID]
		if !seen {
			p = genesis
		}
		if e.PrevHash != p || e.Hash != digest(p, e) {
			return map[string]any{"ok": false, "checked": i, "first_broken_id": e.ID}, nil
		}
		prev[e.AccountID] = e.Hash
	}
	return map[string]any{"ok": true, "checked": len(evs), "first_broken_id": nil}, nil
}

// replay: UNDO pops the latest decision still in effect.
func replay(evs []Event) (string, sql.NullInt64) {
	var stack []Event
	for _, e := range evs {
		if e.Action == "UNDO" {
			if len(stack) > 0 {
				stack = stack[:len(stack)-1]
			}
		} else {
			stack = append(stack, e)
		}
	}
	if len(stack) == 0 {
		return "pending", sql.NullInt64{}
	}
	top := stack[len(stack)-1]
	switch top.Action {
	case "CONFIRM":
		return "confirmed", top.WorkID
	case "REJECT":
		return "rejected", sql.NullInt64{}
	}
	return "unsure", sql.NullInt64{}
}

var reasons = map[string]bool{"titlu_diferit": true, "alt_autor": true, "versiune_cover": true,
	"date_insuficiente": true, "altul": true}

func (a *App) decide(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	g, err := a.ownGroup(s, r)
	if err != nil {
		return err
	}
	var b struct {
		Action     string  `json:"action"`
		WorkID     *int64  `json:"work_id"`
		ReasonCode *string `json:"reason_code"`
		Note       *string `json:"note"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	switch b.Action {
	case "CONFIRM":
		if b.WorkID == nil {
			return fail(422, "work_required", "Alege lucrarea pe care o confirmi.")
		}
		if _, err := a.ownWork(s, *b.WorkID); err != nil {
			return fail(404, "not_found", "Lucrarea nu a fost găsită în catalog.")
		}
	case "REJECT":
	case "UNSURE", "UNDO":
		b.WorkID = nil
	default:
		return invalid("action")
	}
	if b.ReasonCode != nil && *b.ReasonCode != "" && !reasons[*b.ReasonCode] {
		return fail(422, "bad_reason", "Motiv necunoscut.")
	}
	evs, err := a.events("group_id=? ORDER BY id", g.ID)
	if err != nil {
		return err
	}
	if st, _ := replay(evs); b.Action == "UNDO" && st == "pending" {
		return fail(409, "nothing_to_undo", "Nu există nicio decizie de anulat.")
	}
	e := Event{AccountID: s.AccountID(), GroupID: g.ID, Action: b.Action, Actor: s.ActorRef()}
	if b.WorkID != nil {
		e.WorkID = sql.NullInt64{Int64: *b.WorkID, Valid: true}
	}
	if b.ReasonCode != nil && *b.ReasonCode != "" {
		e.ReasonCode = sql.NullString{String: *b.ReasonCode, Valid: true}
	}
	if b.Note != nil {
		e.Note = sql.NullString{String: *b.Note, Valid: true}
	}
	if err := a.appendEvent(&e); err != nil {
		return err
	}
	status, wid := replay(append(evs, e))
	if _, err := a.DB.Exec("UPDATE groups_ SET status=?, confirmed_work_id=? WHERE id=?", status, wid, g.ID); err != nil {
		return err
	}
	m := e.out()
	delete(m, "prev_hash")
	delete(m, "hash")
	m["group_status"] = status
	return ok(w, m)
}

var _ = json.RawMessage{}

func (e *Event) shownActor() string {
	if e.Display != "" {
		return e.Display
	}
	return e.Actor
}
