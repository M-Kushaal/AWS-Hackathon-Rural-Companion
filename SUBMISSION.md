# Rural AI Companion

- **Team ID:** TM-878C547CA32
- **Team Name:** Never_Gonna_Give_You_Up
- **Team Members:** Kushaal Matam & Ganesh Preetham Vulise
- **Public demo:** https://rural-companion-submission.sillyraven2048.chatgpt.site
- **Source:** https://github.com/M-Kushaal/AWS-Hackathon-Rural-Companion

The current submission runs on ChatGPT Sites with a Worker backend, Gemini, and R2 price-report storage. No AWS account is needed to view it. The reviewed AWS application and CDK deployment remain in `app/` and `infra/`; the deployed Sites source is in `sites/`.

Try the assistant in Marathi, Hindi, or English; compare manually entered land records; save a report; add a ledger/application record; and export/restore a browser backup. Data stays on the current browser unless exported. Photo interpretation, document extraction, complaint drafting, translation, and speech use the configured AI service. Health trends and alerts contain labeled sample data, ABHA linking remains planned, and price outlook does not claim a working forecast.

**Mandi status:** an anonymous check on the previous Site succeeded on 30 November 2026: HTTP 200, 1,155 Maharashtra records dated 30/11/2026, `stale: false`, and complete coverage within the pagination limit. The new submission Site uses the same corrected integration, but its latest check received HTTP 521 from data.gov.in and has no saved report yet. Source availability is intermittent. The app displays a dated saved report when available, otherwise an explicit error; Retry is available and prices are never fabricated.

The independent review verified anonymous access and real chat, team details in all three languages on small screens, land comparison/save and backup/restore, 162 local screen/language/width combinations, keyboard/enlarged-text behavior, cancellation, and offline installation/upgrades. See `docs/review.md` for scope and limits.

To run the deployed version locally: `cd sites`, `npm ci`, `npm run build`, then `npm run preview:sites`. Add provider keys only as local environment variables or hosted server secrets; keys are excluded from this submission.
