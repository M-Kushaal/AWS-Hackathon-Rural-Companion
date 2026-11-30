# Rural AI Companion

- **Team ID:** TM-878C547CA32
- **Team Name:** Never_Gonna_Give_You_Up
- **Team Members:** Kushaal Matam & Ganesh Preetham Vulise
- **Public demo:** https://rural-companion-kushaal.kushaal-9523.chatgpt.site
- **Source:** https://github.com/M-Kushaal/AWS-Hackathon-Temp

The current submission runs on ChatGPT Sites with a Worker backend, Gemini, and R2 price-report storage. No AWS account is needed to view it. The reviewed AWS application and CDK deployment remain in `app/` and `infra/`; the deployed Sites source is in `sites/`.

Try the assistant in Marathi, Hindi, or English; compare manually entered land records; save a report; add a ledger/application record; and export/restore a browser backup. Data stays on the current browser unless exported. Photo interpretation, document extraction, complaint drafting, translation, and speech use the configured AI service. Health trends and alerts contain labeled sample data, ABHA linking remains planned, and price outlook does not claim a working forecast.

**Mandi status:** the official data.gov.in feed was returning HTTP 521 during submission checks. The app uses the documented state filter and paginated requests, displays real dated saved reports when available, and shows an explicit error when no report is available. It does not fabricate live prices. The hosted deployment has no saved report yet. Retry is available if the source recovers.

The independent review verified anonymous access and real chat, team details in all three languages on small screens, land comparison/save and backup/restore, 162 local screen/language/width combinations, keyboard/enlarged-text behavior, cancellation, and offline installation/upgrades. See `docs/review.md` for scope and limits.

To run the deployed version locally: `cd sites`, `npm ci`, `npm run build`, then `npm run preview:sites`. Add provider keys only as local environment variables or hosted server secrets; keys are excluded from this submission.
