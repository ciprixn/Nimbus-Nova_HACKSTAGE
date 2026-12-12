package app

// Reading a catalogue file as people actually have it: the CSV template, a
// CSV saved by Excel on a Romanian Windows (";" or tab, Windows-1250 or
// UTF-16), Romanian or English headers, one line per writer or one line per
// work with all writers in a cell, or an .xlsx workbook (first sheet).
//
// Nothing here guesses data. A whole name that the file does not split is
// kept whole in last_name, the same convention as the demo catalogue.

import (
	"archive/zip"
	"bytes"
	"crypto/sha1"
	"encoding/csv"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

const (
	maxCatalogRows  = 200000
	maxCatalogCols  = 256      // a catalogue has a dozen columns; cells further right are ignored
	maxCatalogCells = 2000000  // bounds memory whatever the sheet claims
	maxSheetBytes   = 64 << 20 // uncompressed size of one workbook part
	headerSearchTop = 15       // the header may sit under a title block
)

var cp1250 = [128]rune{
	0x20AC, 0xFFFD, 0x201A, 0xFFFD, 0x201E, 0x2026, 0x2020, 0x2021,
	0xFFFD, 0x2030, 0x0160, 0x2039, 0x015A, 0x0164, 0x017D, 0x0179,
	0xFFFD, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014,
	0xFFFD, 0x2122, 0x0161, 0x203A, 0x015B, 0x0165, 0x017E, 0x017A,
	0x00A0, 0x02C7, 0x02D8, 0x0141, 0x00A4, 0x0104, 0x00A6, 0x00A7,
	0x00A8, 0x00A9, 0x015E, 0x00AB, 0x00AC, 0x00AD, 0x00AE, 0x017B,
	0x00B0, 0x00B1, 0x02DB, 0x0142, 0x00B4, 0x00B5, 0x00B6, 0x00B7,
	0x00B8, 0x0105, 0x015F, 0x00BB, 0x013D, 0x02DD, 0x013E, 0x017C,
	0x0154, 0x00C1, 0x00C2, 0x0102, 0x00C4, 0x0139, 0x0106, 0x00C7,
	0x010C, 0x00C9, 0x0118, 0x00CB, 0x011A, 0x00CD, 0x00CE, 0x010E,
	0x0110, 0x0143, 0x0147, 0x00D3, 0x00D4, 0x0150, 0x00D6, 0x00D7,
	0x0158, 0x016E, 0x00DA, 0x0170, 0x00DC, 0x00DD, 0x0162, 0x00DF,
	0x0155, 0x00E1, 0x00E2, 0x0103, 0x00E4, 0x013A, 0x0107, 0x00E7,
	0x010D, 0x00E9, 0x0119, 0x00EB, 0x011B, 0x00ED, 0x00EE, 0x010F,
	0x0111, 0x0144, 0x0148, 0x00F3, 0x00F4, 0x0151, 0x00F6, 0x00F7,
	0x0159, 0x016F, 0x00FA, 0x0171, 0x00FC, 0x00FD, 0x0163, 0x02D9,
}

// decodeText returns the file as UTF-8 and, when it had to assume a legacy
// code page, a note for the user.
func decodeText(data []byte) (string, string) {
	switch {
	case bytes.HasPrefix(data, []byte("\xef\xbb\xbf")):
		data = data[3:]
	case bytes.HasPrefix(data, []byte("\xff\xfe")):
		return decodeUTF16(data[2:], false), ""
	case bytes.HasPrefix(data, []byte("\xfe\xff")):
		return decodeUTF16(data[2:], true), ""
	}
	head := data
	if len(head) > 400 {
		head = head[:400]
	}
	if bytes.IndexByte(head, 0) >= 0 { // UTF-16 without a byte-order mark
		return decodeUTF16(data, len(head) > 1 && head[0] == 0), ""
	}
	if utf8.Valid(data) {
		return string(data), ""
	}
	var b strings.Builder
	b.Grow(len(data) + len(data)/8)
	for _, c := range data {
		if c < 0x80 {
			b.WriteByte(c)
		} else {
			b.WriteRune(cp1250[c-0x80])
		}
	}
	return b.String(), "Fișierul nu era în UTF-8 și a fost citit ca Windows-1250. Verifică diacriticele în catalog."
}

func decodeUTF16(data []byte, bigEndian bool) string {
	u := make([]uint16, 0, len(data)/2)
	for i := 0; i+1 < len(data); i += 2 {
		if bigEndian {
			u = append(u, uint16(data[i])<<8|uint16(data[i+1]))
		} else {
			u = append(u, uint16(data[i+1])<<8|uint16(data[i]))
		}
	}
	return string(utf16.Decode(u))
}

// detectDelimiter picks the separator used on the first lines, ignoring
// quoted text. Excel's "sep=;" first line is honoured and removed.
func detectDelimiter(text string) (rune, string) {
	if strings.HasPrefix(strings.ToLower(text), "sep=") && len(text) > 4 {
		d := rune(text[4])
		if i := strings.IndexByte(text, '\n'); i >= 0 {
			return d, text[i+1:]
		}
	}
	counts := map[rune]int{}
	lines, inQuote := 0, false
	for _, c := range text {
		if c == '"' {
			inQuote = !inQuote
			continue
		}
		if inQuote {
			continue
		}
		if c == ';' || c == ',' || c == '\t' {
			counts[c]++
		}
		if c == '\n' {
			if lines++; lines >= 20 {
				break
			}
		}
	}
	best := ','
	for _, d := range []rune{';', '\t'} {
		if counts[d] > counts[best] {
			best = d
		}
	}
	return best, text
}

func readDelimited(data []byte) ([][]string, []string, error) {
	text, note := decodeText(data)
	delim, text := detectDelimiter(text)
	cr := csv.NewReader(strings.NewReader(text))
	cr.Comma = delim
	cr.FieldsPerRecord = -1
	cr.LazyQuotes = true
	var rows [][]string
	for {
		rec, err := cr.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, nil, fail(422, "bad_csv", fmt.Sprintf("CSV invalid la rândul %d.", len(rows)+1))
		}
		if rows = append(rows, rec); len(rows) > maxCatalogRows {
			return nil, nil, tooManyRows()
		}
	}
	var warnings []string
	if note != "" {
		warnings = append(warnings, note)
	}
	return rows, warnings, nil
}

