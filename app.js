(() => {
  'use strict';

  const START = 15000, END = 1150; // years BCE shown on the slider

  // Cultural phases (Levantine scheme, cal BCE). Boundaries vary by region.
  const PHASES = [
    { key: 'epi',   name: 'Late Epipaleolithic', from: 99999, to: 12800, color: '#9c8f7a' },
    { key: 'nat',   name: 'Natufian',            from: 12800, to: 9700,  color: '#d9b85c' },
    { key: 'ppna',  name: 'PPNA',                from: 9700,  to: 8800,  color: '#e8734f' },
    { key: 'eppnb', name: 'Early PPNB',          from: 8800,  to: 8300,  color: '#c94f7c' },
    { key: 'mppnb', name: 'Middle PPNB',         from: 8300,  to: 7500,  color: '#8e63c7' },
    { key: 'lppnb', name: 'Late PPNB',           from: 7500,  to: 7000,  color: '#4f86d9' },
    { key: 'ppnc',  name: 'Final PPNB / PPNC',   from: 7000,  to: 6400,  color: '#3fb0a6' },
    { key: 'pn',    name: 'Pottery Neolithic',   from: 6400,  to: 4500,  color: '#7fbf5a' },
    { key: 'chal',  name: 'Chalcolithic',        from: 4500,  to: 3600,  color: '#2e9e6e' },
    { key: 'eba',   name: 'Early Bronze Age',    from: 3600,  to: 2000,  color: '#b5643c' },
    { key: 'mba',   name: 'Middle Bronze Age',   from: 2000,  to: 1550,  color: '#d4b03a' },
    { key: 'lba',   name: 'Late Bronze Age',     from: 1550,  to: -9999, color: '#a9bde3' },
  ];
  // Greenland climate events (Rasmussen et al. 2014, converted to BCE).
  const CLIMATE = [
    { name: 'Late glacial (Oldest Dryas)', from: 99999, to: 12700, color: 'rgba(111,183,232,.20)' },
    { name: 'Bølling–Allerød warm period', from: 12700, to: 10900, color: 'rgba(232,115,79,.16)' },
    { name: 'Younger Dryas cold snap',     from: 10900, to: 9700,  color: 'rgba(111,183,232,.30)' },
    { name: 'Early Holocene',              from: 9700,  to: 6300,  color: 'rgba(232,165,74,.14)' },
    { name: '8.2 ka cold event',           from: 6300,  to: 6100,  color: 'rgba(111,183,232,.34)' },
    { name: 'Mid-Holocene',                from: 6100,  to: 2250,  color: 'rgba(232,165,74,.14)' },
    { name: '4.2 ka drought',              from: 2250,  to: 1950,  color: 'rgba(196,140,80,.34)' },
    { name: 'Late Holocene',               from: 1950,  to: -9999, color: 'rgba(232,165,74,.10)' },
  ];
  const T_MIN = -22, T_MAX = 6;

  const $ = (id) => document.getElementById(id);
  const slider = $('slider'), yearLabel = $('yearLabel'), phaseLabel = $('phaseLabel'), countLabel = $('countLabel');
  const playBtn = $('playBtn'), showPast = $('showPast'), onlyTT = $('onlyTT'), showNames = $('showNames');
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const phaseAt = (bc) => PHASES.find(p => bc <= p.from && bc > p.to) || PHASES[PHASES.length - 1];
  const climateAt = (bc) => CLIMATE.find(c => bc <= c.from && bc > c.to) || CLIMATE[CLIMATE.length - 1];

  // ---------- map ----------
  const map = L.map('map', { zoomControl: true, attributionControl: true, minZoom: 3, maxZoom: 15, worldCopyJump: false });
  const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const relief = L.tileLayer(esri + 'World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 13, maxZoom: 15, attribution: 'Relief © Esri' });
  const imagery = L.tileLayer(esri + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18, maxZoom: 15, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
  const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 17, maxZoom: 15, subdomains: 'abc',
    attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)' });
  const places = L.tileLayer(esri + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 13, maxZoom: 15, attribution: 'Places © Esri' });
  relief.addTo(map);
  L.control.layers({ 'Relief': relief, 'Satellite': imagery, 'Topographic': topo },
                   { 'Modern borders & towns': places }, { position: 'topleft', collapsed: true }).addTo(map);
  L.control.scale({ imperial: true, metric: true, position: 'bottomleft' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

  let sites = [], climate = [], markers = [];

  function popupHtml(s) {
    const ph = phaseAt(s.start);
    const badges = (s.uncertain ? '<span class="badge">dates debated</span>' : '') +
                   (s.approx ? '<span class="badge">location approx.</span>' : '');
    let host = '';
    try { host = new URL(s.source).hostname.replace(/^www\./, ''); } catch (e) { host = 'source'; }
    return `<div class="pop"><h3>${esc(s.name)}</h3>
      <div class="culture">${esc(s.culture)}${s.tasTepeler ? ' · Taş Tepeler' : ''}</div>
      <div class="dates">${dateRange(s)}${badges}</div>
      <p>${esc(s.note)}</p>
      <p class="dating">${esc(s.dating)}</p>
      <p class="dating">${esc(s.region)} · founded in the ${esc(ph.name)}</p>${sizeHtml(s)}
      <a href="${esc(s.source)}" target="_blank" rel="noopener">Source: ${esc(host)}</a></div>`;
  }
  // ---------- site sizes ----------
  let sizes = {};
  function haAt(s, bc) { // the published size in force at this date, or null before the first step
    const z = sizes[s.name]; if (!z) return null;
    let ha = null; for (const [y, h] of z.ha) if (bc <= y) ha = h;
    return ha;
  }
  function sizeRadius(s, bc, fresh) { // dots grow with the log of the area: 1 ha ≈ 6, 10 ha ≈ 8, 100 ha ≈ 10, 1,000 ha ≈ 13
    const ha = haAt(s, bc);
    const r = ha == null ? 7 : 5 + 2.6 * Math.log10(ha + 1);
    return Math.round((r + (fresh ? 2 : 0)) * 10) / 10;
  }
  function fmtHa(h) { return h >= 100 ? fmt(Math.round(h / 10) * 10) : h >= 10 ? String(Math.round(h)) : String(Math.round(h * 10) / 10); }
  function sizeHtml(s) {
    const z = sizes[s.name]; if (!z) return '';
    const biggest = Math.max(...z.ha.map(x => x[1]));
    let link = '';
    if (z.source && z.source !== s.source) { let h = 'source'; try { h = new URL(z.source).hostname.replace(/^www\./, ''); } catch (e) {} link = ` <a href="${esc(z.source)}" target="_blank" rel="noopener">(${esc(h)})</a>`; }
    return `<p class="dating"><b>Size:</b> up to about ${fmtHa(biggest)} ha. ${esc(z.note)}${link}</p>`;
  }
  // Sites that outlast the map's end show as "and later".
  function dateRange(s, sep = ' – ') {
    return s.end < END ? `c. ${fmt(s.start)} BCE and later` : `c. ${fmt(s.start)}${sep}${fmt(s.end)} BCE`;
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function buildMarkers() {
    markers = sites.map(s => {
      const ph = phaseAt(s.start);
      const m = L.circleMarker([s.lat, s.lon], { radius: 7 });
      m.site = s; m.color = ph.color; m.shown = false;
      m.bindPopup(popupHtml(s), { maxWidth: 290, autoPanPaddingTopLeft: [10, 60] });
      return m;
    });
    bindNames();
  }
  // Lets keyboard and screen-reader users reach each site and open its card.
  function makeFocusable(m) {
    const el = m.getElement();
    if (!el || el.dataset.a11y) return;
    el.dataset.a11y = '1';
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${m.site.name}, ${dateRange(m.site, ' to ')}`);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); m.openPopup(); } });
  }
  function bindNames() {
    markers.forEach(m => {
      m.unbindTooltip();
      m.bindTooltip(m.site.name, { permanent: showNames.checked, direction: 'right', offset: [8, 0], className: 'site-name' });
    });
  }

  // ---------- climate ----------
  function tempAt(bc) {
    // average of samples within ±60 years, else linear interpolation
    let sum = 0, n = 0;
    for (const [y, t] of climate) { if (Math.abs(y - bc) <= 60) { sum += t; n++; } }
    if (n) return sum / n;
    for (let i = 0; i < climate.length - 1; i++) {
      const [y0, t0] = climate[i], [y1, t1] = climate[i + 1];
      if (bc <= y0 && bc >= y1) return t0 + (t1 - t0) * (y0 - bc) / (y0 - y1);
    }
    return climate.length ? climate[climate.length - 1][1] : 0;
  }
  // cold blue -> amber -> warm red, so mid values stay vivid
  const T_STOPS = [[0, [111, 183, 232]], [0.55, [226, 197, 106]], [1, [232, 100, 70]]];
  function tempColor(t) {
    const f = Math.max(0, Math.min(1, (t - T_MIN) / (T_MAX - T_MIN)));
    let i = 0; while (i < T_STOPS.length - 2 && f > T_STOPS[i + 1][0]) i++;
    const [f0, a] = T_STOPS[i], [f1, b] = T_STOPS[i + 1], k = (f - f0) / (f1 - f0);
    return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',')})`;
  }
  function setThermo(t) {
    const top = 10, h = 88;
    const f = Math.max(0, Math.min(1, (t - T_MIN) / (T_MAX - T_MIN)));
    const mh = Math.max(4, f * h);
    const merc = $('mercury');
    merc.setAttribute('y', (top + h - mh).toFixed(1));
    merc.setAttribute('height', mh.toFixed(1));
    const c = tempColor(t);
    merc.style.fill = c; $('bulb').style.fill = c;
    const sign = t > 0.05 ? '+' : (t < -0.05 ? '−' : '');
    const f_ = Math.abs(t * 1.8);
    $('tempValue').textContent = `${sign}${Math.abs(t).toFixed(1)}°C`;
    $('tempValue').title = `${sign}${f_.toFixed(1)}°F compared with the last 2,000 years`;
    $('thermo').setAttribute('aria-label', `Greenland temperature about ${sign}${Math.abs(t).toFixed(1)} degrees C compared with recent times`);
  }
  function placeZeroTick() {
    const y = 10 + 88 - ((0 - T_MIN) / (T_MAX - T_MIN)) * 88;
    const tick = document.querySelector('.tick');
    tick.setAttribute('y1', y); tick.setAttribute('y2', y);
  }

  // ---------- sea level ----------
  let seaAnchors = []; // [[yearBCE, metres], ...] oldest first
  function seaAt(bc) {
    if (!seaAnchors.length) return 0;
    if (bc >= seaAnchors[0][0]) return seaAnchors[0][1];
    for (let i = 0; i < seaAnchors.length - 1; i++) {
      const [y0, m0] = seaAnchors[i], [y1, m1] = seaAnchors[i + 1];
      if (bc <= y0 && bc >= y1) return m0 + (m1 - m0) * (y0 - bc) / (y0 - y1);
    }
    return seaAnchors[seaAnchors.length - 1][1];
  }
  const SEA_MIN = -130;

  // Shades seabed that lay above the sea at the chosen date, using open terrain
  // tiles (Terrarium encoding: metres = R*256 + G + B/256 - 32768).
  // The Black Sea, the Caspian and the Baltic are left out: their levels moved on their own
  // (the Baltic's with the ice sheet's rebound).
  const EXCLUDE = [[27.3, 41.05, 42.5, 47.6], [46.3, 36.3, 55.8, 47.8], [9.6, 53.6, 30.5, 66.0]]; // [w, s, e, n]
  const FloodLayer = L.GridLayer.extend({
    options: { tileSize: 256, maxNativeZoom: 9, maxZoom: 15, zIndex: 5,
      attribution: 'Seabed: <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>' },
    createTile(coords, done) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const t = document.createElement('canvas'); t.width = t.height = 256;
        const tx = t.getContext('2d'); tx.drawImage(img, 0, 0);
        let px;
        try { px = tx.getImageData(0, 0, 256, 256).data; } catch (e) { done(null, c); return; }
        const n = 256 * Math.pow(2, coords.z), el = new Float32Array(65536);
        const lons = new Float32Array(256), lats = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
          lons[i] = (coords.x * 256 + i + 0.5) / n * 360 - 180;
          lats[i] = Math.atan(Math.sinh(Math.PI * (1 - 2 * (coords.y * 256 + i + 0.5) / n))) * 180 / Math.PI;
        }
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
          const k = y * 256 + x, j = k * 4;
          let v = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
          if (v < 0) for (const [w, so, e, no] of EXCLUDE) {
            if (lons[x] >= w && lons[x] <= e && lats[y] >= so && lats[y] <= no) { v = NaN; break; }
          }
          el[k] = v;
        }
        c._elev = el; c._img = c.getContext('2d').createImageData(256, 256);
        paintFlood(c, this.level); done(null, c);
      };
      img.onerror = () => done(null, c);
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${coords.z}/${coords.x}/${coords.y}.png`;
      return c;
    }
  });
  let floodLevel = 0;
  function paintFlood(c, lvl) {
    if (!c._elev) return;
    const el = c._elev, d = c._img.data;
    for (let k = 0, j = 0; k < 65536; k++, j += 4) {
      const v = el[k];
      if (v < 0 && v >= lvl) { d[j] = 205; d[j + 1] = 182; d[j + 2] = 132; d[j + 3] = 235; }
      else d[j + 3] = 0;
    }
    c.getContext('2d').putImageData(c._img, 0, 0);
  }
  const flood = new FloodLayer(); flood.level = 0;
  let floodQueued = false;
  function setFlood(level) {
    const lvl = Math.round(level);
    if (lvl === floodLevel) return;
    floodLevel = lvl; flood.level = lvl;
    if (floodQueued) return;
    floodQueued = true;
    requestAnimationFrame(() => {
      floodQueued = false;
      if (!map.hasLayer(flood)) return;
      Object.values(flood._tiles || {}).forEach(t => paintFlood(t.el, flood.level));
    });
  }

  // ---------- local climate (best-guess moisture by region) ----------
  const MOIST = [[168, 116, 63], [196, 154, 90], [201, 193, 122], [127, 174, 99], [63, 138, 74]];
  let czones = null;
  const climateLayer = L.layerGroup();
  map.createPane('climate');
  map.getPane('climate').style.zIndex = 350;
  map.getPane('climate').style.filter = 'blur(6px)';
  const climateRenderer = L.svg({ pane: 'climate', padding: 0.5 });
  function periodAt(y) {
    const P = czones.periods;
    return P.find(p => y <= p.from && y > p.to) || (y > P[0].from ? P[0] : P[P.length - 1]);
  }
  function moistAt(zone, bc) {
    const lv = (y) => zone.levels[periodAt(y).key];
    return (lv(bc + 120) + 2 * lv(bc) + lv(bc - 120)) / 4; // soften the switch between periods
  }
  function moistColor(m) {
    const i = Math.max(0, Math.min(3, Math.floor(m))), k = Math.max(0, Math.min(1, m - i));
    const a = MOIST[i], b = MOIST[i + 1];
    return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',')})`;
  }
  function buildClimate() {
    czones.zones.forEach(z => {
      const poly = L.polygon(z.coords, { renderer: climateRenderer, stroke: false, fillOpacity: 0.34, fillColor: '#c9c17a' });
      poly.zone = z;
      poly.bindPopup(() => {
        const m = moistAt(z, current), p = periodAt(current);
        return `<div class="pop"><h3>${esc(z.name)}</h3>
          <div class="culture">${esc(p.name)}: ${esc(czones.levels[Math.round(m)])}</div>
          <p>${esc(z.story)}</p><p class="dating">Based on: ${esc(z.evidence)}</p>
          <p class="dating">A best guess drawn from regional records, not a measurement.</p></div>`;
      }, { maxWidth: 290 });
      climateLayer.addLayer(poly);
    });
    climateLayer.addTo(map);
  }
  function setClimate(bc) {
    if (!czones) return;
    climateLayer.eachLayer(l => l.setStyle({ fillColor: moistColor(moistAt(l.zone, bc)) }));
  }

  // ---------- ice sheets (DATED-1, Hughes et al. 2016) ----------
  let ice = null, iceKa = null;
  map.createPane('ice'); map.getPane('ice').style.zIndex = 355;
  const iceRenderer = L.svg({ pane: 'ice', padding: 0.5 });
  const iceLayer = L.layerGroup();
  function setIce(bc) {
    if (!ice) return;
    const on = $('showIce').checked;
    const sl = on ? ice.slices.find(x => Math.abs(x.bce - bc) <= 500) : null;
    const ka = sl ? sl.ka : null;
    if (ka === iceKa) return;
    iceKa = ka; iceLayer.clearLayers();
    if (!sl) { iceLayer.remove(); return; }
    const pop = `<div class="pop"><h3>Ice sheet</h3><div class="culture">About ${sl.ka},000 years ago (c. ${fmt(sl.bce)} BCE)</div>
      <p>The white area is the most likely extent of the ice at this time; the dashed line is the largest it may have been.</p>
      <p class="dating">From the DATED-1 reconstruction (Hughes et al. 2016, Boreas 45:1), shown for the nearest thousand-year time slice. The Alps and smaller ice caps are not included.</p></div>`;
    sl.max.forEach(rings => L.polygon(rings, { renderer: iceRenderer, interactive: false, fill: false, color: '#dbe9f5', weight: 1.2, dashArray: '4 4', opacity: 0.8 }).addTo(iceLayer));
    sl.mc.forEach(rings => L.polygon(rings, { renderer: iceRenderer, color: '#eef5fb', weight: 1, fillColor: '#f4f8fc', fillOpacity: 0.72, opacity: 0.9 }).bindPopup(pop, { maxWidth: 290 }).addTo(iceLayer));
    if (!map.hasLayer(iceLayer)) iceLayer.addTo(map);
  }
  $('showIce').addEventListener('change', () => { iceKa = undefined; setIce(current); });

  // ---------- ancient DNA ----------
  let adna = null;
  const dnaLayer = L.layerGroup();
  function buildDna() {
    const groups = Object.fromEntries(adna.groups.map(g => [g.key, g]));
    adna.samples.forEach(s => {
      const g = groups[s.group];
      const icon = L.divIcon({ className: 'dna-pin', html: `<span style="--c:${g.color}"></span>`, iconSize: [14, 14], iconAnchor: [-3, 16] });
      const m = L.marker([s.lat, s.lon], { icon, keyboard: true, title: `${s.label}: ancient DNA, ${g.name}`, zIndexOffset: 500 });
      m.sample = s;
      m.bindPopup(`<div class="pop"><h3>${esc(s.label)}: ancient DNA</h3>
        <div class="culture" style="color:${g.color}">${esc(g.name)} ancestry</div>
        <div class="dates">c. ${fmt(s.from)} – ${fmt(s.to)} BCE</div>
        <p>${esc(s.note)}</p><p>${esc(g.story)}</p>
        <p class="dating">Studies: ${esc(g.sources)}.</p></div>`, { maxWidth: 300, autoPanPaddingTopLeft: [10, 60] });
      dnaLayer.addLayer(m);
    });
    $('dnaList').innerHTML = adna.groups.map(g => `<li><span class="dna-sw" style="--c:${g.color}"></span>${esc(g.name)}</li>`).join('');
  }
  function setDna(bc) {
    if (!adna || !$('showDna').checked) return;
    dnaLayer.eachLayer(m => {
      const s = m.sample, on = bc <= s.from + 100 && bc >= s.to - 100;
      if (on && !map.hasLayer(m)) m.addTo(map);
      if (!on && map.hasLayer(m)) m.remove();
    });
  }


  // ---------- firsts (domestication) ----------
  let firsts = null;
  const firstLayer = L.layerGroup();
  function buildFirsts() {
    const seen = {};
    firsts.items.forEach(f => {
      const k = f.lat + ',' + f.lon, n = seen[k] = (seen[k] || 0) + 1; // offset icons that share a site
      const icon = (state) => L.divIcon({ className: 'first-pin ' + state + (f.uncertain ? ' debated' : ''),
        html: `<span>${f.icon}</span>`, iconSize: [22, 22], iconAnchor: [27 + 24 * (n - 1), 30] });
      const m = L.marker([f.lat, f.lon], { icon: icon('mid'), title: f.title, zIndexOffset: 400, keyboard: true });
      m.first = f; m.mkIcon = icon; m.fresh = null;
      m.bindPopup(`<div class="pop"><h3>${f.icon} ${esc(f.title)}</h3>
        <div class="culture">${esc(f.site)}${f.approx ? ' (location approx.)' : ''}</div>
        <div class="dates">${esc(f.date)}${f.uncertain ? '<span class="badge">debated</span>' : ''}</div>
        <p>${esc(f.note)}</p><p class="dating">Source: ${esc(f.source)}.</p></div>`, { maxWidth: 300, autoPanPaddingTopLeft: [10, 60] });
      firstLayer.addLayer(m);
    });
  }
  function setFirsts(bc) {
    if (!firsts || !$('showFirsts').checked) return;
    firstLayer.eachLayer(m => {
      const age = m.first.from - bc, on = age >= 0 && age <= 3000; // a first stays on the map for 3,000 years
      const state = age < 250 ? 'fresh' : age < 700 ? 'mid' : 'old'; // older firsts shrink so new ones stand out
      if (on && !map.hasLayer(m)) m.addTo(map);
      if (!on && map.hasLayer(m)) m.remove();
      if (on && m.fresh !== state) { m.setIcon(m.mkIcon(state)); m.fresh = state; }
    });
  }

  // ---------- obsidian ----------
  let obs = null;
  const obsLayer = L.layerGroup(), obsLines = [];
  function buildObsidian() {
    const src = Object.fromEntries(obs.sources.map(x => [x.key, x]));
    const byName = Object.fromEntries(sites.map(x => [x.name, x]));
    obs.sources.forEach(x => {
      const icon = L.divIcon({ className: 'obs-pin', html: '<span></span>', iconSize: [12, 12], iconAnchor: [6, 8] });
      L.marker([x.lat, x.lon], { icon, title: `${x.name}: obsidian source`, zIndexOffset: 300 })
        .bindPopup(`<div class="pop"><h3>${esc(x.name)}</h3><div class="culture">Obsidian source${x.approx ? ' (location approx.)' : ''}</div></div>`)
        .addTo(obsLayer);
    });
    obs.networks.forEach(net => {
      net.links.forEach(([sk, name]) => {
        const a = src[sk], b = byName[name];
        if (!a || !b) { console.warn('obsidian link missing', sk, name); return; }
        const line = L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color: net.color, weight: 1.6, opacity: 0.85, dashArray: '5 5', interactive: true });
        line.site = b;
        line.bindPopup(`<div class="pop"><h3>${esc(net.name)}</h3><div class="culture">${esc(a.name)} to ${esc(b.name)}</div>
          <p>${esc(net.story)}</p><p class="dating">Sources: ${esc(net.sources)}.</p></div>`, { maxWidth: 300, autoPanPaddingTopLeft: [10, 60] });
        obsLines.push(line);
      });
    });
  }
  function setObsidian(bc) {
    if (!obs || !$('showObs').checked) return;
    if (!map.hasLayer(obsLayer)) obsLayer.addTo(map);
    obsLines.forEach(l => {
      const on = l.site.start >= bc && l.site.end <= bc;
      if (on && !map.hasLayer(l)) l.addTo(map);
      if (!on && map.hasLayer(l)) l.remove();
    });
  }

  // ---------- wild crops ----------
  map.createPane('crops'); map.getPane('crops').style.zIndex = 380;
  const cropLayer = L.layerGroup();
  function buildCrops(wc) {
    wc.crops.forEach(c => {
      L.polygon(c.coords, { pane: 'crops', color: c.color, weight: 2, opacity: 0.9, fillColor: c.color, fillOpacity: 0.08, dashArray: '6 4' })
        .bindPopup(`<div class="pop"><h3>${esc(c.name)}</h3><div class="culture"><em>${esc(c.latin)}</em> · rough present-day range</div>
          <p>${esc(c.story)}</p><p class="dating">After Zohary, Hopf &amp; Weiss 2012.</p></div>`, { maxWidth: 300, autoPanPaddingTopLeft: [10, 60] })
        .addTo(cropLayer);
    });
    $('cropList').innerHTML = wc.crops.map(c => `<li><span class="crop-sw" style="--c:${c.color}"></span>${esc(c.name)} (wild range)</li>`).join('');
  }

  // ---------- captions ----------
  let events = [];
  const caption = $('caption');
  function setCaption(bc) {
    const e = events.find(x => bc <= x.from && bc > x.to) || events[events.length - 1];
    const t = e ? e.text : '';
    if (caption.textContent !== t) caption.textContent = t;
  }

  // ---------- search ----------
  const searchBox = $('search'), searchInput = $('searchInput'), searchResults = $('searchResults');
  const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ıİ]/g, 'i').toLowerCase().replace(/['’]/g, '');
  let hits = [], sel = 0;
  function runSearch() {
    let q = fold(searchInput.value.trim());
    if (!q) { searchResults.innerHTML = ''; hits = []; return; }
    if (q.length > 3 && q.endsWith('s')) q = q.slice(0, -1); // "goats" finds "goat herding"
    const siteHits = sites.filter(x => fold(x.name).includes(q) || fold(x.culture).includes(q) || fold(x.region).includes(q))
      .map(x => ({ kind: 'site', item: x, label: x.name, sub: `${x.region} · ${dateRange(x, '–')}` }));
    const firstHits = (firsts ? firsts.items : []).filter(f => fold(f.title + ' ' + f.key + ' ' + f.site).includes(q))
      .map(f => ({ kind: 'first', item: f, label: `${f.icon} ${f.title}`, sub: `${f.site} · ${f.date}` }));
    hits = [...siteHits.filter(h => fold(h.item.name).includes(q)), ...firstHits, ...siteHits.filter(h => !fold(h.item.name).includes(q))].slice(0, 12);
    sel = 0;
    searchResults.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" data-i="${i}" aria-selected="${i === 0}">${esc(h.label)}<small>${esc(h.sub)}</small></li>`).join('')
      : '<li aria-disabled="true">Nothing found</li>';
  }
  function choose(h) {
    if (!h) return;
    closeSearch(); stop();
    if (h.kind === 'site') {
      const s = h.item;
      if (onlyTT.checked && !s.tasTepeler) { onlyTT.checked = false; }
      if (!(current <= s.start && current >= s.end)) update(Math.round(s.start - Math.min(100, (s.start - s.end) / 2)));
      else update(current);
      saveUrl();
      const m = markers.find(x => x.site === s);
      map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 8), { duration: 0.8 });
      map.once('moveend', () => m && m.openPopup());
    } else {
      const f = h.item;
      if (!$('showFirsts').checked) { $('showFirsts').checked = true; }
      if (current > f.from) update(f.from); else update(current);
      saveUrl();
      let mk = null; firstLayer.eachLayer(x => { if (x.first === f) mk = x; });
      map.flyTo([f.lat, f.lon], Math.max(map.getZoom(), 8), { duration: 0.8 });
      map.once('moveend', () => mk && mk.openPopup());
    }
  }
  function openSearch() { searchBox.hidden = false; $('searchBtn').setAttribute('aria-pressed', 'true'); searchInput.focus(); runSearch(); }
  function closeSearch() { searchBox.hidden = true; $('searchBtn').setAttribute('aria-pressed', 'false'); }
  $('searchBtn').addEventListener('click', () => searchBox.hidden ? openSearch() : closeSearch());
  searchInput.addEventListener('input', runSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); choose(hits[sel]); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!hits.length) return;
      sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      searchResults.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
    } else if (e.key === 'Escape') closeSearch();
    e.stopPropagation();
  });
  searchResults.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) choose(hits[Number(li.dataset.i)]); });


  // ---------- culture zones ----------
  let cultures = null;
  map.createPane('cultures');
  map.getPane('cultures').style.zIndex = 360;
  const cultureRenderer = L.svg({ pane: 'cultures', padding: 0.5 });
  function hull(pts) { // monotone chain convex hull of [lat, lon] points
    const p = pts.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const cross = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function zoneShape(points) { // widen each point by ~45 km, then wrap
    const out = [], r = 0.55;
    points.forEach(([la, lo]) => {
      const k = Math.cos(la * Math.PI / 180);
      for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * Math.PI; out.push([la + r * Math.sin(a), lo + r * Math.cos(a) / k]); }
    });
    return hull(out);
  }
  function zoneCenter(pts) {
    const n = pts.length; return [pts.reduce((t, p) => t + p[0], 0) / n, pts.reduce((t, p) => t + p[1], 0) / n];
  }
  function buildCultures() {
    const byName = Object.fromEntries(sites.map(x => [x.name, x]));
    cultures.zones.forEach(z => {
      z._sites = z.sites.map(n => byName[n]).filter(Boolean);
      z._poly = L.polygon([[0, 0], [0, 0], [0, 0]], { renderer: cultureRenderer, interactive: false, color: z.color, weight: 1.6,
        dashArray: z.debated ? '6 5' : null, fillColor: z.color, fillOpacity: 0.14, opacity: 0.8, lineJoin: 'round' });
      z._label = L.tooltip({ permanent: true, direction: 'center', interactive: true, className: 'zone-label' + (z.debated ? ' debated' : '') })
        .setContent(esc(z.label || z.name)).setLatLng([0, 0]);
      z._key = '';
    });
  }
  function zonePopup(z) {
    const kit = toolkitAt(z.key, current);
    const firsts = (inventions && inventions.uses[z.key] || []).filter(u => /^First here/.test(u.note));
    const kitHtml = kit.length ? `<div class="kit">${kit.map(u => { const iv = invByKey[u.inv];
        return `<button class="kit-chip ${u.level}${u.debated ? ' debated' : ''}${hl === u.inv ? ' on' : ''}" data-inv="${u.inv}" title="${esc(iv.name)}: ${u.level}${u.debated ? ', debated' : ''}${u.note ? '. ' + esc(u.note) : ''}">${iv.icon} ${esc(iv.name)}</button>`; }).join('')}</div>
        <p class="dating">At ${fmt(current)} BCE. Solid: common · faint: rare or emerging · ? debated. Tap one to light up every culture using it.</p>` : '';
    const notes = kit.filter(u => u.note).map(u => `<li>${invByKey[u.inv].icon} ${esc(u.note)}${u.debated ? ' (debated)' : ''}</li>`).join('');
    const firstHtml = firsts.filter(f => f.from < current).map(f => `<li>${invByKey[f.inv].icon} ${esc(f.note)} From c. ${fmt(f.from)} BCE.</li>`).join('');
    L.popup({ maxWidth: 310, maxHeight: Math.max(220, Math.round(map.getSize().y * 0.72)), autoPanPaddingTopLeft: [10, 60], className: 'zone-pop' }).setLatLng(z._label.getLatLng())
      .setContent(`<div class="pop"><h3>${esc(z.name)}</h3><div class="culture">Culture zone${z.debated ? ' · debated' : ''}</div>
        <div class="dates">c. ${fmt(z.from)} – ${fmt(z.to)} BCE</div><p>${esc(z.story)}</p>
        ${kitHtml}${notes || firstHtml ? `<ul class="kit-notes">${notes}${firstHtml ? `<li class="later">Still to come in this culture:</li>${firstHtml}` : ''}</ul>` : ''}
        <p class="dating">Background: ${esc(z.sources)}. Outline drawn around the sites on this map. Toolkit levels are a summary from standard syntheses.</p></div>`).openOn(map);
  }
  $('caption').addEventListener('click', () => $('caption').classList.toggle('open')); // tap to read a long caption in full
  // ---------- inventions ----------
  let inventions = null, invByKey = {}, hl = null;
  function toolkitAt(key, bc) { // latest entry per invention that has started by this date
    const out = {};
    ((inventions && inventions.uses[key]) || []).forEach(u => { if (u.from >= bc && (!out[u.inv] || u.from < out[u.inv].from)) out[u.inv] = u; });
    return inventions ? inventions.inventions.map(iv => out[iv.key]).filter(Boolean) : [];
  }
  function zoneUses(z, inv, bc) { return toolkitAt(z.key, bc).find(u => u.inv === inv); }
  const hlTag = $('hlTag');
  function setHighlight(inv) {
    hl = hl === inv ? null : inv;
    if (hl && !$('showCultures').checked) { $('showCultures').checked = true; }
    hlTag.hidden = !hl;
    if (hl) { const iv = invByKey[hl]; hlTag.innerHTML = `Lit: ${iv.icon} ${esc(iv.name)} <span aria-hidden="true">×</span>`; hlTag.setAttribute('aria-label', `Stop highlighting ${iv.name}`); }
    map.closePopup();
    setCultures(current); renderGrid();
    if (hl && gridBox.hidden) { // bring every culture using it into view
      let b = null;
      cultures.zones.forEach(z => { if (z._lit && map.hasLayer(z._poly)) b = b ? b.extend(z._poly.getBounds()) : L.latLngBounds(z._poly.getBounds().getSouthWest(), z._poly.getBounds().getNorthEast()); });
      if (b) map.fitBounds(b, { padding: [24, 24], maxZoom: 6 });
    }
  }
  hlTag.addEventListener('click', () => setHighlight(hl));
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-inv]'); if (b) { e.preventDefault(); setHighlight(b.dataset.inv); } });
  // Leaflet stops clicks inside popups from bubbling, so bind the card's chips directly.
  map.on('popupopen', (e) => { const el = e.popup.getElement(); if (!el) return;
    el.querySelectorAll('[data-inv]').forEach(b => b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); setHighlight(b.dataset.inv); })); });

  // ---------- toolkit grid ----------
  const gridBox = $('grid');
  function renderGrid() {
    if (!inventions || gridBox.hidden) return;
    const zs = cultures.zones.filter(z => current <= z.from && current >= z.to && inventions.uses[z.key]);
    const head = inventions.inventions.map(iv => `<th><button data-inv="${iv.key}" class="gh${hl === iv.key ? ' on' : ''}" title="${esc(iv.name)}: ${esc(iv.about)}" aria-label="${esc(iv.name)}">${iv.icon}</button></th>`).join('');
    const rows = zs.map(z => { const kit = Object.fromEntries(toolkitAt(z.key, current).map(u => [u.inv, u]));
      return `<tr><th scope="row">${esc(z.label || z.name)}</th>${inventions.inventions.map(iv => { const u = kit[iv.key];
        return `<td class="${u ? u.level : 'none'}${u && u.debated ? ' debated' : ''}${hl === iv.key ? ' col' : ''}" title="${esc(z.label || z.name)}, ${esc(iv.name)}: ${u ? u.level + (u.debated ? ', debated' : '') : 'not used'}">${u ? (u.level === 'common' ? '●' : '•') + (u.debated ? '<sup>?</sup>' : '') : '·'}</td>`; }).join('')}</tr>`; }).join('');
    $('gridYear').textContent = `${fmt(current)} BCE`;
    $('gridBody').innerHTML = zs.length ? `<table><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>` : '<p class="dating">No culture zones with toolkits at this date. Move the slider.</p>';
  }
  $('gridBtn').addEventListener('click', () => { gridBox.hidden = !gridBox.hidden; $('gridBtn').setAttribute('aria-pressed', String(!gridBox.hidden)); renderGrid(); });
  $('gridClose').addEventListener('click', () => { gridBox.hidden = true; $('gridBtn').setAttribute('aria-pressed', 'false'); });
  function hideZone(z) { if (map.hasLayer(z._poly)) { z._poly.remove(); z._label.remove(); } }
  function setCultures(bc) {
    if (!cultures) return;
    const on = $('showCultures').checked;
    cultures.zones.forEach(z => {
      let pts = [];
      if (on && bc <= z.from && bc >= z.to) pts = z._sites.filter(x => x.start >= bc && x.end <= bc).map(x => [x.lat, x.lon]).concat(z.extra);
      if (!pts.length) { hideZone(z); return; }
      const key = pts.map(p => p.join(',')).join('|');
      if (key !== z._key) { z._key = key; const sh = zoneShape(pts); z._poly.setLatLngs(sh); z._label.setLatLng(z.labelAt || zoneCenter(pts)); }
      const f = Math.max(0.3, Math.min(1, Math.min(z.from - bc, bc - z.to) / 150)); // fade in and out at the ends
      if (hl) {
        const u = zoneUses(z, hl, bc), lit = !!u;
        z._poly.setStyle({ opacity: lit ? 1 : 0.12, fillOpacity: lit ? (u.level === 'common' ? 0.38 : 0.2) : 0.02, weight: lit ? 3 : 1.2 });
        z._lit = lit;
      } else { z._poly.setStyle({ opacity: 0.8 * f, fillOpacity: 0.14 * f, weight: 1.6 }); z._lit = null; }
      if (!map.hasLayer(z._poly)) {
        z._poly.addTo(map); z._label.addTo(map);
        const el = z._label.getElement();
        if (el && !el.dataset.bound) { el.dataset.bound = '1'; el.setAttribute('role', 'button'); el.tabIndex = 0;
          el.addEventListener('click', (e) => { L.DomEvent.stop(e); zonePopup(z); });
          el.addEventListener('keydown', (e) => { if (e.key === 'Enter') zonePopup(z); }); }
      }
    });
    const big = cultures.zones.find(z => z.key === 'ppnb'); // keep the widest zone underneath the others
    if (big && map.hasLayer(big._poly)) big._poly.bringToBack();
    cultures.zones.forEach(z => { const el = map.hasLayer(z._label) && z._label.getElement(); if (el) el.classList.toggle('dim', z._lit === false); if (z._lit) z._poly.bringToFront(); });
  }

  // ---------- compare mode ----------
  let compareOn = false, currentB = 10800, mapB = null, floodB = null, markersB = [];
  const paneB = $('paneB'), sliderB = $('sliderB'), tagA = $('tagA');
  function siteStyle(s, bc) {
    const pass = !onlyTT.checked || s.tasTepeler;
    const founded = s.start >= bc, alive = founded && s.end <= bc;
    if (pass && alive) {
      const fresh = s.start - bc < 150;
      return { alive: true, radius: sizeRadius(s, bc, fresh), color: s.tasTepeler ? '#ffffff' : '#1b1712', weight: s.tasTepeler ? 2.5 : 1.2,
        dashArray: s.uncertain ? '3 3' : null, fillColor: phaseAt(s.start).color, fillOpacity: 0.95, opacity: 1 };
    }
    if (pass && founded && showPast.checked) return { alive: false, radius: 4, color: '#1b1712', weight: 1, dashArray: null, fillColor: '#8a8070', fillOpacity: 0.45, opacity: 0.5 };
    return null;
  }
  function initMapB() {
    mapB = L.map('mapB', { zoomControl: false, attributionControl: false, minZoom: 3, maxZoom: 15 });
    L.tileLayer(esri + 'World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 15 }).addTo(mapB);
    floodB = new FloodLayer(); floodB.level = 0; floodB.addTo(mapB);
    markersB = sites.map(s => {
      const m = L.circleMarker([s.lat, s.lon], { radius: 7 });
      m.site = s; m.shown = false;
      m.bindPopup(popupHtml(s), { maxWidth: 290 });
      return m;
    });
    let syncing = false;
    const follow = (a, b) => a.on('move', () => { if (syncing || !compareOn) return; syncing = true; b.setView(a.getCenter(), a.getZoom(), { animate: false }); syncing = false; });
    follow(map, mapB); follow(mapB, map);
  }
  function updateB(bc) {
    currentB = bc;
    $('yearB').textContent = `${fmt(bc)} BCE`;
    let n = 0;
    markersB.forEach(m => {
      const st = siteStyle(m.site, bc);
      if (st) { if (st.alive) n++; m.setStyle(st); m.setRadius(st.radius); if (!m.shown) { m.addTo(mapB); m.shown = true; } if (st.alive) m.bringToFront(); }
      else if (m.shown) { m.remove(); m.shown = false; }
    });
    const t = tempAt(bc), sea = seaAt(bc);
    $('infoB').textContent = `${phaseAt(bc).name} · ${n} sites · ${t > 0 ? '+' : '−'}${Math.abs(t).toFixed(1)}°C · sea ${sea < -0.5 ? '−' : ''}${Math.abs(Math.round(sea))} m`;
    const lvl = Math.round(sea);
    if (floodB.level !== lvl) { floodB.level = lvl; Object.values(floodB._tiles || {}).forEach(tl => paintFlood(tl.el, lvl)); }
    if (String(-bc) !== sliderB.value) sliderB.value = -bc;
  }
  function setCompare(on) {
    compareOn = on;
    $('compareBtn').setAttribute('aria-pressed', String(on));
    paneB.hidden = !on; tagA.hidden = !on; tagA.textContent = `${fmt(current)} BCE`;
    $('maps').classList.toggle('comparing', on);
    const c = map.getCenter(), z = map.getZoom();
    if (on) {
      if (!mapB) initMapB();
      if (currentB === current) currentB = Math.min(START, current + 1500);
      setTimeout(() => {
        map.invalidateSize({ pan: false }); mapB.invalidateSize({ pan: false });
        map.setView(c, z, { animate: false }); mapB.setView(c, z, { animate: false });
        updateB(currentB);
      }, 30);
    } else setTimeout(() => { map.invalidateSize({ pan: false }); map.setView(c, z, { animate: false }); }, 30);
    saveUrl();
  }
  sliderB.addEventListener('input', () => { updateB(-Number(sliderB.value)); saveUrl(); });
  $('compareBtn').addEventListener('click', () => setCompare(!compareOn));

  // ---------- story tour ----------
  let story = null, storyAt = -1, savedLayers = null;
  const storyBox = $('story');
  const LAYER_IDS = { cultures: 'showCultures', firsts: 'showFirsts', dna: 'showDna', obsidian: 'showObs', crops: 'showCrops', names: 'showNames', climate: 'showClimate' };
  function setChip(id, val) { const el = $(id); if (el.checked !== val) { el.checked = val; el.dispatchEvent(new Event('change')); } }
  function showStop(i) {
    storyAt = i; const st = story.stops[i];
    $('storyStep').textContent = `Tour · ${i + 1} of ${story.stops.length} · ${fmt(st.year)} BCE`;
    $('storyTitle').textContent = st.title; $('storyText').textContent = st.text;
    $('storyPrev').disabled = i === 0; $('storyNext').textContent = i === story.stops.length - 1 ? 'Finish' : 'Next';
    stop(); map.closePopup();
    Object.entries(LAYER_IDS).forEach(([k, id]) => setChip(id, k === 'climate' ? savedLayers[id] : !!st.layers[k]));
    if (onlyTT.checked) { onlyTT.checked = false; }
    update(st.year); saveUrl();
    map.flyToBounds(st.bounds, { duration: 1.0, paddingBottomRight: [0, storyBox.offsetHeight] });
  }
  function startTour() {
    if (!story) return;
    if (compareOn) setCompare(false);
    gridBox.hidden = true; $('gridBtn').setAttribute('aria-pressed', 'false'); if (hl) setHighlight(hl);
    savedLayers = Object.fromEntries(Object.values(LAYER_IDS).map(id => [id, $(id).checked]));
    storyBox.hidden = false; showStop(0); $('storyNext').focus();
  }
  function endTour() {
    if (storyBox.hidden) return;
    storyBox.hidden = true; storyAt = -1;
    if (savedLayers) Object.entries(savedLayers).forEach(([id, v]) => setChip(id, v));
  }
  $('tourBtn').addEventListener('click', () => storyBox.hidden ? startTour() : endTour());
  $('storyClose').addEventListener('click', endTour);
  $('storyPrev').addEventListener('click', () => { if (storyAt > 0) showStop(storyAt - 1); });
  $('storyNext').addEventListener('click', () => { if (storyAt < story.stops.length - 1) showStop(storyAt + 1); else endTour(); });

  // ---------- axis ----------
  function drawAxis() {
    const ax = $('axis'); if (!ax) return;
    const marks = [15000, 12000, 9000, 6000, 3000, END];
    ax.innerHTML = marks.map((y, i) => `<span style="left:calc(13px + (100% - 26px) * ${(START - y) / (START - END)})"${i === 0 ? ' class="first"' : i === marks.length - 1 ? ' class="last"' : y === 3000 ? ' class="narrow-hide"' : ''}>${fmt(y)}${i === 0 || i === marks.length - 1 ? ' BCE' : ''}</span>`).join('');
  }
  drawAxis();

  // ---------- site count strip ----------
  const countStrip = $('countStrip');
  function drawCounts() {
    if (!sites.length) return;
    const dpr = window.devicePixelRatio || 1, w = countStrip.clientWidth, h = countStrip.clientHeight;
    countStrip.width = w * dpr; countStrip.height = h * dpr;
    const ctx = countStrip.getContext('2d'); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h);
    const pad = 13, STEP = 50, bins = [];
    for (let bc = START; bc >= END; bc -= STEP) bins.push(sites.filter(s => s.start >= bc && s.end <= bc).length);
    const max = Math.max(...bins), bw = (w - 2 * pad) / bins.length;
    ctx.fillStyle = 'rgba(226,165,74,.62)';
    bins.forEach((n, i) => { const bh = n / max * (h - 3); ctx.fillRect(pad + i * bw, h - bh, Math.max(1, bw - 0.6), bh); });
    ctx.font = '9.5px system-ui, sans-serif'; ctx.fillStyle = 'rgba(243,234,216,.7)'; ctx.textBaseline = 'top';
    ctx.fillText(`Sites lived in (peak ${max})`, pad, 0);
  }

  // ---------- climate strip ----------
  const strip = $('climateStrip');
  function drawStrip() {
    const dpr = window.devicePixelRatio || 1;
    const w = strip.clientWidth, h = strip.clientHeight;
    strip.width = w * dpr; strip.height = h * dpr;
    const ctx = strip.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const pad = 13; // half the slider thumb, so the strip lines up with the thumb
    const x = (bc) => pad + (START - bc) / (START - END) * (w - 2 * pad);
    CLIMATE.forEach(c => {
      const x0 = x(Math.min(c.from, START)), x1 = x(Math.max(c.to, END));
      if (x1 <= x0) return;
      ctx.fillStyle = c.color; ctx.fillRect(x0, 0, x1 - x0, h);
    });
    // labels
    ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(243,234,216,.75)'; ctx.textBaseline = 'top';
    const labels = [['Glacial', 13850], ['Bølling–Allerød', 11800], ['Y. Dryas', 10300], ['Holocene', 7900], ['8.2k', 6200], ['4.2k', 2100]];
    labels.forEach(([label, bc]) => {
      const t = (w < 560 && label === 'Bølling–Allerød') ? 'B–A' : (w < 420 && label === 'Y. Dryas') ? 'YD' : label;
      const tw = ctx.measureText(t).width;
      ctx.fillText(t, Math.max(2, Math.min(w - tw - 2, x(bc) - tw / 2)), 2);
    });
    // temperature line
    const yT = (t) => h - 3 - (t - T_MIN) / (T_MAX - T_MIN) * (h - 16);
    ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    const grad = ctx.createLinearGradient(0, yT(T_MIN), 0, yT(T_MAX));
    T_STOPS.forEach(([f, c]) => grad.addColorStop(f, `rgb(${c.join(',')})`));
    ctx.strokeStyle = grad; ctx.beginPath();
    let first = true;
    for (let bc = START; bc >= END; bc -= 20) {
      const px = x(bc), py = yT(tempAt(bc));
      if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (seaAnchors.length) {
      const yS = (m) => h - 3 - (m - SEA_MIN) / (0 - SEA_MIN) * (h - 16);
      ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(120,210,220,.9)';
      ctx.beginPath();
      for (let bc = START; bc >= END; bc -= 50) { const px = x(bc), py = yS(seaAt(bc)); bc === START ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // ---------- update ----------
  let current = 9600;
  function update(bc) {
    current = bc;
    const ph = phaseAt(bc), cl = climateAt(bc);
    yearLabel.textContent = `${fmt(bc)} BCE`;
    phaseLabel.textContent = `${ph.name} · ${cl.name}`;
    let active = 0;
    markers.forEach(m => {
      const s = m.site;
      const pass = !onlyTT.checked || s.tasTepeler;
      const founded = s.start >= bc, alive = founded && s.end <= bc;
      let style = null;
      if (pass && alive) {
        active++;
        const fresh = s.start - bc < 150;
        style = { radius: sizeRadius(s, bc, fresh), color: s.tasTepeler ? '#ffffff' : '#1b1712',
          weight: s.tasTepeler ? 2.5 : 1.2, dashArray: s.uncertain ? '3 3' : null,
          fillColor: m.color, fillOpacity: 0.95, opacity: 1 };
      } else if (pass && founded && showPast.checked) {
        style = { radius: 4, color: '#1b1712', weight: 1, dashArray: null, fillColor: '#8a8070', fillOpacity: 0.45, opacity: 0.5 };
      }
      if (style) {
        m.setStyle(style); m.setRadius(style.radius);
        if (!m.shown) { m.addTo(map); m.shown = true; makeFocusable(m); }
        if (alive) m.bringToFront();
      } else if (m.shown) { m.remove(); m.shown = false; }
    });
    countLabel.textContent = `${active} site${active === 1 ? '' : 's'} occupied`;
    setThermo(tempAt(bc));
    const sea = seaAt(bc);
    $('seaValue').textContent = `Sea ${sea < -0.5 ? '−' : ''}${Math.abs(Math.round(sea))} m`;
    setFlood(sea);
    setClimate(bc);
    setIce(bc);
    setDna(bc);
    setFirsts(bc);
    setObsidian(bc);
    setCaption(bc);
    setCultures(bc);
    renderGrid();
    if (compareOn) tagA.textContent = `${fmt(bc)} BCE`;
    if (String(-bc) !== slider.value) slider.value = -bc;
  }
  let urlTimer = null;
  function saveUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const u = new URL(location.href); u.searchParams.set('year', current);
      if (compareOn) u.searchParams.set('compare', currentB); else u.searchParams.delete('compare');
      history.replaceState(null, '', u);
    }, 300);
  }

  slider.addEventListener('input', () => { stop(); update(-Number(slider.value)); saveUrl(); });
  showPast.addEventListener('change', () => update(current));
  $('showDna').addEventListener('change', (e) => {
    if (e.target.checked) setDna(current); else dnaLayer.eachLayer(m => m.remove());
  });
  $('showCultures').addEventListener('change', () => setCultures(current));
  $('showFirsts').addEventListener('change', (e) => {
    if (e.target.checked) setFirsts(current); else firstLayer.eachLayer(m => m.remove());
  });
  $('showObs').addEventListener('change', (e) => {
    if (e.target.checked) setObsidian(current); else { obsLayer.remove(); obsLines.forEach(l => l.remove()); }
  });
  $('showCrops').addEventListener('change', (e) => { e.target.checked ? cropLayer.addTo(map) : cropLayer.remove(); });
  $('showClimate').addEventListener('change', (e) => { e.target.checked ? climateLayer.addTo(map) : climateLayer.remove(); });
  $('showCoast').addEventListener('change', (e) => {
    if (e.target.checked) { flood.addTo(map); floodLevel = NaN; setFlood(seaAt(current)); } else flood.remove();
  });
  // Zoom to the Şanlıurfa hills when showing only Taş Tepeler, and back out after.
  function fitSites(list) { map.flyToBounds(L.latLngBounds(list.map(x => [x.lat, x.lon])), { padding: [24, 24], duration: 0.8 }); }
  onlyTT.addEventListener('change', () => { update(current); fitSites(onlyTT.checked ? sites.filter(x => x.tasTepeler) : sites); });
  showNames.addEventListener('change', () => { bindNames(); update(current); });

  // ---------- play ----------
  let playing = false, last = 0, raf = 0;
  const YEARS_PER_SEC = 600;
  function step(ts) {
    if (!playing) return;
    if (!last) last = ts;
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    let bc = current - YEARS_PER_SEC * dt;
    if (bc <= END) { bc = END; update(bc); stop(); saveUrl(); return; }
    update(Math.round(bc));
    raf = requestAnimationFrame(step);
  }
  function start() {
    if (current <= END + 5) update(START);
    playing = true; last = 0; playBtn.textContent = '❚❚'; playBtn.setAttribute('aria-label', 'Pause');
    raf = requestAnimationFrame(step);
  }
  function stop() {
    playing = false; cancelAnimationFrame(raf); playBtn.textContent = '▶'; playBtn.setAttribute('aria-label', 'Play');
  }
  playBtn.addEventListener('click', () => playing ? (stop(), saveUrl()) : start());

  // ---------- legend & about ----------
  // On a wide screen, show the key on a first visit so the colours are explained up front.
  // Phones skip this: the key would cover most of the map.
  try { if (window.matchMedia('(min-width: 700px)').matches && !localStorage.getItem('saeculum-key-seen')) { $('legend').hidden = false; $('legendBtn').setAttribute('aria-pressed', 'true'); localStorage.setItem('saeculum-key-seen', '1'); } } catch (e) { /* storage blocked */ }
  $('moistList').innerHTML = MOIST.map((c, i) => `<span class="msw" style="background:rgb(${c.join(',')})" title="${['Very dry', 'Dry', 'Moderate', 'Wet', 'Very wet'][i]}"></span>`).join('');
  $('legendList').innerHTML = PHASES.map(p => `<li><span class="sw" style="background:${p.color}"></span>${p.name}${
    p.key === 'epi' ? ' (before 12,800 BCE)' : p.to < 0 ? ` (after ${fmt(p.from)} BCE)` : ` (${fmt(p.from)}–${fmt(p.to)} BCE)`}</li>`).join('');
  const legend = $('legend'), legendBtn = $('legendBtn');
  legendBtn.addEventListener('click', () => { legend.hidden = !legend.hidden; legendBtn.setAttribute('aria-pressed', String(!legend.hidden)); });
  $('legendClose').addEventListener('click', () => { legend.hidden = true; legendBtn.setAttribute('aria-pressed', 'false'); });
  const about = $('about');
  $('infoBtn').addEventListener('click', () => { about.hidden = false; $('aboutClose').focus(); });
  $('aboutClose').addEventListener('click', () => { about.hidden = true; });
  about.addEventListener('click', (e) => { if (e.target === about) about.hidden = true; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSearch(); endTour(); gridBox.hidden = true; about.hidden = true; legend.hidden = true; legendBtn.setAttribute('aria-pressed', 'false'); }
    if (e.target === slider) return;
    if (e.key === ' ' && !about.hidden) return;
    if (e.key === 'ArrowRight') { stop(); update(Math.max(END, current - 100)); saveUrl(); }
    if (e.key === 'ArrowLeft') { stop(); update(Math.min(START, current + 100)); saveUrl(); }
  });

  // ---------- load ----------
  Promise.all([fetch('data/sites.json?v=11').then(r => r.json()), fetch('data/sizes.json?v=2').then(r => r.json()), fetch('data/climate.json?v=2').then(r => r.json()),
               fetch('data/sealevel.json?v=2').then(r => r.json()), fetch('data/climate_zones.json?v=7').then(r => r.json()),
               fetch('data/adna.json?v=8').then(r => r.json()), fetch('data/firsts.json?v=8').then(r => r.json()),
               fetch('data/obsidian.json?v=2').then(r => r.json()), fetch('data/wildcrops.json?v=2').then(r => r.json()),
               fetch('data/events.json?v=6').then(r => r.json()), fetch('data/cultures.json?v=13').then(r => r.json()),
               fetch('data/story.json?v=8').then(r => r.json()), fetch('data/inventions.json?v=10').then(r => r.json()), fetch('data/ice.json?v=1').then(r => r.json())])
    .then(([s, sz, c, sl, cz, dn, fi, ob, wc, ev, cu, sy, iv, ic]) => {
      ice = ic;
      inventions = iv; invByKey = Object.fromEntries(iv.inventions.map(x => [x.key, x]));
      story = sy;
      adna = dn; buildDna();
      firsts = fi; buildFirsts();
      buildCrops(wc);
      events = ev.events;
      czones = cz; buildClimate();
      sizes = sz.sites; sites = s; climate = c.points;
      seaAnchors = sl.anchors_ka_bp.map(([ka, m]) => [Math.round(ka * 1000 - 1950), m]);
      flood.addTo(map);
      buildMarkers();
      obs = ob; buildObsidian();
      cultures = cu; buildCultures();
      placeZeroTick();
      const q = Number(new URLSearchParams(location.search).get('year'));
      const y0 = q >= END && q <= START ? Math.round(q) : 9600;
      const near = sites.filter(x => x.lon > -30 && x.start >= y0 - 300 && x.end <= y0 + 300); // open on the Old World sites of the chosen date
      map.fitBounds(L.latLngBounds((near.length >= 5 ? near : sites).map(x => [x.lat, x.lon])), { padding: [16, 16] });
      update(y0);
      drawStrip(); drawCounts();
      const qb = Number(new URLSearchParams(location.search).get('compare'));
      if (qb >= END && qb <= START) { currentB = Math.round(qb); setCompare(true); }
    })
    .catch(err => { countLabel.textContent = 'Could not load the site data.'; console.error(err); });
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { drawStrip(); drawCounts(); }, 150); });
})();
