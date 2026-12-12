package app

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	_ "modernc.org/sqlite"
)

const schema = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
  parent_id INTEGER REFERENCES accounts(id), email TEXT,
  strong_min REAL NOT NULL DEFAULT 10, review_min REAL NOT NULL DEFAULT 0,
  llm_enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin', is_superuser INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  cmo TEXT NOT NULL DEFAULT 'UCMR-ADA', code TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'unknown',
  filename TEXT NOT NULL, path TEXT NOT NULL, sha256 TEXT NOT NULL,
  pages INTEGER NOT NULL DEFAULT 0, rows INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'parsing', checks TEXT NOT NULL DEFAULT '[]', error TEXT,
  uploaded_at TEXT NOT NULL, uploaded_by TEXT NOT NULL DEFAULT '',
  UNIQUE(account_id, sha256));
CREATE TABLE IF NOT EXISTS lines (
  id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  cmo_line_id TEXT NOT NULL, page INTEGER NOT NULL DEFAULT 0, raw TEXT NOT NULL, flags TEXT NOT NULL DEFAULT '[]');
CREATE INDEX IF NOT EXISTS lines_source ON lines(source_id);
CREATE TABLE IF NOT EXISTS works (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  work_no TEXT NOT NULL, title TEXT NOT NULL, alt_titles TEXT NOT NULL DEFAULT '[]',
  iswc TEXT NOT NULL DEFAULT '', performers TEXT NOT NULL DEFAULT '[]',
  label TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '',
  UNIQUE(account_id, work_no));
CREATE TABLE IF NOT EXISTS work_writers (
  id INTEGER PRIMARY KEY, work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  last_name TEXT NOT NULL, first_name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '',
  ipi TEXT NOT NULL DEFAULT '', pr_share REAL);
CREATE INDEX IF NOT EXISTS writers_work ON work_writers(work_id);
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  status TEXT NOT NULL DEFAULT 'running', started_at TEXT NOT NULL, finished_at TEXT,
  groups_n INTEGER NOT NULL DEFAULT 0, candidates_n INTEGER NOT NULL DEFAULT 0,
  stats TEXT NOT NULL DEFAULT '{}', error TEXT, started_by TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS groups_ (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id), key TEXT NOT NULL,
  run_id INTEGER, active INTEGER NOT NULL DEFAULT 1, title TEXT NOT NULL DEFAULT '',
  writers TEXT NOT NULL DEFAULT '[]', performers TEXT NOT NULL DEFAULT '[]', kind TEXT NOT NULL DEFAULT 'unknown',
  source_ids TEXT NOT NULL DEFAULT '[]', source_codes TEXT NOT NULL DEFAULT '[]', line_ids TEXT NOT NULL DEFAULT '[]',
  usage_units REAL NOT NULL DEFAULT 0, usage_index INTEGER NOT NULL DEFAULT 0, flags TEXT NOT NULL DEFAULT '[]',
  candidates TEXT NOT NULL DEFAULT '[]', top_total REAL, top_band TEXT,
  performer_only INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', confirmed_work_id INTEGER,
  UNIQUE(account_id, key));
CREATE INDEX IF NOT EXISTS groups_queue ON groups_(account_id, active, top_band, status);
CREATE TABLE IF NOT EXISTS decision_events (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, group_id INTEGER NOT NULL REFERENCES groups_(id),
  action TEXT NOT NULL, work_id INTEGER, actor TEXT NOT NULL, ts TEXT NOT NULL,
  reason_code TEXT, note TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_group ON decision_events(group_id);
CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  work_id INTEGER NOT NULL REFERENCES works(id), group_ids TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft', checklist TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL, created_by TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS confirmations (
  id INTEGER PRIMARY KEY, claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  writer_id INTEGER NOT NULL, nonce TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL,
  outcome TEXT, share_ok INTEGER, comment TEXT, answered_at TEXT, created_at TEXT NOT NULL);
