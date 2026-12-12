package app

import (
	"archive/zip"
	"bytes"
	"errors"
	"os"
	"strings"
	"testing"
	"unicode/utf16"
)

// All names below are invented.

func toCP1250(t *testing.T, s string) []byte {
	t.Helper()
	var b []byte
	for _, r := range s {
		if r < 0x80 {
			b = append(b, byte(r))
			continue
		}
		found := false
		for i, c := range cp1250 {
			if c == r {
				b, found = append(b, byte(0x80+i)), true
				break
			}
		}
		if !found {
			t.Fatalf("%q is not in Windows-1250", r)
		}
	}
	return b
}

func errCode(err error) string {
	var e *apiError
	if errors.As(err, &e) {
		return e.Code
	}
	return ""
}

func share(w WriterJ) float64 {
	if w.PRShare == nil {
		return -1
	}
	return *w.PRShare
}

func TestParseCatalogTemplate(t *testing.T) {
	data, err := os.ReadFile("../../data/catalog.template.csv")
	if err != nil {
		t.Fatal(err)
	}
	works, warnings, err := ParseCatalog(data)
	if err != nil || len(warnings) != 0 {
		t.Fatalf("err=%v warnings=%v", err, warnings)
	}
	if len(works) != 1 || works[0].WorkNo != "EX0001" || len(works[0].Writers) != 2 || len(works[0].AltTitles) != 2 {
		t.Fatalf("template parsed as %+v", works)
	}
	w := works[0].Writers[0]
	if w.LastName != "Popescu" || w.FirstName != "Ion" || w.Role != "CA" || share(w) != 50 {
		t.Fatalf("first writer %+v", w)
	}
}

// Windows-1250 has only the cedilla forms of s and t; they are kept as the file has them.
func TestParseCatalogExcelRomanianCSV(t *testing.T) {
	src := "Catalog Editura Exemplu;;;;\r\n;;;;\r\n" +
		"Nr. crt.;Titlu;Autor;Interpret;ISWC\r\n" +
		"1;Ţară de piatră;\"Ion Popescu / Maria Ionescu\";Trupa Exemplu;\r\n" +
		"2;Între ape;Ştefan Munteanu;;T-000.000.001-0\r\n"
	works, warnings, err := ParseCatalog(toCP1250(t, src))
	if err != nil {
		t.Fatal(err)
	}
	if len(works) != 2 {
		t.Fatalf("got %d works: %+v", len(works), works)
	}
	if works[0].WorkNo != "1" || works[0].Title != "Ţară de piatră" || len(works[0].Writers) != 2 ||
		works[0].Writers[1].LastName != "Maria Ionescu" || works[0].Performers[0] != "Trupa Exemplu" {
		t.Fatalf("first work %+v", works[0])
	}
	if works[1].Writers[0].LastName != "Ştefan Munteanu" || works[1].ISWC != "T-000.000.001-0" {
		t.Fatalf("second work %+v", works[1])
	}
	if len(warnings) != 1 || !strings.Contains(warnings[0], "Windows-1250") {
		t.Fatalf("warnings %v", warnings)
	}
}

func TestParseCatalogOneLinePerWriterWithoutCode(t *testing.T) {
	src := "Titlu,Nume,Prenume,Rol,Cotă (%),IPI\n" +
		"Drum lung,Popescu,Ion,C,\"50,00\",\n" +
		"Drum lung,Ionescu,Maria,A,50%,\n" +
		"Alt cântec,Munteanu,Ștefan,CA,100,\n" +
		",Georgescu,Ana,A,,\n"
	works, warnings, err := ParseCatalog([]byte(src))
	if err != nil {
		t.Fatal(err)
	}
	if len(works) != 2 || len(works[0].Writers) != 2 || len(works[1].Writers) != 2 {
		t.Fatalf("works %+v", works)
	}
	if share(works[0].Writers[0]) != 50 || share(works[0].Writers[1]) != 50 || works[0].Writers[1].Role != "A" {
		t.Fatalf("writers %+v", works[0].Writers)
	}
	if !strings.HasPrefix(works[0].WorkNo, "AUTO-") || works[0].WorkNo == works[1].WorkNo {
		t.Fatalf("codes %q %q", works[0].WorkNo, works[1].WorkNo)
	}
	again, _, _ := ParseCatalog([]byte(src))
	if again[0].WorkNo != works[0].WorkNo || again[1].WorkNo != works[1].WorkNo {
		t.Fatal("generated codes must be stable between imports")
	}
	if len(warnings) != 1 || !strings.Contains(warnings[0], "AUTO") {
		t.Fatalf("warnings %v", warnings)
	}
}

func TestSplitWriters(t *testing.T) {
	ws, ambiguous := splitWriters("Popescu, Ion", "")
	if len(ws) != 1 || !ambiguous || ws[0].LastName != "Popescu" || ws[0].FirstName != "Ion" {
		t.Fatalf("%+v %v", ws, ambiguous)
	}
	ws, ambiguous = splitWriters("Ion Popescu, Maria Ionescu", "C")
	if len(ws) != 2 || ambiguous || ws[0].LastName != "Ion Popescu" || ws[1].Role != "C" {
		t.Fatalf("%+v %v", ws, ambiguous)
	}
	ws, _ = splitWriters("Ion Popescu (C) 50% | Maria Ionescu (a) 50%", "")
	if len(ws) != 2 || ws[0].Role != "C" || share(ws[0]) != 50 || ws[1].Role != "A" || ws[1].LastName != "Maria Ionescu" {
		t.Fatalf("%+v", ws)
	}
	if ws, _ = splitWriters("  ", ""); len(ws) != 0 {
		t.Fatalf("%+v", ws)
	}
}

