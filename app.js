(() => {
  'use strict';

  const START = 15000, END = 6000; // years BCE shown on the slider

  // Cultural phases (Levantine scheme, cal BCE). Boundaries vary by region.
  const PHASES = [
    { key: 'epi',   name: 'Late Epipaleolithic', from: 99999, to: 12800, color: '#9c8f7a' },
    { key: 'nat',   name: 'Natufian',            from: 12800, to: 9700,  color: '#d9b85c' },
    { key: 'ppna',  name: 'PPNA',                from: 9700,  to: 8800,  color: '#e8734f' },
    { key: 'eppnb', name: 'Early PPNB',          from: 8800,  to: 8300,  color: '#c94f7c' },
    { key: 'mppnb', name: 'Middle PPNB',         from: 8300,  to: 7500,  color: '#8e63c7' },
    { key: 'lppnb', name: 'Late PPNB',           from: 7500,  to: 7000,  color: '#4f86d9' },
    { key: 'ppnc',  name: 'Final PPNB / PPNC',   from: 7000,  to: 6400,  color: '#3fb0a6' },
    { key: 'pn',    name: 'Pottery Neolithic',   from: 6400,  to: -9999, color: '#7fbf5a' },
  ];
  // Greenland climate events (Rasmussen et al. 2014, converted to BCE).
  const CLIMATE = [
    { name: 'Late glacial (Oldest Dryas)', from: 99999, to: 12700, color: 'rgba(111,183,232,.20)' },
    { name: 'Bølling–Allerød warm period', from: 12700, to: 10900, color: 'rgba(232,115,79,.16)' },
    { name: 'Younger Dryas cold snap',     from: 10900, to: 9700,  color: 'rgba(111,183,232,.30)' },
    { name: 'Early Holocene',              from: 9700,  to: 6300,  color: 'rgba(232,165,74,.14)' },
    { name: '8.2 ka cold event',           from: 6300,  to: 6100,  color: 'rgba(111,183,232,.34)' },
    { name: 'Holocene',                    from: 6100,  to: -9999, color: 'rgba(232,165,74,.14)' },
  ];
  const T_MIN = -22, T_MAX = 6;

  const $ = (id) => document.getElementById(id);
  const slider = $('slider'), yearLabel = $('yearLabel'), phaseLabel = $('phaseLabel'), countLabel = $('countLabel');
  const playBtn = $('playBtn'), showPast = $('showPast'), onlyTT = $('onlyTT'), showNames = $('showNames');
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const phaseAt = (bc) => PHASES.find(p => bc <= p.from && bc > p.to) || PHASES[PHASES.length - 1];
  const climateAt = (bc) => CLIMATE.find(c => bc <= c.from && bc > c.to) || CLIMATE[CLIMATE.length - 1];

  // ---------- map ----------
  const map = L.map('map', { zoomControl: true, attributionControl: true, minZoom: 4, maxZoom: 15, worldCopyJump: false });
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
      <div class="dates">c. ${fmt(s.start)} – ${fmt(s.end)} BCE${badges}</div>
      <p>${esc(s.note)}</p>
      <p class="dating">${esc(s.dating)}</p>
      <p class="dating">${esc(s.region)} · founded in the ${esc(ph.name)}</p>
      <a href="${esc(s.source)}" target="_blank" rel="noopener">Source: ${esc(host)}</a></div>`;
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
    el.setAttribute('aria-label', `${m.site.name}, c. ${fmt(m.site.start)} to ${fmt(m.site.end)} BCE`);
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
  // The Black Sea and the Caspian are left out: their levels moved on their own.
  const EXCLUDE = [[27.3, 41.05, 42.5, 47.6], [46.3, 36.3, 55.8, 47.8]]; // [w, s, e, n]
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
        paintFlood(c); done(null, c);
      };
      img.onerror = () => done(null, c);
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${coords.z}/${coords.x}/${coords.y}.png`;
      return c;
    }
  });
  let floodLevel = 0;
  function paintFlood(c) {
    if (!c._elev) return;
    const el = c._elev, d = c._img.data, lvl = floodLevel;
    for (let k = 0, j = 0; k < 65536; k++, j += 4) {
      const v = el[k];
      if (v < 0 && v >= lvl) { d[j] = 205; d[j + 1] = 182; d[j + 2] = 132; d[j + 3] = 235; }
      else d[j + 3] = 0;
    }
    c.getContext('2d').putImageData(c._img, 0, 0);
  }
  const flood = new FloodLayer();
  let floodQueued = false;
  function setFlood(level) {
    const lvl = Math.round(level);
    if (lvl === floodLevel) return;
    floodLevel = lvl;
    if (floodQueued) return;
    floodQueued = true;
    requestAnimationFrame(() => {
      floodQueued = false;
      if (!map.hasLayer(flood)) return;
      Object.values(flood._tiles || {}).forEach(t => paintFlood(t.el));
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
      const age = m.first.from - bc, on = age >= 0;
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
      .map(x => ({ kind: 'site', item: x, label: x.name, sub: `${x.region} · c. ${fmt(x.start)}–${fmt(x.end)} BCE` }));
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
    const labels = [['Glacial', 13850], ['Bølling–Allerød', 11800], ['Y. Dryas', 10300], ['Holocene', 8000], ['8.2k', 6200]];
    labels.forEach(([label, bc]) => {
      const t = (w < 420 && label === 'Bølling–Allerød') ? 'B–A' : label;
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
        style = { radius: fresh ? 9 : 7, color: s.tasTepeler ? '#ffffff' : '#1b1712',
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
    setDna(bc);
    setFirsts(bc);
    setObsidian(bc);
    setCaption(bc);
    if (String(-bc) !== slider.value) slider.value = -bc;
  }
  let urlTimer = null;
  function saveUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const u = new URL(location.href); u.searchParams.set('year', current); history.replaceState(null, '', u);
    }, 300);
  }

  slider.addEventListener('input', () => { stop(); update(-Number(slider.value)); saveUrl(); });
  showPast.addEventListener('change', () => update(current));
  $('showDna').addEventListener('change', (e) => {
    if (e.target.checked) setDna(current); else dnaLayer.eachLayer(m => m.remove());
  });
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
  const YEARS_PER_SEC = 450;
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
    p.key === 'epi' ? ' (before 12,800 BCE)' : p.key === 'pn' ? ' (after 6,400 BCE)' : ` (${fmt(p.from)}–${fmt(p.to)} BCE)`}</li>`).join('');
  const legend = $('legend'), legendBtn = $('legendBtn');
  legendBtn.addEventListener('click', () => { legend.hidden = !legend.hidden; legendBtn.setAttribute('aria-pressed', String(!legend.hidden)); });
  $('legendClose').addEventListener('click', () => { legend.hidden = true; legendBtn.setAttribute('aria-pressed', 'false'); });
  const about = $('about');
  $('infoBtn').addEventListener('click', () => { about.hidden = false; $('aboutClose').focus(); });
  $('aboutClose').addEventListener('click', () => { about.hidden = true; });
  about.addEventListener('click', (e) => { if (e.target === about) about.hidden = true; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSearch(); about.hidden = true; legend.hidden = true; legendBtn.setAttribute('aria-pressed', 'false'); }
    if (e.target === slider) return;
    if (e.key === ' ' && !about.hidden) return;
    if (e.key === 'ArrowRight') { stop(); update(Math.max(END, current - 100)); saveUrl(); }
    if (e.key === 'ArrowLeft') { stop(); update(Math.min(START, current + 100)); saveUrl(); }
  });

  // ---------- load ----------
  Promise.all([fetch('data/sites.json?v=1').then(r => r.json()), fetch('data/climate.json?v=1').then(r => r.json()),
               fetch('data/sealevel.json?v=1').then(r => r.json()), fetch('data/climate_zones.json?v=1').then(r => r.json()),
               fetch('data/adna.json?v=1').then(r => r.json()), fetch('data/firsts.json?v=1').then(r => r.json()),
               fetch('data/obsidian.json?v=1').then(r => r.json()), fetch('data/wildcrops.json?v=1').then(r => r.json()),
               fetch('data/events.json?v=1').then(r => r.json())])
    .then(([s, c, sl, cz, dn, fi, ob, wc, ev]) => {
      adna = dn; buildDna();
      firsts = fi; buildFirsts();
      buildCrops(wc);
      events = ev.events;
      czones = cz; buildClimate();
      sites = s; climate = c.points;
      seaAnchors = sl.anchors_ka_bp.map(([ka, m]) => [Math.round(ka * 1000 - 1950), m]);
      flood.addTo(map);
      buildMarkers();
      obs = ob; buildObsidian();
      map.fitBounds(L.latLngBounds(sites.map(x => [x.lat, x.lon])), { padding: [16, 16] });
      placeZeroTick();
      const q = Number(new URLSearchParams(location.search).get('year'));
      update(q >= END && q <= START ? Math.round(q) : 9600);
      drawStrip();
    })
    .catch(err => { countLabel.textContent = 'Could not load the site data.'; console.error(err); });
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawStrip, 150); });
})();
