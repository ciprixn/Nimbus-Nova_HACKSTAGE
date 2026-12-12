package app

import (
	"net/http"
	"strconv"
	"strings"
)

// Each query is an explicit projection. Secrets, login digests, raw uploads
// and private confirmation links must never be fields of an admin record.
type recordView struct{ query, search, filter string }

var platformViews = map[string]recordView{
	"users": {`SELECT u.id,u.name,u.email,u.role,u.account_id,a.name account,a.type,u.created_at,
 iif(u.active,'active','inactive') status,u.is_superuser,
 (SELECT count(*) FROM sessions WHERE user_id=u.id AND expires>unixepoch()) sessions,
 (SELECT max(created_at) FROM sessions WHERE user_id=u.id) last_session
 FROM users u JOIN accounts a ON a.id=u.account_id`, "name,email,account,role", "status"},
	"accounts": {`SELECT a.id,a.name,a.type,a.parent_id,a.created_at,a.strong_min,a.review_min,
 (SELECT count(*) FROM users WHERE account_id=a.id) users,(SELECT count(*) FROM works WHERE account_id=a.id) works,
 (SELECT count(*) FROM sources WHERE account_id=a.id) sources,(SELECT count(*) FROM claims WHERE account_id=a.id) claims
 FROM accounts a`, "name,type", "type"},
	"sessions": {`SELECT s.id,u.name,u.email,u.account_id,s.created_at,strftime('%Y-%m-%dT%H:%M:%SZ',s.expires,'unixepoch') expires_at,u.id user_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.expires>unixepoch()`, "name,email", ""},
	"works": {`SELECT w.id,w.title,w.work_no,w.account_id,a.name account,w.iswc,w.label,w.alt_titles,w.performers,
 (SELECT group_concat(first_name||' '||last_name,', ') FROM work_writers WHERE work_id=w.id) writers
 FROM works w JOIN accounts a ON a.id=w.account_id`, "title,work_no,account,iswc,writers", ""},
	"sources":       {`SELECT s.id,s.filename,s.code,s.account_id,a.name account,s.status,s.rows,s.pages,s.kind,s.uploaded_at,s.uploaded_by,s.checks,s.error FROM sources s JOIN accounts a ON a.id=s.account_id`, "filename,code,account,uploaded_by", "status"},
	"runs":          {`SELECT r.id,r.account_id,a.name account,r.status,r.groups_n,r.candidates_n,r.started_at,r.finished_at,r.started_by,r.stats,r.error FROM runs r JOIN accounts a ON a.id=r.account_id`, "account,started_by,error", "status"},
	"matches":       {`SELECT g.id,g.title,g.account_id,a.name account,g.status,g.top_band,g.top_total,g.usage_index,g.run_id,g.source_codes,g.writers,g.performers,g.flags,g.confirmed_work_id FROM groups_ g JOIN accounts a ON a.id=g.account_id WHERE g.active AND g.top_band IS NOT NULL`, "title,account,writers,performers", "status"},
	"claims":        {`SELECT c.id,w.title,c.account_id,a.name account,c.status,c.created_at,c.created_by,c.group_ids,c.checklist FROM claims c JOIN accounts a ON a.id=c.account_id JOIN works w ON w.id=c.work_id`, "title,account,created_by", "status"},
	"confirmations": {`SELECT f.id,c.id claim_id,c.account_id,a.name account,w.title,coalesce(f.outcome,iif(datetime(f.expires_at)<datetime('now'),'expired','pending')) status,f.created_at,f.answered_at,f.expires_at FROM confirmations f JOIN claims c ON c.id=f.claim_id JOIN works w ON w.id=c.work_id JOIN accounts a ON a.id=c.account_id`, "title,account", "status"},
	"decisions":     {`SELECT d.id,d.account_id,a.name account,g.title,d.action,d.actor,d.ts,d.group_id,d.work_id,d.reason_code,d.hash,d.prev_hash FROM decision_events d JOIN accounts a ON a.id=d.account_id JOIN groups_ g ON g.id=d.group_id`, "title,account,actor,action", "action"},
	"tickets":       {`SELECT t.id,t.subject,u.email,u.account_id,t.status,t.updated_at,t.created_at,t.message,t.answer FROM tickets t JOIN users u ON u.id=t.user_id`, "subject,message,email", "status"},
	"ledger":        {`SELECT id,reference,day,amount,iif(amount>0,'payment','refund') kind,actor_id,ts FROM ledger`, "reference,day", "kind"},
	"operations":    {`SELECT id,ts,action,actor_id,target,detail FROM operations`, "action,actor_id,target", ""},
	"requests":      {`SELECT id,ts,route,code,duration_ms,cast(code/100 AS INTEGER) family FROM requests`, "route,code", "family"},
}

func (a *App) records(w http.ResponseWriter, r *http.Request, u *User) error {
	p, err := pageParams(r)
	if err != nil {
		return err
	}
	kind := r.PathValue("kind")
	view, okView := platformViews[kind]
	if !okView {
		return invalid("kind")
	}
	q := r.URL.Query()
	from := " FROM (" + view.query + ") WHERE 1=1"
	var args []any
	if term := strings.TrimSpace(q.Get("q")); term != "" {
		if len(term) > 240 {
			return invalid("q")
		}
		parts := []string{"id=?"}
		args = append(args, strings.TrimPrefix(term, "#"))
		for _, key := range strings.Split(view.search, ",") {
			parts = append(parts, "instr(lower("+key+"),lower(?))>0")
			args = append(args, term)
		}
		from += " AND (" + strings.Join(parts, " OR ") + ")"
	}
	if f := q.Get("filter"); f != "" && view.filter != "" {
		from += " AND cast(" + view.filter + " as text)=?"
		args = append(args, f)
	}
	if s := q.Get("account"); s != "" {
		id, err := strconv.ParseInt(s, 10, 64)
		if err != nil || kind == "accounts" || kind == "ledger" || kind == "operations" || kind == "requests" {
			return invalid("account")
		}
		from += " AND account_id=?"
		args = append(args, id)
	}
	var total int
	if err := a.DB.QueryRow("SELECT count(*)"+from, args...).Scan(&total); err != nil {
		return err
	}
	order := "id DESC"
	if kind == "tickets" {
		order = "updated_at DESC,id DESC"
	}
	if kind == "ledger" {
		order = "day DESC,id DESC"
	}
	items, err := a.rowsOf("SELECT *"+from+" ORDER BY "+order+" LIMIT ? OFFSET ?", append(args, p.Size, p.offset())...)
	if err != nil {
		return err
	}
	return ok(w, list(items, total, p))
}
