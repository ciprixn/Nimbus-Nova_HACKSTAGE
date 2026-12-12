package app

import (
	"database/sql"
	"log"
	"net/http"
	"runtime"
	"strings"
	"time"
)

const platformSchema = `
CREATE TABLE IF NOT EXISTS sessions(
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 digest TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TRIGGER IF NOT EXISTS revoke_access AFTER UPDATE OF active,password_hash ON users
 WHEN NEW.active=0 OR OLD.password_hash<>NEW.password_hash BEGIN DELETE FROM sessions WHERE user_id=NEW.id; END;
CREATE TABLE IF NOT EXISTS requests(
 id INTEGER PRIMARY KEY, ts TEXT NOT NULL, route TEXT NOT NULL, code INTEGER NOT NULL, duration_ms INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS requests_cap AFTER INSERT ON requests WHEN NEW.id%100=0
 BEGIN DELETE FROM requests WHERE id<=NEW.id-10000; END;
CREATE TABLE IF NOT EXISTS operations(
 id INTEGER PRIMARY KEY, ts TEXT NOT NULL, actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
 action TEXT NOT NULL, target INTEGER NOT NULL, detail TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ledger(
 id INTEGER PRIMARY KEY, ts TEXT NOT NULL, day TEXT NOT NULL, reference TEXT NOT NULL UNIQUE COLLATE NOCASE,
 amount INTEGER NOT NULL CHECK(amount<>0), actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL);
CREATE TABLE IF NOT EXISTS tickets(
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 subject TEXT NOT NULL, message TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
`

type requestStatus struct {
	http.ResponseWriter
	code int
}

func (s *requestStatus) WriteHeader(code int) { s.code = code; s.ResponseWriter.WriteHeader(code) }

// Store only server-defined patterns. Never store URL parameters, IPs, headers or bodies.
func (a *App) recordRequest(r *http.Request, code int, d time.Duration) {
	if r.Pattern == "GET "+Prefix+"/health" {
		return
	}
	if _, err := a.DB.Exec("INSERT INTO requests(ts,route,code,duration_ms) VALUES(?,?,?,?)", nowISO(), r.Pattern, code, d.Milliseconds()); err != nil {
		log.Print("cannot record request status")
	}
}
func (a *App) recordAction(u *User, action string, id int64, detail string) {
	if _, err := a.DB.Exec("INSERT INTO operations(ts,actor_id,action,target,detail) VALUES(?,?,?,?,?)", nowISO(), u.ID, action, id, detail); err != nil {
		log.Print("cannot record admin action")
	}
}

func (a *App) platform(fn func(http.ResponseWriter, *http.Request, *User) error) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		u, err := a.currentUser(r)
		if err != nil {
			return err
		}
		if !u.IsSuperuser {
			return fail(403, "platform_only", "Acces rezervat administratorului platformei.")
		}
		return fn(w, r, u)
	}
}

func (a *App) rowsOf(query string, args ...any) ([]map[string]any, error) {
	rows, err := a.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	names, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	items := []map[string]any{}
	vals := make([]any, len(names))
	ptrs := make([]any, len(names))
	for i := range vals {
		ptrs[i] = &vals[i]
	}
	for rows.Next() {
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		m := make(map[string]any, len(names))
		for i, k := range names {
			m[k] = vals[i]
		}
		items = append(items, m)
	}
	return items, rows.Err()
}

var started = time.Now()

