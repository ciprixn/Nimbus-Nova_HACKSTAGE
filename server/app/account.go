package app

import (
	"net/http"
	"os"
	"strconv"
)

// DELETE /me: GDPR erasure. Deletes the current user. When they are the
// account's last admin, the whole account goes too, with a manager's
// authors and everything any of them uploaded, matched, decided or claimed.
// Otherwise the account stays and the user's name and e-mail are removed
// from the records they left behind (the audit log only holds "user:<id>").
func (a *App) deleteMe(w http.ResponseWriter, r *http.Request) error {
	u, err := a.currentUser(r)
	if err != nil {
		return err
	}
	var otherAdmins int
	if err := a.DB.QueryRow("SELECT count(*) FROM users WHERE account_id=? AND role='admin' AND active=1 AND id<>?",
		u.AccountID, u.ID).Scan(&otherAdmins); err != nil {
		return err
	}
	if u.Role == "admin" && otherAdmins == 0 {
		err = a.deleteAccountTree(u.AccountID)
	} else {
		err = a.deleteUserOnly(u)
	}
	if err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (a *App) deleteUserOnly(u *User) error {
	tx, err := a.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	who := u.Name + " <" + u.Email + ">"
	for _, q := range []string{
		"UPDATE sources SET uploaded_by=? WHERE uploaded_by=?",
		"UPDATE runs SET started_by=? WHERE started_by=?",
		"UPDATE claims SET created_by=? WHERE created_by=?",
	} {
		if _, err := tx.Exec(q, deletedUser, who); err != nil {
			return err
		}
	}
	if _, err := tx.Exec("DELETE FROM users WHERE id=?", u.ID); err != nil {
		return err
	}
	return tx.Commit()
}

func (a *App) deleteAccountTree(accountID int64) error {
	ids := []int64{accountID}
	rows, err := a.DB.Query("SELECT id FROM accounts WHERE parent_id=?", accountID)
	if err != nil {
		return err
	}
	for rows.Next() {
		var id int64
		_ = rows.Scan(&id)
		ids = append(ids, id)
	}
	rows.Close()
	in := idsIn(ids)

	var files []string
	fr, err := a.DB.Query("SELECT path FROM sources WHERE account_id IN " + in)
	if err != nil {
		return err
	}
	for fr.Next() {
		var p string
		_ = fr.Scan(&p)
		files = append(files, p)
	}
	fr.Close()

	tx, err := a.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, q := range []string{
		"DELETE FROM confirmations WHERE claim_id IN (SELECT id FROM claims WHERE account_id IN " + in + ")",
		"DELETE FROM claims WHERE account_id IN " + in,
		"DELETE FROM decision_events WHERE account_id IN " + in,
		"DELETE FROM groups_ WHERE account_id IN " + in,
		"DELETE FROM runs WHERE account_id IN " + in,
		"DELETE FROM lines WHERE source_id IN (SELECT id FROM sources WHERE account_id IN " + in + ")",
		"DELETE FROM sources WHERE account_id IN " + in,
		"DELETE FROM work_writers WHERE work_id IN (SELECT id FROM works WHERE account_id IN " + in + ")",
		"DELETE FROM works WHERE account_id IN " + in,
		"DELETE FROM users WHERE account_id IN " + in,
		"DELETE FROM accounts WHERE parent_id=" + strconv.FormatInt(accountID, 10),
		"DELETE FROM accounts WHERE id=" + strconv.FormatInt(accountID, 10),
	} {
		if _, err := tx.Exec(q); err != nil {
			return wrapf(err, "delete account %d", accountID)
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	// uploads are content-addressed; keep a file another account still uses
	for _, p := range files {
		var n int
		_ = a.DB.QueryRow("SELECT count(*) FROM sources WHERE path=?", p).Scan(&n)
		if n == 0 {
			_ = os.Remove(p)
		}
	}
	return nil
}

// GET /me/export: everything stored about the user and the accounts they act for.
func (a *App) exportMe(w http.ResponseWriter, r *http.Request) error {
	u, err := a.currentUser(r)
	if err != nil {
		return err
	}
	accs := []*Account{u.Account}
	rows, err := a.DB.Query("SELECT "+accountCols+" FROM accounts WHERE parent_id=? ORDER BY id", u.AccountID)
	if err != nil {
		return err
	}
	for rows.Next() {
		acc, err := scanAccount(rows)
		if err != nil {
			rows.Close()
			return err
		}
		accs = append(accs, acc)
	}
	rows.Close()

	var out []map[string]any
	for _, acc := range accs {
		works, err := a.loadWorks("account_id=? ORDER BY work_no", acc.ID)
		if err != nil {
			return err
		}
		var sources []map[string]any
		sr, err := a.DB.Query("SELECT "+sourceCols+" FROM sources WHERE account_id=? ORDER BY id", acc.ID)
		if err != nil {
			return err
		}
		for sr.Next() {
			s, err := scanSource(sr)
			if err != nil {
				sr.Close()
				return err
			}
			sources = append(sources, s.out())
		}
		sr.Close()
		evs, err := a.events("account_id=? ORDER BY id", acc.ID)
		if err != nil {
			return err
		}
		var decisions []map[string]any
		for i := range evs {
			decisions = append(decisions, evs[i].out())
		}
		var claims []map[string]any
		cr, err := a.DB.Query("SELECT "+claimCols+" FROM claims WHERE account_id=? ORDER BY id", acc.ID)
		if err != nil {
			return err
		}
		var cl []*Claim
		for cr.Next() {
			c, err := scanClaim(cr)
			if err != nil {
				cr.Close()
				return err
			}
			cl = append(cl, c)
		}
		cr.Close()
		for _, c := range cl {
			m, err := a.claimOut(c, false)
			if err != nil {
				return err
			}
			claims = append(claims, m)
		}
		var users []map[string]any
		ur, err := a.DB.Query("SELECT id FROM users WHERE account_id=? ORDER BY id", acc.ID)
		if err != nil {
			return err
		}
		var uids []int64
		for ur.Next() {
			var id int64
			_ = ur.Scan(&id)
			uids = append(uids, id)
		}
		ur.Close()
		for _, id := range uids {
			x, err := a.userBy("id=?", id)
			if err != nil {
				return err
			}
			users = append(users, x.out())
		}
		m := rosterOut(acc)
		m["settings"] = settingsOut(acc)
		m["users"], m["works"], m["sources"] = nn(users), nn(works), nn(sources)
		m["decisions"], m["claims"] = nn(decisions), nn(claims)
		out = append(out, m)
	}
	tickets, err := a.ticketRows(u.ID)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Disposition", `attachment; filename="repertus_export.json"`)
	return ok(w, map[string]any{"exported_at": nowISO(), "user": u.out(), "accounts": out, "tickets": tickets})
}