func tooManyRows() error {
	return fail(422, "bad_file", fmt.Sprintf("Fișierul are peste %d rânduri. Împarte-l în mai multe fișiere.", maxCatalogRows))
}

// --- .xlsx -----------------------------------------------------------------

func badExcel() error {
	return fail(422, "bad_file", "Fișierul Excel nu poate fi citit. Salvează-l din nou ca .xlsx sau ca CSV.")
}

func readXLSX(data []byte) ([][]string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, badExcel()
	}
	part := func(name string) ([]byte, error) {
		for _, f := range zr.File {
			if f.Name != name {
				continue
			}
			rc, err := f.Open()
			if err != nil {
				return nil, badExcel()
			}
			defer rc.Close()
			b, err := io.ReadAll(io.LimitReader(rc, maxSheetBytes+1))
			if err != nil {
				return nil, badExcel()
			}
			if len(b) > maxSheetBytes {
				return nil, fail(422, "bad_file", "Fișierul Excel este prea mare.")
			}
			return b, nil
		}
		return nil, nil
	}
	wb, err := part("xl/workbook.xml")
	if err != nil {
		return nil, err
	}
	if wb == nil {
		return nil, fail(422, "bad_file", "Fișierul nu este un registru Excel (.xlsx). Catalogul trebuie să fie CSV sau .xlsx.")
	}
	sheetPath := "xl/worksheets/sheet1.xml"
	if rid := firstSheetRelID(wb); rid != "" {
		rels, err := part("xl/_rels/workbook.xml.rels")
		if err != nil {
			return nil, err
		}
		if t := relTarget(rels, rid); t != "" {
			if strings.HasPrefix(t, "/") {
				sheetPath = strings.TrimPrefix(t, "/")
			} else {
				sheetPath = "xl/" + t
			}
		}
	}
	sst, err := part("xl/sharedStrings.xml")
	if err != nil {
		return nil, err
	}
	shared, err := sharedStrings(sst)
	if err != nil {
		return nil, badExcel()
	}
	sheet, err := part(sheetPath)
	if err != nil {
		return nil, err
	}
	if sheet == nil {
		return nil, badExcel()
	}
	return sheetRows(sheet, shared)
}

