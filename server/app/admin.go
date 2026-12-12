package app

import (
	"net/http"
	"strings"
)

func (a *App) stats(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	aid := s.AccountID()
	count := func(q string, args ...any) int {
		var n int
		_ = a.DB.QueryRow(q, args...).Scan(&n)
		return n
	}
	byStatus := map[string]int{}
	byBand := map[string]int{}
	rows, err := a.DB.Query("SELECT status, top_band, count(*) FROM groups_ WHERE account_id=? AND active=1 AND top_band IS NOT NULL GROUP BY status, top_band", aid)
	if err != nil {
		return err
	}
	for rows.Next() {
		var st, band string
		var n int
		_ = rows.Scan(&st, &band, &n)
		byStatus[st] += n
		byBand[band] += n
	}
	rows.Close()
	var lastID any
	lastStats := map[string]any{}
	if run, err := scanRun(a.DB.QueryRow("SELECT "+runCols+" FROM runs WHERE account_id=? AND status='done' ORDER BY id DESC LIMIT 1", aid)); err == nil {
		lastID = run.ID
		if m := unjs[map[string]any](run.Stats); m != nil {
			lastStats = m
		}
	}
	num := func(k string) any {
		if v, ok := lastStats[k]; ok {
			return v
		}
		return 0
	}
	return ok(w, map[string]any{
		"sources":                count("SELECT count(*) FROM sources WHERE account_id=?", aid),
		"works":                  count("SELECT count(*) FROM works WHERE account_id=?", aid),
		"lines":                  count("SELECT count(*) FROM lines l JOIN sources s ON s.id=l.source_id WHERE s.account_id=? AND s.status='parsed'", aid),
		"lines_insufficient":     num("lines_insufficient"),
		"groups":                 count("SELECT count(*) FROM groups_ WHERE account_id=? AND active=1", aid),
		"groups_with_candidate":  byBand["STRONG"] + byBand["REVIEW"],
		"strong":                 byBand["STRONG"],
		"review":                 byBand["REVIEW"],
		"pending":                byStatus["pending"],
		"confirmed":              byStatus["confirmed"],
		"rejected":               byStatus["rejected"],
		"unsure":                 byStatus["unsure"],
		"performer_only_refused": num("performer_only_refused"),
		"last_run_id":            lastID,
		"demo":                   a.isDemo(aid),
		"thresholds_calibrated":  ThresholdsCalibrated,
	})
}

// ---- validator --------------------------------------------------------------------

func (a *App) validate(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.scope(r); err != nil {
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
		work.WorkNo = *b.WorkNo
	}
	for i := range work.Writers {
		work.Writers[i].ID = int64(i)
	}
	var res struct {
		Results []ValidationResult `json:"results"`
	}
	if err := a.bridge(r.Context(), work, &res, "validate"); err != nil {
		return err
	}
	return ok(w, map[string]any{"results": nn(res.Results)})
}

func (a *App) validateCatalog(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	works, err := a.loadWorks("account_id=? ORDER BY work_no", s.AccountID())
	if err != nil {
		return err
	}
	var res struct {
		Results []ValidationResult `json:"results"`
	}
	if err := a.bridge(r.Context(), nn(works), &res, "validate"); err != nil {
		return err
	}
	return ok(w, list(slice(res.Results, p), len(res.Results), p))
}

// ---- admin ------------------------------------------------------------------------
// An account admin sees their own account and a manager's authors; a superuser sees all.

func (a *App) adminWhere(u *User, col string) (string, []any) {
	if u.IsSuperuser {
		return "1=1", nil
	}
	return col + " IN (SELECT id FROM accounts WHERE id=? OR parent_id=?)", []any{u.AccountID, u.AccountID}
}

