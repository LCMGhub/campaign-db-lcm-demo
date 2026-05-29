/* Synthetic raw rows for CONFIG.dataMode 'demo' or 'hybrid' (see app.js CONFIG). */

var DEMO_CLIENTS = [
  'HighPoint',
  'Atlantic State',
  'Riverside University',
  'Lakeview College',
  'Central Tech Institute'
];

function cloneRowsWithPartitions(rows, clients) {
  var out = [];
  clients.forEach(function (client, ci) {
    var mult = 0.55 + ci * 0.11;
    rows.forEach(function (row) {
      var o = {};
      Object.keys(row).forEach(function (key) {
        o[key] = row[key];
      });
      o.PARTITION = client;
      if (typeof o.INSTANCE_ID === 'number') {
        o.INSTANCE_ID = Math.max(1, Math.round(o.INSTANCE_ID * mult));
      }
      if (typeof o.INSTANCE_LEAD_ID === 'number') {
        o.INSTANCE_LEAD_ID = Math.max(1, Math.round(o.INSTANCE_LEAD_ID * mult));
      }
      out.push(o);
    });
  });
  return out;
}

function buildDemoRaw() {
  var DEMO_PARTITION = 'HighPoint';
  var F = ['PARTITION', 'CAMPAIGN_YEAR', 'ORIGIN_RECORD_SOURCE', 'CF_SEGMENT_TYPE', 'CNV_ENGAGEMENT_LEVEL'];

  function rowTotals(y, src, seg, lvl, n) {
    return {
      PARTITION: DEMO_PARTITION,
      CAMPAIGN_YEAR: y,
      ORIGIN_RECORD_SOURCE: src,
      CF_SEGMENT_TYPE: seg,
      CNV_ENGAGEMENT_LEVEL: lvl,
      INSTANCE_ID: n
    };
  }

  var totalsRows = [];
  var years = ['CY25', 'CY24'];
  var sources = ['College Board', 'Cappex', 'Encoura', 'Niche'];
  var segments = ['List Acquired', 'Client Provided', 'Other'];
  var levels = [
    'Unknown Engagement',
    'Started Engagement',
    'Engaged',
    'Highly Engaged'
  ];
  var base = 8000;
  years.forEach(function (y, yi) {
    sources.forEach(function (s, si) {
      segments.forEach(function (seg, gi) {
        levels.forEach(function (lvl, li) {
          var n = base + yi * 1200 + si * 300 + gi * 80 + li * 40;
          totalsRows.push(rowTotals(y, s, seg, lvl, n));
        });
      });
    });
  });
  totalsRows = cloneRowsWithPartitions(totalsRows, DEMO_CLIENTS);

  function getDemoMeasure(r) {
    return r.INSTANCE_ID != null ? r.INSTANCE_ID : (r.INSTANCE_LEAD_ID || 0);
  }

  var engagedByScoreRows = totalsRows.map(function (r) {
    return {
      PARTITION: r.PARTITION,
      CAMPAIGN_YEAR: r.CAMPAIGN_YEAR,
      ORIGIN_RECORD_SOURCE: r.ORIGIN_RECORD_SOURCE,
      CF_SEGMENT_TYPE: r.CF_SEGMENT_TYPE,
      CNV_ENGAGEMENT_LEVEL: r.CNV_ENGAGEMENT_LEVEL,
      INSTANCE_ID: Math.max(1, Math.floor(getDemoMeasure(r) * 0.38))
    };
  });

  var mqlsRows = totalsRows.map(function (r) {
    return {
      PARTITION: r.PARTITION,
      CAMPAIGN_YEAR: r.CAMPAIGN_YEAR,
      ORIGIN_RECORD_SOURCE: r.ORIGIN_RECORD_SOURCE,
      CF_SEGMENT_TYPE: r.CF_SEGMENT_TYPE,
      CNV_ENGAGEMENT_LEVEL: r.CNV_ENGAGEMENT_LEVEL,
      INSTANCE_ID: Math.max(0, Math.floor(getDemoMeasure(r) * 0.06))
    };
  });

  var funnelDims = F.concat(['CF_APPLICATION_COMPLETED_FLAG', 'CF_ACCEPT_FLAG']);
  var funnelRows = [];
  years.forEach(function (y) {
    sources.slice(0, 2).forEach(function (s) {
      segments.slice(0, 2).forEach(function (seg) {
        levels.slice(0, 3).forEach(function (lvl) {
          funnelRows.push({
            PARTITION: DEMO_PARTITION,
            CAMPAIGN_YEAR: y,
            ORIGIN_RECORD_SOURCE: s,
            CF_SEGMENT_TYPE: seg,
            CNV_ENGAGEMENT_LEVEL: lvl,
            CF_APPLICATION_COMPLETED_FLAG: 1,
            CF_ACCEPT_FLAG: 0,
            INSTANCE_LEAD_ID: 420
          });
          funnelRows.push({
            PARTITION: DEMO_PARTITION,
            CAMPAIGN_YEAR: y,
            ORIGIN_RECORD_SOURCE: s,
            CF_SEGMENT_TYPE: seg,
            CNV_ENGAGEMENT_LEVEL: lvl,
            CF_APPLICATION_COMPLETED_FLAG: 0,
            CF_ACCEPT_FLAG: 0,
            INSTANCE_LEAD_ID: 3800
          });
        });
      });
    });
  });
  funnelRows = cloneRowsWithPartitions(funnelRows, DEMO_CLIENTS);

  var marketDims = F.concat(['MARKET']);
  var marketsRows = cloneRowsWithPartitions([
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Unknown Engagement', MARKET: 'Dominate', INSTANCE_LEAD_ID: 420000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Started Engagement', MARKET: 'Gain Traction', INSTANCE_LEAD_ID: 210000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Cappex', CF_SEGMENT_TYPE: 'Client Provided', CNV_ENGAGEMENT_LEVEL: 'Engaged', MARKET: 'Rest of US', INSTANCE_LEAD_ID: 110000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Encoura', CF_SEGMENT_TYPE: 'Other', CNV_ENGAGEMENT_LEVEL: 'Highly Engaged', MARKET: 'Not in Market', INSTANCE_LEAD_ID: 95000 }
  ], DEMO_CLIENTS);

  var genderDims = F.concat(['CF_GENDER']);
  var genderRows = cloneRowsWithPartitions([
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Unknown Engagement', CF_GENDER: 'Female', INSTANCE_LEAD_ID: 520000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Started Engagement', CF_GENDER: 'Male', INSTANCE_LEAD_ID: 310000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Cappex', CF_SEGMENT_TYPE: 'Client Provided', CNV_ENGAGEMENT_LEVEL: 'Engaged', CF_GENDER: 'Unknown', INSTANCE_LEAD_ID: 88000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Encoura', CF_SEGMENT_TYPE: 'Other', CNV_ENGAGEMENT_LEVEL: 'Highly Engaged', CF_GENDER: 'Other / Non-Binary', INSTANCE_LEAD_ID: 42000 }
  ], DEMO_CLIENTS);

  var statesDims = F.concat(['STATE']);
  var statesRows = cloneRowsWithPartitions([
    'Texas', 'California', 'Florida', 'New York', 'Illinois', 'Ohio', 'Pennsylvania', 'Georgia', 'North Carolina', 'Michigan'
  ].map(function (st, i) {
    return {
      PARTITION: DEMO_PARTITION,
      CAMPAIGN_YEAR: 'CY25',
      ORIGIN_RECORD_SOURCE: 'College Board',
      CF_SEGMENT_TYPE: 'List Acquired',
      CNV_ENGAGEMENT_LEVEL: i < 3 ? 'Highly Engaged' : 'Engaged',
      STATE: st,
      INSTANCE_LEAD_ID: 95000 - i * 7200
    };
  }), DEMO_CLIENTS);

  var major1Dims = F.concat(['CF_MAJOROF_INTEREST1']);
  var major1Rows = cloneRowsWithPartitions([
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Engaged', CF_MAJOROF_INTEREST1: 'Other', INSTANCE_LEAD_ID: 180000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Cappex', CF_SEGMENT_TYPE: 'Client Provided', CNV_ENGAGEMENT_LEVEL: 'Started Engagement', CF_MAJOROF_INTEREST1: 'Undecided', INSTANCE_LEAD_ID: 120000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Encoura', CF_SEGMENT_TYPE: 'Other', CNV_ENGAGEMENT_LEVEL: 'Unknown Engagement', CF_MAJOROF_INTEREST1: 'Not Provided', INSTANCE_LEAD_ID: 95000 }
  ], DEMO_CLIENTS);

  var major2Dims = F.concat(['CF_MAJOROF_INTEREST2']);
  var major2Rows = cloneRowsWithPartitions([
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'College Board', CF_SEGMENT_TYPE: 'List Acquired', CNV_ENGAGEMENT_LEVEL: 'Engaged', CF_MAJOROF_INTEREST2: 'Other', INSTANCE_LEAD_ID: 140000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Cappex', CF_SEGMENT_TYPE: 'Client Provided', CNV_ENGAGEMENT_LEVEL: 'Highly Engaged', CF_MAJOROF_INTEREST2: 'Biology, General', INSTANCE_LEAD_ID: 88000 },
    { PARTITION: DEMO_PARTITION, CAMPAIGN_YEAR: 'CY25', ORIGIN_RECORD_SOURCE: 'Niche', CF_SEGMENT_TYPE: 'Other', CNV_ENGAGEMENT_LEVEL: 'Started Engagement', CF_MAJOROF_INTEREST2: 'Not Provided', INSTANCE_LEAD_ID: 62000 }
  ], DEMO_CLIENTS);

  var subDims = ['PARTITION', 'CAMPAIGN_YEAR', 'PERSON_SCORE_CNV', 'CNV_ENGAGEMENT_LEVEL'];
  var subRows = [];
  var buckets = [
    { lo: 0, hi: 2, label: '0 and 2' },
    { lo: 3, hi: 7, label: '3 and 7' },
    { lo: 8, hi: 11, label: '8 and 11' },
    { lo: 12, hi: 19, label: '12 and 19' },
    { lo: 20, hi: 29, label: '20 and 29' }
  ];
  DEMO_CLIENTS.forEach(function (client, ci) {
    buckets.forEach(function (b, bi) {
      levels.forEach(function (lvl) {
        subRows.push({
          PARTITION: client,
          CAMPAIGN_YEAR: 'CY25',
          PERSON_SCORE_CNV: b.lo + (bi % 2),
          CNV_ENGAGEMENT_LEVEL: lvl,
          INSTANCE_LEAD_ID: 40000 + ci * 5000 + bi * 8000
        });
      });
    });
  });

  var visitedDims = F.concat(['STATE', 'CF_VISIT_FLAG']);
  var visitedRows = cloneRowsWithPartitions(statesRows.slice(0, 8).map(function (r) {
    return {
      PARTITION: r.PARTITION,
      CAMPAIGN_YEAR: r.CAMPAIGN_YEAR,
      ORIGIN_RECORD_SOURCE: r.ORIGIN_RECORD_SOURCE,
      CF_SEGMENT_TYPE: r.CF_SEGMENT_TYPE,
      CNV_ENGAGEMENT_LEVEL: r.CNV_ENGAGEMENT_LEVEL,
      STATE: r.STATE,
      CF_VISIT_FLAG: 1,
      INSTANCE_LEAD_ID: Math.floor(r.INSTANCE_LEAD_ID * 0.4)
    };
  }), DEMO_CLIENTS);

  var fafsaDims = F.concat(['CF_CURRENT_STATUS_OF_STUDENT', 'CF_FAFSAISIR_FLAG']);
  var fafsaRows = [];
  DEMO_CLIENTS.forEach(function (client, ci) {
    ['Prospect', 'Applicant', 'Deposited'].forEach(function (stage, si) {
      fafsaRows.push({
        PARTITION: client,
        CAMPAIGN_YEAR: 'CY25',
        ORIGIN_RECORD_SOURCE: 'College Board',
        CF_SEGMENT_TYPE: 'List Acquired',
        CNV_ENGAGEMENT_LEVEL: 'Engaged',
        CF_CURRENT_STATUS_OF_STUDENT: stage,
        CF_FAFSAISIR_FLAG: si > 0 ? 1 : 0,
        INSTANCE_LEAD_ID: 12000 + ci * 2000 + si * 4000
      });
    });
  });

  var insightsByClient = DEMO_CLIENTS.map(function (client, ci) {
    return {
      PARTITION: client,
      CF_DEPOSIT_DATE: 1400 + ci * 180,
      CF_APPLICATION_SUBMITTED_DATE: 14000 + ci * 2200
    };
  });

  return {
    totals: { rows: totalsRows, dims: F },
    engagedByScore: { rows: engagedByScoreRows, dims: F },
    mqls: { rows: mqlsRows, dims: F },
    funnel: { rows: funnelRows, dims: funnelDims },
    markets: { rows: marketsRows, dims: marketDims },
    gender: { rows: genderRows, dims: genderDims },
    states: { rows: statesRows, dims: statesDims },
    major1: { rows: major1Rows, dims: major1Dims },
    major2: { rows: major2Rows, dims: major2Dims },
    subgroups: { rows: subRows, dims: subDims },
    visited: { rows: visitedRows, dims: visitedDims },
    fafsa: { rows: fafsaRows, dims: fafsaDims },
    insightsNetDeposits: {
      rows: insightsByClient.map(function (r) {
        return { PARTITION: r.PARTITION, CF_DEPOSIT_DATE: r.CF_DEPOSIT_DATE };
      }),
      dims: ['PARTITION']
    },
    insightsApplicationsSubmitted: {
      rows: insightsByClient.map(function (r) {
        return { PARTITION: r.PARTITION, CF_APPLICATION_SUBMITTED_DATE: r.CF_APPLICATION_SUBMITTED_DATE };
      }),
      dims: ['PARTITION']
    }
  };
}

function cloneDemoRaw(base) {
  var out = {};
  Object.keys(base).forEach(function (k) {
    var b = base[k];
    out[k] = {
      rows: (b.rows || []).map(function (row) {
        var o = {};
        Object.keys(row).forEach(function (key) {
          o[key] = row[key];
        });
        return o;
      }),
      dims: (b.dims || []).slice()
    };
  });
  return out;
}

function mergeDemoRawWithLive(demoBase, livePartial, liveKeys) {
  var out = cloneDemoRaw(demoBase);
  (liveKeys || []).forEach(function (k) {
    var L = livePartial[k];
    if (L && L.rows && L.rows.length) {
      out[k] = { rows: L.rows.slice(), dims: (L.dims || []).slice() };
    } else {
      console.warn(
        '[3E] merge: no live rows for "' + k + '" — keeping demo. If KPI shows ~412,320, live XPL totals did not load.'
      );
    }
  });
  return out;
}