func (a *App) overview(w http.ResponseWriter, r *http.Request, u *User) error {
	stats, err := a.rowsOf(`SELECT
 (SELECT count(*) FROM users) users,(SELECT count(*) FROM users WHERE active) enabled,
 (SELECT count(*) FROM accounts) accounts,(SELECT count(*) FROM works) works,
 (SELECT count(*) FROM sessions WHERE expires>unixepoch()) sessions,
 (SELECT count(*) FROM sources) sources,(SELECT count(*) FROM sources WHERE status IN ('failed','quarantined')) flagged,
 (SELECT count(*) FROM runs) runs,(SELECT count(*) FROM runs WHERE status='failed') failed,
 (SELECT count(*) FROM groups_ WHERE active AND top_band IS NOT NULL AND status='pending') pending,
 (SELECT count(*) FROM groups_ WHERE active AND status='confirmed') confirmed,
 (SELECT count(*) FROM decision_events) decisions,(SELECT count(*) FROM claims) claims,
 (SELECT count(*) FROM tickets WHERE status='open') tickets,
 (SELECT count(*) FROM confirmations WHERE outcome IS NULL AND expires_at>?) waiting,
 (SELECT count(*) FROM requests) requests,(SELECT count(*) FROM requests WHERE code>=500) errors,
 (SELECT count(*) FROM ledger) entries,
 (SELECT COALESCE(sum(amount),0) FROM ledger WHERE amount>0) gross,
 (SELECT COALESCE(sum(-amount),0) FROM ledger WHERE amount<0) refunds,
 (SELECT page_count*page_size FROM pragma_page_count,pragma_page_size) db_bytes`, nowISO())
	if err != nil {
		return err
	}
	daily, err := a.rowsOf(`WITH RECURSIVE days(day) AS (SELECT date('now','-29 days') UNION ALL SELECT date(day,'+1 day') FROM days WHERE day<date('now')),
 activity(day,metric,n) AS (
 SELECT substr(created_at,1,10),'users',count(*) FROM users GROUP BY 1
 UNION ALL SELECT substr(started_at,1,10),'runs',count(*) FROM runs GROUP BY 1
 UNION ALL SELECT substr(ts,1,10),'decisions',count(*) FROM decision_events GROUP BY 1
 UNION ALL SELECT substr(uploaded_at,1,10),'sources',count(*) FROM sources GROUP BY 1
 UNION ALL SELECT day,'net',sum(amount) FROM ledger GROUP BY 1)
 SELECT days.day, sum(iif(metric='users',n,0)) users,sum(iif(metric='runs',n,0)) runs,
 sum(iif(metric='decisions',n,0)) decisions,sum(iif(metric='sources',n,0)) sources,
 sum(iif(metric='net',n,0)) net FROM days LEFT JOIN activity USING(day) GROUP BY days.day ORDER BY days.day`)
	if err != nil {
		return err
	}
	recent, err := a.rowsOf("SELECT id,ts,route,code,duration_ms FROM requests ORDER BY id DESC LIMIT 6")
	if err != nil {
		return err
	}
	return ok(w, map[string]any{"user": u.out(), "stats": stats[0], "daily": daily, "recent": recent, "version": Version, "time": nowISO(), "uptime": int(time.Since(started).Seconds()), "runtime": runtime.Version(), "jobs": len(a.jobs), "slots": cap(a.jobs), "connections": a.DB.Stats().OpenConnections})
}

func (a *App) manageUser(w http.ResponseWriter, r *http.Request, u *User) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	target, err := a.userBy("id=?", id)
	if err == sql.ErrNoRows {
		return invalid("id")
	}
	if err != nil {
		return err
	}
	if target.IsSuperuser {
		return fail(403, "protected", "Cont de platformă protejat.")
	}
	var b struct{ Action, Password, Name, Email string }
	if err = readJSON(r, &b); err != nil {
		return err
	}
	switch b.Action {
	case "revoke":
		_, err = a.DB.Exec("DELETE FROM sessions WHERE user_id=?", id)
	case "password":
		if len(b.Password) < 10 || len(b.Password) > 72 {
			return invalid("password")
		}
		_, err = a.DB.Exec("UPDATE users SET password_hash=? WHERE id=?", hashPassword(b.Password), id)
	case "profile":
		name, email := strings.TrimSpace(b.Name), strings.ToLower(strings.TrimSpace(b.Email))
		if name == "" || len(name) > 200 || !strings.Contains(email, "@") || len(email) > 254 {
			return invalid("name", "email")
		}
		_, err = a.DB.Exec("UPDATE users SET name=?,email=? WHERE id=?", name, email, id)
		if err != nil && strings.Contains(err.Error(), "UNIQUE") {
			return fail(409, "email_taken", "Adresă deja folosită.")
		}
	default:
		return invalid("action")
	}
	if err != nil {
		return err
	}
	a.recordAction(u, "user."+b.Action, id, "")
	return ok(w, map[string]bool{"ok": true})
}