func attr(se xml.StartElement, local string, namespaced bool) string {
	for _, a := range se.Attr {
		if a.Name.Local == local && (a.Name.Space != "") == namespaced {
			return a.Value
		}
	}
	return ""
}

func firstSheetRelID(workbook []byte) string {
	d := xml.NewDecoder(bytes.NewReader(workbook))
	for {
		tok, err := d.Token()
		if err != nil {
			return ""
		}
		if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "sheet" {
			return attr(se, "id", true)
		}
	}
}

func relTarget(rels []byte, id string) string {
	d := xml.NewDecoder(bytes.NewReader(rels))
	for {
		tok, err := d.Token()
		if err != nil {
			return ""
		}
		if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "Relationship" && attr(se, "Id", false) == id {
			return attr(se, "Target", false)
		}
	}
}

// sharedStrings reads every <si>, joining rich-text runs and skipping
// phonetic guides.
func sharedStrings(data []byte) ([]string, error) {
	var out []string
	if data == nil {
		return out, nil
	}
	d := xml.NewDecoder(bytes.NewReader(data))
	var cur strings.Builder
	inSI, inT, phonetic := false, false, 0
	for {
		tok, err := d.Token()
		if err == io.EOF {
			return out, nil
		}
		if err != nil {
			return nil, err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "si":
				inSI = true
				cur.Reset()
			case "rPh":
				phonetic++
			case "t":
				inT = inSI && phonetic == 0
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "si":
				inSI = false
				out = append(out, cur.String())
			case "rPh":
				phonetic--
			case "t":
				inT = false
			}
		case xml.CharData:
			if inT {
				cur.Write(t)
			}
		}
	}
}

func colIndex(ref string) int {
	n := 0
	for _, c := range ref {
		switch {
		case c >= 'A' && c <= 'Z':
			n = n*26 + int(c-'A') + 1
		case c >= 'a' && c <= 'z':
			n = n*26 + int(c-'a') + 1
		default:
			return n - 1
		}
	}
	return n - 1
}

// plainNumber writes a numeric cell the way a person typed it: no exponent
// and no binary rounding noise.
func plainNumber(v string) string {
	if !strings.ContainsAny(v, ".eE") {
		return v
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil {
		return v
	}
	f, _ = strconv.ParseFloat(strconv.FormatFloat(f, 'g', 15, 64), 64)
	return strconv.FormatFloat(f, 'f', -1, 64)
}

func sheetRows(sheet []byte, shared []string) ([][]string, error) {
	d := xml.NewDecoder(bytes.NewReader(sheet))
	var rows [][]string
	var row []string
	var val strings.Builder
	col, ctype, inV, inIS, cells := -1, "", false, false, 0
	for {
		tok, err := d.Token()
		if err == io.EOF {
			return rows, nil
		}
		if err != nil {
			return nil, badExcel()
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "row":
				row, col = nil, -1
			case "c":
				if i := colIndex(attr(t, "r", false)); i >= 0 {
					col = i
				} else {
					col++
				}
				ctype = attr(t, "t", false)
				val.Reset()
			case "v":
				inV = true
			case "is":
				inIS = true
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "v":
				inV = false
			case "is":
				inIS = false
			case "c":
				s := strings.TrimSpace(val.String())
				switch ctype {
				case "s":
					s = ""
					if i, err := strconv.Atoi(strings.TrimSpace(val.String())); err == nil && i >= 0 && i < len(shared) {
						s = shared[i]
					}
				case "", "n":
					s = plainNumber(s)
				}
				// A cell far to the right would make every row allocate up to
				// that column, so it is dropped instead of padded to.
				if col >= maxCatalogCols || s == "" {
					continue
				}
				if cells++; cells > maxCatalogCells {
					return nil, fail(422, "bad_file", "Fișierul Excel are prea multe celule completate. Păstrează doar foaia cu catalogul.")
				}
				for len(row) <= col {
					row = append(row, "")
				}
				row[col] = s
			case "row":
				if rows = append(rows, row); len(rows) > maxCatalogRows {
					return nil, tooManyRows()
				}
			}
		case xml.CharData:
			if inV || inIS {
				val.Write(t)
			}
		}
	}
}

// --- headers ---------------------------------------------------------------

