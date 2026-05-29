/* ============================================================
   3E Conversion Apply — Application Logic
   ============================================================
   Layout shell (v2): unified Engagement + Insights.
   DOM / canvas IDs for data wiring (unchanged unless noted):
     KPIs: kpi-total, kpi-engaged, kpi-mqls, kpi-apps, kpi-deposits
     Hero gauge: chart-gauge-hero, gauge-val-hero, engagement-goal-label
     Tier gauges: chart-gauge-started|engaged|highly, gauge-val-*
     Score bars: chart-engagement-levels (+ .tier-tab UI, filter only later)
     Profile: chart-markets, chart-gender
     Geo: map-container-main, map-legend-main, chart-states, .map-tab
     Detail: chart-major-first, chart-major-second, chart-fafsa
     Filters: filter-client, filter-client-input, filter-year, pill-source, pill-segment, filter-engagement
   ============================================================ */

var CONFIG = {
  program: 'CNVA',
  /**
   * XPL (engagement) only: CF_RECORD_TYPE filter on every engagement Data API call.
   * Use a string for one value, or an array for IN (…), e.g. ['Student', 'Fr'] matches Analyzer “Student” or “Fr”.
   * Set null or '' to omit.
   */
  xplCfRecordType: ['Student', 'Fr'],
  /**
   * XPL fallback PARTITION when the client search has no selection (UI wins when set).
   * Set '' to allow all clients until the user picks one.
   */
  xplPartition: 'HighPoint',
  /** Applied on load when present in the PARTITION list from data. */
  defaultPartition: 'HighPoint',
  /**
   * When true, XPL (engagement) queries filter PROGRAM_SOLUTION to `program`.
   * If totals return no rows, try programSolutionQuoted / program value, or set useProgramSolutionFilter: false to test.
   */
  useProgramSolutionFilter: true,
  /** When true, filter is PROGRAM_SOLUTION = 'CNVA'. When false, PROGRAM_SOLUTION = CNVA (no quotes). Text values should use true (Data API). */
  programSolutionQuoted: true,
  /** If non-empty, used as the full program filter clause instead of the built-in (e.g. PROGRAM_SOLUTION = CNVA). */
  programSolutionDomoFilter: '',
  /**
   * When false, the FAFSA Data API query is skipped (chart and FAFSA KPI show zeros).
   * Set true when XPL has CF_FAFSAISIR_FLAG (stage column optional; chart may show a single bucket).
   */
  enableFafsaQuery: false,
  /**
   * ENROLLMENT_METRICS (insights): Net deposits KPI.
   * Default filters mirror Domo beast mode:
   * CASE WHEN CF_DEPOSIT_DATE > '1900-01-01' AND (CF_WITHDRAWAL_DATE IS NULL OR CF_WITHDRAWAL_DATE <= '1900-01-01') THEN 1 ELSE 0 END
   * Card: PARTITION scope + those clauses + COUNT(insightsNetDepositsCountField).
   */
  insightsNetDepositsMode: 'count',
  /** Legacy / sum mode: field for `sum=` when insightsNetDepositsMode is `sum`. */
  insightsNetDepositsField: 'RECORD_LOCATION',
  /** Optional extra Domo filter clauses (comma-joined) on top of card scope. */
  insightsNetDepositsFilter: '',
  /** Domo filter: valid deposit date (excludes null / sentinel). Set '' to omit. */
  insightsNetDepositsDepositDateFilter: "CF_DEPOSIT_DATE > '1900-01-01'",
  /**
   * Domo filter: no real withdrawal — null or sentinel date (matches Domo CASE). One clause; may use `or`.
   * If the Data API rejects `or`, split into two queries or add a dataset flag column.
   */
  insightsNetDepositsWithdrawalNullFilter: "(CF_WITHDRAWAL_DATE = null or CF_WITHDRAWAL_DATE <= '1900-01-01')",
  /** Field for `count=` in card-style net deposits query (default matches Analyzer COUNT deposit date). */
  insightsNetDepositsCountField: 'CF_DEPOSIT_DATE',
  /**
   * When true, net deposits query groups by dashboard dims on ENROLLMENT_METRICS (header filters slice rows).
   * When false (default), uses the same Analyzer-style PARTITION card as Applications submitted.
   */
  insightsNetDepositsSliceByDashboardFilters: false,
  /**
   * Applications submitted KPI: pull from ENROLLMENT_METRICS (`insights` alias in manifest), not XPL funnel.
   * Set false to fall back to engagement funnel (CF_APPLICATION_COMPLETED_FLAG).
   */
  insightsApplicationsSubmittedEnabled: true,
  /** PARTITION filter on insights for the applications-submitted card. '' omits. */
  insightsAppsPartition: 'HighPoint',
  /** CAMPAIGN_YEAR in the insights filter for that card (e.g. CY25). '' omits year filter. */
  insightsAppsCampaignYear: 'CY25',
  /** Column and value for RECORD_LOCATION = 'both' style filter (Domo text). */
  insightsAppsRecordLocationField: 'RECORD_LOCATION',
  insightsAppsRecordLocationValue: 'both',
  /** Column checked for “submitted” (must be non-null in Domo filter). */
  insightsAppsSubmittedDateField: 'CF_APPLICATION_SUBMITTED_DATE',
  /**
   * Domo Data API filter clause for submitted date (comma-joined with other clauses).
   * Set '' to omit (COUNT on the same column already ignores nulls in many cases).
   * If Domo rejects `!= null`, try an override from Analyzer.
   */
  insightsAppsSubmittedDateFilter: 'CF_APPLICATION_SUBMITTED_DATE != null',
  /**
   * Field for `count=` on insights — must match Analyzer “COUNT of …” (usually the submitted date column).
   */
  insightsAppsCountField: 'CF_APPLICATION_SUBMITTED_DATE',
  /**
   * When true (default), PARTITION / CAMPAIGN_YEAR / RECORD_LOCATION use Domo `in ["value"]` like Analyzer pills.
   * Set false to use `FIELD = 'value'` instead.
   */
  insightsAppsFilterUseIn: true,
  /** KPI “Engaged”: count leads with PERSON_SCORE_CNV >= this value (after dashboard filters). */
  engagedScoreMin: 3,
  /** KPI “MQLs”: partition grand + grouped query use PERSON_SCORE_CNV >= this and CF_EMAIL_SOURCE (see mqlEmailSource). */
  mqlScoreMin: 12,
  /** MQL KPI: Domo filter `CF_EMAIL_SOURCE = '…'`. Set '' to omit email filter. */
  mqlEmailSource: 'Primary',
  /** Max wait per Domo Data API request (ms). Large datasets may need more time on the server. */
  queryTimeoutMs: 180000,
  /**
   * When true (default), partition grand totals (Total students + Engaged + MQLs when enabled) are requested in parallel with
   * the first hybrid subset or full live fetch, using defaultCampaignYear for the URL when set — saves
   * one round-trip vs waiting until after merge.
   */
  parallelPrefetchGrandTotals: true,
  /**
   * Max grouped rows returned per query (Domo still aggregates server-side; this caps response size).
   * Lower = faster loads; raise (up to 100000) if a chart looks cut off.
   */
  dataQueryLimit: 100000,
  /**
   * Totals query pages with offset until a short page; max pages caps worst-case requests (100 × limit rows).
   */
  totalsPaginationMaxPages: 100,
  /**
   * Field for Domo COUNT on engagement (grouped totals + single-value “grand” total). Matches Analyzer cards
   * that use COUNT(INSTANCE_ID) on XPL.
   */
  studentTotalCountField: 'INSTANCE_ID',
  /**
   * When true, Total students KPI uses one Domo request: COUNT(studentTotalCountField) with base XPL filters
   * plus CAMPAIGN_YEAR in the URL when a year is selected (same idea as a single-value Analyzer card).
   * Engaged / MQLs KPIs use the same partition grand pattern (COUNT studentTotalCountField) with their extra filters.
   * Source/segment/engagement pills still slice grouped charts only; KPI stays card-style unless you turn this off.
   */
  studentTotalUseGrandCount: true,
  /** Max rows for PARTITION-only grand total query (raise if you clear xplPartition and have many partitions). */
  studentGrandQueryLimit: 500,
  engagementGoal: 40,
  goals: { started: 29, engaged: 10, highlyEngaged: 1 },
  filterDims: ['CAMPAIGN_YEAR', 'ORIGIN_RECORD_SOURCE', 'CF_SEGMENT_TYPE', 'CNV_ENGAGEMENT_LEVEL'],
  /**
   * XPL column used to assign each grouped row to a score bucket for the subgroup chart (Domo exports may
   * label similarly to person_score_csv; XPL uses PERSON_SCORE_CNV).
   */
  subgroupsPersonScoreField: 'PERSON_SCORE_CNV',
  /**
   * X-axis order for the score subgroup chart. Bucket assignment follows Domo Analyzer CASE (half-open
   * intervals, e.g. "3 and 7" is PERSON_SCORE_CNV >= 3 AND < 8); see personScoreXplToSubgroupLabel().
   */
  subgroupScoreBucketOrder: [
    '0 and 2',
    '3 and 7',
    '8 and 11',
    '12 and 19',
    '20 and 29',
    '30 and 45',
    '46 and 60',
    '61 and 74',
    '75 and 99',
    '100 and 149',
    'Greater than 150'
  ],
  engagementLevels: ['Unknown Engagement', 'Started Engagement', 'Engaged', 'Highly Engaged'],
  /**
   * After building the year dropdown from XPL totals, select this CAMPAIGN_YEAR if present.
   * Set '' to keep the initial selection as "All years".
   */
  defaultCampaignYear: 'CY25',
  /**
   * 'demo' — all charts use demo-data.js (no Domo queries). Good for layout + wiring charts one-by-one.
   * 'live' — all queries from Domo (engagement alias = XPL; totals use CF_INSTANCE_LEAD_ID, paginated).
   * 'hybrid' — merge demo raw with live results for keys listed in liveQueries (e.g. ['totals'] only).
   */
  dataMode: 'demo',
  /**
   * hybrid only: which grouped engagement queries to pull from Domo (see getQueryDefs).
   * Default `['totals']` only — fastest: Total / Engaged / MQL KPIs use partition grand totals in parallel with
   * that one request. Add `engagedByScore` or `mqls` only if you need live grouped rows for something else.
   * `insightsApplicationsSubmitted` — Applications submitted KPI from ENROLLMENT_METRICS (`insights`).
   * `subgroups` — Score distribution chart (PERSON_SCORE_CNV buckets on XPL).
   */
  liveQueries: []
};

/* Brand palette: Range1 #444749, Range2 #A3D6D5, Range3 #FFDA0F, Card #FFFFFF */
var C = {
  text: '#444749',
  r1: '#444749',
  r2: '#A3D6D5',
  r3: '#FFDA0F',
  card: '#FFFFFF',
  track: '#E8EBEC',
  muted: '#9aa0a3',
  unknownStack: '#c5c9cc'
};

// ---- Global State ----
var charts = {};
var RAW = null;
var LAST_DASH_DATA = null;
var MAP_TAB = 'all';
var CLIENT_PARTITIONS = [];
var CLIENT_SEARCH_HIGHLIGHT = -1;

// ---- Utilities ----
function $(id) { return document.getElementById(id); }

