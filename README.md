# 3E Conversion Apply Insights and Engagement (Demo)

Public portfolio build of the **Conversion Apply Insights and Engagement** dashboard. Uses **synthetic data** from `demo-data.js` only — no Domo account or datasets required.

## Live site

After deploy: **https://lcmghub.github.io/campaign-db-lcm-demo/**

## Local preview

```bash
npx --yes serve .
```

## GitHub Pages

1. Push triggers **Deploy demo to GitHub Pages** (updates `gh-pages`).
2. **Settings → Pages → Deploy from a branch** → `gh-pages` / **(root)**.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Layout shell |
| `app.css` / `app.js` | UI and charts |
| `demo-data.js` | Mock engagement + insights rows |

Internal Domo source: `Ghub_campaign_db_lcm` (`CONFIG.dataMode: 'demo'`).
