# Saeculum

*Saeculum* is Latin for an age. An interactive map of Late Epipaleolithic (Natufian), Pre-Pottery Neolithic A and B, and early Pottery Neolithic sites across the Levant, Upper Mesopotamia, the Zagros, Anatolia and Cyprus. A timeline slider (15,000 to 6,000 BCE) shows each site appear when it was founded and fade when it was abandoned, with a thermometer driven by the GISP2 Greenland ice core.

## Data

- `data/sites.json` is built from the table in `scripts/build_sites.py` (`python3 scripts/build_sites.py`). Each site has calendar-year dates BCE, a culture/phase label, a one-line note, a note on how it is dated, flags for debated dates and approximate locations, and a source link.
- `data/climate.json` is built from `data/raw/GISP2_d18O.csv` by `scripts/build_climate.py`. Source: Grootes & Stuiver (1997), GISP2 δ18O, NOAA NCEI Paleoclimatology study 17796, as packaged in the pyleoclim library. Converted to an approximate Greenland temperature change with ~0.33‰/°C (Cuffey et al. 1995), relative to the core's last 2,000 years. Climate event boundaries follow Rasmussen et al. (2014).

Greenland's temperature swings were much larger than those in the Near East or the global mean, so the thermometer shows timing and shape, not local temperature.

## Code

Plain HTML, CSS and JavaScript with [Leaflet](https://leafletjs.com) 1.9.4 (bundled in `vendor/leaflet`, BSD-2-Clause). Base maps: Esri World Shaded Relief and World Imagery, OpenTopoMap.

## Publishing

GitHub Pages via Actions (`.github/workflows/pages.yml`): `main` is published at the site root, and each open pull request from this repository gets a preview under `/preview/pr-<number>/`.
