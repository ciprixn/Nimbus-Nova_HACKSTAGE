package app

import (
	"net/http"
	"strings"
)

func (a *App) register(w http.ResponseWriter, r *http.Request) error {
	var b struct {
		Name, Email, Password string
		AccountType           string `json:"account_type"`
		AccountName           string `json:"account_name"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	b.Name, b.AccountName = strings.TrimSpace(b.Name), strings.TrimSpace(b.AccountName)
	email := strings.ToLower(strings.TrimSpace(b.Email))
	var bad []string
	if b.Name == "" || len(b.Name) > 200 {
		bad = append(bad, "name")
	}
	if len(b.Password) < 8 || len(b.Password) > 200 {
		bad = append(bad, "password")
	}
	if b.AccountType != "publisher" && b.AccountType != "author" && b.AccountType != "manager" {
		bad = append(bad, "account_type")
	}
	if b.AccountName == "" || len(b.AccountName) > 200 {
		bad = append(bad, "account_name")
	}
	if len(bad) > 0 {
		return invalid(bad...)
	}
	if !strings.Contains(email, "@") || len(email) > 200 {
		return fail(422, "invalid_email", "Adresa de e-mail nu este validă.")
	}
	if _, err := a.userBy("email=?", email); err == nil {
		return fail(409, "email_taken", "Există deja un cont cu această adresă de e-mail.")
	}
	u, err := a.createUser(b.Name, email, b.Password, "admin", false, b.AccountName, b.AccountType, 0)
	if err != nil {
		return err
	}
	return ok(w, map[string]any{"token": a.makeToken(u), "user": u.out()})
}

// createUser makes a new account (when accountID == 0) and its user.
func (a *App) createUser(name, email, pw, role string, super bool, accName, accType string, accountID int64) (*User, error) {
	tx, err := a.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if accountID == 0 {
		res, err := tx.Exec("INSERT INTO accounts(name, type, created_at) VALUES(?,?,?)", accName, accType, nowISO())
		if err != nil {
			return nil, err
		}
		accountID, _ = res.LastInsertId()
	}
	res, err := tx.Exec(`INSERT INTO users(account_id, name, email, password_hash, role, is_superuser, created_at)
		VALUES(?,?,?,?,?,?,?)`, accountID, name, email, hashPassword(pw), role, super, nowISO())
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	id, _ := res.LastInsertId()
	return a.userBy("id=?", id)
}

func (a *App) login(w http.ResponseWriter, r *http.Request) error {
	var b struct{ Email, Password string }
	if err := readJSON(r, &b); err != nil {
		return err
	}
	u, err := a.userBy("email=?", strings.ToLower(strings.TrimSpace(b.Email)))
	if err != nil || !checkPassword(b.Password, u.Hash) {
		return fail(401, "bad_credentials", "E-mail sau parolă greșită.")
	}
	if !u.Active {
		return fail(403, "inactive", "Contul este dezactivat.")
	}
	return ok(w, map[string]any{"token": a.makeToken(u), "user": u.out()})
}

func (a *App) me(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	user := s.User.out()
	user["is_superuser"] = s.User.IsSuperuser
	return ok(w, map[string]any{
		"user": user, "account": s.Account.out(), "home_account": s.User.Account.out(),
		"demo": a.isDemo(s.AccountID()), "thresholds_calibrated": ThresholdsCalibrated,
	})
}

func (a *App) manager(r *http.Request) (*User, error) {
	u, err := a.currentUser(r)
	if err == nil && u.Account.Type != "manager" {
		err = fail(403, "not_manager", "Doar conturile de manager au listă de artiști.")
	}
	return u, err
}

func rosterOut(acc *Account) map[string]any {
	m := acc.out()
	m["email"] = nil
	if acc.Email.Valid {
		m["email"] = acc.Email.String
	}
	return m
}

func (a *App) roster(w http.ResponseWriter, r *http.Request) error {
	u, err := a.manager(r)
	if err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT "+accountCols+" FROM accounts WHERE parent_id=? ORDER BY name", u.AccountID)
	if err != nil {
		return err
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		acc, err := scanAccount(rows)
		if err != nil {
			return err
		}
		out = append(out, rosterOut(acc))
	}
	size := len(out)
	if size == 0 {
		size = 50
	}
	return ok(w, list(out, len(out), page{1, size}))
}

func (a *App) rosterAdd(w http.ResponseWriter, r *http.Request) error {
	u, err := a.manager(r)
	if err != nil {
		return err
	}
	if u.Role == "viewer" {
		return fail(403, "forbidden", "Contul tău are doar drept de vizualizare.")
	}
	var b struct {
		Name  string
		Email *string
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Name = strings.TrimSpace(b.Name); b.Name == "" || len(b.Name) > 200 {
		return invalid("name")
	}
	res, err := a.DB.Exec("INSERT INTO accounts(name, type, parent_id, email, created_at) VALUES(?,?,?,?,?)",
		b.Name, "author", u.AccountID, b.Email, nowISO())
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	acc, err := a.account(id)
	if err != nil {
		return err
	}
	return ok(w, rosterOut(acc))
}