function emptyFilterOptions() {
  var fallbackPart = CONFIG.defaultPartition != null ? String(CONFIG.defaultPartition).trim() : '';
  if (!fallbackPart && CONFIG.xplPartition != null) {
    fallbackPart = String(CONFIG.xplPartition).trim();
  }
  return {
    year: [],
    source: [],
    segment: [],
    engagement: CONFIG.engagementLevels.slice(),
    partition: fallbackPart ? [fallbackPart] : []
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showDataLoadError(message) {
  var overlay = $('loading-overlay');
  if (!overlay) return;
  overlay.classList.remove('hidden');
  overlay.classList.add('loading-overlay--error');
  var msg = escapeHtml(message || 'Unknown error');
  overlay.innerHTML =
    '<div class="loader-content loader-error">' +
    '<div class="loader-brand">3E</div>' +
    '<p class="loader-error-title">Could not load dashboard data</p>' +
    '<p class="loader-error-detail">Check the browser console for details. This app must run inside Domo with the engagement and insights datasets mapped in manifest.json, and column names must match the queries in app.js.</p>' +
    '<pre class="loader-error-msg">' + msg + '</pre>' +
    '</div>';
}

/** Hide loader as soon as data is back (before heavy client transform/render). */
function dismissDataLoader() {
  var overlay = $('loading-overlay');
  if (!overlay) return;
  if (overlay.classList.contains('loading-overlay--error')) return;
  overlay.classList.add('hidden');
}

function setDemoBadge(visible, label) {
  var el = $('demo-badge');
  if (!el) return;
  if (visible) {
    el.textContent = label || 'DEMO DATA';
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function formatCfRecordTypeScopeNote() {
  var rtCfg = CONFIG.xplCfRecordType;
  if (rtCfg == null || rtCfg === '') return '';
  if (Array.isArray(rtCfg)) {
    var vals = [];
    rtCfg.forEach(function (x) {
      var s = x != null ? String(x).replace(/'/g, '').trim() : '';
      if (s && vals.indexOf(s) === -1) vals.push(s);
    });
    if (!vals.length) return '';
    if (vals.length === 1) return "CF_RECORD_TYPE = '" + vals[0] + "'";
    return 'CF_RECORD_TYPE in ["' + vals.join('","') + '"]';
  }
  var rt = String(rtCfg).trim();
  return rt ? "CF_RECORD_TYPE = '" + rt.replace(/'/g, '') + "'" : '';
}

function updateHeaderFilterNote() {
  var el = $('header-filter-note');
  if (!el) return;
  var parts = [];
  var rtNote = formatCfRecordTypeScopeNote();
  if (rtNote) parts.push(rtNote);
  var client = getActivePartition();
  if (client) parts.push("Client PARTITION = '" + client.replace(/'/g, '') + "'");
  else {
    var pv = CONFIG.xplPartition != null ? String(CONFIG.xplPartition).trim() : '';
    if (pv) parts.push("PARTITION fallback = '" + pv.replace(/'/g, '') + "'");
  }
  el.textContent = parts.length
    ? ('Scope: ' + parts.join(' · '))
    : 'Scope: all clients · (set CONFIG.xplCfRecordType)';
}

function fmt(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}

function animateValue(el, target, duration) {
  if (!el) return;
  duration = duration || 1200;
  var start = null;
  function step(ts) {
    if (!start) start = ts;
    var p = Math.min((ts - start) / duration, 1);
    var ease = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.floor(ease * target).toLocaleString();
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function isTruthy(val) {
  if (val === null || val === undefined || val === '') return false;
  var s = String(val).toLowerCase().trim();
  return s === 'y' || s === 'yes' || s === '1' || s === 'true' || s === 't';
}

function getCount(row, knownDims) {
  for (var k in row) {
    if (knownDims.indexOf(k) === -1 && row[k] !== null && row[k] !== undefined) {
      var v = Number(row[k]);
      if (!isNaN(v) && v >= 0) return v;
    }
  }
  return 0;
}

/** Net deposits / sum row: use the same column as the Data API `count=` / `sum=` (Domo rows often include other numeric dims). */
function getInsightsNetDepositsMeasure(row, knownDims) {
  if (row == null) return 0;
  var dims = knownDims || [];
  var mode = String(CONFIG.insightsNetDepositsMode || 'count').toLowerCase();
  if (mode === 'sum') {
    var sf = (CONFIG.insightsNetDepositsField || 'RECORD_LOCATION').trim() || 'RECORD_LOCATION';
    if (row[sf] !== undefined && row[sf] !== null && row[sf] !== '') {
      var sv = Number(row[sf]);
      if (!isNaN(sv)) return sv;
    }
  } else {
    var cf = (CONFIG.insightsNetDepositsCountField || 'CF_DEPOSIT_DATE').trim() || 'CF_DEPOSIT_DATE';
    if (row[cf] !== undefined && row[cf] !== null && row[cf] !== '') {
      var cv = Number(row[cf]);
      if (!isNaN(cv) && cv >= 0) return cv;
    }
  }
  return getCount(row, dims);
}

function getTotalsCountField() {
  return (CONFIG.studentTotalCountField || 'INSTANCE_ID').trim() || 'INSTANCE_ID';
}

function getTotalsMeasure(row, knownDims) {
  if (row == null) return 0;
  var primary = getTotalsCountField();
  if (row[primary] !== undefined && row[primary] !== null) {
    var pv = Number(row[primary]);
    if (!isNaN(pv) && pv >= 0) return pv;
  }
  if (row.CF_INSTANCE_LEAD_ID !== undefined && row.CF_INSTANCE_LEAD_ID !== null) {
    var cv = Number(row.CF_INSTANCE_LEAD_ID);
    if (!isNaN(cv) && cv >= 0) return cv;
  }
  if (row.INSTANCE_LEAD_ID !== undefined && row.INSTANCE_LEAD_ID !== null) {
    var lv = Number(row.INSTANCE_LEAD_ID);
    if (!isNaN(lv) && lv >= 0) return lv;
  }
  return getCount(row, knownDims);
}

function sumRows(rows, knownDims) {
  var total = 0;
  for (var i = 0; i < rows.length; i++) total += getCount(rows[i], knownDims);
  return total;
}

function groupBy(rows, key, knownDims) {
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var label = rows[i][key];
    if (label === null || label === undefined || label === '') label = '(Unknown)';
    map[label] = (map[label] || 0) + getCount(rows[i], knownDims);
  }
  return map;
}

function sortedEntries(map, limit) {
  var entries = [];
  for (var k in map) entries.push({ label: k, value: map[k] });
  entries.sort(function (a, b) { return b.value - a.value; });
  if (limit) entries = entries.slice(0, limit);
  return entries;
}

// ---- Chart.js Defaults ----
function setDefaults() {
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 10;
  Chart.defaults.color = C.text;
  var motionOk = !window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  Chart.defaults.animation.duration = motionOk ? 900 : 0;
  Chart.defaults.animation.easing = 'easeOutQuart';
  Chart.defaults.plugins.legend.display = false;
  Chart.defaults.plugins.tooltip.backgroundColor = C.r1;
  Chart.defaults.plugins.tooltip.titleFont = { weight: '600', size: 12 };
  Chart.defaults.plugins.tooltip.bodyFont = { size: 11 };
  Chart.defaults.plugins.tooltip.cornerRadius = 6;
  Chart.defaults.plugins.tooltip.padding = { top: 7, bottom: 7, left: 10, right: 10 };
}

function destroyCharts() {
  Object.keys(charts).forEach(function (k) {
    if (charts[k] && charts[k].destroy) charts[k].destroy();
  });
  charts = {};
}

// ============================================================
//  CHART FACTORIES
// ============================================================

function createMainGauge(canvasId, value, goal) {
  var el = $(canvasId);
  if (!el) return null;

  return new Chart(el, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [Math.min(value, 100), Math.max(100 - value, 0)],
        backgroundColor: [C.r1, C.track],
        borderWidth: 0, borderRadius: value < 100 ? 4 : 0
      }]
    },
    options: {
      rotation: -90, circumference: 180, cutout: '74%',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    },
    plugins: [
      {
        id: 'goalMark',
        afterDraw: function (chart) {
          var meta = chart.getDatasetMeta(0);
          if (!meta.data || !meta.data[0]) return;
          var arc = meta.data[0];
          var angle = -Math.PI / 2 + (Math.PI * goal / 100);
          var inner = arc.innerRadius - 4;
          var outer = arc.outerRadius + 4;
          var ctx = chart.ctx;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(arc.x + inner * Math.cos(angle), arc.y + inner * Math.sin(angle));
          ctx.lineTo(arc.x + outer * Math.cos(angle), arc.y + outer * Math.sin(angle));
          ctx.strokeStyle = C.r3;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
      },
      {
        id: 'mainTxt',
        afterDraw: function (chart) {
          var ctx = chart.ctx, a = chart.chartArea;
          var cx = (a.left + a.right) / 2, cy = a.bottom;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.font = "bold 40px 'Inter',sans-serif";
          ctx.fillStyle = C.r1;
          ctx.fillText(value + '%', cx, cy - 6);
          ctx.restore();
        }
      }
    ]
  });
}

function createSmallGauge(canvasId, value, opts) {
  opts = opts || {};
  var el = $(canvasId);
  if (!el) return null;
  var clamped = Math.min(value, 100);
  var fill = value >= 100 ? C.r2 : C.r3;

  return new Chart(el, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [clamped, 100 - clamped],
        backgroundColor: [fill, C.track],
        borderWidth: 0, borderRadius: clamped < 100 ? 3 : 0
      }]
    },
    options: {
      rotation: -90, circumference: 180, cutout: '62%',
      responsive: true, maintainAspectRatio: false,
      layout: { padding: { bottom: 0 } },
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    },
    plugins: [{
      id: 'needle_' + canvasId,
      afterDraw: function (chart) {
        var meta = chart.getDatasetMeta(0);
        if (!meta.data || !meta.data[0]) return;
        var arc = meta.data[0];
        var ctx = chart.ctx;
        var cx = arc.x;
        var cy = arc.y;
        var or = arc.outerRadius;
        var ir = arc.innerRadius;
        var mid = (or + ir) / 2;
        var needleLen = mid + 2;
        var ang = -Math.PI / 2 + (Math.PI * clamped / 100);
        var hubR = 3;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + needleLen * Math.cos(ang), cy + needleLen * Math.sin(ang));
        ctx.strokeStyle = C.r1;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
        ctx.fillStyle = C.r1;
        ctx.fill();
        ctx.restore();
      }
    }]
  });
}

function createHBar(canvasId, labels, data, opts) {
  opts = opts || {};
  var el = $(canvasId);
  if (!el) return null;
  var bg = opts.colors || data.map(function () { return C.r2; });
  var vertical = !!opts.vertical;

  return new Chart(el, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        data: data, backgroundColor: bg,
        borderRadius: 3, borderSkipped: false,
        barThickness: opts.barThickness || (vertical ? 22 : 16),
        maxBarThickness: vertical ? 32 : 24
      }]
    },
    options: {
      indexAxis: vertical ? 'x' : 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: vertical ? { top: 4 } : { right: 4 } },
      scales: vertical ? {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10, weight: '500' }, color: C.text },
          border: { display: false }
        },
        y: {
          grid: { color: 'rgba(0,0,0,.04)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        }
      } : {
        x: {
          grid: { color: 'rgba(0,0,0,.04)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 10, weight: '500' }, color: C.text },
          border: { display: false }
        }
      },
      plugins: {
        tooltip: {
          callbacks: { label: function (ctx) { return ' ' + ctx.raw.toLocaleString(); } }
        }
      }
    }
  });
}

function createVBar(canvasId, labels, data, opts) {
  opts = opts || {};
  var el = $(canvasId);
  if (!el) return null;
  var bg = opts.colors || data.map(function () { return C.r2; });

  return new Chart(el, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        data: data, backgroundColor: bg,
        borderRadius: 3, borderSkipped: false,
        barThickness: opts.barThickness || 22, maxBarThickness: 30
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10 }, maxRotation: 45, color: C.text },
          border: { display: false }
        },
        y: {
          grid: { color: 'rgba(0,0,0,.04)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        }
      },
      plugins: {
        tooltip: {
          callbacks: { label: function (ctx) { return ' ' + ctx.raw.toLocaleString(); } }
        }
      }
    }
  });
}

function createStackedBar(canvasId, labels, datasets) {
  var el = $(canvasId);
  if (!el) return null;

  return new Chart(el, {
    type: 'bar',
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: {
          stacked: true, grid: { display: false },
          ticks: { font: { size: 9 }, maxRotation: 45, color: C.text },
          border: { display: false }
        },
        y: {
          stacked: true,
          grid: { color: 'rgba(0,0,0,.04)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        }
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: function (ctx) { return ctx.dataset.label + ': ' + ctx.raw.toLocaleString(); }
          }
        }
      }
    }
  });
}

function createDonut(canvasId, labels, data, colors) {
  var el = $(canvasId);
  if (!el) return null;

  return new Chart(el, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{ data: data, backgroundColor: colors, borderWidth: 3, borderColor: '#fff' }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: {
        legend: {
          display: true, position: 'bottom',
          labels: { padding: 12, usePointStyle: true, pointStyle: 'circle', font: { size: 11, weight: '500' } }
        },
        tooltip: {
          callbacks: {
            label: function (ctx) { return ' ' + ctx.label + ': ' + ctx.raw.toFixed(1) + '%'; }
          }
        }
      }
    },
    plugins: [{
      id: 'donutCenter',
      afterDraw: function (chart) {
        var ctx = chart.ctx, a = chart.chartArea;
        var cx = (a.left + a.right) / 2;
        var cy = (a.top + a.bottom) / 2 - 6;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = "bold 20px 'Inter',sans-serif";
        ctx.fillStyle = C.r1;
        ctx.fillText(chart.data.datasets[0].data[0].toFixed(1) + '%', cx, cy);
        ctx.font = "500 10px 'Inter',sans-serif";
        ctx.fillStyle = C.muted;
        ctx.fillText(chart.data.labels[0], cx, cy + 16);
        ctx.restore();
      }
    }]
  });
}

function createGroupedBar(canvasId, labels, datasets) {
  var el = $(canvasId);
  if (!el) return null;

  return new Chart(el, {
    type: 'bar',
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10 }, color: C.text },
          border: { display: false }
        },
        y: {
          grid: { color: 'rgba(0,0,0,.04)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        }
      },
      plugins: {
        legend: {
          display: true, position: 'top',
          labels: { padding: 12, usePointStyle: true, pointStyle: 'circle', font: { size: 11 } }
        },
        tooltip: {
          callbacks: {
            label: function (ctx) { return ctx.dataset.label + ': ' + ctx.raw.toLocaleString(); }
          }
        }
      }
    }
  });
}

/** Vertical bar chart: XPL student counts by PERSON_SCORE_CNV bucket (matches Domo subgroup cards). */
function createScoreSubgroupBar(canvasId, rows) {
  var el = $(canvasId);
  if (!el || !rows || !rows.length) return null;
  var labels = rows.map(function (r) { return r.label; });
  var data = rows.map(function (r) { return r.value; });
  return new Chart(el, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Students',
        data: data,
        backgroundColor: C.r1,
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 36
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { size: 9, weight: '500' },
            color: C.text,
            maxRotation: 50,
            minRotation: 35
          },
          border: { display: false }
        },
        y: {
          grid: { color: 'rgba(68,71,73,.06)', drawBorder: false },
          ticks: { callback: function (v) { return fmt(v); }, font: { size: 10 } },
          border: { display: false }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: function (ctx) { return ' ' + ctx.raw.toLocaleString(); } }
        }
      }
    }
  });
}

function createFafsaPctBar(canvasId, stages) {
  var el = $(canvasId);
  if (!el || !stages || !stages.length) return null;
  var labels = stages.map(function (s) { return s.label; });
  var pcts = stages.map(function (s) {
    return s.total > 0 ? Math.round((s.received / s.total) * 100) : 0;
  });
  var colors = pcts.map(function (_, i) {
    if (typeof d3 !== 'undefined' && labels.length > 1) {
      return d3.interpolateRgb(C.r3, C.r2)(i / (labels.length - 1));
    }
    return i % 2 === 0 ? C.r3 : C.r2;
  });

  return new Chart(el, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: '% with FAFSA',
        data: pcts,
        backgroundColor: colors,
        borderRadius: 5,
        borderSkipped: false,
        barThickness: 22,
        maxBarThickness: 28
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 9 }, maxRotation: 40, color: C.text },
          border: { display: false }
        },
        y: {
          max: 100,
          grid: { color: 'rgba(68,71,73,.06)', drawBorder: false },
          ticks: {
            callback: function (v) { return v + '%'; },
            font: { size: 9 }
          },
          border: { display: false }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (ctx) { return ' ' + ctx.raw + '% with FAFSA'; }
          }
        }
      }
    }
  });
}

// ============================================================
//  US MAP (D3 + TopoJSON)
// ============================================================
var _topoCache = null;

function cleanupMaps() {
  document.querySelectorAll('.map-tooltip').forEach(function (el) { el.remove(); });
  var c = $('map-container-main');
  if (c) c.innerHTML = '';
}

