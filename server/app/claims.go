package app

import (
	"archive/zip"
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"database/sql"
	"encoding/csv"
	"encoding/hex"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"rsc.io/qr"
)

const notFiled = "NU a fost depus — necesită semnături olografe"
const linkTTL = 14 * 24 * time.Hour

var checklistItems = []string{
	"Verifică liniile din listă și lucrarea confirmată",
	"Verifică autorii și cotele",
	"Obține confirmarea autorilor (opțional, link sau cod QR)",
	"Tipărește și semnează olograf formularul",
	"Depune personal revendicarea la UCMR-ADA",
}

type checkItem struct {
	Item string `json:"item"`
	Done bool   `json:"done"`
}

type Claim struct {
	ID, AccountID, WorkID int64
	GroupIDs              []int64
	Status                string
	Checklist             []checkItem
	CreatedAt, CreatedBy  string
}

const claimCols = "id, account_id, work_id, group_ids, status, checklist, created_at, created_by"

func scanClaim(row interface{ Scan(...any) error }) (*Claim, error) {
	var c Claim
	var g, cl string
	if err := row.Scan(&c.ID, &c.AccountID, &c.WorkID, &g, &c.Status, &cl, &c.CreatedAt, &c.CreatedBy); err != nil {
		return nil, err
	}
	c.GroupIDs, c.Checklist = nn(unjs[[]int64](g)), nn(unjs[[]checkItem](cl))
	return &c, nil
}

type Confirmation struct {
	ID, ClaimID, WriterID        int64
	Nonce, ExpiresAt, CreatedAt  string
	Outcome, Comment, AnsweredAt sql.NullString
	ShareOK                      sql.NullBool
}

const confCols = "id, claim_id, writer_id, nonce, expires_at, outcome, share_ok, comment, answered_at, created_at"

func scanConf(row interface{ Scan(...any) error }) (*Confirmation, error) {
	var c Confirmation
	err := row.Scan(&c.ID, &c.ClaimID, &c.WriterID, &c.Nonce, &c.ExpiresAt, &c.Outcome, &c.ShareOK, &c.Comment,
		&c.AnsweredAt, &c.CreatedAt)
	return &c, err
}

func (c *Confirmation) out(name string) map[string]any {
	var share any
	if c.ShareOK.Valid {
		share = c.ShareOK.Bool
	}
	return map[string]any{"id": c.ID, "writer_id": c.WriterID, "writer_name": name, "expires_at": c.ExpiresAt,
		"outcome": nullStr(c.Outcome), "share_ok": share, "comment": nullStr(c.Comment), "answered_at": nullStr(c.AnsweredAt)}
}

func writerName(x WriterJ) string { return strings.TrimSpace(x.FirstName + " " + x.LastName) }

func (a *App) groupLineIDs(groupIDs []int64) ([]int64, []string) {
	rows, err := a.DB.Query("SELECT line_ids, source_codes FROM groups_ WHERE id IN " + idsIn(groupIDs))
	if err != nil {
		return nil, nil
	}
	defer rows.Close()
	var ids []int64
	codes := map[string]bool{}
	for rows.Next() {
		var l, c string
		_ = rows.Scan(&l, &c)
		ids = append(ids, unjs[[]int64](l)...)
		for _, x := range unjs[[]string](c) {
			codes[x] = true
		}
	}
	var cs []string
	for c := range codes {
		cs = append(cs, c)
	}
	return ids, cs
}

func (a *App) claimOut(c *Claim, withLines bool) (map[string]any, error) {
	work, err := a.work(c.WorkID)
	if err != nil {
		return nil, err
	}
	names := map[int64]string{}
	for _, x := range work.Writers {
		names[x.ID] = writerName(x)
	}
	rows, err := a.DB.Query("SELECT "+confCols+" FROM confirmations WHERE claim_id=? ORDER BY id", c.ID)
	if err != nil {
		return nil, err
	}
	confs := []map[string]any{}
	for rows.Next() {
		cf, err := scanConf(rows)
		if err != nil {
			rows.Close()
			return nil, err
		}
		confs = append(confs, cf.out(names[cf.WriterID]))
	}
	rows.Close()
	out := map[string]any{"id": c.ID, "work": work, "group_ids": c.GroupIDs, "status": c.Status, "checklist": c.Checklist,
		"created_at": c.CreatedAt, "created_by": c.CreatedBy, "notice": notFiled, "confirmations": confs}
	lineIDs, _ := a.groupLineIDs(c.GroupIDs)
	if withLines {
		lines, err := a.linesOf(lineIDs)
		if err != nil {
			return nil, err
		}
		out["lines"] = lines
	} else {
		out["line_count"] = len(lineIDs)
	}
	return out, nil
}

