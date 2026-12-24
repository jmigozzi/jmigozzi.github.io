/* Shared code for the two rugby maps. Everything it needs is stored in this folder:
   no API key, no tile server, no outside library. Data files are in data/. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BLUE = '#2166ac', ORANGE = '#d95f0e';

  /* The map is cut at the Bering Strait, not at 180°, so that Fiji, Samoa and Tonga stay together */
  PLAYERS.forEach(d => { if (d.lo < -169) d.lo += 360; });

  function count(rows, key) {
    const m = new Map();
    rows.forEach(d => m.set(d[key], (m.get(d[key]) || 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  /* Horizontal bars, with a "show all" button when the list is long */
  function bars(el, data, o) {
    o = Object.assign({ limit: 10, max: 0, unit: '', all: 'Show all', less: 'Show fewer' }, o);
    const max = o.max || Math.max(1, ...data.map(d => d[1]));
    const draw = open => {
      const rows = open ? data : data.slice(0, o.limit);
      el.innerHTML = '<ol class="bars">' + rows.map(d =>
        `<li title="${esc(d[0])}: ${d[1]}${o.unit}"><span>${esc(d[0])}</span><i><b style="width:${100 * d[1] / max}%"></b></i><em>${d[1]}${o.unit}</em></li>`).join('') + '</ol>' +
        (data.length > o.limit ? `<button type="button" class="more-button">${open ? o.less : `${o.all} (${data.length})`}</button>` : '');
      const b = el.querySelector('button');
      if (b) b.onclick = () => { draw(!open); el.querySelector('button').focus(); };
    };
    draw(false);
  }

  function makeMap(id, departements) {
    const map = L.map(id, {
      renderer: L.canvas({ tolerance: 5, padding: 0.5 }), minZoom: 0, maxZoom: 10, zoomSnap: 0.25,
      scrollWheelZoom: false, dragging: !L.Browser.mobile, worldCopyJump: false, maxBounds: [[-75, -190], [85, 215]]
    });
    const land = { stroke: true, color: '#b9c2be', weight: 0.7, fillColor: '#f1f3f2', fillOpacity: 1, interactive: false };
    L.geoJSON(COUNTRIES, { style: land }).addTo(map);
    if (departements) {
      const layer = L.geoJSON(DEPARTEMENTS, { style: land });
      const toggle = () => map.getZoom() >= 4.5 ? layer.addTo(map).bringToBack() && base() : layer.remove();
      const base = () => map.eachLayer(l => { if (l.feature && l.feature.properties.name) l.bringToBack(); });
      map.on('zoomend', toggle);
    }
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    map.attributionControl.addAttribution('Natural Earth' + (departements ? ', © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' : ''));
    map.on('click', () => map.scrollWheelZoom.enable());
    map.on('zoomend', () => map.eachLayer(l => { if (l.options.n) l.setRadius(radius(l.options.n, map.getZoom())); }));
    map.on('mouseout', () => map.scrollWheelZoom.disable());
    return map;
  }

  /* One circle per birthplace, with an area proportional to the number of players */
  const radius = (n, z) => Math.max(z < 3 ? 2.5 : 3.5, 3.2 * Math.sqrt(n) * Math.min(1, 0.25 + 0.1 * z));
  function circles(map, layer, rows, o) {
    layer.clearLayers();
    const g = new Map();
    rows.forEach(d => {
      const k = [d.la.toFixed(2), d.lo.toFixed(2), o.group(d)].join('|');
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(d);
    });
    [...g.values()].sort((a, b) => b.length - a.length).forEach(p => {
      const c = L.circleMarker([p[0].la, p[0].lo], { n: p.length, radius: radius(p.length, map.getZoom()), color: '#fff', weight: 1, fillColor: o.color(p[0]), fillOpacity: 0.8 })
        .bindPopup(`<strong>${esc(o.place(p[0]))}</strong><ul>` + p.map(o.line).join('') + '</ul>', { maxHeight: 220, minWidth: 180 })
        .addTo(layer);
      if (!L.Browser.mobile) c.bindTooltip(`${esc(o.place(p[0]))} (${p.length})`);
    });
  }
  const link = d => `<a href="${esc(d.u)}">${esc(d.n)}</a>`;

  window.frenchRugby = function () {
    const map = makeMap('map', true), layer = L.layerGroup().addTo(map);
    const world = () => map.fitBounds([[-44, -155], [62, 188]]), metro = () => map.fitBounds([[42.3, -4.8], [51.1, 8.2]]);
    $('world').onclick = world; $('metropolitan').onclick = metro;
    const from = $('from'), to = $('to');
    function update() {
      const a = +from.value, b = +to.value, rows = PLAYERS.filter(d => d.y >= a && d.y <= b);
      $('from-out').textContent = a; $('to-out').textContent = b;
      const abroad = rows.filter(d => d.p !== 'France').length, overseas = rows.filter(d => d.o).length;
      $('summary').textContent = `${rows.length} players: ${rows.length - abroad - overseas} born in metropolitan France, ${overseas} in overseas France, ${abroad} abroad`;
      circles(map, layer, rows, {
        group: d => d.c, color: () => BLUE, place: d => d.p === 'France' ? d.c : d.c === d.p ? `${d.p} (town unknown)` : `${d.c}, ${d.p}`,
        line: d => `<li>${link(d)}<br>${d.y}, ${d.m} cap${d.m > 1 ? 's' : ''}</li>`
      });
      bars($('countries'), count(rows.filter(d => d.p !== 'France'), 'p'));
      bars($('regions'), count(rows, 'r'));
      bars($('cities'), count(rows.filter(d => d.c !== d.p), 'c'));
    }
    from.oninput = () => { if (+from.value > +to.value) to.value = from.value; update(); };
    to.oninput = () => { if (+to.value < +from.value) from.value = to.value; update(); };
    world(); update();
  };

  window.worldCup = function () {
    const map = makeMap('map', false), layer = L.layerGroup().addTo(map), sel = $('team');
    const world = () => map.fitBounds([[-46, -128], [62, 190]]);
    const teams = Object.keys(SQUADS).sort(), away = d => d.t !== d.c;
    sel.innerHTML = '<option value="">All teams</option>' + teams.map(t => `<option>${esc(t)}</option>`).join('');
    let open = false;
    function table(rows) {
      const show = open ? rows : rows.slice(0, 12);
      $('players').innerHTML = '<table><thead><tr><th>Player</th><th>Team</th><th>Position</th><th>Club</th><th>Place of birth</th><th>Caps</th></tr></thead><tbody>' +
        show.map(d => `<tr><td>${link(d)}</td><td>${esc(d.t)}</td><td>${esc(d.po)}</td><td>${esc(d.cl)}</td><td>${esc(d.b)}</td><td>${d.k}</td></tr>`).join('') + '</tbody></table>';
      const b = $('players-more');
      b.hidden = rows.length <= 12; b.textContent = open ? 'Show fewer' : `Show all players (${rows.length})`;
      b.onclick = () => { open = !open; table(rows); };
    }
    function update() {
      const t = sel.value, rows = PLAYERS.filter(d => !t || d.t === t), n = rows.filter(away).length;
      open = false;
      $('summary').textContent = `${t || 'All teams'}: ${rows.length} players mapped, ${n} born outside the country they represent`;
      circles(map, layer, rows.slice().sort((a, b) => away(a) - away(b)), {
        group: d => d.c + away(d), color: d => away(d) ? ORANGE : BLUE, place: d => d.b,
        line: d => `<li>${link(d)}<br>${esc(d.t)}, ${esc(d.po.toLowerCase())}</li>`
      });
      bars($('squad'), count(rows, 'c'), { limit: 10 });
      table(rows);
      if (t) map.fitBounds(L.latLngBounds(rows.map(d => [d.la, d.lo])).pad(0.15), { maxZoom: 7 }); else world();
    }
    sel.onchange = update; world(); update();
    bars($('foreign'), teams.map(t => { const r = PLAYERS.filter(d => d.t === t); return [t, Math.round(100 * r.filter(away).length / r.length)]; }).sort((a, b) => b[1] - a[1]), { limit: 20, max: 100, unit: '%' });
    bars($('complete'), teams.map(t => [t, Math.round(100 * PLAYERS.filter(d => d.t === t).length / SQUADS[t])]).sort((a, b) => b[1] - a[1]), { limit: 20, max: 100, unit: '%' });
  };
})();