func TestParseCatalogSeparateComposerAndLyricist(t *testing.T) {
	src := "Cod\tTitlu operă\tCompozitor\tTextier\tArtist\n" +
		"A1\tDrum lung\tIon Popescu\tMaria Ionescu; Ana Georgescu\tTrupa Exemplu\n"
	u := utf16.Encode([]rune(src))
	data := []byte{0xff, 0xfe}
	for _, c := range u {
		data = append(data, byte(c), byte(c>>8))
	}
	works, warnings, err := ParseCatalog(data)
	if err != nil || len(warnings) != 0 {
		t.Fatalf("err=%v warnings=%v", err, warnings)
	}
	if len(works) != 1 || works[0].WorkNo != "A1" || len(works[0].Writers) != 3 {
		t.Fatalf("works %+v", works)
	}
	if works[0].Writers[0].Role != "C" || works[0].Writers[2].Role != "A" || works[0].Writers[2].LastName != "Ana Georgescu" {
		t.Fatalf("writers %+v", works[0].Writers)
	}
}

func xlsx(t *testing.T, sheet, shared string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, body := range map[string]string{
		"xl/workbook.xml":            `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Catalog" sheetId="7" r:id="rId3"/></sheets></workbook>`,
		"xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="x/worksheet" Target="worksheets/sheet7.xml"/></Relationships>`,
		"xl/sharedStrings.xml":       shared,
		"xl/worksheets/sheet7.xml":   sheet,
	} {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(body))
	}
	zw.Close()
	return buf.Bytes()
}

func TestParseCatalogXLSX(t *testing.T) {
	shared := `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
		`<si><t>Titlu</t></si><si><t>Autori</t></si><si><t>Cod IPI</t></si><si><t>Cotă</t></si>` +
		`<si><r><t>Drum </t></r><r><t>lung</t></r></si><si><t>Ion Popescu</t></si><si><t>Catalog 2026</t></si></sst>`
	sheet := `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
		`<row r="1"><c r="A1" t="s"><v>6</v></c></row>` +
		`<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c></row>` +
		`<row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4" t="s"><v>5</v></c><c r="C4"><v>1.59586128E8</v></c><c r="D4"><v>33.330000000000005</v></c></row>` +
		`<row r="5"><c r="A5" t="inlineStr"><is><t>Alt cântec</t></is></c><c r="D5"><v>100</v></c></row>` +
		`</sheetData></worksheet>`
	works, _, err := ParseCatalog(xlsx(t, sheet, shared))
	if err != nil {
		t.Fatal(err)
	}
	if len(works) != 2 || works[0].Title != "Drum lung" || works[1].Title != "Alt cântec" {
		t.Fatalf("works %+v", works)
	}
	w := works[0].Writers[0]
	if w.LastName != "Ion Popescu" || w.IPI != "159586128" || share(w) != 33.33 {
		t.Fatalf("writer %+v", w)
	}
	if len(works[1].Writers) != 0 {
		t.Fatalf("second work must have no writers: %+v", works[1])
	}
}

// A cell in the last Excel column must not make each row allocate 16,384 cells.
func TestParseCatalogXLSXIgnoresFarColumns(t *testing.T) {
	var sheet strings.Builder
	sheet.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`)
	sheet.WriteString(`<row r="1"><c r="A1" t="inlineStr"><is><t>Titlu</t></is></c><c r="B1" t="inlineStr"><is><t>Autor</t></is></c></row>`)
	sheet.WriteString(`<row r="2"><c r="A2" t="inlineStr"><is><t>Drum lung</t></is></c><c r="B2" t="inlineStr"><is><t>Ion Popescu</t></is></c><c r="XFD2"><v>1</v></c></row>`)
	sheet.WriteString(`</sheetData></worksheet>`)
	rows, err := readXLSX(xlsx(t, sheet.String(), `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`))
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range rows {
		if len(r) > maxCatalogCols {
			t.Fatalf("row has %d cells", len(r))
		}
	}
	works, _, err := ParseCatalog(xlsx(t, sheet.String(), `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`))
	if err != nil || len(works) != 1 || works[0].Writers[0].LastName != "Ion Popescu" {
		t.Fatalf("err=%v works=%+v", err, works)
	}
}

func TestParseCatalogXLSXCellLimit(t *testing.T) {
	var sheet strings.Builder
	sheet.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`)
	row := strings.Repeat(`<c><v>1</v></c>`, maxCatalogCols)
	for i := 0; i <= maxCatalogCells/maxCatalogCols; i++ {
		sheet.WriteString("<row>" + row + "</row>")
	}
	sheet.WriteString(`</sheetData></worksheet>`)
	_, err := readXLSX(xlsx(t, sheet.String(), `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`))
	if errCode(err) != "bad_file" {
		t.Fatalf("got %v, want bad_file", err)
	}
}

func TestParseCatalogRejects(t *testing.T) {
	for name, tc := range map[string]struct {
		data []byte
		code string
	}{
		"pdf":        {[]byte("%PDF-1.7\n"), "bad_file"},
		"old excel":  {[]byte("\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"), "bad_file"},
		"zip":        {[]byte("PK\x03\x04 not a workbook"), "bad_file"},
		"empty":      {nil, "bad_columns"},
		"no title":   {[]byte("Nume,Prenume\nPopescu,Ion\n"), "bad_columns"},
		"no writers": {[]byte("Titlu,Artist\nDrum lung,Trupa Exemplu\n"), "bad_columns"},
	} {
		if _, _, err := ParseCatalog(tc.data); errCode(err) != tc.code {
			t.Errorf("%s: got %v, want code %s", name, err, tc.code)
		}
	}
}