var headerFold = strings.NewReplacer("ă", "a", "â", "a", "î", "i", "ș", "s", "ş", "s", "ț", "t", "ţ", "t",
	"á", "a", "é", "e", "í", "i", "ó", "o", "ö", "o", "ő", "o", "ú", "u", "ü", "u", "ű", "u")

// normHeader lower-cases, drops diacritics and punctuation: "Cotă (%)" -> "cota".
func normHeader(s string) string {
	s = headerFold.Replace(strings.ToLower(strings.TrimSpace(s)))
	var b strings.Builder
	space := false
	for _, c := range s {
		if (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') {
			if space && b.Len() > 0 {
				b.WriteByte(' ')
			}
			space = false
			b.WriteRune(c)
		} else {
			space = true
		}
	}
	return b.String()
}

// headerAlias maps a normalised header to a template column. A value that
// starts with "writers" is a cell holding one or more whole names; the part
// after ":" is the role that the column itself states.
var headerAlias = map[string]string{}

func init() {
	for col, names := range map[string][]string{
		"work_no": {"work no", "work number", "work id", "cod", "cod opera", "cod intern", "cod lucrare", "nr", "nr crt",
			"numar", "id", "id opera"},
		"title": {"title", "work title", "song title", "titlu", "titlul", "titlu opera", "titlul operei", "titlu piesa",
			"denumire", "denumire opera", "opera", "piesa", "nume piesa", "nume opera"},
		"alt_titles": {"alt titles", "alt title", "alternative titles", "alternative title", "aka", "titlu alternativ",
			"titluri alternative", "alte titluri"},
		"iswc":              {"iswc", "cod iswc"},
		"writer_last_name":  {"writer last name", "last name", "surname", "nume", "nume autor", "nume de familie"},
		"writer_first_name": {"writer first name", "first name", "given name", "prenume", "prenume autor"},
		"writer_role":       {"writer role", "role", "rol", "calitate"},
		"writer_ipi":        {"writer ipi", "ipi", "ipi name number", "ipi number", "cae", "cae ipi", "ipi cae", "cod ipi"},
		"pr_share":          {"pr share", "share", "shares", "cota", "cota pr", "cota parte", "procent", "procentaj"},
		"performers": {"performers", "performer", "artist", "artists", "artisti", "interpret", "interpreti",
			"interpretat de"},
		"label": {"label", "casa de discuri", "producator", "editor fonograme"},
		"nota":  {"nota", "note", "notes", "observatii", "comentarii"},
		"writers": {"writers", "writer", "authors", "author", "autor", "autori", "autor compozitor", "autori compozitori",
			"compozitor textier", "compozitori textieri", "creatori", "titulari"},
		"writers:C": {"composer", "composers", "compozitor", "compozitori", "muzica", "autor muzica", "autori muzica"},
		"writers:A": {"lyricist", "lyricists", "textier", "textieri", "text", "versuri", "autor text", "autori text",
			"autor versuri"},
	} {
		for _, n := range names {
			headerAlias[n] = col
		}
	}
}

type catalogLayout struct {
	cols    map[string]int // template column -> index
	writers []writerCol    // whole-name cells
}

type writerCol struct {
	idx  int
	role string
}

func readLayout(header []string) catalogLayout {
	l := catalogLayout{cols: map[string]int{}}
	for i, h := range header {
		col, ok := headerAlias[normHeader(h)]
		if !ok {
			continue
		}
		if strings.HasPrefix(col, "writers") {
			l.writers = append(l.writers, writerCol{i, strings.TrimPrefix(strings.TrimPrefix(col, "writers"), ":")})
		} else if _, dup := l.cols[col]; !dup {
			l.cols[col] = i
		}
	}
	return l
}

func (l catalogLayout) has(c string) bool { _, ok := l.cols[c]; return ok }

func (l catalogLayout) usable() bool {
	return l.has("title") && (l.has("writer_last_name") || len(l.writers) > 0)
}

// --- writers in one cell ---------------------------------------------------

var (
	roleSuffix  = regexp.MustCompile(`(?i)\s*[\(\[]\s*(CA|C|A|AR|AD|SA|SR|TR)\s*[\)\]]\s*$`)
	shareSuffix = regexp.MustCompile(`\s*[\(\[]?\s*(\d{1,3}(?:[.,]\d+)?)\s*%\s*[\)\]]?\s*$`)
	nameSplit   = regexp.MustCompile(`\s*[|;/&\n\r]+\s*`)
)

