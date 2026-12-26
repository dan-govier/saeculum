"""Summarises each site's radiocarbon dates into a start and end date.

Input:  data/raw/radiocarbon_xronos.json  (dates per site, read from XRONOS,
        https://xronos.ch, which compiles published laboratory dates)
        data/raw/intcal20.14c             (IntCal20 curve, Reimer et al. 2020,
        Radiocarbon 62, doi:10.1017/RDC.2020.41)
Output: data/radiocarbon_summary.json

Method, kept simple on purpose:
1. Leave out dates on materials that give unreliable ages here (carbonate,
   bone apatite, shell, soil, humic acids), dates with errors over 300 years,
   and dates outside 6,000-14,500 uncalibrated BP (outside this map's span).
2. Calibrate each date with IntCal20 on a 5-year grid.
3. Drop outliers, usually intrusive or contaminated samples: dates whose median
   falls outside Tukey fences (1.5 times the interquartile range of the
   medians, and at least 400 years beyond the middle half), when the site has
   at least four dates.
4. Sum the calibrated distributions. The site's start and end are where that
   sum reaches 2.5% and 97.5%, so 95% of the dated activity falls between them.
Site-specific filters (phase splits and the like) are listed in RULES below.

Run: python3 scripts/radiocarbon.py
"""
import json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
BAD_MATERIAL = re.compile(r"carbonate|apatit|shell|mollusc|soil|humic|brick", re.I)

# Optional per-site rules: keep only dates whose calibrated median (cal BP) is in a window,
# or drop named lab numbers. Reasons are written into the summary.
RULES = {
    "Abu Hureyra 1": {"source": "Abu Hureyra", "median_min": 10800, "why": "Epipaleolithic village only (dates older than about 8,850 BCE)."},
    "Abu Hureyra 2": {"source": "Abu Hureyra", "median_max": 10800, "why": "Neolithic village only (dates younger than about 8,850 BCE)."},
    "Beidha": {"median_max": 11000, "why": "PPNB village only; the earlier Natufian camp is left out."},
    "Pınarbaşı (Konya)": {"median_max": 11200, "why": "Pre-Pottery Neolithic phase only; the Epipaleolithic levels are left out."},
    "Çatalhöyük": {"drop_mound_west": True, "why": "East (Neolithic) mound only."},
    "Can Hasan III": {"prefer_revised": True, "why": "Revised BM-xxxxR values used in place of the original British Museum values."},
    "Hayonim Cave": {"median_max": 16000, "why": "Natufian levels only; Upper Paleolithic dates are left out."},
    "el-Wad Cave": {"median_max": 16000, "why": "Natufian levels only."},
}


def load_curve():
    cal, c14, sig = [], [], []
    with open(os.path.join(ROOT, "data", "raw", "intcal20.14c")) as f:
        for line in f:
            if line.startswith("#") or not line.strip():
                continue
            a = line.split(",")
            cal.append(float(a[0])); c14.append(float(a[1])); sig.append(float(a[2]))
    order = sorted(range(len(cal)), key=lambda i: cal[i])
    return [cal[i] for i in order], [c14[i] for i in order], [sig[i] for i in order]


CAL, C14, SIG = load_curve()
GRID = list(range(5000, 20001, 5))  # cal BP


def interp(x, xs, ys):
    lo, hi = 0, len(xs) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if xs[mid] <= x: lo = mid
        else: hi = mid
    t = (x - xs[lo]) / (xs[hi] - xs[lo])
    return ys[lo] + t * (ys[hi] - ys[lo])


CURVE = [(interp(t, CAL, C14), interp(t, CAL, SIG)) for t in GRID]


def calibrate(bp, err):
    p = []
    for mu, s in CURVE:
        v = err * err + s * s
        p.append(math.exp(-(bp - mu) ** 2 / (2 * v)) / math.sqrt(v))
    tot = sum(p)
    return [x / tot for x in p] if tot > 0 else None


def median(p):
    c = 0
    for t, x in zip(GRID, p):
        c += x
        if c >= 0.5:
            return t
    return GRID[-1]