function renderMap(containerId, legendId, stateData, colorHigh) {
  var container = $(containerId);
  if (!container) return;
  if (typeof d3 === 'undefined' || typeof topojson === 'undefined') {
    container.innerHTML = '<p style="text-align:center;color:#999;padding:60px 20px">Map requires D3.js</p>';
    return;
  }
  container.innerHTML = '';
  colorHigh = colorHigh || C.r3;

  var draw = function (us) {
    var w = container.clientWidth || 460;
    var h = w * 0.6;
    var vals = Object.values(stateData);
    var maxV = Math.max.apply(null, vals.concat([1]));

    var color = d3.scaleSequential()
      .domain([0, maxV])
      .interpolator(function (t) { return d3.interpolateRgb('#EEEEEE', colorHigh)(t); });

    var svg = d3.select(container).append('svg')
      .attr('viewBox', '0 0 ' + w + ' ' + h)
      .attr('preserveAspectRatio', 'xMidYMid meet');

    var feat = topojson.feature(us, us.objects.states);
    var proj = d3.geoAlbersUsa().fitSize([w, h], feat);
    var pathGen = d3.geoPath().projection(proj);

    var tipId = 'tip-' + containerId;
    var tip = d3.select('#' + tipId);
    if (tip.empty()) {
      tip = d3.select('body').append('div').attr('class', 'map-tooltip').attr('id', tipId);
    }

    svg.selectAll('.state-path')
      .data(feat.features)
      .enter().append('path')
      .attr('class', 'state-path')
      .attr('d', pathGen)
      .attr('fill', function (d) {
        var v = stateData[d.properties.name] || 0;
        return v > 0 ? color(v) : '#E0E0E0';
      })
      .on('mouseover', function (ev, d) {
        var v = stateData[d.properties.name] || 0;
        tip.style('opacity', '1')
          .html('<strong>' + d.properties.name + '</strong><br>' + v.toLocaleString() + ' students')
          .style('left', (ev.clientX + 12) + 'px')
          .style('top', (ev.clientY - 32) + 'px');
      })
      .on('mousemove', function (ev) {
        tip.style('left', (ev.clientX + 12) + 'px')
          .style('top', (ev.clientY - 32) + 'px');
      })
      .on('mouseout', function () { tip.style('opacity', '0'); });

    var legend = $(legendId);
    if (legend) {
      legend.innerHTML =
        '<span>Low</span>' +
        '<span class="swatch" style="background:#EEEEEE"></span>' +
        '<span class="swatch" style="background:' + d3.interpolateRgb('#EEEEEE', colorHigh)(0.5) + '"></span>' +
        '<span class="swatch" style="background:' + colorHigh + '"></span>' +
        '<span>High</span>';
    }
  };

  if (_topoCache) {
    draw(_topoCache);
  } else {
    d3.json('https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json').then(function (us) {
      _topoCache = us;
      draw(us);
    }).catch(function (err) {
      console.warn('Map failed:', err);
      container.innerHTML = '<p style="text-align:center;color:#999;padding:60px 20px">Map could not be loaded</p>';
    });
  }
}

// ============================================================
//  DATA FETCHING (Domo Queries)
// ============================================================

function formatQueryError(err) {
  if (!err) return 'Unknown error';
  var parts = [];
  if (err.message) parts.push(err.message);
  if (err.status != null) parts.push('HTTP ' + err.status);
  if (typeof err.responseText === 'string' && err.responseText.length) {
    parts.push(err.responseText.slice(0, 400));
  }
  return parts.join(' — ') || String(err);
}

/**
 * XPL engagement URL filters (Data API). When campaignYear is set, adds CAMPAIGN_YEAR for server-side slice
 * (used by the grand total request; grouped totals still return all years and client-filter).
 */
