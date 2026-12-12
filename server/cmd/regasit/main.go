// Command regasit runs the Repertus API server.
//
//	regasit serve [-addr :8000]   (default)
//	regasit seed                  demo users + demo catalogue
package main

import (
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"regexp"
	"time"

	"regasit/server/app"
)

func main() {
	cmd := "serve"
	args := os.Args[1:]
	if len(args) > 0 && (args[0] == "serve" || args[0] == "seed") {
		cmd, args = args[0], args[1:]
	}
	fs := flag.NewFlagSet(cmd, flag.ExitOnError)
	addr := fs.String("addr", envOr("REGASIT_ADDR", "127.0.0.1:8000"), "listen address")
	_ = fs.Parse(args)

	a, err := app.New(app.ConfigFromEnv())
	if err != nil {
		log.Fatal(err)
	}
	switch cmd {
	case "seed":
		msg, err := a.Seed()
		if err != nil {
			log.Fatal(err)
		}
		fmt.Println(msg)
	default:
		log.Printf("regasit API on http://%s%s (root %s, python %s)", *addr, app.Prefix, a.Cfg.Root, a.Cfg.Python)
		srv := &http.Server{Addr: *addr, Handler: logRequests(a), ReadHeaderTimeout: 10 * time.Second}
		log.Fatal(srv.ListenAndServe())
	}
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

var confirmToken = regexp.MustCompile(`/confirm/[^/]+`)

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(s int) { w.status = s; w.ResponseWriter.WriteHeader(s) }

func logRequests(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t := time.Now()
		sw := &statusWriter{w, 200}
		h.ServeHTTP(sw, r)
		// no IPs; author confirmation tokens are masked
		log.Printf("%s %s %d %s", r.Method, confirmToken.ReplaceAllString(r.URL.Path, "/confirm/***"), sw.status, time.Since(t).Round(time.Millisecond))
	})
}