def quantile_bp(spd, q_old):
    """cal BP where the summed distribution, counted from the oldest end, reaches q_old."""
    c, tot = 0, sum(spd)
    for t, x in zip(reversed(GRID), reversed(spd)):
        c += x / tot
        if c >= q_old:
            return t
    return GRID[0]


def bce(cal_bp):
    return int(round((cal_bp - 1950 + 1) / 10.0)) * 10  # BP 1950 = AD 1950; no year 0


def summarise(name, rec, rule):
    raw = rec.get("dates") or []
    used, dropped = [], []
    revised = {d["lab"][:-1] for d in raw if rule.get("prefer_revised") and str(d.get("lab", "")).upper().endswith("R")}
    for d in raw:
        lab, bp, err, mat = d.get("lab", ""), d.get("bp"), d.get("err"), d.get("material") or ""
        why = None
        try:
            bp, err = float(bp), float(err)
        except (TypeError, ValueError):
            why = "no usable age"
        if not why and rule.get("drop_mound_west") and "west" in str(d.get("mound", "")).lower():
            why = "West mound"
        if not why and lab in revised:
            why = "superseded by revised value"
        if not why and BAD_MATERIAL.search(mat):
            why = "material gives unreliable ages"
        if not why and (err <= 0 or err > 300):
            why = "error too large"
        if not why and not (6000 <= bp <= 14500):
            why = "outside the map's span"
        if why:
            dropped.append((lab, why)); continue
        p = calibrate(bp, err)
        if p is None:
            dropped.append((lab, "would not calibrate")); continue
        m = median(p)
        if "median_min" in rule and m < rule["median_min"]:
            dropped.append((lab, "other phase")); continue
        if "median_max" in rule and m > rule["median_max"]:
            dropped.append((lab, "other phase")); continue
        used.append({"lab": lab, "bp": bp, "err": err, "material": mat, "median_bp": m, "p": p})
    if len(used) >= 4:
        # Tukey fences on the date medians (1.5 x interquartile range, at least 400 years
        # either side of the middle half) to drop intrusive or contaminated samples.
        ms = sorted(d["median_bp"] for d in used)
        q1, q3 = ms[len(ms) // 4], ms[(3 * len(ms)) // 4]
        iqr = q3 - q1
        lo, hi = min(q1 - 1.5 * iqr, q1 - 400), max(q3 + 1.5 * iqr, q3 + 400)
        keep = []
        for d in used:
            if d["median_bp"] < lo or d["median_bp"] > hi:
                dropped.append((d["lab"], "outlier"))
            else:
                keep.append(d)
        used = keep
    out = {"n_found": len(raw), "n_used": len(used), "dropped": dropped, "rule": rule.get("why")}
    if used:
        spd = [sum(d["p"][i] for d in used) for i in range(len(GRID))]
        out["start_bce"] = bce(quantile_bp(spd, 0.025))
        out["end_bce"] = bce(quantile_bp(spd, 0.975))
    out["used"] = [{k: d[k] for k in ("lab", "bp", "err", "material")} | {"median_bce": bce(d["median_bp"])} for d in used]
    return out


def main():
    src = json.load(open(os.path.join(ROOT, "data", "raw", "radiocarbon_xronos.json"), encoding="utf-8"))
    sites = json.load(open(os.path.join(ROOT, "data", "sites.json"), encoding="utf-8"))
    res = {}
    for s in sites:
        name = s["name"]
        rule = RULES.get(name, {})
        rec = src.get(rule.get("source", name))
        if not rec:
            continue
        res[name] = summarise(name, rec, rule) | {"incomplete": bool(rec.get("incomplete")), "xronos_query": rec.get("xronos_query")}
    with open(os.path.join(ROOT, "data", "radiocarbon_summary.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    for name, r in res.items():
        s = next(x for x in sites if x["name"] == name)
        print(f"{name[:32]:32} used {r['n_used']:3}/{r['n_found']:3}  rc {r.get('start_bce','-'):>6} {r.get('end_bce','-'):>6}   now {s['start']:>6} {s['end']:>6}{'  PARTIAL' if r['incomplete'] else ''}")


if __name__ == "__main__":
    main()