func oneToken(s string) bool { return s != "" && !strings.ContainsAny(s, " \t") }

// splitWriters reads a cell such as "Ion Popescu; Maria Ionescu (A) 50%".
// ambiguous is set for "Popescu, Ion", which is read as one person.
func splitWriters(cell, role string) (out []WriterJ, ambiguous bool) {
	cell = strings.TrimSpace(cell)
	if cell == "" {
		return nil, false
	}
	var parts []string
	if nameSplit.MatchString(cell) {
		parts = nameSplit.Split(cell, -1)
	} else if c := strings.Split(cell, ","); len(c) == 2 && oneToken(strings.TrimSpace(c[0])) && oneToken(strings.TrimSpace(c[1])) {
		parts, ambiguous = []string{cell}, true
	} else {
		parts = c
	}
	for _, p := range parts {
		w := WriterJ{Role: role}
		if m := shareSuffix.FindStringSubmatch(p); m != nil {
			if v, err := strconv.ParseFloat(strings.ReplaceAll(m[1], ",", "."), 64); err == nil {
				w.PRShare = &v
			}
			p = p[:len(p)-len(m[0])]
		}
		if m := roleSuffix.FindStringSubmatch(p); m != nil {
			w.Role = strings.ToUpper(m[1])
			p = p[:len(p)-len(m[0])]
		}
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		if c := strings.Split(p, ","); len(c) == 2 && strings.TrimSpace(c[0]) != "" && strings.TrimSpace(c[1]) != "" {
			w.LastName, w.FirstName = strings.TrimSpace(c[0]), strings.TrimSpace(c[1])
		} else {
			w.LastName = p
		}
		out = append(out, w)
	}
	return out, ambiguous
}

// --- rows -> works ---------------------------------------------------------

