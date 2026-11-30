**Team ID:** TM-878C547CA32  
**Team Name:** Never_Gonna_Give_You_Up  
**Team Members:** Kushaal Matam & Ganesh Preetham Vulise

**Live demo:** https://rural-companion-submission.sillyraven2048.chatgpt.site

**Submission documents:** [Idea Brief, Build Summary, Prototype Link, and Code Repository Link](submission/README.md), available as PDF and editable Word documents.

<p align="center">
  <img src="docs/assets/hero.svg" alt="Rural AI Companion — Local language. Practical answers. For everyday life in rural Maharashtra." width="100%">
</p>

<p align="center">
  <strong>A question in your language. A clearer next step.</strong><br>
  Farming, local support, land records, and everyday paperwork in one companion.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/AWS-Amazon_Bedrock-232F3E?style=flat-square&amp;logo=amazonwebservices&amp;logoColor=FF9900" alt="AWS · Amazon Bedrock">
  <img src="https://img.shields.io/badge/React-18-149ECA?style=flat-square&amp;logo=react&amp;logoColor=white" alt="React 18">
  <img src="https://img.shields.io/badge/Node.js-22-427E3B?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/Languages-MR_%C2%B7_HI_%C2%B7_EN-2E6B40?style=flat-square" alt="Marathi, Hindi, and English">
</p>

<p align="center">
  <a href="#the-idea">The idea</a> &nbsp;·&nbsp;
  <a href="#a-look-inside">Screenshots</a> &nbsp;·&nbsp;
  <a href="#run-it-locally">Quick start</a> &nbsp;·&nbsp;
  <a href="#built-on-aws">Architecture</a> &nbsp;·&nbsp;
  <a href="infra/README.md">AWS deployment</a>
</p>

The live submission runs on **ChatGPT Sites with Gemini**. The original AWS deployment remains in `app/` and `infra/`; the exact Sites source is in [`sites/`](sites/README.md).

## The idea

A good crop price is only part of the decision: transport and market fees change what a farmer takes home. A government scheme is only useful when someone can understand the requirements. A land record is easier to check when the important fields sit side by side.

**Rural AI Companion** brings those tasks together for farmers and villagers in Maharashtra. Start with a spoken or typed question in **Marathi, Hindi, or English**, then move into a practical tool: compare mandis, find support, check documents, or keep a record for later.

Built for the **Techfest Campus to Cloud hackathon**.

## A look inside

<table>
  <tr>
    <td width="75%" align="center"><img src="docs/assets/assistant-desktop.png" alt="Desktop assistant with voice input, suggested questions, language switching, and task navigation" width="100%"></td>
    <td width="25%" align="center"><img src="docs/assets/assistant-mobile-marathi.png" alt="Marathi assistant on a phone, with a large speak button and bottom task navigation" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><sub><strong>Room to explore.</strong> Task navigation, suggested questions, and voice or text input.</sub></td>
    <td align="center"><sub><strong>At home on a phone.</strong><br>The assistant in Marathi.</sub></td>
  </tr>
</table>

## From a question to a next step

| What you want to do | How the companion helps |
| :--- | :--- |
| **🎙️ Ask in your language** | Voice or text questions, follow-up conversations, spoken replies, and shortcuts into relevant tools. |
| **🌾 Choose a mandi** | Compare estimated take-home earnings after transport, market fees, and deductions using AGMARKNET reports. Check how higher transport costs affect the ranking. |
| **🌦️ Plan farm work** | View village weather from Open-Meteo or upload a crop photo for AI-assisted observations and suggested field checks. |
| **🤝 Find local support** | Explore scheme eligibility, browse mapped health facilities, or draft a complaint in your language and English. |
| **📄 Compare land records** | Read fields from pasted 7/12 and sale-deed text, or enter them yourself. Tested comparison code checks survey number, owner, area, and village. |
| **📁 Keep your records** | Track applications, maintain a money ledger, and save reports on this device, with backup and restore. |

**Designed for everyday use:** large speech controls, light and dark themes, a collapsible desktop sidebar, and phone navigation organized around tasks. The core journeys are translated; screens still in English show a language notice.

## Run it locally

**Having a friend deploy it?** Follow the [complete AWS setup, deployment, and access handoff](infra/README.md). It includes the PowerShell commands, live checks, and steps for giving you your own console login.

Use **Node.js 22** and npm.

```bash
git clone https://github.com/M-Kushaal/AWS-Hackathon-Rural-Companion.git
cd AWS-Hackathon-Rural-Companion/app
npm ci
npm run dev
```

