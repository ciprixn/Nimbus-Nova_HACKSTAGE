package app

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// limiter is a fixed-window counter per key, kept in memory only (nothing is
// logged or stored). Behind nginx/Cloudflare the client address comes from
// CF-Connecting-IP / X-Real-IP, which only the local proxy can set because
// the server listens on 127.0.0.1.
type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	hits   map[string]*window
}

type window struct {
	start time.Time
	n     int
}

func newLimiter(max int, per time.Duration) *limiter {
	return &limiter{max: max, window: per, hits: map[string]*window{}}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if len(l.hits) > 10000 { // drop stale windows
		for k, w := range l.hits {
			if now.Sub(w.start) > l.window {
				delete(l.hits, k)
			}
		}
	}
	w := l.hits[key]
	if w == nil || now.Sub(w.start) > l.window {
		l.hits[key] = &window{start: now, n: 1}
		return true
	}
	w.n++
	return w.n <= l.max
}

func clientIP(r *http.Request) string {
	for _, h := range []string{"CF-Connecting-IP", "X-Real-IP"} {
		if v := strings.TrimSpace(r.Header.Get(h)); v != "" {
			return v
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (a *App) limit(l *limiter, fn handler) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		if !l.allow(clientIP(r)) {
			w.Header().Set("Retry-After", "60")
			return fail(429, "too_many_requests", "Prea multe încercări. Încearcă din nou peste un minut.")
		}
		return fn(w, r)
	}
}