function buildEngagementFilterClauses(extraFilters, campaignYear) {
  var clauses = [];
  var rtCfg = CONFIG.xplCfRecordType;
  if (rtCfg != null && rtCfg !== '') {
    if (Array.isArray(rtCfg)) {
      var vals = [];
      rtCfg.forEach(function (x) {
        var s = x != null ? String(x).replace(/'/g, '').trim() : '';
        if (s && vals.indexOf(s) === -1) vals.push(s);
      });
      if (vals.length === 1) {
        clauses.push("CF_RECORD_TYPE = '" + vals[0] + "'");
      } else if (vals.length > 1) {
        // Data API has no OR in filter; use `in` with JSON-like array (see Domo Data API filter operators).
        clauses.push('CF_RECORD_TYPE in ["' + vals.join('","') + '"]');
      }
    } else {
      var rtRaw = String(rtCfg).trim();
      if (rtRaw) {
        clauses.push("CF_RECORD_TYPE = '" + rtRaw.replace(/'/g, '') + "'");
      }
    }
  }
  var partRaw = getActivePartition();
  if (partRaw) {
    clauses.push("PARTITION = '" + partRaw.replace(/'/g, '') + "'");
  }
  if (CONFIG.useProgramSolutionFilter) {
    var customProg = (CONFIG.programSolutionDomoFilter != null ? String(CONFIG.programSolutionDomoFilter) : '').trim();
    if (customProg) {
      clauses.push(customProg);
    } else {
      var prog = String(CONFIG.program || '').replace(/'/g, '');
      if (CONFIG.programSolutionQuoted) {
        clauses.push("PROGRAM_SOLUTION = '" + prog + "'");
      } else {
        clauses.push('PROGRAM_SOLUTION = ' + prog);
      }
    }
  }
  if (campaignYear != null && String(campaignYear).trim() !== '') {
    var y = String(campaignYear).replace(/'/g, '');
    if (y) clauses.push("CAMPAIGN_YEAR = '" + y + "'");
  }
  if (extraFilters && extraFilters.length) {
    extraFilters.forEach(function (f) { clauses.push(f); });
  }
  return clauses;
}

/**
 * Total-students KPI: COUNT(studentTotalCountField) grouped by PARTITION only (valid Data API shape).
 * With PARTITION narrowed in filter to one campus, this returns one row matching Analyzer-style totals.
 * Rows are summed so multi-partition (no filter) still yields one number.
 */
function buildEngagementGrandCountUrl(campaignYear) {
  var clauses = buildEngagementFilterClauses([], campaignYear);
  var field = getTotalsCountField();
  var lim = typeof CONFIG.studentGrandQueryLimit === 'number' ? CONFIG.studentGrandQueryLimit : 500;
  lim = Math.max(10, Math.min(lim, 5000));
  var url = '/data/v1/engagement?groupby=PARTITION&count=' + encodeURIComponent(field) +
    '&limit=' + lim;
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

/**
 * Engaged-students KPI (Analyzer-style): COUNT(studentTotalCountField) with base XPL filters,
 * PERSON_SCORE_CNV >= engagedScoreMin, and optional CAMPAIGN_YEAR in the URL when a year is selected.
 */
function buildEngagementGrandEngagedUrl(campaignYear) {
  var smin = CONFIG.engagedScoreMin != null ? CONFIG.engagedScoreMin : 3;
  var clauses = buildEngagementFilterClauses(['PERSON_SCORE_CNV >= ' + smin], campaignYear);
  var field = getTotalsCountField();
  var lim = typeof CONFIG.studentGrandQueryLimit === 'number' ? CONFIG.studentGrandQueryLimit : 500;
  lim = Math.max(10, Math.min(lim, 5000));
  var url = '/data/v1/engagement?groupby=PARTITION&count=' + encodeURIComponent(field) +
    '&limit=' + lim;
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

/** Extra XPL filter clauses for the MQL KPI (score + optional email source). */
function getMqlExtraFilters() {
  var smin = CONFIG.mqlScoreMin != null ? CONFIG.mqlScoreMin : 12;
  var parts = ['PERSON_SCORE_CNV >= ' + smin];
  var email = CONFIG.mqlEmailSource != null ? String(CONFIG.mqlEmailSource).trim() : '';
  if (email) {
    parts.push("CF_EMAIL_SOURCE = '" + email.replace(/'/g, '') + "'");
  }
  return parts;
}

/**
 * MQL KPI (Analyzer-style): COUNT(studentTotalCountField) with base XPL filters,
 * PERSON_SCORE_CNV >= mqlScoreMin, CF_EMAIL_SOURCE when configured, and optional CAMPAIGN_YEAR in the URL.
 */
function buildEngagementGrandMqlUrl(campaignYear) {
  var clauses = buildEngagementFilterClauses(getMqlExtraFilters(), campaignYear);
  var field = getTotalsCountField();
  var lim = typeof CONFIG.studentGrandQueryLimit === 'number' ? CONFIG.studentGrandQueryLimit : 500;
  lim = Math.max(10, Math.min(lim, 5000));
  var url = '/data/v1/engagement?groupby=PARTITION&count=' + encodeURIComponent(field) +
    '&limit=' + lim;
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

function readGrandCountFromRow(row, field) {
  if (!row) return NaN;
  if (row[field] !== undefined && row[field] !== null) {
    var v = Number(row[field]);
    if (!isNaN(v) && v >= 0) return v;
  }
  for (var k in row) {
    var n = Number(row[k]);
    if (!isNaN(n) && n >= 0) return n;
  }
  return NaN;
}

/** Sum partition-level COUNT rows into { value, field } or null if unusable. */
function aggregatePartitionGrandRows(rows, field) {
  if (!rows || !rows.length) return null;
  var total = 0;
  for (var gi = 0; gi < rows.length; gi++) {
    var v = readGrandCountFromRow(rows[gi], field);
    if (!isNaN(v) && v >= 0) total += v;
  }
  if (total <= 0 && rows.length > 0) return null;
  return { value: total, field: field };
}

/**
 * Whether to fetch partition grand total for MQLs.
 * Live: yes. Hybrid: when live totals run — MQL KPI uses mqlGrand (no need for grouped `mqls` in liveQueries).
 */
function needsMqlGrandFetch() {
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') return false;
  if (mode === 'hybrid') {
    var lq = CONFIG.liveQueries || [];
    return lq.indexOf('totals') !== -1 || lq.indexOf('mqls') !== -1;
  }
  return true;
}

/**
 * Fire partition grand queries in parallel (same URLs as refresh*GrandTotal).
 * campaignYearForUrl: null = all years in filter; string = CAMPAIGN_YEAR clause.
 */
async function fetchGrandTotalsParallel(campaignYearForUrl) {
  var out = { studentGrand: null, engagedGrand: null, mqlGrand: null };
  if (CONFIG.parallelPrefetchGrandTotals === false) return out;
  if (!CONFIG.studentTotalUseGrandCount || typeof domo === 'undefined') return out;
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') return out;
  var lq = CONFIG.liveQueries || [];
  var doStudent = mode !== 'hybrid' || lq.indexOf('totals') !== -1;
  var doEngaged = mode !== 'hybrid' || lq.indexOf('totals') !== -1 || lq.indexOf('engagedByScore') !== -1;
  var doMql = needsMqlGrandFetch();
  if (!doStudent && !doEngaged && !doMql) return out;

  var cy = campaignYearForUrl != null ? campaignYearForUrl : null;
  var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;
  var field = getTotalsCountField();

  var urlS = buildEngagementGrandCountUrl(cy);
  var urlE = buildEngagementGrandEngagedUrl(cy);
  var urlM = buildEngagementGrandMqlUrl(cy);
  var pS = doStudent
    ? fetchQueryWithTimeout(urlS, 'studentGrand[parallel]', timeoutMs)
    : Promise.resolve({ rows: [], error: null });
  var pE = doEngaged
    ? fetchQueryWithTimeout(urlE, 'engagedGrand[parallel]', timeoutMs)
    : Promise.resolve({ rows: [], error: null });
  var pM = doMql
    ? fetchQueryWithTimeout(urlM, 'mqlGrand[parallel]', timeoutMs)
    : Promise.resolve({ rows: [], error: null });

  var results = await Promise.all([pS, pE, pM]);
  var rS = results[0];
  var rE = results[1];
  var rM = results[2];

  if (doStudent) {
    if (rS.error || !rS.rows || !rS.rows.length) {
      if (rS.error) console.warn('[3E] studentGrand (parallel) failed:', formatQueryError(rS.error));
    } else {
      var aggS = aggregatePartitionGrandRows(rS.rows, field);
      if (!aggS) {
        console.warn('[3E] studentGrand (parallel): could not read count field "' + field + '"; sample:', rS.rows[0]);
      } else {
        out.studentGrand = aggS;
        console.log('[3E] studentGrand KPI (parallel):', aggS.value, field, '(' + rS.rows.length + ' partition row(s))');
      }
    }
  }
  if (doEngaged) {
    if (rE.error || !rE.rows || !rE.rows.length) {
      if (rE.error) console.warn('[3E] engagedGrand (parallel) failed:', formatQueryError(rE.error));
    } else {
      var aggE = aggregatePartitionGrandRows(rE.rows, field);
      if (!aggE) {
        console.warn('[3E] engagedGrand (parallel): could not read count field "' + field + '"; sample:', rE.rows[0]);
      } else {
        out.engagedGrand = aggE;
        console.log('[3E] engagedGrand KPI (parallel):', aggE.value, field, 'PERSON_SCORE_CNV >= ' +
          (CONFIG.engagedScoreMin != null ? CONFIG.engagedScoreMin : 3),
          '(' + rE.rows.length + ' partition row(s))');
      }
    }
  }
  if (doMql) {
    if (rM.error || !rM.rows || !rM.rows.length) {
      if (rM.error) console.warn('[3E] mqlGrand (parallel) failed:', formatQueryError(rM.error));
    } else {
      var aggM = aggregatePartitionGrandRows(rM.rows, field);
      if (!aggM) {
        console.warn('[3E] mqlGrand (parallel): could not read count field "' + field + '"; sample:', rM.rows[0]);
      } else {
        out.mqlGrand = aggM;
        console.log('[3E] mqlGrand KPI (parallel):', aggM.value, field,
          'PERSON_SCORE_CNV >= ' + (CONFIG.mqlScoreMin != null ? CONFIG.mqlScoreMin : 12),
          '(' + rM.rows.length + ' partition row(s))');
      }
    }
  }
  return out;
}

function defaultYearForGrandPrefetch() {
  var want = CONFIG.defaultCampaignYear != null ? String(CONFIG.defaultCampaignYear).trim() : '';
  return want || null;
}

function grandPrefetchMatchesActiveYear(rawObj, activeYear) {
  if (rawObj._prefetchGrandTotalsValid !== true) return false;
  var py = rawObj._grandsPrefetchedYear;
  var fy = activeYear || null;
  return py === fy;
}

/**
 * Sets raw.studentGrand to { value, field } from Domo, or null on skip/failure.
 * @param {string|null|undefined} campaignYearOverride — if undefined, use header year from getActiveFilters().
 */
async function refreshStudentGrandTotal(rawObj, campaignYearOverride) {
  if (!rawObj) return;
  if (!CONFIG.studentTotalUseGrandCount) {
    rawObj.studentGrand = null;
    return;
  }
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') {
    rawObj.studentGrand = null;
    return;
  }
  if (mode === 'hybrid' && (CONFIG.liveQueries || []).indexOf('totals') === -1) {
    rawObj.studentGrand = null;
    return;
  }
  if (typeof domo === 'undefined') {
    rawObj.studentGrand = null;
    return;
  }
  var yearForUrl = campaignYearOverride !== undefined
    ? campaignYearOverride
    : (getActiveFilters().year || null);
  var url = buildEngagementGrandCountUrl(yearForUrl);
  var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;
  var r = await fetchQueryWithTimeout(url, 'studentGrand', timeoutMs);
  if (r.error || !r.rows || !r.rows.length) {
    if (r.error) {
      console.warn('[3E] studentGrand failed:', formatQueryError(r.error));
    } else {
      console.warn('[3E] studentGrand returned 0 rows — check engagement alias + filters. URL:', url);
    }
    rawObj.studentGrand = null;
    return;
  }
  var field = getTotalsCountField();
  var agg = aggregatePartitionGrandRows(r.rows, field);
  if (!agg) {
    console.warn('[3E] studentGrand: could not read count field "' + field + '" from rows; sample:', r.rows[0]);
    rawObj.studentGrand = null;
    return;
  }
  rawObj.studentGrand = agg;
  console.log('[3E] studentGrand KPI:', agg.value, field, '(' + r.rows.length + ' partition row(s))');
}

/**
 * Sets raw.engagedGrand to { value, field } from Domo (COUNT INSTANCE_ID with PERSON_SCORE_CNV threshold),
 * or null on skip/failure. Matches Analyzer cards that filter score and count INSTANCE_ID.
 * @param {string|null|undefined} campaignYearOverride — if undefined, use header year from getActiveFilters().
 */
async function refreshEngagedGrandTotal(rawObj, campaignYearOverride) {
  if (!rawObj) return;
  if (!CONFIG.studentTotalUseGrandCount) {
    rawObj.engagedGrand = null;
    return;
  }
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') {
    rawObj.engagedGrand = null;
    return;
  }
  if (mode === 'hybrid') {
    var lq = CONFIG.liveQueries || [];
    if (lq.indexOf('totals') === -1 && lq.indexOf('engagedByScore') === -1) {
      rawObj.engagedGrand = null;
      return;
    }
  }
  if (typeof domo === 'undefined') {
    rawObj.engagedGrand = null;
    return;
  }
  var yearForUrl = campaignYearOverride !== undefined
    ? campaignYearOverride
    : (getActiveFilters().year || null);
  var url = buildEngagementGrandEngagedUrl(yearForUrl);
  var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;
  var r = await fetchQueryWithTimeout(url, 'engagedGrand', timeoutMs);
  if (r.error || !r.rows || !r.rows.length) {
    if (r.error) {
      console.warn('[3E] engagedGrand failed:', formatQueryError(r.error));
    } else {
      console.warn('[3E] engagedGrand returned 0 rows — check XPL + PERSON_SCORE_CNV filter. URL:', url);
    }
    rawObj.engagedGrand = null;
    return;
  }
  var field = getTotalsCountField();
  var agg = aggregatePartitionGrandRows(r.rows, field);
  if (!agg) {
    console.warn('[3E] engagedGrand: could not read count field "' + field + '" from rows; sample:', r.rows[0]);
    rawObj.engagedGrand = null;
    return;
  }
  rawObj.engagedGrand = agg;
  console.log('[3E] engagedGrand KPI:', agg.value, field, 'PERSON_SCORE_CNV >= ' +
    (CONFIG.engagedScoreMin != null ? CONFIG.engagedScoreMin : 3),
    '(' + r.rows.length + ' partition row(s))');
}

/**
 * Sets raw.mqlGrand to { value, field } from Domo (COUNT INSTANCE_ID with MQL score + email filters).
 * @param {string|null|undefined} campaignYearOverride — if undefined, use header year from getActiveFilters().
 */
async function refreshMqlGrandTotal(rawObj, campaignYearOverride) {
  if (!rawObj) return;
  if (!CONFIG.studentTotalUseGrandCount) {
    rawObj.mqlGrand = null;
    return;
  }
  if (!needsMqlGrandFetch()) {
    rawObj.mqlGrand = null;
    return;
  }
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') {
    rawObj.mqlGrand = null;
    return;
  }
  if (typeof domo === 'undefined') {
    rawObj.mqlGrand = null;
    return;
  }
  var yearForUrl = campaignYearOverride !== undefined
    ? campaignYearOverride
    : (getActiveFilters().year || null);
  var url = buildEngagementGrandMqlUrl(yearForUrl);
  var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;
  var r = await fetchQueryWithTimeout(url, 'mqlGrand', timeoutMs);
  if (r.error || !r.rows || !r.rows.length) {
    if (r.error) {
      console.warn('[3E] mqlGrand failed:', formatQueryError(r.error));
    } else {
      console.warn('[3E] mqlGrand returned 0 rows — check XPL + MQL filters. URL:', url);
    }
    rawObj.mqlGrand = null;
    return;
  }
  var field = getTotalsCountField();
  var agg = aggregatePartitionGrandRows(r.rows, field);
  if (!agg) {
    console.warn('[3E] mqlGrand: could not read count field "' + field + '" from rows; sample:', r.rows[0]);
    rawObj.mqlGrand = null;
    return;
  }
  rawObj.mqlGrand = agg;
  console.log('[3E] mqlGrand KPI:', agg.value, field,
    'PERSON_SCORE_CNV >= ' + (CONFIG.mqlScoreMin != null ? CONFIG.mqlScoreMin : 12),
    '(' + r.rows.length + ' partition row(s))');
}

function buildQuery(alias, groupbyCols, countCol, extraFilters) {
  // Domo Data API filters: use "=" not "eq", ">" not "gt"; multiple clauses in one
  // "filter" param as a comma-separated list (see Domo Data API docs).
  var clauses = [];
  if (alias === 'engagement') {
    clauses = buildEngagementFilterClauses(extraFilters, null);
  }
  var lim = getDataQueryLimit();
  var url = '/data/v1/' + alias + '?groupby=' + groupbyCols.join(',') +
    '&count=' + countCol +
    '&limit=' + lim;
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

function getDataQueryLimit() {
  var lim = typeof CONFIG.dataQueryLimit === 'number' ? CONFIG.dataQueryLimit : 100000;
  return Math.max(1000, Math.min(lim, 100000));
}

/** Append or replace Data API `offset` (used to page past the per-request row cap). */
function withDataApiOffset(url, offset) {
  if (!offset) return url;
  if (/[&?]offset=/.test(url)) {
    return url.replace(/([&?])offset=[^&]*/, '$1offset=' + encodeURIComponent(String(offset)));
  }
  return url + '&offset=' + encodeURIComponent(String(offset));
}

/**
 * Fetch all pages of the grouped totals query (same URL + increasing offset) so the KPI sum
 * is not truncated when row count exceeds CONFIG.dataQueryLimit.
 */
async function fetchTotalsQueryPaged(def, queryKey, timeoutMs) {
  var lim = getDataQueryLimit();
  var maxPages = typeof CONFIG.totalsPaginationMaxPages === 'number' ? CONFIG.totalsPaginationMaxPages : 100;
  maxPages = Math.max(1, Math.min(maxPages, 500));
  var allRows = [];
  var offset = 0;
  for (var p = 0; p < maxPages; p++) {
    var url = withDataApiOffset(def.url, offset);
    var label = queryKey + (p ? ' [offset ' + offset + ']' : '');
    var r = await fetchQueryWithTimeout(url, label, timeoutMs);
    if (r.error) {
      if (p === 0) return r;
      console.warn('[3E] totals pagination stopped:', formatQueryError(r.error), '— using', allRows.length, 'rows so far');
      break;
    }
    var rows = r.rows || [];
    allRows = allRows.concat(rows);
    if (rows.length < lim) break;
    if (!rows.length) break;
    offset += lim;
  }
  if (allRows.length >= lim * maxPages) {
    console.warn('[3E] totals hit totalsPaginationMaxPages (' + maxPages + '); count may still be incomplete.');
  }
  console.log('[3E] totals (paginated):', allRows.length, 'row(s)');
  return { rows: allRows, error: null };
}

var FILTER_DIMS_ENG = ['CAMPAIGN_YEAR', 'ORIGIN_RECORD_SOURCE', 'CF_SEGMENT_TYPE', 'CNV_ENGAGEMENT_LEVEL'];
/** Engagement Data API groupby: PARTITION first so grouped rows stay under limit and totals sum completely per partition. */
var GROUPBY_DIMS_ENG_BASE = ['PARTITION'].concat(FILTER_DIMS_ENG);

/** Domo Data API single-member `in` filter (matches Analyzer “column in value”). */
function domoDataApiInClause(fieldName, singleValue) {
  var f = (fieldName || '').trim();
  var v = singleValue != null ? String(singleValue).trim() : '';
  if (!f || !v) return null;
  var escaped = v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return f + ' in ["' + escaped + '"]';
}

/** PARTITION / CAMPAIGN_YEAR / RECORD_LOCATION on insights (shared by Applications submitted + Net deposits KPIs). */
function insightsEnrollmentCardScopeClauses() {
  var clauses = [];
  var useIn = CONFIG.insightsAppsFilterUseIn !== false;
  var part = getActivePartition();
  if (!part) {
    part = CONFIG.insightsAppsPartition != null ? String(CONFIG.insightsAppsPartition).trim() : '';
  }
  if (part) {
    clauses.push(useIn ? domoDataApiInClause('PARTITION', part) : ("PARTITION = '" + part.replace(/'/g, '') + "'"));
  }
  var y = CONFIG.insightsAppsCampaignYear != null ? String(CONFIG.insightsAppsCampaignYear).trim() : '';
  if (y) {
    clauses.push(useIn ? domoDataApiInClause('CAMPAIGN_YEAR', y) : ("CAMPAIGN_YEAR = '" + y.replace(/'/g, '') + "'"));
  }
  var locField = (CONFIG.insightsAppsRecordLocationField || 'RECORD_LOCATION').trim() || 'RECORD_LOCATION';
  var locVal = CONFIG.insightsAppsRecordLocationValue != null ? String(CONFIG.insightsAppsRecordLocationValue).trim() : '';
  if (locVal) {
    clauses.push(useIn ? domoDataApiInClause(locField, locVal) : (locField + " = '" + locVal.replace(/'/g, '') + "'"));
  }
  return clauses;
}

/**
 * ENROLLMENT_METRICS (insights): Applications submitted — same idea as Analyzer single value:
 * COUNT(submitted-date column), PARTITION / year / RECORD_LOCATION filters, submitted date not null.
 */
function buildInsightsApplicationsSubmittedQuery() {
  var clauses = insightsEnrollmentCardScopeClauses();
  var dateFilter = (CONFIG.insightsAppsSubmittedDateFilter != null ? String(CONFIG.insightsAppsSubmittedDateFilter) : '').trim();
  if (dateFilter) {
    clauses.push(dateFilter);
  }
  var countDefault = (CONFIG.insightsAppsSubmittedDateField || 'CF_APPLICATION_SUBMITTED_DATE').trim() ||
    'CF_APPLICATION_SUBMITTED_DATE';
  var field = (CONFIG.insightsAppsCountField || countDefault).trim() || countDefault;
  var lim = typeof CONFIG.studentGrandQueryLimit === 'number' ? CONFIG.studentGrandQueryLimit : 500;
  lim = Math.max(10, Math.min(lim, 5000));
  var url = '/data/v1/insights?groupby=PARTITION&count=' + encodeURIComponent(field) +
    '&limit=' + lim;
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

/**
 * ENROLLMENT_METRICS (insights): Net deposits KPI — same card scope as Applications submitted, plus
 * CONFIG deposit / withdrawal clauses (defaults align with Domo SUM(CASE…) net deposit definition).
 * When insightsNetDepositsSliceByDashboardFilters is true, legacy grouped query on insights (header filters).
 */
function buildInsightsNetDepositsQuery() {
  var field = (CONFIG.insightsNetDepositsField || 'RECORD_LOCATION').trim() || 'RECORD_LOCATION';
  var mode = String(CONFIG.insightsNetDepositsMode || 'count').toLowerCase();
  var op = mode === 'sum' ? 'sum' : 'count';
  var limWide = getDataQueryLimit();
  var extra = (CONFIG.insightsNetDepositsFilter != null ? String(CONFIG.insightsNetDepositsFilter) : '').trim();
  var slice = CONFIG.insightsNetDepositsSliceByDashboardFilters !== false;
  var depF = (CONFIG.insightsNetDepositsDepositDateFilter != null ? String(CONFIG.insightsNetDepositsDepositDateFilter) : '').trim();
  var wF = (CONFIG.insightsNetDepositsWithdrawalNullFilter != null ? String(CONFIG.insightsNetDepositsWithdrawalNullFilter) : '').trim();

  if (slice) {
    var clausesS = [];
    if (extra) clausesS.push(extra);
    if (depF) clausesS.push(depF);
    if (wF) clausesS.push(wF);
    var urlS = '/data/v1/insights?groupby=' + FILTER_DIMS_ENG.join(',') +
      '&' + op + '=' + encodeURIComponent(field) +
      '&limit=' + limWide;
    if (clausesS.length) urlS += '&filter=' + encodeURIComponent(clausesS.join(', '));
    return urlS;
  }

  var clauses = insightsEnrollmentCardScopeClauses();
  if (extra) clauses.push(extra);
  if (depF) clauses.push(depF);
  if (wF) clauses.push(wF);

  var limG = typeof CONFIG.studentGrandQueryLimit === 'number' ? CONFIG.studentGrandQueryLimit : 500;
  limG = Math.max(10, Math.min(limG, 5000));
  var countField = (CONFIG.insightsNetDepositsCountField || 'CF_DEPOSIT_DATE').trim() || 'CF_DEPOSIT_DATE';
  var url;
  if (mode === 'sum') {
    url = '/data/v1/insights?groupby=PARTITION&sum=' + encodeURIComponent(field) +
      '&limit=' + limG;
  } else {
    url = '/data/v1/insights?groupby=PARTITION&count=' + encodeURIComponent(countField) +
      '&limit=' + limG;
  }
  if (clauses.length) {
    url += '&filter=' + encodeURIComponent(clauses.join(', '));
  }
  return url;
}

function getQueryDefs() {
  var defs = {
    totals: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE, getTotalsCountField()),
      dims: GROUPBY_DIMS_ENG_BASE.slice()
    },
    engagedByScore: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE, getTotalsCountField(), [
        'PERSON_SCORE_CNV >= ' + (CONFIG.engagedScoreMin != null ? CONFIG.engagedScoreMin : 3)
      ]),
      dims: GROUPBY_DIMS_ENG_BASE.slice()
    },
    mqls: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE, getTotalsCountField(), getMqlExtraFilters()),
      dims: GROUPBY_DIMS_ENG_BASE.slice()
    },
    funnel: {
      url: buildQuery('engagement',
        GROUPBY_DIMS_ENG_BASE.concat(['CF_APPLICATION_COMPLETED_FLAG', 'CF_ACCEPT_FLAG']),
        'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['CF_APPLICATION_COMPLETED_FLAG', 'CF_ACCEPT_FLAG'])
    },
    markets: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['MARKET']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['MARKET'])
    },
    gender: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['CF_GENDER']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['CF_GENDER'])
    },
    states: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['STATE']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['STATE'])
    },
    major1: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['CF_MAJOROF_INTEREST1']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['CF_MAJOROF_INTEREST1'])
    },
    major2: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['CF_MAJOROF_INTEREST2']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['CF_MAJOROF_INTEREST2'])
    },
    subgroups: {
      url: buildQuery('engagement', ['PARTITION', 'CAMPAIGN_YEAR', 'PERSON_SCORE_CNV', 'CNV_ENGAGEMENT_LEVEL'], 'INSTANCE_LEAD_ID'),
      dims: ['PARTITION', 'CAMPAIGN_YEAR', 'PERSON_SCORE_CNV', 'CNV_ENGAGEMENT_LEVEL']
    },
    visited: {
      url: buildQuery('engagement', GROUPBY_DIMS_ENG_BASE.concat(['STATE', 'CF_VISIT_FLAG']), 'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['STATE', 'CF_VISIT_FLAG'])
    },
    insightsNetDeposits: {
      url: buildInsightsNetDepositsQuery(),
      dims: CONFIG.insightsNetDepositsSliceByDashboardFilters !== false
        ? FILTER_DIMS_ENG.slice()
        : ['PARTITION']
    }
  };
  if (CONFIG.insightsApplicationsSubmittedEnabled !== false) {
    defs.insightsApplicationsSubmitted = {
      url: buildInsightsApplicationsSubmittedQuery(),
      dims: ['PARTITION']
    };
  }
  if (CONFIG.enableFafsaQuery !== false) {
    defs.fafsa = {
      url: buildQuery('engagement',
        GROUPBY_DIMS_ENG_BASE.concat(['CF_FAFSAISIR_FLAG']),
        'INSTANCE_LEAD_ID'),
      dims: GROUPBY_DIMS_ENG_BASE.concat(['CF_FAFSAISIR_FLAG'])
    };
  }
  return defs;
}

function fetchQueryWithTimeout(url, queryKey, timeoutMs) {
  return new Promise(function (resolve) {
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      resolve({
        rows: [],
        error: new Error(queryKey + ': timed out after ' + Math.round(timeoutMs / 1000) + 's')
      });
    }, timeoutMs);
    domo.get(url).then(function (rows) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ rows: rows || [], error: null });
    }).catch(function (err) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ rows: [], error: err });
    });
  });
}

