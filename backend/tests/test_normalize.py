from app.normalize import duration_sec, extract_version, fix_text, norm, split_authors


def test_diacritice_lipsa_si_prezente_se_egalizeaza():
    assert norm("Pare Rău") == norm("Pare Rau") == "pare rau"


def test_sedila_si_virgula():
    assert fix_text("şi ţară") == "și țară"
    assert norm("şcoală") == norm("școală")


def test_mojibake():
    assert fix_text("OktÃ¶beri") == "Oktöberi"


def test_nume_lipite():
    assert split_authors("AlexandruCotoi") == ["alexandru cotoi"]
    assert split_authors("CarlaSDreams") == ["carla s dreams"]


def test_nume_inversate_au_aceiasi_tokeni():
    a, b = split_authors("Rimes Irina")[0], split_authors("Irina Rimes")[0]
    from rapidfuzz import fuzz
    assert fuzz.token_set_ratio(a, b) == 100


def test_mai_multi_autori():
    assert split_authors("Irina Rimes / Alexandru Cotoi") == ["irina rimes", "alexandru cotoi"]


def test_versiune():
    assert extract_version("Noapte alba Radio Edit") == ("Noapte alba", "radio edit")
    assert extract_version("Drum de seara Derun Remix")[0] == "Drum de seara"
    assert extract_version("Tarmul (Sped Up)") == ("Tarmul", "sped up")
    assert extract_version("Titlu simplu") == ("Titlu simplu", "")


def test_feat_si_and():
    assert norm("A feat. B & C") == "a feat b and c"


def test_durata():
    assert duration_sec("3", "05") == 185
    assert duration_sec("", "") is None