func (a *App) thresholds(w http.ResponseWriter, r *http.Request, u *User) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	var b struct{ Strong, Review *float64 }
	if err = readJSON(r, &b); err != nil {
		return err
	}
	if b.Strong == nil || b.Review == nil || *b.Strong < *b.Review {
		return invalid("strong", "review")
	}
	res, err := a.DB.Exec("UPDATE accounts SET strong_min=?,review_min=? WHERE id=?", *b.Strong, *b.Review, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return invalid("id")
	}
	a.recordAction(u, "account.thresholds", id, js(b))
	return ok(w, map[string]bool{"ok": true})
}

func (a *App) addLedger(w http.ResponseWriter, r *http.Request, u *User) error {
	var b struct {
		Day, Reference string
		Amount         int64
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	b.Reference = strings.TrimSpace(b.Reference)
	day, err := time.Parse("2006-01-02", b.Day)
	if err != nil || day.After(time.Now()) || len(b.Reference) < 2 || len(b.Reference) > 100 || b.Amount == 0 || b.Amount > 1e11 || b.Amount < -1e11 {
		return invalid("day", "reference", "amount")
	}
	res, err := a.DB.Exec("INSERT INTO ledger(ts,day,reference,amount,actor_id) VALUES(?,?,?,?,?) ON CONFLICT(reference) DO NOTHING", nowISO(), b.Day, b.Reference, b.Amount, u.ID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fail(409, "duplicate", "Referința este deja înregistrată.")
	}
	id, _ := res.LastInsertId()
	a.recordAction(u, "ledger.add", id, "")
	return ok(w, map[string]any{"id": id})
}

func (a *App) ticketRows(uid int64) ([]map[string]any, error) {
	return a.rowsOf("SELECT id,subject,message,answer,status,created_at,updated_at FROM tickets WHERE user_id=? ORDER BY updated_at DESC", uid)
}
func (a *App) myTickets(w http.ResponseWriter, r *http.Request) error {
	u, err := a.currentUser(r)
	if err != nil {
		return err
	}
	items, err := a.ticketRows(u.ID)
	if err != nil {
		return err
	}
	return ok(w, map[string]any{"items": items})
}
func (a *App) openTicket(w http.ResponseWriter, r *http.Request) error {
	u, err := a.currentUser(r)
	if err != nil {
		return err
	}
	var b struct{ Subject, Message string }
	if err = readJSON(r, &b); err != nil {
		return err
	}
	b.Subject = strings.TrimSpace(b.Subject)
	b.Message = strings.TrimSpace(b.Message)
	if b.Subject == "" || len(b.Subject) > 240 || b.Message == "" || len(b.Message) > 8000 {
		return invalid("subject", "message")
	}
	ts := nowISO()
	res, err := a.DB.Exec("INSERT INTO tickets(user_id,subject,message,created_at,updated_at) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM tickets WHERE user_id=? AND status='open')<10", u.ID, b.Subject, b.Message, ts, ts, u.ID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fail(429, "limit", "Ai deja 10 tichete deschise.")
	}
	return ok(w, map[string]bool{"ok": true})
}
func (a *App) answerTicket(w http.ResponseWriter, r *http.Request, u *User) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	var b struct{ Answer, Status string }
	if err = readJSON(r, &b); err != nil {
		return err
	}
	if (b.Status != "closed" && b.Status != "open" && b.Status != "answered") || len(b.Answer) > 8000 || (b.Status == "answered" && strings.TrimSpace(b.Answer) == "") {
		return invalid("answer", "status")
	}
	res, err := a.DB.Exec("UPDATE tickets SET answer=?, status=?,updated_at=? WHERE id=?", strings.TrimSpace(b.Answer), b.Status, nowISO(), id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return invalid("id")
	}
	a.recordAction(u, "ticket."+b.Status, id, "")
	return ok(w, map[string]bool{"ok": true})
}
