package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"strings"
	"time"
)

// ThresholdsCalibrated mirrors regasit.match.engine.THRESHOLDS_CALIBRATED.
const ThresholdsCalibrated = false

// bridge runs `python -m regasit.bridge args...` with stdin as JSON and
// decodes its JSON stdout into out.
func (a *App) bridge(ctx context.Context, in any, out any, args ...string) error {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, a.Cfg.Python, append([]string{"-m", "regasit.bridge"}, args...)...)
	cmd.Dir = a.Cfg.Root
	cmd.Env = append(os.Environ(), "PYTHONIOENCODING=utf-8")
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		cmd.Stdin = bytes.NewReader(b)
	}
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	runErr := cmd.Run()
	var probe struct {
		Error string `json:"error"`
	}
	_ = json.Unmarshal(stdout.Bytes(), &probe)
	if probe.Error != "" {
		return errors.New(probe.Error)
	}
	if runErr != nil {
		return errors.New(strings.TrimSpace(runErr.Error() + ": " + tail(stderr.String(), 500)))
	}
	return json.Unmarshal(stdout.Bytes(), out)
}

func tail(s string, n int) string {
	if len(s) > n {
		return s[len(s)-n:]
	}
	return s
}

type Check struct {
	Name     string `json:"name"`
	OK       bool   `json:"ok"`
	Blocking bool   `json:"blocking"`
	Detail   string `json:"detail"`
}

type parsedList struct {
	OK     bool    `json:"ok"`
	Code   string  `json:"code"`
	Pages  int     `json:"pages"`
	Kind   string  `json:"kind"`
	Checks []Check `json:"checks"`
	Lines  []struct {
		Raw   map[string]string `json:"raw"`
		Page  int               `json:"page"`
		Flags []string          `json:"flags"`
	} `json:"lines"`
}

type Candidate struct {
	WorkID   int64             `json:"work_id"`
	Total    float64           `json:"total"`
	Band     string            `json:"band"`
	Gates    []string          `json:"gates"`
	Evidence []json.RawMessage `json:"evidence"`
}

type matchedGroup struct {
	Title         string      `json:"title"`
	Writers       []string    `json:"writers"`
	Performers    []string    `json:"performers"`
	Kind          string      `json:"kind"`
	LineIDs       []int64     `json:"line_ids"`
	UsageUnits    float64     `json:"usage_units"`
	UsageIndex    int         `json:"usage_index"`
	Flags         []string    `json:"flags"`
	Candidates    []Candidate `json:"candidates"`
	PerformerOnly int         `json:"performer_only"`
}

type matchResult struct {
	Groups               []matchedGroup `json:"groups"`
	Lines                int            `json:"lines"`
	LinesInsufficient    int            `json:"lines_insufficient"`
	PerformerOnlyRefused int            `json:"performer_only_refused"`
}

type ValidationResult struct {
	RuleCode  string `json:"rule_code"`
	Severity  string `json:"severity"`
	Field     string `json:"field"`
	MessageRO string `json:"message_ro"`
	WorkID    *int64 `json:"work_id,omitempty"`
}