func (a *App) adminUsers(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	where, args := a.adminWhere(u, "u.account_id")
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM users u WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query(`SELECT u.id FROM users u WHERE `+where+` ORDER BY u.id LIMIT ? OFFSET ?`,
		append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	var ids []int64
	for rows.Next() {
		var id int64
		_ = rows.Scan(&id)
		ids = append(ids, id)
	}
	rows.Close()
	var out []map[string]any
	for _, id := range ids {
		x, err := a.userBy("id=?", id)
		if err != nil {
			return err
		}
		m := x.out()
		m["account"], m["account_type"], m["is_superuser"] = x.Account.Name, x.Account.Type, x.IsSuperuser
		out = append(out, m)
	}
	return ok(w, list(out, total, p))
}

func (a *App) adminAddUser(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	var b struct {
		Name, Email, Password, Role string
		AccountID                   int64 `json:"account_id"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Role == "" {
		b.Role = "reviewer"
	}
	var bad []string
	if strings.TrimSpace(b.Name) == "" {
		bad = append(bad, "name")
	}
	if len(b.Password) < 8 || len(b.Password) > 72 {
		bad = append(bad, "password")
	}
	if b.Role != "admin" && b.Role != "reviewer" && b.Role != "viewer" {
		bad = append(bad, "role")
	}
	email := strings.ToLower(strings.TrimSpace(b.Email))
	if !strings.Contains(email, "@") {
		bad = append(bad, "email")
	}
	if len(bad) > 0 {
		return invalid(bad...)
	}
	if _, err := a.userBy("email=?", email); err == nil {
		return fail(409, "email_taken", "Există deja un cont cu această adresă de e-mail.")
	}
	target := u.AccountID
	if b.AccountID != 0 && b.AccountID != target {
		if !u.IsSuperuser {
			return fail(403, "forbidden", "Acces interzis.")
		}
		if _, err := a.account(b.AccountID); err != nil {
			return invalid("account_id")
		}
		target = b.AccountID
	}
	nu, err := a.createUser(strings.TrimSpace(b.Name), email, b.Password, b.Role, false, "", "", target)
	if err != nil {
		return err
	}
	a.recordAction(u, "user.create", nu.ID, b.Role)
	return ok(w, nu.out())
}

func (a *App) adminPatchUser(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	where, args := a.adminWhere(u, "account_id")
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM users WHERE id=? AND "+where, append([]any{id}, args...)...).Scan(&n)
	if n == 0 {
		return fail(404, "not_found", "Utilizatorul nu a fost găsit.")
	}
	var b struct {
		Role   *string `json:"role"`
		Active *bool   `json:"active"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Role != nil && *b.Role != "admin" && *b.Role != "reviewer" && *b.Role != "viewer" {
		return invalid("role")
	}
	if !u.IsSuperuser {
		var protected bool
		if err := a.DB.QueryRow("SELECT is_superuser FROM users WHERE id=?", id).Scan(&protected); err != nil {
			return err
		}
		if protected {
			return fail(403, "forbidden", "Cont protejat.")
		}
	}
	if id == u.ID && ((b.Active != nil && !*b.Active) || (b.Role != nil && *b.Role != "admin")) {
		return fail(409, "self_lockout", "Nu îți poți retrage propriile drepturi de administrator.")
	}
	if b.Active == nil && b.Role == nil {
		return invalid("role", "active")
	}
	if _, err := a.DB.Exec("UPDATE users SET role=coalesce(?,role),active=coalesce(?,active) WHERE id=?", b.Role, b.Active, id); err != nil {
		return err
	}
	a.recordAction(u, "user.edit", id, js(b))
	t, err := a.userBy("id=?", id)
	if err != nil {
		return err
	}
	return ok(w, t.out())
}

func (a *App) adminSources(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	where, args := a.adminWhere(u, "account_id")
	return a.pagedSources(w, where, args, p, func(s *Source, m map[string]any) {
		m["account_id"] = s.AccountID
		failed := []Check{}
		for _, c := range unjs[[]Check](s.Checks) {
			if !c.OK {
				failed = append(failed, c)
			}
		}
		m["failed_checks"] = failed
	})
}

func (a *App) adminRuns(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	where, args := a.adminWhere(u, "account_id")
	return a.pagedRuns(w, where, args, p, true)
}

func (a *App) adminAudit(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	where, args := a.adminWhere(u, "account_id")
	var total int
	if err := a.DB.QueryRow("SELECT count(*) FROM decision_events WHERE "+where, args...).Scan(&total); err != nil {
		return err
	}
	evs, err := a.events(where+" ORDER BY id DESC LIMIT ? OFFSET ?", append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	var out []map[string]any
	for i := range evs {
		out = append(out, evs[i].out())
	}
	return ok(w, list(out, total, p))
}

func (a *App) adminAuditVerify(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.adminUser(r); err != nil {
		return err
	}
	res, err := a.verifyAudit()
	if err != nil {
		return err
	}
	return ok(w, res)
}

func settingsOut(acc *Account) map[string]any {
	return map[string]any{"strong_min": acc.StrongMin, "review_min": acc.ReviewMin, "llm_enabled": acc.LLMEnabled,
		"thresholds_calibrated": ThresholdsCalibrated}
}

func (a *App) getSettings(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	return ok(w, settingsOut(u.Account))
}

func (a *App) putSettings(w http.ResponseWriter, r *http.Request) error {
	u, err := a.adminUser(r)
	if err != nil {
		return err
	}
	var b struct {
		StrongMin  *float64 `json:"strong_min"`
		ReviewMin  *float64 `json:"review_min"`
		LLMEnabled *bool    `json:"llm_enabled"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	acc := u.Account
	if b.StrongMin != nil {
		acc.StrongMin = *b.StrongMin
	}
	if b.ReviewMin != nil {
		acc.ReviewMin = *b.ReviewMin
	}
	if acc.ReviewMin > acc.StrongMin {
		return fail(422, "bad_thresholds", "Pragul de verificare trebuie să fie sub pragul de sugestie puternică.")
	}
	if b.LLMEnabled != nil {
		acc.LLMEnabled = *b.LLMEnabled
	}
	if _, err := a.DB.Exec("UPDATE accounts SET strong_min=?, review_min=?, llm_enabled=? WHERE id=?",
		acc.StrongMin, acc.ReviewMin, acc.LLMEnabled, acc.ID); err != nil {
		return err
	}
	return ok(w, settingsOut(acc))
}