`

func openDB(path string) (*sql.DB, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return nil, err
	}
	dsn := "file:" + path + "?_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)&_pragma=busy_timeout(10000)&_pragma=synchronous(NORMAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(8)
	if _, err := db.Exec(schema + platformSchema); err != nil {
		return nil, wrapf(err, "schema")
	}
	return db, nil
}

func loadSecret(dir string) ([]byte, error) {
	if s := os.Getenv("REGASIT_SECRET"); s != "" {
		return []byte(s), nil
	}
	f := filepath.Join(dir, "secret.key")
	if b, err := os.ReadFile(f); err == nil && len(strings.TrimSpace(string(b))) > 0 {
		return []byte(strings.TrimSpace(string(b))), nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	s := hex.EncodeToString(buf)
	return []byte(s), os.WriteFile(f, []byte(s), 0o600)
}

// ---- models ---------------------------------------------------------------------

type Account struct {
	ID         int64
	Name, Type string
	ParentID   sql.NullInt64
	Email      sql.NullString
	StrongMin  float64
	ReviewMin  float64
	LLMEnabled bool
}

func (a *Account) out() map[string]any {
	return map[string]any{"id": a.ID, "name": a.Name, "type": a.Type}
}

type User struct {
	ID, AccountID       int64
	Name, Email, Hash   string
	Role                string
	IsSuperuser, Active bool
	Account             *Account
}

func (u *User) out() map[string]any {
	return map[string]any{"id": u.ID, "name": u.Name, "email": u.Email, "role": u.Role, "active": u.Active,
		"account_id": u.AccountID}
}

const accountCols = "id, name, type, parent_id, email, strong_min, review_min, llm_enabled"

func scanAccount(row interface{ Scan(...any) error }) (*Account, error) {
	var a Account
	err := row.Scan(&a.ID, &a.Name, &a.Type, &a.ParentID, &a.Email, &a.StrongMin, &a.ReviewMin, &a.LLMEnabled)
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (a *App) account(id int64) (*Account, error) {
	return scanAccount(a.DB.QueryRow("SELECT "+accountCols+" FROM accounts WHERE id=?", id))
}

func (a *App) userBy(where string, arg any) (*User, error) {
	var u User
	err := a.DB.QueryRow("SELECT id, account_id, name, email, password_hash, role, is_superuser, active FROM users WHERE "+where, arg).
		Scan(&u.ID, &u.AccountID, &u.Name, &u.Email, &u.Hash, &u.Role, &u.IsSuperuser, &u.Active)
	if err != nil {
		return nil, err
	}
	u.Account, err = a.account(u.AccountID)
	return &u, err
}

// ---- passwords and tokens -------------------------------------------------------

func hashPassword(pw string) string {
	h, err := bcrypt.GenerateFromPassword([]byte(pw), 11)
	if err != nil {
		panic(err)
	}
	return string(h)
}

func checkPassword(pw, hash string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(pw)) == nil
}

const tokenTTL = 14 * 24 * time.Hour

func (a *App) sign(purpose, payload string) string {
	m := hmac.New(sha256.New, a.Cfg.Secret)
	m.Write([]byte(purpose + "|" + payload))
	return base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

// Keep only a keyed digest in SQLite so an individual session can be revoked.
func (a *App) issueSession(w http.ResponseWriter, u *User) error {
	var buf [32]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(buf[:])
	ttl := tokenTTL
	if u.IsSuperuser {
		ttl = 8 * time.Hour
	}
	if _, err := a.DB.Exec("DELETE FROM sessions WHERE expires<=unixepoch()"); err != nil {
		return err
	}
	res, err := a.DB.Exec("INSERT INTO sessions(user_id,digest,created_at,expires) SELECT id,?,?,? FROM users WHERE id=? AND password_hash=? AND active=1", a.sign("session", token), nowISO(), time.Now().Add(ttl).Unix(), u.ID, u.Hash)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return fail(401, "unauthorized", "Autentificare necesară.")
	}
	user := u.out()
	user["is_superuser"] = u.IsSuperuser
	return ok(w, map[string]any{"token": token, "user": user})
}

func (a *App) logout(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.currentUser(r); err != nil {
		return err
	}
	_, err := a.DB.Exec("DELETE FROM sessions WHERE digest=?", a.sign("session", strings.TrimSpace(r.Header.Get("Authorization")[7:])))
	if err != nil {
		return err
	}
	return ok(w, map[string]bool{"ok": true})
}

// ---- request scope --------------------------------------------------------------

type Scope struct {
	User    *User
	Account *Account
}

func (s *Scope) AccountID() int64 { return s.Account.ID }
func (s *Scope) Actor() string    { return s.User.Name + " <" + s.User.Email + ">" }

// ActorRef identifies the user in the hashed audit log without personal data,
// so a deleted user's name and e-mail can disappear without breaking hashes.
func (s *Scope) ActorRef() string { return "user:" + strconv.FormatInt(s.User.ID, 10) }

const deletedUser = "Utilizator șters"

func (a *App) actorName(ref string) string {
	id, err := strconv.ParseInt(strings.TrimPrefix(ref, "user:"), 10, 64)
	if !strings.HasPrefix(ref, "user:") || err != nil {
		return ref
	}
	var name, email string
	if a.DB.QueryRow("SELECT name, email FROM users WHERE id=?", id).Scan(&name, &email) != nil {
		return deletedUser
	}
	return name + " <" + email + ">"
}

func (a *App) currentUser(r *http.Request) (*User, error) {
	h := r.Header.Get("Authorization")
	if len(h) < 7 || !strings.EqualFold(h[:7], "bearer ") {
		return nil, fail(401, "unauthorized", "Autentificare necesară.")
	}
	u, err := a.userBy("id=(SELECT user_id FROM sessions WHERE digest=? AND expires>unixepoch())", a.sign("session", strings.TrimSpace(h[7:])))
	if errors.Is(err, sql.ErrNoRows) || (err == nil && !u.Active) {
		return nil, fail(401, "unauthorized", "Cont inexistent sau dezactivat.")
	}
	return u, err
}

// scope: a manager acts for one of their authors with ?author_id=.
func (a *App) scope(r *http.Request) (*Scope, error) {
	u, err := a.currentUser(r)
	if err != nil {
		return nil, err
	}
	acc := u.Account
	if s := r.URL.Query().Get("author_id"); s != "" {
		id, err := strconv.ParseInt(s, 10, 64)
		if err != nil {
			return nil, invalid("author_id")
		}
		if id != acc.ID {
			child, err := a.account(id)
			if err != nil || !child.ParentID.Valid || child.ParentID.Int64 != acc.ID {
				return nil, fail(403, "forbidden_author", "Nu reprezinți acest autor.")
			}
			acc = child
		}
	}
	return &Scope{User: u, Account: acc}, nil
}

func (a *App) writeScope(r *http.Request) (*Scope, error) {
	s, err := a.scope(r)
	if err == nil && s.User.Role == "viewer" {
		err = fail(403, "forbidden", "Contul tău are doar drept de vizualizare.")
	}
	return s, err
}

func (a *App) adminUser(r *http.Request) (*User, error) {
	u, err := a.currentUser(r)
	if err == nil && u.Role != "admin" && !u.IsSuperuser {
		err = fail(403, "forbidden", "Doar administratorii au acces.")
	}
	return u, err
}

func (a *App) isDemo(accountID int64) bool {
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM works WHERE account_id=? AND lower(nota) LIKE '%demo%'", accountID).Scan(&n)
	return n > 0
}