async function fetchDomoData() {
  try {
    if (typeof domo === 'undefined') {
      throw new Error('Domo SDK (domo) is not available. Open this design from Domo, not as a local file.');
    }

    var defs = getQueryDefs();
    var keys = Object.keys(defs);
    var raw = {};
    var failures = [];
    var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;

    console.log('[3E] Fetching', keys.length, 'queries in parallel (', timeoutMs, 'ms timeout each)...');
    var outcomes = await Promise.all(keys.map(function (k) {
      if (k === 'totals') {
        return fetchTotalsQueryPaged(defs[k], k, timeoutMs).then(function (result) {
          return { k: k, result: result };
        });
      }
      return fetchQueryWithTimeout(defs[k].url, k, timeoutMs).then(function (result) {
        return { k: k, result: result };
      });
    }));

    outcomes.forEach(function (item) {
      var k = item.k;
      var r = item.result;
      if (r.error) {
        var qm = formatQueryError(r.error);
        console.error('[3E] Query failed:', k, defs[k].url, r.error);
        failures.push(k + ': ' + qm);
        raw[k] = { rows: [], dims: defs[k].dims };
      } else {
        raw[k] = { rows: r.rows || [], dims: defs[k].dims };
        console.log('[3E]', k, ':', (r.rows || []).length, 'rows', defs[k].url);
        if (r.rows && r.rows[0]) console.log('[3E]', k, 'sample:', r.rows[0]);
      }
    });

    var totalsFail = failures.some(function (f) { return f.indexOf('totals:') === 0; });
    if (totalsFail || !raw.totals || !raw.totals.rows.length) {
      var parts = [];
      if (!raw.totals || !raw.totals.rows.length) {
        parts.push(
          'Totals query returned no rows or failed. Check XPL (engagement) data and CONFIG: ' +
          'program value, useProgramSolutionFilter, programSolutionQuoted (try true/false), ' +
          'or programSolutionDomoFilter for a custom clause. Confirm PROGRAM_SOLUTION values in Domo match CONFIG.program.'
        );
      }
      if (failures.length) parts.push('Query errors:\n' + failures.join('\n'));
      throw new Error(parts.join('\n\n'));
    }

    if (failures.length) {
      console.warn('[3E] Partial load — some charts may be empty:', failures.join(' | '));
    }

    return { ok: true, raw: raw, loadWarnings: failures };
  } catch (err) {
    console.error('[3E] Data load failed:', err);
    return { ok: false, message: err.message || String(err) };
  }
}

/** Fetch only listed query keys (for CONFIG.dataMode === 'hybrid'). Does not throw on empty totals. */
async function fetchDomoDataSubset(keys) {
  if (typeof domo === 'undefined') {
    return { ok: true, raw: {}, failures: ['domo: SDK not available (using demo for live keys)'] };
  }
  var defs = getQueryDefs();
  var list = (keys || []).filter(function (k) {
    return defs[k];
  });
  var raw = {};
  var failures = [];
  var timeoutMs = typeof CONFIG.queryTimeoutMs === 'number' ? CONFIG.queryTimeoutMs : 180000;

  if (!list.length) {
    return { ok: true, raw: raw, failures: failures };
  }

  console.log('[3E] Hybrid fetch:', list.join(', '));
  var outcomes = await Promise.all(list.map(function (k) {
    // Subset fetch: single page only. Full pagination (100× limit) can freeze the loader for hours on XPL.
    return fetchQueryWithTimeout(defs[k].url, k, timeoutMs).then(function (result) {
      return { k: k, result: result };
    });
  }));

  outcomes.forEach(function (item) {
    var k = item.k;
    var r = item.result;
    if (r.error) {
      failures.push(k + ': ' + formatQueryError(r.error));
      raw[k] = { rows: [], dims: defs[k].dims };
    } else {
      raw[k] = { rows: r.rows || [], dims: defs[k].dims };
      console.log('[3E] hybrid', k, ':', (r.rows || []).length, 'rows');
    }
  });

  return { ok: true, raw: raw, failures: failures };
}

// ============================================================
//  DATA TRANSFORMATION
// ============================================================

/** Client chosen in the search box only (empty = all clients in grouped charts). */
function getSelectedClientPartition() {
  var hidden = $('filter-client');
  return hidden ? String(hidden.value || '').trim() : '';
}

/** PARTITION for Domo API URLs: UI selection, else CONFIG.xplPartition fallback. */
function getActivePartition() {
  var ui = getSelectedClientPartition();
  if (ui) return ui;
  var cfg = CONFIG.xplPartition != null ? String(CONFIG.xplPartition).trim() : '';
  return cfg;
}

function applyFilters(rows, dims, filters) {
  var d = dims || [];
  return rows.filter(function (row) {
    if (filters.partition && d.indexOf('PARTITION') !== -1 && row.PARTITION != filters.partition) return false;
    if (filters.year && d.indexOf('CAMPAIGN_YEAR') !== -1 && row.CAMPAIGN_YEAR != filters.year) return false;
    if (filters.sources && filters.sources.length > 0 && d.indexOf('ORIGIN_RECORD_SOURCE') !== -1) {
      if (filters.sources.indexOf(row.ORIGIN_RECORD_SOURCE) === -1) return false;
    }
    if (filters.segments && filters.segments.length > 0 && d.indexOf('CF_SEGMENT_TYPE') !== -1) {
      if (filters.segments.indexOf(row.CF_SEGMENT_TYPE) === -1) return false;
    }
    if (filters.levels && filters.levels.length > 0 && d.indexOf('CNV_ENGAGEMENT_LEVEL') !== -1) {
      if (filters.levels.indexOf(row.CNV_ENGAGEMENT_LEVEL) === -1) return false;
    }
    return true;
  });
}

function transformLiveData(raw, filters) {
  var f = filters || {};

  var totalsFiltered = applyFilters(raw.totals.rows, raw.totals.dims, f);
  var totalsDims = (raw.totals && raw.totals.dims) ? raw.totals.dims : FILTER_DIMS_ENG;
  var grand = raw.studentGrand;
  var totalStudents = 0;
  if (CONFIG.studentTotalUseGrandCount && grand && typeof grand.value === 'number' && !isNaN(grand.value)) {
    totalStudents = Math.round(grand.value);
  } else {
    for (var ti = 0; ti < totalsFiltered.length; ti++) {
      totalStudents += getTotalsMeasure(totalsFiltered[ti], totalsDims);
    }
    var dm = (CONFIG.dataMode || 'live').toLowerCase();
    if (dm !== 'demo' && CONFIG.studentTotalUseGrandCount) {
      console.warn(
        '[3E] Total students using summed grouped rows (412320 = demo CY25 sum if live totals failed). ' +
        'Fix: open console for studentGrand / merge warnings; confirm hybrid live totals return rows.'
      );
    }
  }

  var engagedStudents = 0;
  var eg = raw.engagedGrand;
  if (CONFIG.studentTotalUseGrandCount && eg && typeof eg.value === 'number' && !isNaN(eg.value)) {
    engagedStudents = Math.round(eg.value);
  } else {
    var engagedByScoreRows = (raw.engagedByScore && raw.engagedByScore.rows) ? raw.engagedByScore.rows : [];
    var engagedDims = (raw.engagedByScore && raw.engagedByScore.dims) ? raw.engagedByScore.dims : FILTER_DIMS_ENG;
    var engagedByScoreFiltered = applyFilters(engagedByScoreRows, engagedDims, f);
    for (var ei = 0; ei < engagedByScoreFiltered.length; ei++) {
      engagedStudents += getTotalsMeasure(engagedByScoreFiltered[ei], engagedDims);
    }
  }

  var levelCounts = {};
  CONFIG.engagementLevels.forEach(function (lvl) { levelCounts[lvl] = 0; });
  totalsFiltered.forEach(function (r) {
    var lvl = r.CNV_ENGAGEMENT_LEVEL || 'Unknown Engagement';
    levelCounts[lvl] = (levelCounts[lvl] || 0) + getTotalsMeasure(r, totalsDims);
  });

  var rate = totalStudents > 0 ? Math.round((engagedStudents / totalStudents) * 100) : 0;
  var startedPct = totalStudents > 0 ? ((levelCounts['Started Engagement'] || 0) / totalStudents * 100) : 0;
  var engagedPct = totalStudents > 0 ? ((levelCounts['Engaged'] || 0) / totalStudents * 100) : 0;
  var highlyPct = totalStudents > 0 ? ((levelCounts['Highly Engaged'] || 0) / totalStudents * 100) : 0;

  var mqls = 0;
  var mg = raw.mqlGrand;
  if (CONFIG.studentTotalUseGrandCount && mg && typeof mg.value === 'number' && !isNaN(mg.value)) {
    mqls = Math.round(mg.value);
  } else {
    var mqlRows = (raw.mqls && raw.mqls.rows) ? raw.mqls.rows : [];
    var mqlDims = (raw.mqls && raw.mqls.dims) ? raw.mqls.dims : FILTER_DIMS_ENG;
    var mqlsFiltered = applyFilters(mqlRows, mqlDims, f);
    for (var mi = 0; mi < mqlsFiltered.length; mi++) {
      mqls += getTotalsMeasure(mqlsFiltered[mi], mqlDims);
    }
  }

  var apps = 0;
  var iab = raw.insightsApplicationsSubmitted;
  if (CONFIG.insightsApplicationsSubmittedEnabled !== false && iab && iab.rows && iab.rows.length) {
    var iadims = iab.dims || [];
    var appsFiltered = applyFilters(iab.rows, iadims, f);
    appsFiltered.forEach(function (r) {
      apps += getCount(r, iadims);
    });
  } else {
    var funnelFiltered = applyFilters(raw.funnel.rows, raw.funnel.dims, f);
    funnelFiltered.forEach(function (r) {
      var cnt = getCount(r, raw.funnel.dims);
      if (isTruthy(r.CF_APPLICATION_COMPLETED_FLAG)) apps += cnt;
    });
  }

  var deposits = 0;
  var insBlock = raw.insightsNetDeposits || { rows: [], dims: [] };
  var insRows = insBlock.rows || [];
  var insDims = insBlock.dims || [];
  var insFiltered = applyFilters(insRows, insDims, f);
  insFiltered.forEach(function (r) {
    deposits += getInsightsNetDepositsMeasure(r, insDims);
  });

  var marketsFiltered = applyFilters(raw.markets.rows, raw.markets.dims, f);
  var marketMap = groupBy(marketsFiltered, 'MARKET', raw.markets.dims);
  var marketTotal = sumRows(marketsFiltered, raw.markets.dims);
  var marketsArr = sortedEntries(marketMap).map(function (e) {
    return { label: e.label, value: marketTotal > 0 ? (e.value / marketTotal * 100) : 0 };
  });

  var genderFiltered = applyFilters(raw.gender.rows, raw.gender.dims, f);
  var genderMap = groupBy(genderFiltered, 'CF_GENDER', raw.gender.dims);
  var genderArr = sortedEntries(genderMap);

  var statesFiltered = applyFilters(raw.states.rows, raw.states.dims, f);
  var stateMap = groupBy(statesFiltered, 'STATE', raw.states.dims);
  var stateMapAll = {};
  Object.keys(stateMap).forEach(function (k) {
    stateMapAll[k] = stateMap[k];
  });
  var topStatesArr = sortedEntries(stateMap, 10);

  var major1Filtered = applyFilters(raw.major1.rows, raw.major1.dims, f);
  var major1Map = groupBy(major1Filtered, 'CF_MAJOROF_INTEREST1', raw.major1.dims);
  var major1Arr = sortedEntries(major1Map, 10);

  var major2Filtered = applyFilters(raw.major2.rows, raw.major2.dims, f);
  var major2Map = groupBy(major2Filtered, 'CF_MAJOROF_INTEREST2', raw.major2.dims);
  var major2Arr = sortedEntries(major2Map, 10);

  var subgroupsFiltered = applyFilters(raw.subgroups.rows || [], raw.subgroups.dims || [], f);
  var subgroupsData = buildSubgroups(subgroupsFiltered, raw.subgroups.dims);
  var scoreSubgroupBars = subgroupsData.map(function (b) {
    return {
      label: b.range,
      value: (b.unknown || 0) + (b.started || 0) + (b.engaged || 0) + (b.highly || 0)
    };
  });

  var stateMapEngaged = {};
  var engagedStateRows = statesFiltered.filter(function (r) {
    return r.CNV_ENGAGEMENT_LEVEL === 'Highly Engaged';
  });
  engagedStateRows.forEach(function (r) {
    var st = r.STATE || '';
    stateMapEngaged[st] = (stateMapEngaged[st] || 0) + getCount(r, raw.states.dims);
  });

  var visitedFiltered = applyFilters(raw.visited.rows, raw.visited.dims, f);
  var stateMapVisited = {};
  visitedFiltered.forEach(function (r) {
    if (isTruthy(r.CF_VISIT_FLAG)) {
      var st = r.STATE || '';
      stateMapVisited[st] = (stateMapVisited[st] || 0) + getCount(r, raw.visited.dims);
    }
  });

  var fafsaBlock = raw.fafsa || { rows: [], dims: [] };
  var fDims = fafsaBlock.dims || [];
  var fafsaFiltered = (fafsaBlock.rows || []).filter(function (r) {
    if (f.partition && fDims.indexOf('PARTITION') !== -1 && r.PARTITION != f.partition) return false;
    if (f.year && fDims.indexOf('CAMPAIGN_YEAR') !== -1 && r.CAMPAIGN_YEAR != f.year) return false;
    if (f.sources && f.sources.length > 0 && fDims.indexOf('ORIGIN_RECORD_SOURCE') !== -1) {
      if (f.sources.indexOf(r.ORIGIN_RECORD_SOURCE) === -1) return false;
    }
    if (f.segments && f.segments.length > 0 && fDims.indexOf('CF_SEGMENT_TYPE') !== -1) {
      if (f.segments.indexOf(r.CF_SEGMENT_TYPE) === -1) return false;
    }
    return true;
  });
  var fafsaData = buildFafsa(fafsaFiltered, fDims);

  var fafsaReceivedSum = 0;
  var fafsaTotalSum = 0;
  fafsaData.forEach(function (f) {
    fafsaReceivedSum += f.received;
    fafsaTotalSum += f.total;
  });
  var fafsaKpiPct = fafsaTotalSum > 0 ? Math.round((fafsaReceivedSum / fafsaTotalSum) * 100) : 0;

  return {
    kpis: {
      totalStudents: totalStudents,
      engagedStudents: engagedStudents,
      mqls: mqls,
      applications: apps,
      netDeposits: deposits,
      fafsaPct: fafsaKpiPct
    },
    engagement: {
      rate: rate,
      started: { pct: Math.round(startedPct * 10) / 10, goalPct: CONFIG.goals.started > 0 ? Math.round(startedPct / CONFIG.goals.started * 100) : 0 },
      engaged: { pct: Math.round(engagedPct * 10) / 10, goalPct: CONFIG.goals.engaged > 0 ? Math.round(engagedPct / CONFIG.goals.engaged * 100) : 0 },
      highlyEngaged: { pct: Math.round(highlyPct * 10) / 10, goalPct: CONFIG.goals.highlyEngaged > 0 ? Math.round(highlyPct / CONFIG.goals.highlyEngaged * 100) : 0 }
    },
    markets: marketsArr,
    gender: genderArr,
    topStates: topStatesArr,
    firstMajor: major1Arr,
    secondMajor: major2Arr,
    subgroups: subgroupsData,
    scoreSubgroupBars: scoreSubgroupBars,
    fafsa: fafsaData,
    stateMapEngaged: stateMapEngaged,
    stateMapVisited: stateMapVisited,
    stateMapAll: stateMapAll,
    filterOptions: extractFilterOptions(raw)
  };
}

