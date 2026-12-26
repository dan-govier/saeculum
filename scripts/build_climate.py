"""Builds data/climate.json from the GISP2 ice-core oxygen isotope record.

Source data: Grootes, P.M. & Stuiver, M. (1997), GISP2 oxygen isotope data,
NOAA NCEI Paleoclimatology study 17796
(https://www.ncei.noaa.gov/access/paleo-search/study/17796), as packaged in
the pyleoclim library (data/raw/GISP2_d18O.csv; columns depth, d18O, age yr BP).

delta-18-O is turned into an approximate temperature change at the Greenland
summit with the glacial-to-Holocene calibration of about 0.33 permil per degree C
(Cuffey et al. 1995, Science 270:455). The change is measured against the
average of the last 2,000 years of the core. This is a Greenland (North
Atlantic) signal: it shows the timing of the Bolling-Allerod warming, the
Younger Dryas and the 8.2 ka event clearly, but the swings in the Fertile
Crescent and in the global average were several times smaller.

Run: python3 scripts/build_climate.py
"""
import csv, json, math, os

SLOPE = 0.33  # permil per degree C
here = os.path.dirname(os.path.abspath(__file__))
rows = []
with open(os.path.join(here, "..", "data", "raw", "GISP2_d18O.csv"), newline="") as f:
    for r in csv.DictReader(f):
        try:
            age, d = float(r["Age [yr BP]"]), float(r["d18O [permil]"])
        except ValueError:
            continue
        if math.isnan(age) or math.isnan(d):
            continue
        rows.append((age, d))
rows.sort()
ref = [d for a, d in rows if 0 <= a <= 2000]
ref_mean = sum(ref) / len(ref)

# BP counts back from AD 1950, so BC = BP - 1949 (there is no year 0).
pts = []
for age, d in rows:
    bc = age - 1949
    if 5500 <= bc <= 15600:
        pts.append([round(bc), round((d - ref_mean) / SLOPE, 2)])
pts.sort(key=lambda p: -p[0])
with open(os.path.join(here, "..", "data", "climate.json"), "w") as f:
    json.dump({"reference_d18O": round(ref_mean, 3), "slope_permil_per_C": SLOPE,
               "points": pts}, f, separators=(",", ":"))
print(len(pts), "points, ref", round(ref_mean, 2), "range",
      min(p[1] for p in pts), max(p[1] for p in pts))
