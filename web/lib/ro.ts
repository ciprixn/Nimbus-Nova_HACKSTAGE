// Romanian labels for values that come from the API.

export const FIELD: Record<string, string> = {
  title: "Titlu", alt_title: "Titlu alternativ", writer: "Autor",
  performer: "Interpret", label: "Casă de discuri", duration: "Durată",
};

export const LEVEL: Record<string, string> = {
  exact: "identic", ge95: "aproape identic", ge85: "asemănător", ge70: "slab asemănător",
  lt70: "diferit", missing: "lipsește", full: "nume complet", surname_initial: "nume + inițială",
  fuzzy: "aproximativ", none: "niciun autor comun", agree: "coincide (doar coroborare)",
  not_applicable: "nu se aplică la UCMR-ADA",
};

export const BAND: Record<string, string> = { STRONG: "Sugestie puternică", REVIEW: "De verificat" };

export const STATUS: Record<string, string> = {
  pending: "În așteptare", confirmed: "Confirmat", rejected: "Respins", unsure: "Nesigur",
};

export const GATE: Record<string, string> = {
  G2: "Se potrivește doar titlul alternativ",
  G3: "Linia din listă nu are titlu",
  G4: "Autorul din listă poate fi doar interpretul copiat",
  G5: "Titlu scurt sau frecvent, fără dovadă de autor",
};

export const FLAG: Record<string, string> = {
  author_equals_performer: "autor = interpret",
  writers_run_together: "autori nedespărțiți",
  title_placeholder: "titlu lipsă („Id”)",
  title_from_bracket: "titlu luat din paranteză",
  title_from_emisiune: "titlu luat din „Emisiune”",
  no_title: "fără titlu",
  no_writers: "fără autor",
};

export const REASON: Record<string, string> = {
  titlu_diferit: "Titlu diferit", alt_autor: "Alt autor", versiune_cover: "Versiune / cover",
  date_insuficiente: "Date insuficiente", altul: "Alt motiv",
};

export const KIND: Record<string, string> = { concert: "Concert", ambient: "Ambiental", unknown: "Necunoscut" };

export const SOURCE_STATUS: Record<string, string> = {
  parsing: "Se procesează…", parsed: "Procesat", quarantined: "În carantină", failed: "Eșuat",
};

export const CHECK: Record<string, string> = {
  header: "Antetul are cele 14 coloane", has_rows: "Are rânduri", id_shape: "ID-uri numerice",
  id_unique: "ID-uri unice", no_orphan_text: "Niciun text în afara tabelului",
  distributie_constant: "Distribuție constantă", id_contiguous: "ID-uri consecutive",
};

export const ACCOUNT: Record<string, string> = { publisher: "Editură", author: "Autor", manager: "Manager" };

export const t = (map: Record<string, string>, key: string) => map[key] ?? key;

export const CLAIM_STATUS: Record<string, string> = { draft: "Ciornă", ready: "Gata de semnat", handed_over: "Predat titularului" };
export const OUTCOME: Record<string, string> = { DA: "Da, e opera mea", NU: "Nu e opera mea", NU_STIU: "Nu știu" };
export const ROLE: Record<string, string> = { admin: "Administrator", reviewer: "Verificator", viewer: "Doar vizualizare" };
export const SEVERITY: Record<string, string> = { ERROR: "Eroare", WARNING: "Avertisment", INFO: "Informație" };
export const ACTION: Record<string, string> = { CONFIRM: "Confirmat", REJECT: "Respins", UNSURE: "Nesigur", UNDO: "Anulat" };