// ParseCatalog turns an uploaded catalogue file into works, in file order.
func ParseCatalog(data []byte) ([]WorkJ, []string, error) {
	var rows [][]string
	var warnings []string
	var err error
	switch {
	case bytes.HasPrefix(data, []byte("PK\x03\x04")):
		rows, err = readXLSX(data)
	case bytes.HasPrefix(data, []byte("\xd0\xcf\x11\xe0")):
		err = fail(422, "bad_file", "Fișierele Excel vechi (.xls) nu sunt acceptate. Salvează fișierul ca .xlsx sau ca CSV.")
	case bytes.HasPrefix(data, []byte("%PDF")):
		err = fail(422, "bad_file", "Acesta este un PDF. Listele UCMR-ADA se încarcă la „Liste”; catalogul trebuie să fie CSV sau Excel (.xlsx).")
	default:
		rows, warnings, err = readDelimited(data)
	}
	if err != nil {
		return nil, nil, err
	}
	for i := range rows {
		for j := range rows[i] {
			rows[i][j] = strings.TrimSpace(rows[i][j])
		}
	}
	head := -1
	var l catalogLayout
	for i := 0; i < len(rows) && i < headerSearchTop; i++ {
		if c := readLayout(rows[i]); c.usable() {
			head, l = i, c
			break
		}
	}
	if head < 0 {
		if len(rows) == 0 {
			return nil, nil, fail(422, "bad_columns", "Fișierul este gol sau invalid.")
		}
		first := catalogLayout{cols: map[string]int{}}
		for i := 0; i < len(rows) && i < headerSearchTop; i++ {
			if c := readLayout(rows[i]); len(c.cols)+len(c.writers) > len(first.cols)+len(first.writers) {
				first = c
			}
		}
		if !first.has("title") {
			return nil, nil, fail(422, "bad_columns", "Nu găsesc coloana cu titlul operei (Titlu, Title sau Denumire). Descarcă șablonul pentru formatul acceptat.")
		}
		return nil, nil, fail(422, "bad_columns", "Nu găsesc coloana cu autorii (Autor, Compozitor, Textier sau Nume și Prenume). Fără autori nu se poate face potrivirea.")
	}
	get := func(rec []string, c string) string {
		if i, ok := l.cols[c]; ok && i < len(rec) {
			return rec[i]
		}
		return ""
	}
	hasNo := l.has("work_no")
	if !hasNo {
		warnings = append(warnings, "Fișierul nu are coloană cu codul operei; codurile AUTO-… au fost generate din titlu și autori.")
	}
	var works []*WorkJ
	byNo := map[string]*WorkJ{}
	var cur *WorkJ
	for i := head + 1; i < len(rows); i++ {
		rec, n := rows[i], i+1
		if strings.Join(rec, "") == "" {
			continue
		}
		title := get(rec, "title")
		if hasNo {
			no := get(rec, "work_no")
			if no == "" {
				warnings = append(warnings, fmt.Sprintf("rândul %d: lipsește codul operei, ignorat", n))
				continue
			}
			if cur = byNo[no]; cur == nil {
				if title == "" {
					warnings = append(warnings, fmt.Sprintf("rândul %d: lucrarea %s nu are titlu", n, no))
				}
				cur = &WorkJ{WorkNo: no}
				byNo[no] = cur
				works = append(works, cur)
			} else {
				title = ""
			}
		} else {
			// One line per writer repeats the title or leaves it empty.
			same := cur != nil && (title == "" || (l.has("writer_last_name") && normHeader(title) == normHeader(cur.Title)))
			if !same {
				if title == "" {
					warnings = append(warnings, fmt.Sprintf("rândul %d: fără titlu, ignorat", n))
					continue
				}
				cur = &WorkJ{}
				works = append(works, cur)
			} else {
				title = ""
			}
		}
		if title != "" || cur.Title == "" && cur.WorkNo != "" && len(cur.Writers) == 0 && cur.ISWC == "" {
			cur.Title = title
			cur.AltTitles = multi(get(rec, "alt_titles"))
			cur.ISWC = get(rec, "iswc")
			cur.Performers = multi(get(rec, "performers"))
			cur.Label = get(rec, "label")
			cur.Nota = get(rec, "nota")
		}
		var added []WriterJ
		if ln := get(rec, "writer_last_name"); ln != "" {
			added = append(added, WriterJ{LastName: ln, FirstName: get(rec, "writer_first_name")})
		}
		for _, wc := range l.writers {
			if wc.idx >= len(rec) {
				continue
			}
			ws, ambiguous := splitWriters(rec[wc.idx], wc.role)
			if ambiguous {
				warnings = append(warnings, fmt.Sprintf("rândul %d: „%s” a fost citit ca un singur autor (nume, prenume)", n, rec[wc.idx]))
			}
			added = append(added, ws...)
		}
		// Role, IPI and share columns describe the writer only when the line has exactly one.
		if len(added) == 1 {
			w := &added[0]
			if r := get(rec, "writer_role"); r != "" {
				w.Role = r
			}
			w.IPI = get(rec, "writer_ipi")
			if s := strings.TrimSpace(strings.TrimSuffix(get(rec, "pr_share"), "%")); s != "" {
				v, err := strconv.ParseFloat(strings.ReplaceAll(s, ",", "."), 64)
				if err != nil {
					warnings = append(warnings, fmt.Sprintf("rândul %d: pr_share %q nu este un număr", n, s))
				} else {
					w.PRShare = &v
				}
			}
		} else if len(added) > 1 && (get(rec, "writer_ipi") != "" || get(rec, "pr_share") != "") {
			warnings = append(warnings, fmt.Sprintf("rândul %d: IPI și cota nu au fost preluate, pentru că rândul are mai mulți autori", n))
		}
		cur.Writers = append(cur.Writers, added...)
	}
	out := make([]WorkJ, 0, len(works))
	seen := map[string]bool{}
	for _, w := range works {
		if w.WorkNo == "" {
			names := make([]string, 0, len(w.Writers))
			for _, x := range w.Writers {
				names = append(names, normHeader(x.FirstName+" "+x.LastName))
			}
			sort.Strings(names)
			sum := sha1.Sum([]byte(normHeader(w.Title) + "|" + strings.Join(names, "|")))
			w.WorkNo = "AUTO-" + strings.ToUpper(hex.EncodeToString(sum[:4]))
		}
		if seen[w.WorkNo] {
			warnings = append(warnings, fmt.Sprintf("lucrarea „%s” apare de două ori cu aceiași autori; a fost păstrată o singură dată", w.Title))
			continue
		}
		seen[w.WorkNo] = true
		out = append(out, *w)
	}
	return out, warnings, nil
}