/**
 * Maps PERSON_SCORE_CNV to subgroup bucket labels — same logic order as Domo Analyzer CASE
 * (WHEN … THEN …; ELSE '0 and 2' for &lt; 3, null, or non-numeric).
 */
function personScoreXplToSubgroupLabel(scoreRaw) {
  if (scoreRaw === null || scoreRaw === undefined || scoreRaw === '') {
    return '0 and 2';
  }
  var score = Number(scoreRaw);
  if (isNaN(score)) {
    return '0 and 2';
  }
  if (score >= 150) return 'Greater than 150';
  if (score >= 100 && score < 150) return '100 and 149';
  if (score >= 75 && score < 100) return '75 and 99';
  if (score >= 61 && score < 75) return '61 and 74';
  if (score >= 46 && score < 61) return '46 and 60';
  if (score >= 30 && score < 46) return '30 and 45';
  if (score >= 20 && score < 30) return '20 and 29';
  if (score >= 12 && score < 20) return '12 and 19';
  if (score >= 8 && score < 12) return '8 and 11';
  if (score >= 3 && score < 8) return '3 and 7';
  return '0 and 2';
}

function buildSubgroups(rows, dims) {
  var order = (CONFIG.subgroupScoreBucketOrder && CONFIG.subgroupScoreBucketOrder.length)
    ? CONFIG.subgroupScoreBucketOrder
    : [
      '0 and 2', '3 and 7', '8 and 11', '12 and 19', '20 and 29', '30 and 45',
      '46 and 60', '61 and 74', '75 and 99', '100 and 149', 'Greater than 150'
    ];
  var idxByLabel = {};
  order.forEach(function (lab, i) { idxByLabel[lab] = i; });
  var bucketData = order.map(function (lab) {
    return { range: lab, unknown: 0, started: 0, engaged: 0, highly: 0 };
  });
  var sf = (CONFIG.subgroupsPersonScoreField || 'PERSON_SCORE_CNV').trim() || 'PERSON_SCORE_CNV';

  rows.forEach(function (r) {
    var lab = personScoreXplToSubgroupLabel(r[sf]);
    var bi = idxByLabel[lab];
    if (bi === undefined) return;
    var level = r.CNV_ENGAGEMENT_LEVEL || '';
    var cnt = getTotalsMeasure(r, dims);
    if (level === 'Unknown Engagement') bucketData[bi].unknown += cnt;
    else if (level === 'Started Engagement') bucketData[bi].started += cnt;
    else if (level === 'Engaged') bucketData[bi].engaged += cnt;
    else if (level === 'Highly Engaged') bucketData[bi].highly += cnt;
    else bucketData[bi].unknown += cnt;
  });

  return bucketData;
}

function buildFafsa(rows, dims) {
  var stageMap = {};
  rows.forEach(function (r) {
    var stage = r.CF_CURRENT_STATUS_OF_STUDENT || '(Unknown)';
    if (!stageMap[stage]) stageMap[stage] = { received: 0, total: 0 };
    var cnt = getCount(r, dims);
    stageMap[stage].total += cnt;
    if (isTruthy(r.CF_FAFSAISIR_FLAG)) stageMap[stage].received += cnt;
  });

  var stageOrder = ['Prospect', 'Inquiry', 'Applicant', 'Admitted', 'Deposited', 'Enrolled'];
  var result = [];
  stageOrder.forEach(function (s) {
    if (stageMap[s]) result.push({ label: s, received: stageMap[s].received, total: stageMap[s].total });
  });
  Object.keys(stageMap).forEach(function (s) {
    if (stageOrder.indexOf(s) === -1 && s !== '(Unknown)') {
      result.push({ label: s, received: stageMap[s].received, total: stageMap[s].total });
    }
  });

  if (result.length === 1 && result[0].label === '(Unknown)' && result[0].total > 0) {
    result[0].label = 'FAFSA (enrollment metrics)';
  }

  return result.length > 0 ? result : [
    { label: 'Prospect', received: 0, total: 0 },
    { label: 'Applicant', received: 0, total: 0 },
    { label: 'Deposited', received: 0, total: 0 }
  ];
}

function extractPartitionsFromRaw(raw) {
  var parts = {};
  if (!raw) return [];
  Object.keys(raw).forEach(function (key) {
    var block = raw[key];
    if (!block || !block.rows) return;
    block.rows.forEach(function (r) {
      if (r.PARTITION != null && String(r.PARTITION).trim() !== '') {
        parts[String(r.PARTITION).trim()] = true;
      }
    });
  });
  return Object.keys(parts).sort(function (a, b) { return a.localeCompare(b, undefined, { sensitivity: 'base' }); });
}

function extractFilterOptions(raw) {
  var years = {}, sources = {}, segments = {}, levels = {};
  (raw.totals && raw.totals.rows ? raw.totals.rows : []).forEach(function (r) {
    if (r.CAMPAIGN_YEAR) years[r.CAMPAIGN_YEAR] = true;
    if (r.ORIGIN_RECORD_SOURCE) sources[r.ORIGIN_RECORD_SOURCE] = true;
    if (r.CF_SEGMENT_TYPE) segments[r.CF_SEGMENT_TYPE] = true;
    if (r.CNV_ENGAGEMENT_LEVEL) levels[r.CNV_ENGAGEMENT_LEVEL] = true;
  });
  return {
    year: Object.keys(years).sort().reverse(),
    source: Object.keys(sources).sort(),
    segment: Object.keys(segments).sort(),
    engagement: CONFIG.engagementLevels.filter(function (l) { return levels[l]; }),
    partition: extractPartitionsFromRaw(raw)
  };
}

// ============================================================
//  RENDER DASHBOARD
// ============================================================
function updateYearLabel() {
  var sel = $('filter-year');
  var el = $('dash-year-label');
  if (!el) return;
  var yearText = 'All years';
  if (sel && sel.value) {
    var opt = sel.options[sel.selectedIndex];
    yearText = opt ? opt.textContent : sel.value;
  }
  var client = getSelectedClientPartition();
  el.textContent = client ? (client + ' · ' + yearText) : yearText;
}

function syncClientSearchUi() {
  var hidden = $('filter-client');
  var input = $('filter-client-input');
  var clearBtn = $('btn-client-clear');
  var val = hidden ? hidden.value : '';
  if (input) input.value = val;
  if (clearBtn) clearBtn.classList.toggle('hidden', !val);
}

function setSelectedClientPartition(value, triggerChange) {
  var hidden = $('filter-client');
  var input = $('filter-client-input');
  var list = $('client-search-list');
  var v = value != null ? String(value).trim() : '';
  if (hidden) hidden.value = v;
  if (input) input.value = v;
  syncClientSearchUi();
  if (list) list.classList.add('hidden');
  if (input) input.setAttribute('aria-expanded', 'false');
  CLIENT_SEARCH_HIGHLIGHT = -1;
  updateYearLabel();
  updateHeaderFilterNote();
  if (triggerChange) onFilterChange();
}

function getFilteredClientPartitions(query) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) return CLIENT_PARTITIONS.slice();
  return CLIENT_PARTITIONS.filter(function (name) {
    return name.toLowerCase().indexOf(q) !== -1;
  });
}

