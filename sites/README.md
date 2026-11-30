**Team ID:** TM-878C547CA32  
**Team Name:** Never_Gonna_Give_You_Up  
**Team Members:** Kushaal Matam & Ganesh Preetham Vulise

**Live demo:** https://rural-companion-submission.sillyraven2048.chatgpt.site

# Rural AI Companion on ChatGPT Sites

This checkout adapts the reviewed AWS app for Sites. The original `AWS` checkout is preserved separately.

- React/Vite UI and all API routes are served by one Worker.
- Gemini supplies answers, photo interpretation, document extraction, translation, and speech. Runtime API keys are Sites secrets, never frontend variables.
- The `SNAPSHOTS` R2 binding stores the last non-empty mandi report for source outages and early-day gaps. Refresh occurs when prices are requested; there is no AWS refresh schedule.
- Personal records stay in browser storage with backup/restore. Export a backup from the old URL and restore it on this URL to move existing records.
- The Site is public for judging; visitors do not need an account. Cross-origin API requests are rejected. AI throttling allows up to 20 requests per visitor/fallback bucket and 60 total per minute per Worker instance; it is not a global spending cap.
- Sample health trends and alerts, planned ABHA linking, and price-outlook limitations retain their existing labels.

Run `npm ci`, `npm run build`, `npm test`, and `npm run test:worker`. Run `npm run preview:sites` for a local API-without-keys preview, or append `-- --live` to load the existing sibling AWS development environment for local provider checks. The preview emulates Worker environment bindings and uses memory storage; the deployed runtime provides real Sites secrets and R2.

Publish through the Sites source workflow using `.openai/hosting.json`. The build emits `dist/server/index.js` and embeds its static assets; it requires no external static host, AWS login, or AWS resources.
