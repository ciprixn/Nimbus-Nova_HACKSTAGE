package app

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"strings"
)

// A minimal hand-built .docx (WordprocessingML): headings, paragraphs and
// bordered tables are all the claim form needs.

type docx struct{ body strings.Builder }

func esc(s string) string {
	var b bytes.Buffer
	_ = xml.EscapeText(&b, []byte(s))
	return b.String()
}

func (d *docx) para(text string, bold bool, size int) {
	rpr := ""
	if bold || size > 0 {
		rpr = "<w:rPr>"
		if bold {
			rpr += "<w:b/>"
		}
		if size > 0 {
			rpr += fmt.Sprintf(`<w:sz w:val="%d"/>`, size)
		}
		rpr += "</w:rPr>"
	}
	fmt.Fprintf(&d.body, `<w:p><w:r>%s<w:t xml:space="preserve">%s</w:t></w:r></w:p>`, rpr, esc(text))
}

func (d *docx) h1(t string)     { d.para(t, true, 32) }
func (d *docx) h2(t string)     { d.para(t, true, 26) }
func (d *docx) p(t string)      { d.para(t, false, 0) }
func (d *docx) strong(t string) { d.para(t, true, 0) }

func (d *docx) table(header []string, rows [][]string) {
	d.body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>`)
	for _, side := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
		fmt.Fprintf(&d.body, `<w:%s w:val="single" w:sz="4" w:space="0" w:color="000000"/>`, side)
	}
	d.body.WriteString(`</w:tblBorders></w:tblPr>`)
	row := func(cells []string, bold bool) {
		d.body.WriteString("<w:tr>")
		for _, c := range cells {
			b := ""
			if bold {
				b = "<w:rPr><w:b/></w:rPr>"
			}
			fmt.Fprintf(&d.body, `<w:tc><w:p><w:r>%s<w:t xml:space="preserve">%s</w:t></w:r></w:p></w:tc>`, b, esc(c))
		}
		d.body.WriteString("</w:tr>")
	}
	row(header, true)
	for _, r := range rows {
		row(r, false)
	}
	d.body.WriteString("</w:tbl><w:p/>")
}

func (d *docx) bytes() ([]byte, error) {
	files := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
		"word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>` + d.body.String() +
			`<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`,
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, name := range []string{"[Content_Types].xml", "_rels/.rels", "word/document.xml"} {
		f, err := zw.Create(name)
		if err != nil {
			return nil, err
		}
		if _, err := f.Write([]byte(files[name])); err != nil {
			return nil, err
		}
	}
	err := zw.Close()
	return buf.Bytes(), err
}

func claimDocx(work *WorkJ, acc *Account, lines []lineOut, confs []map[string]any) ([]byte, error) {
	var d docx
	d.h1("Cerere de revendicare — opere neidentificate UCMR-ADA")
	d.strong(notFiled)
	d.p("Document pregătit de Repertus. Potrivirea a fost confirmată de un om; documentul trebuie verificat, semnat olograf și depus personal.")
	d.h2("Titular")
	d.p(fmt.Sprintf("%s (%s)", acc.Name, acc.Type))
	d.h2("Opera")
	d.p("Titlu: " + work.Title)
	if len(work.AltTitles) > 0 {
		d.p("Titluri alternative: " + strings.Join(work.AltTitles, ", "))
	}
	iswc := work.ISWC
	if iswc == "" {
		iswc = "—"
	}
	d.p(fmt.Sprintf("ISWC: %s    Nr. intern: %s", iswc, work.WorkNo))
	var wr [][]string
	for _, x := range work.Writers {
		share := ""
		if x.PRShare != nil {
			share = fmt.Sprintf("%g", *x.PRShare)
		}
		wr = append(wr, []string{writerName(x), x.Role, x.IPI, share})
	}
	d.table([]string{"Autor", "Rol", "IPI", "Cotă (%)"}, wr)
	d.h2(fmt.Sprintf("Linii din listele de opere neidentificate (%d)", len(lines)))
	var lr [][]string
	for i, l := range lines {
		if i == 500 {
			break
		}
		lr = append(lr, []string{l.SourceCode, l.CMOLineID, l.Raw["Titlu piesa"], l.Raw["Autor"], l.Raw["Interpret"]})
	}
	d.table([]string{"Listă", "ID linie", "Titlu în listă", "Autor în listă", "Interpret în listă"}, lr)
	if len(lines) > 500 {
		d.p(fmt.Sprintf("… și încă %d linii (vezi linii.csv).", len(lines)-500))
	}
	if len(confs) > 0 {
		d.h2("Preconfirmări ale autorilor (nu înlocuiesc semnătura)")
		for _, c := range confs {
			outcome, _ := c["outcome"].(string)
			if outcome == "" {
				outcome = "fără răspuns"
			}
			line := fmt.Sprintf("%v: %s", c["writer_name"], outcome)
			if at, ok := c["answered_at"].(string); ok && len(at) >= 10 {
				line += " — " + at[:10]
			}
			d.p(line)
		}
	}
	d.h2("Semnături")
	for _, x := range work.Writers {
		d.p(writerName(x) + ": ______________________   Data: __________")
	}
	return d.bytes()
}
