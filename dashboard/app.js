// Token Radar dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail card with the model's own inputs and the protocol's farm plan, and a
// Live view of the protocols that already trade. No network: every byte it
// shows is in data.js. State lives in the URL hash, so a view is a link:
// #tab=board|live, #q=text, #cat=Category, #chain=Chain, #sort=implied|tvl|
// change|age|name, #row=slug.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var rows = DATA.rows;
  var live = DATA.live;
  var model = DATA.model;

  var state = { tab: 'board', q: '', cat: 'all', chain: 'all', sort: 'implied', row: null };

  function parseHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      var k = decodeURIComponent(kv[0] || '');
      var v = decodeURIComponent(kv[1] || '');
      if (k === 'tab' && (v === 'board' || v === 'live')) state.tab = v;
      else if (k === 'q') state.q = v;
      else if (k === 'cat') state.cat = v;
      else if (k === 'chain') state.chain = v;
      else if (k === 'sort' && ['implied', 'tvl', 'change', 'age', 'name'].indexOf(v) >= 0) state.sort = v;
      else if (k === 'row') state.row = v || null;
    });
  }

  function writeHash() {
    var parts = [];
    if (state.tab !== 'board') parts.push('tab=' + encodeURIComponent(state.tab));
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.cat !== 'all') parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.chain !== 'all') parts.push('chain=' + encodeURIComponent(state.chain));
    if (state.sort !== 'implied') parts.push('sort=' + encodeURIComponent(state.sort));
    if (state.row) parts.push('row=' + encodeURIComponent(state.row));
    var hash = parts.length ? '#' + parts.join('&') : '#';
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic.
  function impliedOf(row) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function stat(label, value) {
    return el('div', null, el('dt', { text: label }), el('dd', { text: value }));
  }

  function fillSelect(select, values, allLabel) {
    values.forEach(function (v) {
      select.appendChild(el('option', { value: v, text: v }));
    });
    select.value = allLabel;
  }

  function shortChains(chains) {
    if (!chains.length) return '—';
    if (chains.length <= 3) return chains.join(', ');
    return chains.slice(0, 3).join(', ') + ' +' + (chains.length - 3) + ' more';
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.cat !== 'all' && (r.category || '—') !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var key = state.sort;
    out.sort(function (a, b) {
      if (key === 'name') return a.name.localeCompare(b.name);
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'change') return (b.change_7d === null ? -Infinity : b.change_7d) - (a.change_7d === null ? -Infinity : a.change_7d);
      if (key === 'age') return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      return b.implied_value_usd - a.implied_value_usd;
    });
    return out;
  }

  // The watchlist membership comes from data.js, which carries the snapshot's
  // forty watchlist slugs alongside the rows.
  var WATCHLIST = null;
  if (DATA.watchlist_slugs) {
    WATCHLIST = {};
    DATA.watchlist_slugs.forEach(function (s) { WATCHLIST[s] = true; });
  }

  function badgeFor(r) {
    if (WATCHLIST && WATCHLIST[r.slug]) return el('span', { class: 'badge watch', text: 'Watchlist' });
    return el('span', { class: 'badge early', text: 'Early' });
  }

  function renderStats() {
    var stats = document.getElementById('stats');
    stats.appendChild(stat('Board rows', String(DATA.board_size)));
    stats.appendChild(stat('Watchlist', String(DATA.watchlist_size)));
    stats.appendChild(stat('Early rows', String(DATA.early_size)));
    stats.appendChild(stat('Already trading', String(DATA.live_size)));
    stats.appendChild(stat('Snapshot', DATA.as_of));
    stats.appendChild(stat('Model', DATA.model_version));
  }

  function renderFilters() {
    var cats = [];
    var chains = [];
    rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort();
    chains.sort();
    fillSelect(document.getElementById('cat'), cats, 'all');
    fillSelect(document.getElementById('chain'), chains, 'all');
    document.getElementById('q').value = state.q;
    document.getElementById('cat').value = state.cat;
    document.getElementById('chain').value = state.chain;
    document.getElementById('sort').value = state.sort;
  }

  function changeCell(n) {
    var td = el('td', { class: 'num ' + (n === null ? '' : n >= 0 ? 'up' : 'down'), text: fmtPct(n) });
    return td;
  }

  function renderBoard() {
    var host = document.getElementById('board');
    host.textContent = '';
    var list = filteredRows();
    document.getElementById('count').textContent =
      'Showing ' + list.length + ' of ' + rows.length + ' rows · ' + DATA.watchlist_size + ' watchlist · ' + DATA.early_size + ' early';
    var table = el('table', null);
    var head = el('thead', null, el('tr', null,
      el('th', { text: '#', 'data-sort': 'implied' }),
      el('th', { text: 'Protocol', 'data-sort': 'name' }),
      el('th', { text: 'Category' }),
      el('th', { text: 'Chain' }),
      el('th', { class: 'num', text: 'TVL', 'data-sort': 'tvl' }),
      el('th', { class: 'num', text: '7d', 'data-sort': 'change' }),
      el('th', { class: 'num', text: 'Age', 'data-sort': 'age' }),
      el('th', { class: 'num', text: 'Implied value', 'data-sort': 'implied' })));
    table.appendChild(head);
    var body = el('tbody', null);
    list.forEach(function (r) {
      var tr = el('tr', { 'data-slug': r.slug, onclick: function () { selectRow(r.slug); } });
      if (state.row === r.slug) tr.className = 'selected';
      tr.appendChild(el('td', { class: 'num', text: String(r.rank) }));
      var nameCell = el('td', null, el('span', { class: 'name', text: r.name }), el('span', { class: 'slug', text: r.slug }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { text: shortChains(r.chains) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(changeCell(r.change_7d));
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) }));
      body.appendChild(tr);
    });
    table.appendChild(body);
    host.appendChild(table);
    head.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.style.cursor = 'pointer';
      th.addEventListener('click', function () {
        state.sort = th.getAttribute('data-sort');
        document.getElementById('sort').value = state.sort;
        writeHash();
        renderBoard();
      });
    });
  }

  function renderLive() {
    var host = document.getElementById('live');
    host.textContent = '';
    document.getElementById('count').textContent =
      live.length + ' protocols that already trade, shown by market cap — kept apart from the ranked board';
    var table = el('table', null);
    table.appendChild(el('thead', null, el('tr', null,
      el('th', { text: 'Protocol' }),
      el('th', { text: 'Category' }),
      el('th', { text: 'Chains' }),
      el('th', { class: 'num', text: 'TVL' }),
      el('th', { class: 'num', text: 'Market cap' }),
      el('th', { class: 'num', text: '7d' }))));
    var body = el('tbody', null);
    live.forEach(function (r) {
      var tr = el('tr', null);
      tr.appendChild(el('td', null, el('span', { class: 'name', text: r.name }), el('span', { class: 'slug', text: r.slug })));
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { text: shortChains(r.chains) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
      tr.appendChild(changeCell(r.change_7d));
      body.appendChild(tr);
    });
    table.appendChild(body);
    host.appendChild(table);
  }

  function renderDetail() {
    var host = document.getElementById('detail');
    host.textContent = '';
    var row = null;
    if (state.row) {
      for (var i = 0; i < rows.length; i++) if (rows[i].slug === state.row) { row = rows[i]; break; }
    }
    if (!row) {
      host.appendChild(el('p', { class: 'hint', text: 'Select a row to see its model breakdown and farm plan.' }));
      return;
    }
    var recomputed = impliedOf(row);
    var matches = recomputed === row.implied_value_usd;
    var card = el('article', { class: 'card' });
    var h2 = el('h2', null, document.createTextNode(row.name + ' '));
    h2.appendChild(el('span', { class: 'slug', text: row.slug }));
    h2.appendChild(badgeFor(row));
    if (row.note) h2.appendChild(el('span', { class: 'badge note', text: 'Honest note' }));
    card.appendChild(h2);
    card.appendChild(el('p', { class: 'sub', text:
      'Rank #' + row.rank + ' of ' + rows.length + ' · ' + (row.category || 'Uncategorised') + ' · ' +
      (row.chains.length ? row.chains.join(', ') : 'no chain listed') + ' · TVL ' + fmtFull(row.tvl_usd) +
      ' · 7d ' + fmtPct(row.change_7d) + ' · Age ' + fmtAge(row.age_days) }));
    var grid = el('dl', { class: 'modelgrid' });
    function cell(label, value, small) {
      var dd = el('dd', { text: value });
      if (small) dd.appendChild(el('small', { text: ' ' + small }));
      return el('div', null, el('dt', { text: label }), dd);
    }
    grid.appendChild(cell('Implied value', fmtFull(row.implied_value_usd)));
    grid.appendChild(cell('Base · TVL × 0.25', fmtFull(row.tvl_usd * model.base_multiple)));
    grid.appendChild(cell('Growth', fmtPct(row.change_7d === null ? 0 : Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d))), '× ' + row.growth_multiplier.toFixed(4)));
    grid.appendChild(cell('Maturity', '× ' + row.maturity_multiplier.toFixed(4), row.age_days === null ? 'age unknown · 365d' : fmtAge(row.age_days)));
    grid.appendChild(cell('Page recompute', fmtFull(recomputed), matches ? 'matches the board' : 'MISMATCH — check the model'));
    card.appendChild(grid);
    if (row.note) {
      var note = el('p', { class: 'note' });
      note.appendChild(el('strong', { text: 'Honest note' }));
      note.appendChild(document.createTextNode(row.note));
      card.appendChild(note);
    }
    var plan = el('ol', { class: 'plan' });
    row.farm_steps.forEach(function (s) { plan.appendChild(el('li', { text: s })); });
    card.appendChild(plan);
    host.appendChild(card);
  }

  function selectRow(slug) {
    state.row = state.row === slug ? null : slug;
    writeHash();
    renderBoard();
    renderDetail();
  }

  function renderTabs() {
    var boardTab = document.getElementById('tab-board');
    var liveTab = document.getElementById('tab-live');
    boardTab.setAttribute('aria-selected', state.tab === 'board' ? 'true' : 'false');
    liveTab.setAttribute('aria-selected', state.tab === 'live' ? 'true' : 'false');
    document.getElementById('board').hidden = state.tab !== 'board';
    document.getElementById('live').hidden = state.tab !== 'live';
    document.getElementById('detail').style.display = state.tab === 'board' ? '' : 'none';
    document.getElementById('count').style.display = '';
  }

  function renderAll() {
    renderTabs();
    if (state.tab === 'board') { renderBoard(); renderDetail(); }
    else renderLive();
  }

  parseHash();
  renderStats();
  renderFilters();
  document.getElementById('fine').textContent =
    'Snapshot ' + DATA.as_of + ' · source ' + DATA.source + ' · floor ' + fmtUsd(DATA.floor_usd) +
    ' · model ' + DATA.model_version + ' · ' + DATA.board_size + ' rows, ' + DATA.live_size + ' live set aside.';
  document.getElementById('tab-board').addEventListener('click', function () { state.tab = 'board'; writeHash(); renderAll(); });
  document.getElementById('tab-live').addEventListener('click', function () { state.tab = 'live'; writeHash(); renderAll(); });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; writeHash(); if (state.tab === 'board') renderBoard(); });
  document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; writeHash(); renderBoard(); });
  document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; writeHash(); renderBoard(); });
  document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; writeHash(); renderBoard(); });
  renderAll();
})();