function renderClientSearchList(query) {
  var list = $('client-search-list');
  var input = $('filter-client-input');
  if (!list) return;
  var matches = getFilteredClientPartitions(query);
  list.innerHTML = '';
  CLIENT_SEARCH_HIGHLIGHT = -1;

  if (!matches.length) {
    var empty = document.createElement('li');
    empty.className = 'client-search-empty';
    empty.textContent = CLIENT_PARTITIONS.length ? 'No matching clients' : 'No clients in data';
    list.appendChild(empty);
    list.classList.remove('hidden');
    if (input) input.setAttribute('aria-expanded', 'true');
    return;
  }

  var selected = getSelectedClientPartition();
  matches.forEach(function (name, idx) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'client-search-option' +
      (name === selected ? ' is-selected' : '') +
      (idx === 0 ? ' is-active' : '');
    btn.setAttribute('role', 'option');
    btn.textContent = name;
    btn.addEventListener('mousedown', function (e) {
      e.preventDefault();
      setSelectedClientPartition(name, true);
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
  if (matches.length) CLIENT_SEARCH_HIGHLIGHT = 0;
  list.classList.remove('hidden');
  if (input) input.setAttribute('aria-expanded', 'true');
}

function populateClientSearch(partitions) {
  CLIENT_PARTITIONS = (partitions || []).slice().sort(function (a, b) {
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  });
  renderClientSearchList('');
}

function applyDefaultPartitionSelect() {
  var want = CONFIG.defaultPartition != null ? String(CONFIG.defaultPartition).trim() : '';
  if (!want && CONFIG.xplPartition != null) want = String(CONFIG.xplPartition).trim();
  if (!want) return;
  if (CLIENT_PARTITIONS.indexOf(want) === -1) {
    console.warn('[3E] defaultPartition "' + want + '" not in PARTITION list.');
    return;
  }
  setSelectedClientPartition(want, false);
}

function initClientSearch() {
  var input = $('filter-client-input');
  var list = $('client-search-list');
  var clearBtn = $('btn-client-clear');
  if (!input || !list) return;

  input.addEventListener('focus', function () {
    renderClientSearchList(input.value);
  });
  input.addEventListener('input', function () {
    var hidden = $('filter-client');
    if (hidden) hidden.value = '';
    syncClientSearchUi();
    renderClientSearchList(input.value);
  });
  input.addEventListener('keydown', function (e) {
    var options = list.querySelectorAll('.client-search-option');
    if (!options.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      CLIENT_SEARCH_HIGHLIGHT = Math.min(CLIENT_SEARCH_HIGHLIGHT + 1, options.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      CLIENT_SEARCH_HIGHLIGHT = Math.max(CLIENT_SEARCH_HIGHLIGHT - 1, 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (CLIENT_SEARCH_HIGHLIGHT >= 0 && options[CLIENT_SEARCH_HIGHLIGHT]) {
        setSelectedClientPartition(options[CLIENT_SEARCH_HIGHLIGHT].textContent, true);
      } else if (options.length === 1) {
        setSelectedClientPartition(options[0].textContent, true);
      }
      return;
    } else if (e.key === 'Escape') {
      list.classList.add('hidden');
      input.setAttribute('aria-expanded', 'false');
      return;
    } else {
      return;
    }
    options.forEach(function (el, i) {
      el.classList.toggle('is-active', i === CLIENT_SEARCH_HIGHLIGHT);
    });
    var active = options[CLIENT_SEARCH_HIGHLIGHT];
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  });

  document.addEventListener('click', function (e) {
    var wrap = $('client-search');
    if (!wrap || wrap.contains(e.target)) return;
    list.classList.add('hidden');
    input.setAttribute('aria-expanded', 'false');
    syncClientSearchUi();
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      setSelectedClientPartition('', true);
      input.focus();
    });
  }
}

function updateKpiMiniBars(data) {
  var goal = CONFIG.engagementGoal;
  var rate = data.engagement.rate;
  var engBar = $('kpi-engaged-bar');
  if (engBar) engBar.style.width = Math.min(100, (goal > 0 ? (rate / goal) * 100 : 0)) + '%';
  var engPct = $('kpi-engaged-pct');
  if (engPct) engPct.textContent = String(rate);
  var engGoalLbl = $('kpi-engaged-goal-label');
  if (engGoalLbl) engGoalLbl.textContent = String(goal);

  var k = data.kpis;
  var depBar = $('kpi-deposits-bar');
  var ratio = k.applications > 0 ? k.netDeposits / k.applications : 0;
  var depPct = Math.min(100, Math.round(ratio * 400));
  if (depBar) depBar.style.width = depPct + '%';
  var st = $('kpi-deposits-status');
  if (st) st.textContent = ratio >= 0.03 || k.netDeposits >= 1000 ? 'On track' : 'Watch';
}

function renderMapFromData() {
  if (!LAST_DASH_DATA) return;
  var data = LAST_DASH_DATA.stateMapAll || {};
  var color = C.r2;
  if (MAP_TAB === 'engaged') {
    data = LAST_DASH_DATA.stateMapEngaged || {};
    color = C.r3;
  } else if (MAP_TAB === 'visited') {
    data = LAST_DASH_DATA.stateMapVisited || {};
    color = C.r2;
  }
  renderMap('map-container-main', 'map-legend-main', data, color);
}

function isLiveForQueryKey(queryKey) {
  var mode = (CONFIG.dataMode || 'live').toLowerCase();
  if (mode === 'demo') return false;
  if (queryKey === 'fafsa' && CONFIG.enableFafsaQuery === false) return false;
  if (mode === 'live') return true;
  var list = CONFIG.liveQueries || [];
  if (list.indexOf(queryKey) !== -1) return true;
  // Hybrid: Engaged / MQL KPIs use live partition grands whenever we pull live `totals`.
  if (CONFIG.studentTotalUseGrandCount && list.indexOf('totals') !== -1) {
    if (queryKey === 'engagedByScore' || queryKey === 'mqls') return true;
  }
  return false;
}

function setQuerySourcePillById(elementId, queryKey) {
  var el = $(elementId);
  if (!el) return;
  var live = isLiveForQueryKey(queryKey);
  el.textContent = live ? 'Live' : 'Demo';
  el.className = 'data-src-pill ' + (live ? 'data-src-pill--live' : 'data-src-pill--demo');
  el.setAttribute('title', live ? 'Domo Data API (see manifest dataset mapping)' : 'Synthetic demo-data.js');
}

function setMixedSourcePillById(elementId, queryKeys) {
  var el = $(elementId);
  if (!el) return;
  var liveN = 0;
  var demoN = 0;
  (queryKeys || []).forEach(function (qk) {
    if (isLiveForQueryKey(qk)) liveN++; else demoN++;
  });
  var label;
  var extraCls;
  if (liveN && demoN) {
    label = 'Mixed';
    extraCls = 'data-src-pill--mixed';
  } else if (liveN) {
    label = 'Live';
    extraCls = 'data-src-pill--live';
  } else {
    label = 'Demo';
    extraCls = 'data-src-pill--demo';
  }
  el.textContent = label;
  el.className = 'data-src-pill ' + extraCls;
  el.setAttribute('title', 'Queries: ' + (queryKeys || []).join(', '));
}

function updateDataSourceIndicators() {
  setQuerySourcePillById('data-src-kpi-total', 'totals');
  setQuerySourcePillById('data-src-kpi-engaged', 'engagedByScore');
  setQuerySourcePillById('data-src-kpi-mqls', 'mqls');
  setQuerySourcePillById(
    'data-src-kpi-apps',
    CONFIG.insightsApplicationsSubmittedEnabled !== false ? 'insightsApplicationsSubmitted' : 'funnel'
  );
  setQuerySourcePillById('data-src-kpi-deposits', 'insightsNetDeposits');

  setMixedSourcePillById('data-src-panel-eng-goals', ['totals']);
  setMixedSourcePillById('data-src-panel-eng-hero', ['totals']);
  setQuerySourcePillById('data-src-panel-eng-levels', 'subgroups');

  setQuerySourcePillById('data-src-panel-markets', 'markets');
  setQuerySourcePillById('data-src-panel-gender', 'gender');

  setMixedSourcePillById('data-src-panel-map', ['states', 'visited']);
  setQuerySourcePillById('data-src-panel-states', 'states');

  setMixedSourcePillById('data-src-panel-majors', ['major1', 'major2']);
  setQuerySourcePillById('data-src-panel-major1', 'major1');
  setQuerySourcePillById('data-src-panel-major2', 'major2');

  setQuerySourcePillById('data-src-panel-fafsa', 'fafsa');
}

function renderDashboard(data) {
  destroyCharts();
  cleanupMaps();
  LAST_DASH_DATA = data;
  updateDataSourceIndicators();

  var gs = $('goal-started-val');
  if (gs) gs.textContent = String(CONFIG.goals.started);
  var ge = $('goal-engaged-val');
  if (ge) ge.textContent = String(CONFIG.goals.engaged);
  var gh = $('goal-highly-val');
  if (gh) gh.textContent = String(CONFIG.goals.highlyEngaged);

  updateYearLabel();

  var k = data.kpis;
  animateValue($('kpi-total'), k.totalStudents);
  animateValue($('kpi-engaged'), k.engagedStudents);
  animateValue($('kpi-mqls'), k.mqls);
  animateValue($('kpi-apps'), k.applications);
  animateValue($('kpi-deposits'), k.netDeposits);
  var appsSub = $('kpi-apps-sub');
  if (appsSub) {
    if (CONFIG.insightsApplicationsSubmittedEnabled !== false) {
      var ap = CONFIG.insightsAppsPartition != null ? String(CONFIG.insightsAppsPartition).trim() : '';
      var ay = CONFIG.insightsAppsCampaignYear != null ? String(CONFIG.insightsAppsCampaignYear).trim() : '';
      var ar = CONFIG.insightsAppsRecordLocationValue != null ? String(CONFIG.insightsAppsRecordLocationValue).trim() : '';
      var cntf = (CONFIG.insightsAppsCountField || CONFIG.insightsAppsSubmittedDateField || 'CF_APPLICATION_SUBMITTED_DATE').trim();
      appsSub.textContent = 'COUNT(' + cntf + ')' +
        ' · ENROLLMENT_METRICS' +
        (ap ? ' · ' + ap : '') +
        (ay ? ' · ' + ay : '') +
        ' · ' + (CONFIG.insightsAppsRecordLocationField || 'RECORD_LOCATION') + (ar ? ' in ' + ar : '');
    } else {
      appsSub.textContent = 'Submitted (XPL funnel)';
    }
  }
  var depSub = $('kpi-deposits-sub');
  if (depSub) {
    if (CONFIG.insightsNetDepositsSliceByDashboardFilters !== false) {
      depSub.textContent = 'insights · grouped by dashboard dimensions';
    } else {
      var dcntf = (CONFIG.insightsNetDepositsCountField || 'CF_DEPOSIT_DATE').trim();
      var dap = CONFIG.insightsAppsPartition != null ? String(CONFIG.insightsAppsPartition).trim() : '';
      var day = CONFIG.insightsAppsCampaignYear != null ? String(CONFIG.insightsAppsCampaignYear).trim() : '';
      var dar = CONFIG.insightsAppsRecordLocationValue != null ? String(CONFIG.insightsAppsRecordLocationValue).trim() : '';
      var depFilt = (CONFIG.insightsNetDepositsDepositDateFilter != null ? String(CONFIG.insightsNetDepositsDepositDateFilter) : '').trim();
      var wFilt = (CONFIG.insightsNetDepositsWithdrawalNullFilter != null ? String(CONFIG.insightsNetDepositsWithdrawalNullFilter) : '').trim();
      var locLab = (CONFIG.insightsAppsRecordLocationField || 'RECORD_LOCATION').trim();
      depSub.textContent = (String(CONFIG.insightsNetDepositsMode || 'count').toLowerCase() === 'sum' ? 'SUM(' + (CONFIG.insightsNetDepositsField || '').trim() + ')' : 'COUNT(' + dcntf + ')') +
        ' · ENROLLMENT_METRICS' +
        (dap ? ' · ' + dap : '') +
        (day ? ' · ' + day : '') +
        ' · ' + locLab + (dar ? ' in ' + dar : '') +
        (depFilt ? ' · ' + depFilt : '') +
        (wFilt ? ' · ' + wFilt : '');
    }
  }
  var engSub = $('kpi-engaged-sub');
  if (engSub) {
    var smin = CONFIG.engagedScoreMin != null ? CONFIG.engagedScoreMin : 3;
    engSub.textContent = 'Score ≥ ' + smin + ' (PERSON_SCORE_CNV)';
  }
  var mqlSub = $('kpi-mqls-sub');
  if (mqlSub) {
    var mq = CONFIG.mqlScoreMin != null ? CONFIG.mqlScoreMin : 12;
    var em = CONFIG.mqlEmailSource != null ? String(CONFIG.mqlEmailSource).trim() : '';
    mqlSub.textContent = em
      ? ('Score ≥ ' + mq + ', email ' + em)
      : ('Score ≥ ' + mq + ' (PERSON_SCORE_CNV)');
  }
  updateKpiMiniBars(data);

  var egl = $('engagement-goal-label');
  if (egl) egl.textContent = String(CONFIG.engagementGoal);
  charts.gHero = createMainGauge('chart-gauge-hero', data.engagement.rate, CONFIG.engagementGoal);
  var gvHero = $('gauge-val-hero');
  if (gvHero) gvHero.textContent = data.engagement.rate + '%';

  charts.gStarted = createSmallGauge('chart-gauge-started', data.engagement.started.goalPct);
  charts.gEngaged = createSmallGauge('chart-gauge-engaged', data.engagement.engaged.goalPct);
  charts.gHighly = createSmallGauge('chart-gauge-highly', data.engagement.highlyEngaged.goalPct);

  var gvs = $('gauge-val-started');
  if (gvs) gvs.textContent = data.engagement.started.goalPct + '%';
  var gve = $('gauge-val-engaged');
  if (gve) gve.textContent = data.engagement.engaged.goalPct + '%';
  var gvHi = $('gauge-val-highly');
  if (gvHi) gvHi.textContent = data.engagement.highlyEngaged.goalPct + '%';

  if (data.scoreSubgroupBars && data.scoreSubgroupBars.length) {
    charts.engLevels = createScoreSubgroupBar('chart-engagement-levels', data.scoreSubgroupBars);
  }

  var marketColors = [C.r3, C.r2, '#8ecae6', C.unknownStack, C.r1, '#adb0b3'];
  if (data.markets.length > 0) {
    charts.markets = createDonut('chart-markets',
      data.markets.map(function (m) { return m.label; }),
      data.markets.map(function (m) { return m.value; }),
      data.markets.map(function (_, i) { return marketColors[i % marketColors.length]; })
    );
  }

  if (data.gender.length > 0) {
    charts.gender = createHBar('chart-gender',
      data.gender.map(function (g) { return g.label; }),
      data.gender.map(function (g) { return g.value; }),
      { colors: data.gender.map(function () { return C.r1; }), barThickness: 14 }
    );
  }

  if (data.topStates.length > 0) {
    charts.states = createHBar('chart-states',
      data.topStates.map(function (s) { return s.label; }),
      data.topStates.map(function (s) { return s.value; }),
      {
        vertical: true,
        colors: data.topStates.map(function (_, i) { return i < 3 ? C.r3 : '#c5cad0'; }),
        barThickness: 22
      }
    );
  }

  if (data.firstMajor.length > 0) {
    charts.major1 = createHBar('chart-major-first',
      data.firstMajor.map(function (m) { return m.label; }),
      data.firstMajor.map(function (m) { return m.value; }),
      { colors: data.firstMajor.map(function (_, i) { return i === 0 ? C.r3 : C.r1; }), barThickness: 12 }
    );
  }

  if (data.secondMajor.length > 0) {
    charts.major2 = createHBar('chart-major-second',
      data.secondMajor.map(function (m) { return m.label; }),
      data.secondMajor.map(function (m) { return m.value; }),
      { colors: data.secondMajor.map(function (_, i) { return i === 0 ? C.r2 : C.r1; }), barThickness: 12 }
    );
  }

  renderMapFromData();

  if (data.fafsa.length > 0) {
    charts.fafsa = createFafsaPctBar('chart-fafsa', data.fafsa);
  }
}

// ============================================================
//  FILTERS
// ============================================================

function syncSourcePillsFromCheckboxes() {
  var wrap = $('pill-source');
  var c = $('filter-source');
  if (!wrap || !c) return;
  var boxes = c.querySelectorAll('input[type="checkbox"]');
  var n = boxes.length;
  var checked = c.querySelectorAll('input[type="checkbox"]:checked');
  var ch = checked.length;
  var allOn = n > 0 && ch === n;
  var one = ch === 1 ? checked[0].value : null;
  wrap.querySelectorAll('.pill').forEach(function (p) {
    var v = p.dataset.sourceValue;
    var isAll = v === '' || v === undefined;
    p.classList.toggle('active', allOn ? isAll : (!!one && one === v));
  });
}

function syncSegmentPillsFromCheckboxes() {
  var wrap = $('pill-segment');
  var c = $('filter-segment');
  if (!wrap || !c) return;
  var n = c.querySelectorAll('input[type="checkbox"]').length;
  var checked = c.querySelectorAll('input[type="checkbox"]:checked');
  var ch = checked.length;
  var allOn = n > 0 && ch === n;
  var one = ch === 1 ? checked[0].value : null;
  wrap.querySelectorAll('.pill').forEach(function (p) {
    var v = p.dataset.segmentValue;
    var isAll = v === '' || v === undefined;
    p.classList.toggle('active', allOn ? isAll : (!!one && one === v));
  });
}

function buildSourcePills() {
  var wrap = $('pill-source');
  var c = $('filter-source');
  if (!wrap || !c) return;
  wrap.innerHTML = '';
  var opts = [];
  c.querySelectorAll('input[type="checkbox"]').forEach(function (x) { opts.push(x.value); });

  function addPill(label, value, isAll) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.textContent = label;
    b.dataset.sourceValue = isAll ? '' : value;
    b.addEventListener('click', function () {
      wrap.querySelectorAll('.pill').forEach(function (p) { p.classList.remove('active'); });
      b.classList.add('active');
      if (isAll) {
        c.querySelectorAll('input').forEach(function (x) { x.checked = true; });
        var sa = $('source-select-all');
        if (sa) sa.checked = true;
      } else {
        c.querySelectorAll('input').forEach(function (x) { x.checked = (x.value === value); });
        var sa2 = $('source-select-all');
        if (sa2) sa2.checked = false;
      }
      onFilterChange();
    });
    wrap.appendChild(b);
  }

  addPill('All sources', '', true);
  opts.forEach(function (v) {
    var shortLabel = v.length > 20 ? v.slice(0, 18) + '\u2026' : v;
    addPill(shortLabel, v, false);
  });
  syncSourcePillsFromCheckboxes();
}

function buildSegmentPills() {
  var wrap = $('pill-segment');
  var c = $('filter-segment');
  if (!wrap || !c) return;
  wrap.innerHTML = '';
  var opts = [];
  c.querySelectorAll('input[type="checkbox"]').forEach(function (x) { opts.push(x.value); });

  function addPill(label, value, isAll) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.textContent = label;
    b.dataset.segmentValue = isAll ? '' : value;
    b.addEventListener('click', function () {
      wrap.querySelectorAll('.pill').forEach(function (p) { p.classList.remove('active'); });
      b.classList.add('active');
      if (isAll) {
        c.querySelectorAll('input').forEach(function (x) { x.checked = true; });
        var sa = $('segment-select-all');
        if (sa) sa.checked = true;
      } else {
        c.querySelectorAll('input').forEach(function (x) { x.checked = (x.value === value); });
        var sa2 = $('segment-select-all');
        if (sa2) sa2.checked = false;
      }
      onFilterChange();
    });
    wrap.appendChild(b);
  }

  addPill('All', '', true);
  opts.forEach(function (v) { addPill(v, v, false); });
  syncSegmentPillsFromCheckboxes();
}

function applyDefaultCampaignYearSelect() {
  var ys = $('filter-year');
  if (!ys || ys.options.length < 2) return;
  var want = CONFIG.defaultCampaignYear != null ? String(CONFIG.defaultCampaignYear).trim() : '';
  if (!want) return;
  for (var i = 0; i < ys.options.length; i++) {
    if (ys.options[i].value === want) {
      ys.selectedIndex = i;
      updateYearLabel();
      return;
    }
  }
  console.warn('[3E] defaultCampaignYear "' + want + '" not in XPL year list; leaving All years.');
}

function populateFilters(opts) {
  var yearSel = $('filter-year');
  if (yearSel) {
    yearSel.innerHTML = '<option value="">All years</option>';
    opts.year.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = v;
      yearSel.appendChild(o);
    });
  }

  populateClientSearch(opts.partition || []);
  applyDefaultPartitionSelect();

  populateCheckboxes('filter-source', opts.source, 'source');
  populateCheckboxes('filter-segment', opts.segment, 'segment');
  populateCheckboxes('filter-engagement', opts.engagement, 'engagement');

  setupSelectAll('engagement-select-all', 'filter-engagement');
  buildSourcePills();
  buildSegmentPills();
  syncClientSearchUi();
}

