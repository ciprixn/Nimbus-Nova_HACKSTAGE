package app

// End-to-end test of the demo path, the same as tests/test_api.py was for
// the Python server. Needs the Python engine (repo .venv or REGASIT_PYTHON).

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"
)

type tc struct {
	t   *testing.T
	srv *httptest.Server
	app *App
}

func newTC(t *testing.T) *tc {
	t.Helper()
	t.Setenv("REGASIT_LOGIN_PER_MIN", "1000")
	t.Setenv("REGASIT_REGISTER_PER_10MIN", "1000")
	cfg := ConfigFromEnv()
	cfg.DataDir = t.TempDir()
	cfg.DBPath = filepath.Join(cfg.DataDir, "test.db")
	a, err := New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := a.Seed(); err != nil {
		t.Fatal(err)
	}
	// cleanups run in reverse: stop the server, then close the database so
	// Windows can delete the temp dir (an open SQLite file cannot be removed)
	t.Cleanup(func() { a.DB.Close() })
	srv := httptest.NewServer(a)
	t.Cleanup(srv.Close)
	return &tc{t, srv, a}
}

func (c *tc) do(method, path, token string, body any) (int, map[string]any, []byte) {
	c.t.Helper()
	var rd io.Reader
	ctype := ""
	switch b := body.(type) {
	case nil:
	case *multipartBody:
		rd, ctype = &b.buf, b.ctype
	default:
		j, _ := json.Marshal(b)
		rd, ctype = bytes.NewReader(j), "application/json"
	}
	req, _ := http.NewRequest(method, c.srv.URL+Prefix+path, rd)
	if ctype != "" {
		req.Header.Set("Content-Type", ctype)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	return resp.StatusCode, m, raw
}

func (c *tc) must(method, path, token string, body any) map[string]any {
	c.t.Helper()
	st, m, raw := c.do(method, path, token, body)
	if st != 200 {
		c.t.Fatalf("%s %s -> %d %s", method, path, st, raw)
	}
	return m
}

func (c *tc) login(email string) string {
	return c.must("POST", "/auth/login", "", map[string]any{"email": email, "password": SeedPassword()})["token"].(string)
}

type multipartBody struct {
	buf   bytes.Buffer
	ctype string
}

func fileBody(t *testing.T, path, name string) *multipartBody {
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	mb := &multipartBody{}
	mw := multipart.NewWriter(&mb.buf)
	fw, _ := mw.CreateFormFile("file", name)
	_, _ = fw.Write(data)
	_ = mw.Close()
	mb.ctype = mw.FormDataContentType()
	return mb
}

func (c *tc) wait(path, token, busy string) map[string]any {
	c.t.Helper()
	end := time.Now().Add(3 * time.Minute)
	for time.Now().Before(end) {
		m := c.must("GET", path, token, nil)
		if m["status"] != busy {
			return m
		}
		time.Sleep(300 * time.Millisecond)
	}
	c.t.Fatalf("%s still %s", path, busy)
	return nil
}

func num(v any) float64 { f, _ := v.(float64); return f }

func items(m map[string]any) []map[string]any {
	var out []map[string]any
	for _, x := range m["items"].([]any) {
		out = append(out, x.(map[string]any))
	}
	return out
}

func TestAPI(t *testing.T) {
	c := newTC(t)
	root := ConfigFromEnv().Root

	t.Run("auth errors", func(t *testing.T) {
		st, m, _ := c.do("GET", "/me", "", nil)
		if st != 401 || m["error"].(map[string]any)["code"] != "unauthorized" {
			t.Fatalf("got %d %v", st, m)
		}
		if st, _, _ := c.do("POST", "/auth/login", "", map[string]any{"email": "editura@regasit.local", "password": "nope"}); st != 401 {
			t.Fatal(st)
		}
		r := c.must("POST", "/auth/register", "", map[string]any{"name": "A", "email": "a@b.ro", "password": "parola-lunga",
			"account_type": "author", "account_name": "A"})
		if r["user"].(map[string]any)["role"] != "admin" {
			t.Fatal(r)
		}
		me := c.must("GET", "/me", r["token"].(string), nil)
		if me["account"].(map[string]any)["type"] != "author" || me["demo"] != false || me["thresholds_calibrated"] != false {
			t.Fatal(me)
		}
		if st, _, _ := c.do("POST", "/auth/register", "", map[string]any{"name": "A", "email": "a@b.ro", "password": "parola-lunga",
			"account_type": "author", "account_name": "A"}); st != 409 {
			t.Fatal(st)
		}
		if st, _, _ := c.do("GET", "/nope", "", nil); st != 404 {
			t.Fatal(st)
		}
	})

	t.Run("demo path", func(t *testing.T) {
		h := c.login("editura@regasit.local")
		if c.must("GET", "/me", h, nil)["demo"] != true {
			t.Fatal("demo flag")
		}
		if num(c.must("GET", "/catalog/works", h, nil)["total"]) != 40 {
			t.Fatal("works")
		}
		src := c.must("POST", "/sources", h, fileBody(t, filepath.Join(root, "data/samples/ucmr-ada/2026-004.pdf"), "2026-004.pdf"))
		src = c.wait(fmt.Sprintf("/sources/%v", src["id"]), h, "parsing")
		if src["status"] != "parsed" || num(src["rows"]) != 618 || src["code"] != "2026-004" {
			t.Fatal(src)
		}
		ls := c.must("GET", fmt.Sprintf("/sources/%v/lines?page_size=5", src["id"]), h, nil)
		if num(ls["total"]) != 618 || len(items(ls)) != 5 {
			t.Fatal(ls)
		}
		if _, ok := items(ls)[0]["raw"].(map[string]any)["Titlu piesa"]; !ok {
			t.Fatal("raw")
		}
		// same file again is deduplicated
		again := c.must("POST", "/sources", h, fileBody(t, filepath.Join(root, "data/samples/ucmr-ada/2026-004.pdf"), "x.pdf"))
		if again["id"] != src["id"] {
			t.Fatal("dedupe")
		}

		run := c.must("POST", "/runs", h, nil)
		run = c.wait(fmt.Sprintf("/runs/%v", run["id"]), h, "running")
		if run["status"] != "done" || num(run["groups"]) == 0 {
			t.Fatal(run)
		}

		q := c.must("GET", "/review/queue", h, nil)
		its := items(q)
		if num(q["total"]) == 0 || its[0]["top"] == nil || its[0]["status"] != "pending" {
			t.Fatal(q)
		}
		prev := 1e9
		for _, it := range its {
			tot := num(it["top"].(map[string]any)["total"])
			if tot > prev {
				t.Fatal("queue not sorted")
			}
			prev = tot
		}
		bySrc := c.must("GET", fmt.Sprintf("/review/queue?source_id=%v", src["id"]), h, nil)
		if bySrc["total"] != q["total"] {
			t.Fatal("source filter")
		}
		gid := its[0]["group_id"]
		d := c.must("GET", fmt.Sprintf("/review/groups/%v", gid), h, nil)
		cands := d["candidates"].([]any)
		if len(d["lines"].([]any)) == 0 || len(cands) == 0 {
			t.Fatal(d)
		}
		workID := cands[0].(map[string]any)["work"].(map[string]any)["id"]

		url := fmt.Sprintf("/review/groups/%v/decision", gid)
		if st, _, _ := c.do("POST", url, h, map[string]any{"action": "UNDO"}); st != 409 {
			t.Fatal("undo on empty")
		}
		for _, step := range []struct {
			body map[string]any
			want string
		}{
			{map[string]any{"action": "CONFIRM", "work_id": workID}, "confirmed"},
			{map[string]any{"action": "UNDO"}, "pending"},
			{map[string]any{"action": "CONFIRM", "work_id": workID}, "confirmed"},
		} {
			if got := c.must("POST", url, h, step.body)["group_status"]; got != step.want {
				t.Fatalf("want %s got %v", step.want, got)
			}
		}
		st := c.must("GET", "/stats", h, nil)
		if num(st["confirmed"]) != 1 || num(st["lines"]) != 618 || st["demo"] != true {
			t.Fatal(st)
		}
		v := c.must("GET", "/admin/audit/verify", h, nil)
		if v["ok"] != true || num(v["checked"]) != 3 {
			t.Fatal(v)
		}
		au := items(c.must("GET", "/admin/audit", h, nil))
		if au[0]["action"] != "CONFIRM" || au[0]["prev_hash"] != au[1]["hash"] {
			t.Fatal(au)
		}

		// re-run keeps the decision
		run = c.must("POST", "/runs", h, nil)
		c.wait(fmt.Sprintf("/runs/%v", run["id"]), h, "running")
		if c.must("GET", fmt.Sprintf("/review/groups/%v", gid), h, nil)["group"].(map[string]any)["status"] != "confirmed" {
			t.Fatal("decision lost on re-run")
		}

		other := its[1]["group_id"]
		if st, _, _ := c.do("POST", "/claims", h, map[string]any{"work_id": workID, "group_ids": []any{other}}); st != 409 {
			t.Fatal("unconfirmed claim accepted")
		}
		claim := c.must("POST", "/claims", h, map[string]any{"work_id": workID, "group_ids": []any{gid}})
		if len(claim["lines"].([]any)) == 0 || claim["status"] != "draft" {
			t.Fatal(claim)
		}
		_, _, zipped := c.do("GET", fmt.Sprintf("/claims/%v/download", claim["id"]), h, nil)
		zr, err := zip.NewReader(bytes.NewReader(zipped), int64(len(zipped)))
		if err != nil {
			t.Fatal(err)
		}
		names := map[string]*zip.File{}
		for _, f := range zr.File {
			names[f.Name] = f
		}
		if names["cerere_revendicare.docx"] == nil || names["linii.csv"] == nil {
			t.Fatal(names)
		}
		rc, _ := names["00_CITESTE_NU_A_FOST_DEPUS.txt"].Open()
		cover, _ := io.ReadAll(rc)
		if !strings.Contains(string(cover), "NU a fost depus") {
			t.Fatal(string(cover))
		}

		writerID := claim["work"].(map[string]any)["writers"].([]any)[0].(map[string]any)["id"]
		link := c.must("POST", fmt.Sprintf("/claims/%v/confirmations", claim["id"]), h, map[string]any{"writer_id": writerID})
		if !strings.HasPrefix(link["qr_svg"].(string), "<svg") || !strings.Contains(link["url"].(string), "/c/") {
			t.Fatal(link)
		}
		tok := link["token"].(string)
		pub := c.must("GET", "/confirm/"+tok, "", nil)
		if pub["work_title"] == "" || pub["answered"] != false {
			t.Fatal(pub)
		}
		c.must("POST", "/confirm/"+tok, "", map[string]any{"outcome": "DA", "share_ok": true})
		if st, _, _ := c.do("POST", "/confirm/"+tok, "", map[string]any{"outcome": "NU"}); st != 409 {
			t.Fatal("answered twice")
		}
		if st, _, _ := c.do("GET", "/confirm/garbage", "", nil); st != 404 {
			t.Fatal("garbage token")
		}
	})

	t.Run("isolation and manager", func(t *testing.T) {
		hp, ha, hm := c.login("editura@regasit.local"), c.login("autor@regasit.local"), c.login("manager@regasit.local")
		wid := items(c.must("GET", "/catalog/works", hp, nil))[0]["id"]
		if st, _, _ := c.do("GET", fmt.Sprintf("/catalog/works/%v", wid), ha, nil); st != 404 {
			t.Fatal("cross-account read")
		}
		aid := items(c.must("GET", "/roster", hm, nil))[0]["id"]
		c.must("POST", fmt.Sprintf("/catalog/works?author_id=%v", aid), hm, map[string]any{"title": "Cântec nou",
			"writers": []any{map[string]any{"last_name": "Ionescu", "first_name": "Ana", "role": "CA", "pr_share": 100}}})
		if num(c.must("GET", fmt.Sprintf("/catalog/works?author_id=%v", aid), hm, nil)["total"]) != 1 {
			t.Fatal("author works")
		}
		if num(c.must("GET", "/catalog/works", hm, nil)["total"]) != 0 {
			t.Fatal("manager own works")
		}
		pubAcc := c.must("GET", "/me", hp, nil)["account"].(map[string]any)["id"]
		if st, _, _ := c.do("GET", fmt.Sprintf("/catalog/works?author_id=%v", pubAcc), hm, nil); st != 403 {
			t.Fatal("foreign author_id")
		}
		if st, _, _ := c.do("GET", "/roster", hp, nil); st != 403 {
			t.Fatal("roster for publisher")
		}
	})

	t.Run("validator and admin", func(t *testing.T) {
		h := c.login("editura@regasit.local")
		r := c.must("POST", "/validate", h, map[string]any{"title": "Test", "iswc": "T-034524680-2",
			"writers": []any{map[string]any{"last_name": "A", "role": "CA", "pr_share": 50},
				map[string]any{"last_name": "B", "role": "CA", "pr_share": 49.5}}})
		codes := map[string]bool{}
		for _, x := range r["results"].([]any) {
			codes[x.(map[string]any)["rule_code"].(string)] = true
		}
		if !codes["ID_ISWC"] || !codes["S1"] {
			t.Fatal(codes)
		}
		c.must("GET", "/validate/catalog", h, nil)
		if num(c.must("GET", "/admin/users", h, nil)["total"]) < 1 {
			t.Fatal("users")
		}
		if num(c.must("PUT", "/admin/settings", h, map[string]any{"strong_min": 12})["strong_min"]) != 12 {
			t.Fatal("settings")
		}
		if st, _, _ := c.do("PUT", "/admin/settings", h, map[string]any{"review_min": 20}); st != 422 {
			t.Fatal("bad thresholds accepted")
		}
		if num(c.must("GET", "/admin/users", c.login("admin@regasit.local"), nil)["total"]) < 4 {
			t.Fatal("superuser users")
		}
		if st, _, _ := c.do("GET", "/admin/users", c.login("autor@regasit.local"), nil); st != 200 {
			t.Fatal("account admin")
		}
	})

	t.Run("gdpr export and delete", func(t *testing.T) {
		h := c.login("editura@regasit.local")
		ex := c.must("GET", "/me/export", h, nil)
		acc := ex["accounts"].([]any)[0].(map[string]any)
		if len(acc["works"].([]any)) != 40 || len(acc["decisions"].([]any)) == 0 || len(acc["claims"].([]any)) == 0 {
			t.Fatal("export incomplete", len(acc["works"].([]any)), len(acc["decisions"].([]any)), len(acc["claims"].([]any)))
		}
		if a0 := acc["decisions"].([]any)[0].(map[string]any)["actor"]; a0 != "Editor Demo <editura@regasit.local>" {
			t.Fatal("actor display", a0)
		}
		// a second admin's account: deleting a non-last admin keeps the account
		c.must("POST", "/admin/users", h, map[string]any{"name": "Coleg", "email": "coleg@regasit.local",
			"password": "parola-coleg", "role": "admin"})
		hc := c.must("POST", "/auth/login", "", map[string]any{"email": "coleg@regasit.local", "password": "parola-coleg"})["token"].(string)
		if st, _, raw := c.do("DELETE", "/me", hc, nil); st != 204 {
			t.Fatal(st, string(raw))
		}
		if st, _, _ := c.do("GET", "/me", hc, nil); st != 401 {
			t.Fatal("deleted user still authenticated")
		}
		if num(c.must("GET", "/catalog/works", h, nil)["total"]) != 40 {
			t.Fatal("account data lost")
		}
		// a manager (last admin) takes the account and its authors with it
		hm := c.login("manager@regasit.local")
		aid := items(c.must("GET", "/roster", hm, nil))[0]["id"]
		if st, _, _ := c.do("DELETE", "/me", hm, nil); st != 204 {
			t.Fatal("manager delete")
		}
		if st, _, _ := c.do("POST", "/auth/login", "", map[string]any{"email": "manager@regasit.local", "password": SeedPassword()}); st != 401 {
			t.Fatal("manager login after delete")
		}
		var n int
		_ = c.app.DB.QueryRow("SELECT count(*) FROM accounts WHERE id=?", aid).Scan(&n)
		if n != 0 {
			t.Fatal("roster author not deleted")
		}
		_ = c.app.DB.QueryRow("SELECT count(*) FROM works WHERE account_id=?", aid).Scan(&n)
		if n != 0 {
			t.Fatal("roster works not deleted")
		}
		// last admin of the publisher: everything goes; other chains still verify
		if st, _, _ := c.do("DELETE", "/me", h, nil); st != 204 {
			t.Fatal("publisher delete")
		}
		for _, tbl := range []string{"works", "sources", "lines", "groups_", "decision_events", "claims", "confirmations", "runs"} {
			_ = c.app.DB.QueryRow("SELECT count(*) FROM " + tbl).Scan(&n)
			if n != 0 {
				t.Fatalf("%s has %d rows left", tbl, n)
			}
		}
		v := c.must("GET", "/admin/audit/verify", c.login("admin@regasit.local"), nil)
		if v["ok"] != true {
			t.Fatal(v)
		}
	})

	t.Run("cors", func(t *testing.T) {
		req, _ := http.NewRequest("OPTIONS", c.srv.URL+Prefix+"/me", nil)
		req.Header.Set("Origin", "http://localhost:3000")
		req.Header.Set("Access-Control-Request-Headers", "authorization")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != 204 || resp.Header.Get("Access-Control-Allow-Origin") != "http://localhost:3000" {
			t.Fatal(resp.Status, resp.Header)
		}
	})
}

func TestNoCurrency(t *testing.T) {
	pat := regexp.MustCompile(`\b(lei|RON|EUR)\b|€`)
	files, _ := filepath.Glob("*.go")
	for _, f := range files {
		b, _ := os.ReadFile(f)
		if strings.HasSuffix(f, "_test.go") {
			continue
		}
		if pat.Match(b) {
			t.Fatal(f)
		}
	}
}

func TestRateLimit(t *testing.T) {
	l := newLimiter(3, time.Minute)
	for i := 0; i < 3; i++ {
		if !l.allow("1.2.3.4") {
			t.Fatal("blocked early")
		}
	}
	if l.allow("1.2.3.4") {
		t.Fatal("not blocked")
	}
	if !l.allow("5.6.7.8") {
		t.Fatal("other client blocked")
	}
}
