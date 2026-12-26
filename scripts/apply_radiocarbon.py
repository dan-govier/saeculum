"""Puts radiocarbon-based start and end dates into data/sites.json.

Order: python3 scripts/build_sites.py && python3 scripts/radiocarbon.py && python3 scripts/apply_radiocarbon.py

Radiocarbon ranges replace the earlier estimate only for the sites in USE,
which were checked one by one: enough reliable dates, and a range that holds
up against the excavators' published chronology. For every other site that
has dates, the radiocarbon range is added to the dating note with the reason
it wasn't used, so nothing is hidden.
"""
import json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

USE = {
    "el-Wad Cave", "Shubayqa 1", "Raqefet Cave", "Mureybet", "Körtik Tepe", "Chogha Golan",
    "Jericho (Tell es-Sultan)", "Sheikh-e Abad", "Gusir Höyük", "Hallan Çemi", "Qermez Dere",
    "Hasankeyf Höyük", "Göbekli Tepe", "Jerf el Ahmar", "Tell Abr 3", "Dja'de el-Mughara",
    "Zahrat adh-Dhra' 2", "Ayios Tychonas-Klimonas", "Tell Aswad", "Beidha",
    "Parekklisha-Shillourokambos", "Nevalı Çori", "Abu Hureyra 2", "Aşıklı Höyük",
    "Akarçay Tepe", "Bestansur", "Basta", "Bouqras", "Tell Ramad", "Mezraa-Teleilat",
    "Chogha Bonut", "Çatalhöyük", "Tell Seker al-Aheimar", "Atlit Yam",
}
WHY_NOT = {
    "Ain Mallaha (Eynan)": "only 3 usable dates, all from the later phases",
    "Wadi Hammeh 27": "only 4 dates; the published calibrated range is kept",
    "Hayonim Cave": "only 3 usable Natufian dates",
    "Nahal Oren": "only 1 usable date",
    "Hilazon Tachtit": "only 3 dates; the published calibrated range is kept",
    "Abu Hureyra 1": "the database list could be read only in part",
    "Tell Qaramel": "the list could be read only in part, and the early dates are disputed",
    "Zawi Chemi Shanidar": "only 3 usable dates",
    "Shanidar Cave (proto-Neolithic cemetery)": "only 1 date",
    "Boncuklu Tarla": "only 3 dates",
    "Nemrik 9": "the list could be read only in part",
    "Netiv Hagdud": "a few late dates stretch the range past the PPNA village",
    "Dhra'": "large measurement errors widen the range; the published granary dates are kept",
    "Demirköy Höyük": "only 2 dates",
    "WF16 (Wadi Faynan 16)": "the list could be read only in part, and a few early outliers stretch it",
    "Gilgal I": "the database lumps Gilgal I with the later Gilgal sites",
    "M'lefaat": "two very early dates stretch the range",
    "Çayönü Tepesi": "the list could be read only in part and misses the latest phases",
    "Yeni Mahalle (Balıklıgöl)": "only 1 date",
    "Cafer Höyük": "a wide spread from few dates per phase",
    "Tel Motza": "the database list misses the large Late PPNB village",
    "Tepe Asiab": "mostly bone dates, which are unreliable in this climate",
    "Pınarbaşı (Konya)": "few dates for the Neolithic phase",
    "Can Hasan III": "the revised British Museum dates disagree with the excavators' sequence",
    "'Ain Ghazal": "the database lacks the main 1980s dating series",
    "Kfar HaHoresh": "only 1 date",
    "Yiftahel": "includes later Bronze Age dates",
    "Shkārat Msaied": "only 4 usable dates",
    "Ganj Dareh": "the list could be read only in part",
    "Tepe Guran": "mostly bone dates, which are unreliable in this climate",
    "Tell Halula": "a few early outliers stretch the start",
    "Tell Sabi Abyad": "the list could be read only in part and misses the earliest levels",
    "Ali Kosh": "the list could be read only in part, mostly bone dates",
    "Abu Gosh": "only 1 date",
    "Nahal Hemar": "a few early outliers stretch the start",
    "Ba'ja": "only 3 dates",
    "Jarmo": "includes soil and bone dates of doubtful reliability",
}


def fmt(n):
    return f"{n:,}"


def main():
    sites = json.load(open(os.path.join(ROOT, "data", "sites.json"), encoding="utf-8"))
    rc = json.load(open(os.path.join(ROOT, "data", "radiocarbon_summary.json"), encoding="utf-8"))
    changed = 0
    for s in sites:
        r = rc.get(s["name"])
        if not r or not r.get("n_used"):
            continue
        rng = f"{fmt(r['start_bce'])}–{fmt(r['end_bce'])} BCE"
        part = " The database list could be read only in part." if r.get("incomplete") else ""
        rule = f" {r['rule']}" if r.get("rule") else ""
        if s["name"] in USE:
            old = f"{fmt(s['start'])}–{fmt(s['end'])} BCE"
            s["start"], s["end"] = r["start_bce"], r["end_bce"]
            s["dating"] = (f"Radiocarbon: {r['n_used']} dates (XRONOS, calibrated with IntCal20); 95% of the dated "
                           f"activity falls in {rng}.{rule}{part} Earlier estimate: {old}. {s['dating']}")
            s["uncertain"] = bool(r.get("incomplete")) or r["n_used"] < 10
            s["rcUsed"] = True
            changed += 1
        else:
            why = WHY_NOT.get(s["name"], "not checked")
            s["dating"] = f"{s['dating']} Radiocarbon in XRONOS: {r['n_used']} usable dates span {rng}; not used because {why}."
            s["rcUsed"] = False
        s["rcDates"] = r["n_used"]
    json.dump(sites, open(os.path.join(ROOT, "data", "sites.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(changed, "sites re-dated from radiocarbon")


if __name__ == "__main__":
    main()