func (a *App) ownClaim(s *Scope, r *http.Request) (*Claim, error) {
	id, err := pathID(r, "id")
	if err != nil {
		return nil, err
	}
	c, err := scanClaim(a.DB.QueryRow("SELECT "+claimCols+" FROM claims WHERE id=?", id))
	if err != nil || c.AccountID != s.AccountID() {
		return nil, fail(404, "not_found", "Revendicarea nu a fost găsită.")
	}
	return c, nil
}

func (a *App) listClaims(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	rows, err := a.DB.Query("SELECT "+claimCols+" FROM claims WHERE account_id=? ORDER BY id DESC", s.AccountID())
	if err != nil {
		return err
	}
	var claims []*Claim
	for rows.Next() {
		c, err := scanClaim(rows)
		if err != nil {
			rows.Close()
			return err
		}
		claims = append(claims, c)
	}
	rows.Close()
	var out []map[string]any
	for _, c := range claims {
		m, err := a.claimOut(c, false)
		if err != nil {
			return err
		}
		out = append(out, m)
	}
	size := len(out)
	if size == 0 {
		size = 50
	}
	return ok(w, list(out, len(out), page{1, size}))
}

func (a *App) createClaim(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	var b struct {
		WorkID   int64   `json:"work_id"`
		GroupIDs []int64 `json:"group_ids"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if len(b.GroupIDs) == 0 {
		return invalid("group_ids")
	}
	if _, err := a.ownWork(s, b.WorkID); err != nil {
		return err
	}
	uniq := map[int64]bool{}
	for _, id := range b.GroupIDs {
		uniq[id] = true
	}
	var n int
	_ = a.DB.QueryRow("SELECT count(*) FROM groups_ WHERE id IN "+idsIn(b.GroupIDs)+
		" AND account_id=? AND status='confirmed' AND confirmed_work_id=?", s.AccountID(), b.WorkID).Scan(&n)
	if n != len(uniq) {
		return fail(409, "not_confirmed", "Doar grupurile confirmate pentru această lucrare pot intra într-o revendicare.")
	}
	var ids []int64
	for id := range uniq {
		ids = append(ids, id)
	}
	sortInts(ids)
	cl := make([]checkItem, len(checklistItems))
	for i, it := range checklistItems {
		cl[i] = checkItem{Item: it}
	}
	res, err := a.DB.Exec("INSERT INTO claims(account_id, work_id, group_ids, checklist, created_at, created_by) VALUES(?,?,?,?,?,?)",
		s.AccountID(), b.WorkID, js(ids), js(cl), nowISO(), s.Actor())
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	c, err := scanClaim(a.DB.QueryRow("SELECT "+claimCols+" FROM claims WHERE id=?", id))
	if err != nil {
		return err
	}
	out, err := a.claimOut(c, true)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func sortInts(s []int64) {
	for i := 1; i < len(s); i++ {
		for j := i; j > 0 && s[j] < s[j-1]; j-- {
			s[j], s[j-1] = s[j-1], s[j]
		}
	}
}

func (a *App) getClaim(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	c, err := a.ownClaim(s, r)
	if err != nil {
		return err
	}
	out, err := a.claimOut(c, true)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func (a *App) tickClaim(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	c, err := a.ownClaim(s, r)
	if err != nil {
		return err
	}
	var b struct {
		Index int  `json:"index"`
		Done  bool `json:"done"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Index < 0 || b.Index >= len(c.Checklist) {
		return fail(422, "bad_index", "Element inexistent.")
	}
	c.Checklist[b.Index].Done = b.Done
	if _, err := a.DB.Exec("UPDATE claims SET checklist=? WHERE id=?", js(c.Checklist), c.ID); err != nil {
		return err
	}
	out, err := a.claimOut(c, true)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func (a *App) claimStatus(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	c, err := a.ownClaim(s, r)
	if err != nil {
		return err
	}
	var b struct {
		Status string `json:"status"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Status != "draft" && b.Status != "ready" && b.Status != "handed_over" {
		return invalid("status")
	}
	c.Status = b.Status
	if _, err := a.DB.Exec("UPDATE claims SET status=? WHERE id=?", c.Status, c.ID); err != nil {
		return err
	}
	out, err := a.claimOut(c, true)
	if err != nil {
		return err
	}
	return ok(w, out)
}

func (a *App) downloadClaim(w http.ResponseWriter, r *http.Request) error {
	s, err := a.scope(r)
	if err != nil {
		return err
	}
	c, err := a.ownClaim(s, r)
	if err != nil {
		return err
	}
	data, err := a.claimOut(c, true)
	if err != nil {
		return err
	}
	work := data["work"].(*WorkJ)
	lines := data["lines"].([]lineOut)
	confs := data["confirmations"].([]map[string]any)

	var cbuf bytes.Buffer
	cbuf.WriteString("\ufeff")
	cw := csv.NewWriter(&cbuf)
	_ = cw.Write([]string{"lista", "id_linie", "pagina", "titlu", "autor", "interpret"})
	for _, l := range lines {
		_ = cw.Write([]string{l.SourceCode, l.CMOLineID, strconv.Itoa(l.Page), l.Raw["Titlu piesa"], l.Raw["Autor"], l.Raw["Interpret"]})
	}
	cw.Flush()

	cover := fmt.Sprintf("REPERTUS — pachet de revendicare #%d\n\n%s.\n\nOpera: %s (%s)\nLinii: %d\nPregătit la: %s UTC de %s\n\n"+
		"Aplicația nu depune nimic la UCMR-ADA. Verifică, semnează olograf și depune personal.\n",
		c.ID, notFiled, work.Title, work.WorkNo, len(lines), time.Now().UTC().Format("2006-01-02 15:04"), c.CreatedBy)

	docx, err := claimDocx(work, s.Account, lines, confs)
	if err != nil {
		return err
	}
	var zbuf bytes.Buffer
	zw := zip.NewWriter(&zbuf)
	for _, f := range []struct {
		name string
		data []byte
	}{{"00_CITESTE_NU_A_FOST_DEPUS.txt", []byte(cover)}, {"cerere_revendicare.docx", docx}, {"linii.csv", cbuf.Bytes()}} {
		fw, err := zw.Create(f.name)
		if err != nil {
			return err
		}
		if _, err := fw.Write(f.data); err != nil {
			return err
		}
	}
	if err := zw.Close(); err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="revendicare_%d_%s.zip"`, c.ID, safeName(work.WorkNo)))
	_, err = w.Write(zbuf.Bytes())
	return err
}

func safeName(s string) string {
	return strings.Map(func(r rune) rune {
		if r < 128 && (r == '-' || r == '_' || r >= '0' && r <= '9' || r >= 'A' && r <= 'Z' || r >= 'a' && r <= 'z') {
			return r
		}
		return '_'
	}, s)
}

// ---- author confirmation links ---------------------------------------------------

// link token = nonce + "." + HMAC(nonce); the nonce is single use and expires in the DB.
func (a *App) linkToken(nonce string) string { return nonce + "." + a.sign("confirm", nonce) }

func (a *App) createConfirmation(w http.ResponseWriter, r *http.Request) error {
	s, err := a.writeScope(r)
	if err != nil {
		return err
	}
	c, err := a.ownClaim(s, r)
	if err != nil {
		return err
	}
	var b struct {
		WriterID int64 `json:"writer_id"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	work, err := a.work(c.WorkID)
	if err != nil {
		return err
	}
	found := false
	for _, x := range work.Writers {
		found = found || x.ID == b.WriterID
	}
	if !found {
		return fail(404, "not_found", "Autorul nu face parte din această operă.")
	}
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return err
	}
	nonce := hex.EncodeToString(buf)
	exp := time.Now().UTC().Add(linkTTL).Format("2006-01-02T15:04:05.000000Z07:00")
	if _, err := a.DB.Exec("INSERT INTO confirmations(claim_id, writer_id, nonce, expires_at, created_at) VALUES(?,?,?,?,?)",
		c.ID, b.WriterID, nonce, exp, nowISO()); err != nil {
		return err
	}
	token := a.linkToken(nonce)
	url := a.Cfg.PublicURL + "/c/" + token
	svg, err := qrSVG(url)
	if err != nil {
		return err
	}
	return ok(w, map[string]any{"url": url, "token": token, "qr_svg": svg, "expires_at": exp})
}

func qrSVG(text string) (string, error) {
	code, err := qr.Encode(text, qr.M)
	if err != nil {
		return "", err
	}
	const scale, quiet = 4, 4
	n := code.Size + 2*quiet
	var b strings.Builder
	fmt.Fprintf(&b, `<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" shape-rendering="crispEdges">`,
		n*scale, n*scale, n, n)
	b.WriteString(`<rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="`)
	for y := 0; y < code.Size; y++ {
		for x := 0; x < code.Size; x++ {
			if code.Black(x, y) {
				fmt.Fprintf(&b, "M%d %dh1v1h-1z", x+quiet, y+quiet)
			}
		}
	}
	b.WriteString(`"/></svg>`)
	return b.String(), nil
}

func (a *App) confByToken(token string) (*Confirmation, error) {
	nonce, sig, found := strings.Cut(token, ".")
	if !found || !hmac.Equal([]byte(sig), []byte(a.sign("confirm", nonce))) {
		return nil, fail(404, "not_found", "Link invalid.")
	}
	c, err := scanConf(a.DB.QueryRow("SELECT "+confCols+" FROM confirmations WHERE nonce=?", nonce))
	if err != nil {
		return nil, fail(404, "not_found", "Link invalid.")
	}
	if exp, err := time.Parse(time.RFC3339Nano, c.ExpiresAt); err == nil && time.Now().After(exp) {
		return nil, fail(410, "expired", "Linkul a expirat.")
	}
	return c, nil
}

func (a *App) publicConfirmGet(w http.ResponseWriter, r *http.Request) error {
	cf, err := a.confByToken(r.PathValue("token"))
	if err != nil {
		return err
	}
	c, err := scanClaim(a.DB.QueryRow("SELECT "+claimCols+" FROM claims WHERE id=?", cf.ClaimID))
	if err != nil {
		return err
	}
	work, err := a.work(c.WorkID)
	if err != nil {
		return err
	}
	acc, err := a.account(c.AccountID)
	if err != nil {
		return err
	}
	lineIDs, codes := a.groupLineIDs(c.GroupIDs)
	sortStrings(codes)
	writers := []map[string]any{}
	for _, x := range work.Writers {
		writers = append(writers, map[string]any{"name": writerName(x), "pr_share": x.PRShare, "is_you": x.ID == cf.WriterID})
	}
	return ok(w, map[string]any{
		"work_title": work.Title, "writers": writers, "account_name": acc.Name,
		"lines_summary": strings.TrimSpace(fmt.Sprintf("%d linii din listele UCMR-ADA %s", len(lineIDs), strings.Join(codes, ", "))),
		"expires_at":    cf.ExpiresAt, "answered": cf.Outcome.Valid, "outcome": nullStr(cf.Outcome),
		"notice": "Aceasta este o preconfirmare, nu o semnătură legală.",
	})
}

func sortStrings(s []string) {
	for i := 1; i < len(s); i++ {
		for j := i; j > 0 && s[j] < s[j-1]; j-- {
			s[j], s[j-1] = s[j-1], s[j]
		}
	}
}

func (a *App) publicConfirmPost(w http.ResponseWriter, r *http.Request) error {
	cf, err := a.confByToken(r.PathValue("token"))
	if err != nil {
		return err
	}
	var b struct {
		Outcome string  `json:"outcome"`
		ShareOK *bool   `json:"share_ok"`
		Comment *string `json:"comment"`
	}
	if err := readJSON(r, &b); err != nil {
		return err
	}
	if b.Outcome != "DA" && b.Outcome != "NU" && b.Outcome != "NU_STIU" {
		return invalid("outcome")
	}
	if b.Comment != nil && len(*b.Comment) > 2000 {
		return invalid("comment")
	}
	res, err := a.DB.Exec("UPDATE confirmations SET outcome=?, share_ok=?, comment=?, answered_at=? WHERE id=? AND outcome IS NULL",
		b.Outcome, b.ShareOK, b.Comment, nowISO(), cf.ID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fail(409, "already_answered", "Ai răspuns deja. Mulțumim!")
	}
	return ok(w, map[string]any{"ok": true, "outcome": b.Outcome})
}