Open **[localhost:5173](http://localhost:5173)**. This starts the web app and the local API on port `8787`.

**Enable AI and live prices:** copy [`app/.env.example`](app/.env.example) to `app/.env`, add your keys, and restart the dev server.

```dotenv
GEMINI_API_KEY=your_gemini_key
DATA_GOV_MANDI_API_KEY=your_data_gov_in_key
```

The interface and local record tools run without keys. AI answers and extraction need a configured provider; live mandi comparisons need the data.gov.in key. Keys are read by the server, and `app/.env` is ignored by Git.

<details>
<summary><strong>A quick walkthrough</strong></summary>

1. Open **Assistant**, switch language, and speak or type a question.
2. Open **Best mandi**, choose a village and crop, then adjust quantity, transport cost, and fees.
3. Open **Land records** and enter fields manually to try the comparison without an AI key.
4. Add an application or ledger entry, then download a backup from **Saved items**.

Microphone support depends on your browser. Typing is available throughout the assistant.

</details>

## Built on AWS

The web app and API share one address through CloudFront. The deployed API uses **Amazon Bedrock**; local development supports **Gemini** or a direct Anthropic key.

```mermaid
flowchart LR
    User["Phone / browser"] --> CDN["Amazon CloudFront"]
    CDN --> Site["Amazon S3 · React app"]
    CDN --> API["AWS Lambda · Node.js API"]
    API --> AI["Amazon Bedrock · Claude Haiku"]
    API --> DB["DynamoDB · saved price reports"]
    API --> Secrets["SSM Parameter Store · API keys"]
    API --> Feed["data.gov.in · AGMARKNET"]
    Timer["EventBridge · every 30 min"] --> API
    API --> Logs["CloudWatch · logs and error alarm"]

    classDef edge fill:#E6EFE8,stroke:#2E6B40,color:#183824
    classDef compute fill:#FFF1D8,stroke:#AF7828,color:#624012
    class CDN,Site,DB,Secrets edge
    class API,AI,Timer compute
```

The CDK stack includes a private S3 bucket, HTTPS delivery, scheduled price refreshes, and an optional budget email alert. Marathi speech uses Gemini text-to-speech when configured. Weather and map tiles are fetched by the browser.

**Deploy it:** follow the [AWS setup and deployment guide](infra/README.md) for credentials, Parameter Store keys, CDK bootstrap, and deployment. The stack outputs a `SiteUrl` when deployed.

## What runs today

The assistant, mandi comparisons, weather, crop-photo reading, document tools, scheme finder, complaints, and local records are implemented. Their live results depend on the relevant keys and data sources.

Saved records stay in the browser. After an online visit, the service worker can reuse cached app resources and the last fetched mandi response; new AI answers and live weather still need connectivity. Saved price reports show their date.

The **Demo modules** area keeps the remaining work visible: health trends and alerts use sample data, price forecasting awaits real history, and ABHA linking is planned. The village map uses saved OpenStreetMap facilities and currently offers four villages. The app's **About** page lists the status of each module.

## Inside the repository

```text
app/
  src/          React screens, translations, and comparison logic
  server/       Shared API handlers, local server, and Lambda entry point
  public/       App icons, service worker, and dated facilities data
  tests/        Land-field parsing checks
  tools/        Facilities data refresh script
infra/          AWS CDK stack and deployment guide
docs/assets/    README illustration and app screenshots
```

From `app/`, run `npm run build` for the production web bundle and `npm test` for land parsing, API validation, storage, and speech regressions.

For browser checks, build the app and run `npm run preview` in another terminal. Start with `npm run test:browser`; focused suites cover edge cases, keyboard/multi-tab use, crop requests, documents, price refresh, and voice accessibility. Their exact commands are in [the review and verification guide](docs/review.md#reproduce-locally). These use the installed Playwright Chromium browser; install it with `npx playwright install chromium` if needed. Run `npm run test:offline` and `npm run test:offline:upgrade` for real service-worker behavior. From `infra/`, run `npm test` for AWS template assertions and `npm run test:package` for synthesis, bundling, generated-handler responses, and packaged Bedrock text/photo paths using a local fixture with fake credentials. Live AWS/provider checks remain a deployment step.

---

<p align="center">
  <strong>Built around everyday questions. Made to help with the next step.</strong><br>
  <sub>मराठी &nbsp;·&nbsp; हिन्दी &nbsp;·&nbsp; English</sub>
</p>
