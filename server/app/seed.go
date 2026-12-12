package app

import (
	"fmt"
	"os"
	"path/filepath"
)

// SeedPassword is for demo accounts.
func SeedPassword() string { return env("REGASIT_SEED_PASSWORD", "regasit-demo") }

// Seed creates the demo users and loads the demo catalogue. Safe to re-run.
//
//	admin@regasit.local    superuser
//	editura@regasit.local  publisher "Editura Demo" with the DEMO catalogue
//	autor@regasit.local    author "Autor Demo"
//	manager@regasit.local  manager "Management Demo" with one roster author
func (a *App) Seed() (string, error) {
	pw := SeedPassword()
	mk := func(email, name, acc, typ string, super bool) (*User, error) {
		if u, err := a.userBy("email=?", email); err == nil {
			return u, nil
		}
		password := pw
		if super {
			password = env("REGASIT_ADMIN_PASSWORD", "")
			if password == "" && os.Getenv("REGASIT_SEED_PASSWORD") == "" {
				password = pw
			}
			if len(password) < 8 || len(password) > 72 || (os.Getenv("REGASIT_SEED_PASSWORD") != "" && password == pw) {
				return nil, fmt.Errorf("configure a distinct REGASIT_ADMIN_PASSWORD (8–72 bytes)")
			}
		}
		return a.createUser(name, email, password, "admin", super, acc, typ, 0)
	}
	if _, err := mk("admin@regasit.local", "Administrator", "Repertus", "publisher", true); err != nil {
		return "", err
	}
	pub, err := mk("editura@regasit.local", "Editor Demo", "Editura Demo", "publisher", false)
	if err != nil {
		return "", err
	}
	if _, err := mk("autor@regasit.local", "Autor Demo", "Autor Demo", "author", false); err != nil {
		return "", err
	}
	mgr, err := mk("manager@regasit.local", "Manager Demo", "Management Demo", "manager", false)
	if err != nil {
		return "", err
	}
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM accounts WHERE parent_id=?", mgr.AccountID).Scan(&n)
	if n == 0 {
		if _, err := a.DB.Exec("INSERT INTO accounts(name, type, parent_id, created_at) VALUES('Artist Demo','author',?,?)",
			mgr.AccountID, nowISO()); err != nil {
			return "", err
		}
	}
	data, err := os.ReadFile(filepath.Join(a.Cfg.Root, "data", "demo_catalog", "catalog_demo.csv"))
	if err != nil {
		return "", err
	}
	works, warnings, err := a.ImportCSV(pub.AccountID, data)
	if err != nil {
		return "", err
	}
	shown := fmt.Sprintf("%q", pw)
	if os.Getenv("REGASIT_SEED_PASSWORD") != "" {
		shown = "from REGASIT_SEED_PASSWORD" // never print a real password
	}
	return fmt.Sprintf("seeded; demo catalogue: %d works, %d warnings; password %s", works, len(warnings), shown), nil
}