function populateCheckboxes(containerId, values, group) {
  var container = $(containerId);
  if (!container) return;
  container.innerHTML = '';
  values.forEach(function (val) {
    var label = document.createElement('label');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.value = val;
    cb.dataset.group = group;
    cb.addEventListener('change', onFilterChange);
    var span = document.createElement('span');
    span.textContent = val;
    label.appendChild(cb);
    label.appendChild(span);
    container.appendChild(label);
  });
}

function setupSelectAll(selectAllId, containerId) {
  var selectAll = $(selectAllId);
  if (!selectAll || selectAll.dataset.bound === '1') return;
  selectAll.dataset.bound = '1';
  selectAll.addEventListener('change', function () {
    var checked = selectAll.checked;
    var container = $(containerId);
    if (container) {
      container.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
        cb.checked = checked;
      });
    }
    onFilterChange();
  });
}

function getActiveFilters() {
  var yearSel = $('filter-year');
  var year = yearSel ? yearSel.value : '';

  var sources = getCheckedValues('filter-source');
  var segments = getCheckedValues('filter-segment');
  var levels = getCheckedValues('filter-engagement');

  var partition = getSelectedClientPartition();

  return {
    year: year || null,
    partition: partition || null,
    sources: sources,
    segments: segments,
    levels: levels
  };
}

function getCheckedValues(containerId) {
  var container = $(containerId);
  if (!container) return [];
  var vals = [];
  container.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
    vals.push(cb.value);
  });
  return vals;
}

async function onFilterChange() {
  syncSourcePillsFromCheckboxes();
  syncSegmentPillsFromCheckboxes();
  if (!RAW) return;
  await Promise.all([
    refreshStudentGrandTotal(RAW),
    refreshEngagedGrandTotal(RAW),
    refreshMqlGrandTotal(RAW)
  ]);
  var filters = getActiveFilters();
  var data = transformLiveData(RAW, filters);
  renderDashboard(data);
}

function resetAllFilters(closePopover) {
  setSelectedClientPartition('', false);
  var ys = $('filter-year');
  if (ys) ys.value = '';
  ['filter-source', 'filter-segment', 'filter-engagement'].forEach(function (id) {
    var c = $(id);
    if (c) c.querySelectorAll('input[type="checkbox"]').forEach(function (cb) { cb.checked = true; });
  });
  ['source-select-all', 'segment-select-all', 'engagement-select-all'].forEach(function (id) {
    var sa = $(id);
    if (sa) sa.checked = true;
  });
  syncSourcePillsFromCheckboxes();
  syncSegmentPillsFromCheckboxes();
  applyDefaultPartitionSelect();
  updateYearLabel();
  updateHeaderFilterNote();
  if (closePopover && typeof closePopover === 'function') closePopover();
  onFilterChange();
}

function initFilterPopover() {
  var btn = $('btn-filter-panel');
  var overlay = $('filter-popover-overlay');
  var pop = $('filter-popover');
  var closeBtn = $('btn-close-filters');
  if (!btn || !overlay || !pop) return;

  function openPop() {
    pop.classList.remove('hidden');
    overlay.classList.remove('hidden');
    btn.setAttribute('aria-expanded', 'true');
  }
  function closePop() {
    pop.classList.add('hidden');
    overlay.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  }

  btn.addEventListener('click', function () {
    if (pop.classList.contains('hidden')) openPop();
    else closePop();
  });
  overlay.addEventListener('click', closePop);
  if (closeBtn) closeBtn.addEventListener('click', closePop);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !pop.classList.contains('hidden')) closePop();
  });

  var applyBtn = $('btn-apply-filters');
  if (applyBtn) {
    applyBtn.addEventListener('click', function () {
      var input = $('filter-client-input');
      if (input && input.value.trim() && !getSelectedClientPartition()) {
        var exact = CLIENT_PARTITIONS.filter(function (p) {
          return p.toLowerCase() === input.value.trim().toLowerCase();
        });
        if (exact.length === 1) setSelectedClientPartition(exact[0], false);
        else if (exact.length > 1) setSelectedClientPartition(exact[0], false);
      }
      updateYearLabel();
      onFilterChange();
      closePop();
    });
  }

  ['btn-reset-filters', 'btn-reset-filters-popover'].forEach(function (id) {
    var resetBtn = $(id);
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        resetAllFilters(closePop);
      });
    }
  });
}

function initTierTabs() {
  document.querySelectorAll('.tier-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.tier-tab').forEach(function (b) {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
    });
  });
}

function initMapTabs() {
  document.querySelectorAll('.map-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.map-tab').forEach(function (b) {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      var m = btn.getAttribute('data-map');
      MAP_TAB = m === 'visited' ? 'visited' : (m === 'engaged' ? 'engaged' : 'all');
      cleanupMaps();
      renderMapFromData();
    });
  });
}

// ============================================================
//  DATE
// ============================================================
function setDates() {
  var now = new Date();
  var months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var str = months[now.getMonth()] + ' ' +
    String(now.getDate()).padStart(2, '0') + ', ' + now.getFullYear();
  var el = $('footer-date');
  if (el) el.textContent = str;
}

// ============================================================
//  INIT
// ============================================================
function isDomoEmbed() {
  return typeof domo !== 'undefined' && domo && typeof domo.get === 'function';
}

function layoutPreviewBadgeLabel() {
  return 'Layout preview — demo data';
}

async function runTransformAndRender(rawObj) {
  var seed = transformLiveData(rawObj, getActiveFilters());
  populateFilters(seed.filterOptions);
  applyDefaultCampaignYearSelect();
  var fy = getActiveFilters().year || null;
  var skipGrands = grandPrefetchMatchesActiveYear(rawObj, fy) &&
    rawObj.studentGrand && rawObj.engagedGrand &&
    (!needsMqlGrandFetch() || rawObj.mqlGrand);
  if (skipGrands) {
    rawObj._prefetchGrandTotalsValid = false;
    console.log('[3E] Reusing prefetched grand totals (same campaign year as parallel fetch)');
  } else {
    await Promise.all([
      refreshStudentGrandTotal(rawObj),
      refreshEngagedGrandTotal(rawObj),
      refreshMqlGrandTotal(rawObj)
    ]);
  }
  var filters = getActiveFilters();
  var data = transformLiveData(rawObj, filters);
  renderDashboard(data);
}

async function init() {
  setDefaults();
  setDates();
  updateHeaderFilterNote();
  initFilterPopover();
  initClientSearch();
  initMapTabs();
  initTierTabs();

  var yearSel = $('filter-year');
  if (yearSel) {
    yearSel.addEventListener('change', function () {
      updateYearLabel();
      onFilterChange();
    });
  }

  var mode = (CONFIG.dataMode || 'live').toLowerCase();

  if (mode === 'demo') {
    if (typeof buildDemoRaw !== 'function') {
      showDataLoadError('demo mode: load demo-data.js before app.js (see index.html).');
      return;
    }
    try {
      RAW = buildDemoRaw();
      dismissDataLoader();
      await runTransformAndRender(RAW);
      setDemoBadge(true, isDomoEmbed() ? 'DEMO DATA' : layoutPreviewBadgeLabel());
    } catch (err) {
      console.error('[3E] Demo init failed:', err);
      RAW = null;
      LAST_DASH_DATA = null;
      populateFilters(emptyFilterOptions());
      dismissDataLoader();
      showDataLoadError(err.message || String(err));
    }
    return;
  }

  if (mode === 'hybrid') {
    if (typeof buildDemoRaw !== 'function' || typeof mergeDemoRawWithLive !== 'function') {
      showDataLoadError('hybrid mode: load demo-data.js before app.js.');
      return;
    }
    try {
      var demoBase = buildDemoRaw();
      var yPrefetch = defaultYearForGrandPrefetch();
      var subsAndGrands = await Promise.all([
        fetchDomoDataSubset(CONFIG.liveQueries || []),
        fetchGrandTotalsParallel(yPrefetch)
      ]);
      var subs = subsAndGrands[0];
      var gp = subsAndGrands[1];
      if (subs.failures && subs.failures.length) {
        console.warn('[3E] Hybrid live query notes:', subs.failures.join(' | '));
      }
      RAW = mergeDemoRawWithLive(demoBase, subs.raw || {}, CONFIG.liveQueries || []);
      if (gp.studentGrand) RAW.studentGrand = gp.studentGrand;
      if (gp.engagedGrand) RAW.engagedGrand = gp.engagedGrand;
      if (gp.mqlGrand) RAW.mqlGrand = gp.mqlGrand;
      if (gp.studentGrand && gp.engagedGrand && (!needsMqlGrandFetch() || gp.mqlGrand)) {
        RAW._prefetchGrandTotalsValid = true;
        RAW._grandsPrefetchedYear = yPrefetch;
      }
      dismissDataLoader();
      await runTransformAndRender(RAW);
      var q = (CONFIG.liveQueries || []).length
        ? 'live: ' + (CONFIG.liveQueries || []).join(', ')
        : 'live: (none — all demo)';
      setDemoBadge(true, 'HYBRID · ' + q);
    } catch (err) {
      console.error('[3E] Hybrid init failed:', err);
      RAW = null;
      LAST_DASH_DATA = null;
      populateFilters(emptyFilterOptions());
      dismissDataLoader();
      showDataLoadError(err.message || String(err));
    }
    return;
  }

  try {
    var yPrefetch = defaultYearForGrandPrefetch();
    var loadAndGrands = await Promise.all([
      fetchDomoData(),
      fetchGrandTotalsParallel(yPrefetch)
    ]);
    var load = loadAndGrands[0];
    var gp = loadAndGrands[1];
    setDemoBadge(false);
    if (load.ok) {
      RAW = load.raw;
      if (gp.studentGrand) RAW.studentGrand = gp.studentGrand;
      if (gp.engagedGrand) RAW.engagedGrand = gp.engagedGrand;
      if (gp.mqlGrand) RAW.mqlGrand = gp.mqlGrand;
      if (gp.studentGrand && gp.engagedGrand && (!needsMqlGrandFetch() || gp.mqlGrand)) {
        RAW._prefetchGrandTotalsValid = true;
        RAW._grandsPrefetchedYear = yPrefetch;
      }
      dismissDataLoader();
      await runTransformAndRender(RAW);
    } else {
      RAW = null;
      LAST_DASH_DATA = null;
      populateFilters(emptyFilterOptions());
      dismissDataLoader();
      showDataLoadError(load.message);
    }
  } catch (err) {
    console.error('[3E] Init failed:', err);
    RAW = null;
    LAST_DASH_DATA = null;
    populateFilters(emptyFilterOptions());
    dismissDataLoader();
    showDataLoadError(err.message || String(err));
  }
}

document.addEventListener('DOMContentLoaded', init);
