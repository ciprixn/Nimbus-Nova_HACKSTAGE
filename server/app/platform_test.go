package app

import (
	"fmt"
	"strings"
	"testing"
)

func TestPlatform(t *testing.T) {
	c := newTC(t)
	admin := c.login("admin@regasit.local")
	member := c.login("editura@regasit.local")
	other := c.login("autor@regasit.local")
	const base = "/admin/platform/"
	check := func(status int, method, path, token string, body any) {
		t.Helper()
		if st, _, _ := c.do(method, path, token, body); st != status {
			t.Fatalf("%s %s got %d expected %d", method, path, st, status)
		}
	}
	check(401, "GET", base+"overview", "", nil)
	check(403, "GET", base+"overview", member, nil)
	check(403, "POST", base+"ledger", member, nil)
	check(403, "PUT", base+"accounts/1", member, nil)
	check(403, "POST", base+"users/1", member, nil)
	check(403, "PUT", base+"tickets/1", member, nil)
	check(403, "POST", base+"users/1", admin, map[string]any{"action": "revoke"})
	for k := range platformViews {
		path := base + "records/" + k
		check(403, "GET", path, member, nil)
		m := c.must("GET", path+"?q=test&page_size=2", admin, nil)
		if num(m["page_size"]) != 2 {
			t.Fatal(k)
		}
	}
	c.must("POST", "/support", member, map[string]string{"subject": "Test", "message": "Help"})
	if len(items(c.must("GET", "/support", other, nil))) != 0 {
		t.Fatal("cross-account ticket")
	}
	c.must("PUT", base+"tickets/1", admin, map[string]string{"answer": "Resolved", "status": "answered"})
	if items(c.must("GET", "/support", member, nil))[0]["answer"] != "Resolved" {
		t.Fatal("ticket answer")
	}
	entry := map[string]any{"day": "2025-01-01", "amount": 5900, "reference": "TEST-1"}
	c.must("POST", base+"ledger", admin, entry)
	check(409, "POST", base+"ledger", admin, entry)
	entry["reference"] = "TEST-2"
	entry["amount"] = -900
	c.must("POST", base+"ledger", admin, entry)
	m := c.must("GET", base+"overview", admin, nil)
	stats := m["stats"].(map[string]any)
	if num(stats["gross"]) != 5900 || num(stats["refunds"]) != 900 || len(m["daily"].([]any)) != 30 {
		t.Fatal(stats)
	}
	u := items(c.must("GET", base+"records/users?q=editura&filter=active", admin, nil))[0]
	id := fmt.Sprint(u["id"])
	aid := fmt.Sprint(u["account_id"])
	c.must("PUT", base+"accounts/"+aid, admin, map[string]int{"Review": 1, "Strong": 11})
	if num(c.must("GET", "/admin/settings", member, nil)["strong_min"]) != 11 {
		t.Fatal("wrong thresholds")
	}
	c.must("POST", base+"users/"+id, admin, map[string]string{"action": "revoke"})
	check(401, "GET", "/me", member, nil)
	member = c.login("editura@regasit.local")
	c.must("PATCH", "/admin/users/"+id, admin, map[string]bool{"active": false})
	c.must("PATCH", "/admin/users/"+id, admin, map[string]bool{"active": true})
	check(401, "GET", "/me", member, nil)
	c.do("GET", "/confirm/private-value?test=private-value", "", nil)
	for _, view := range []string{"requests", "operations", "users", "sessions", "confirmations"} {
		raw := js(c.must("GET", base+"records/"+view, admin, nil))
		for _, secret := range []string{"private-value", admin, "password_hash", "digest", "nonce"} {
			if strings.Contains(raw, secret) {
				t.Fatal(view, "private field logged")
			}
		}
	}
	c.must("POST", "/auth/logout", admin, nil)
	check(401, "GET", base+"overview", admin, nil)
}
