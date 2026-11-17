# Rural AI Companion: Final Plan

Written for: the team (builders) and the Techfest/AWS judges reading the Idea Brief and Build Summary.

Sources: `plan.md` (feature list) and the Techfest "Campus to Cloud Hackathon sponsored by AWS" PDF (rules, deliverables, timeline, judging criteria).

---

## 1. Scope decision

`plan.md` lists 21 features and marks five as the ones to build. The starred list in the file actually contains **four** (#1, #4, #12, #14). Resolve this before the Idea Brief is written. This plan treats #1, #4, #12, #14 as the core and adds #3, #5, #16 as the supporting features for the farmer journey, because the journey in `plan.md` needs them.

**Build for real:** #1, #3, #4, #5, #12, #14, #16 (7 features, all on the farmer journey)
**Build simple or partial:** #2, #8, #9, #15, #21
**Mock with clearly labelled seed data:** #6, #7, #11, #17, #18, #20
**Roadmap only (described, not demoed):** #10, #13, #19

The journey the demo follows, from `plan.md`: a farmer asks in Marathi where to sell onions → hears which mandi nets the most after transport → is shown a scheme they may qualify for → checks land-record consistency → sees village conditions on the map.

---

## 2. Feature-by-feature plan

Legend for **Status**: Build = working in the demo · Simple = working but limited · Mock = seeded data, labelled as such in the UI · Roadmap = not in demo.

### Voice and offline

**#1 ★ Voice assistant (Marathi and Hindi, text fallback)**
- **What it does:** The farmer speaks a question about farming, health, land, schemes, or civic services. The app answers in text and speaks the answer back. Typed input works when speech fails.
- **Needs:** Chrome `SpeechRecognition` (mr-IN, hi-IN) and `speechSynthesis`; Claude Haiku 4.5 on Bedrock (or Anthropic API) with a system prompt limited to the domains above; a short list of approved scheme and mandi facts passed as context.
- **Free?** Speech in the browser: free. LLM: about $0.005 per answer. Demo-scale cost is a few dollars.
- **Caveats:** Chrome recognition needs internet and sends audio to Google. Marathi voice output depends on OS voices installed. Test on the actual demo device.
- **Status:** Build.

**#2 Offline mode and sync**
- **What it does:** Saved mandi prices, contacts, and guides open with their last-updated time when there is no connection. Drafts are queued and synced later.
- **Needs:** PWA manifest and service worker (Workbox or Vite PWA plugin); IndexedDB for drafts; background sync.
- **Free?** Yes. Browser features only.
- **Status:** Simple (cache and draft queue only; no conflict resolution).

### Agriculture

**#3 Mandi price comparison**
- **What it does:** For a chosen crop, shows the latest reported price at each nearby mandi, with distance and the report date.
- **Needs:** Agmarknet / data.gov.in price API (free key); a scheduled Lambda (EventBridge) that refreshes prices and stores them in DynamoDB; a mandi-locations table with coordinates.
- **Free?** Yes. Data is free; DynamoDB and Lambda are within always-free limits.
- **Caveats:** Data may be days old. Show the report date prominently. If the API is down, use the cached snapshot and say so.
- **Status:** Build.

**#4 ★ Farmer profit maximizer**
- **What it does:** Ranks mandis by estimated take-home money: price × quantity, minus transport cost (distance × rate per km), minus market fee. Optionally shows "sell now vs. wait" when enough price history exists.
- **Needs:** A pure function in Lambda with a transparent formula; transport rate and market-fee values stored as editable config; price history from #3 for the wait comparison.
- **Free?** Yes. Arithmetic only.
- **Caveats:** Be explicit that the wait comparison is a trend estimate, not a forecast.
- **Status:** Build. This is the clearest "measurable impact" feature for the Bharat Impact score (30%).

**#5 Local weather dashboard**
- **What it does:** Shows the forecast for the village (rainfall, temperature) and a severe-weather flag.
- **Needs:** Open-Meteo API (free, no key for non-commercial use); result cached in DynamoDB for an hour.
- **Free?** Yes.
- **Status:** Build. Village-level alerts beyond what Open-Meteo gives are out of scope.

**#6 Irrigation and crop advisory**
- **What it does:** Suggests when to irrigate, using rainfall forecast, crop stage, and days since last irrigation.
- **Needs:** Rule table in JSON (crop → stage → water need); input form; Lambda rules engine. Soil-moisture data is not available, so it is left out.
- **Free?** Yes.
- **Status:** Mock. Rainfall-only rules, labelled as a prototype.

**#7 Crop photo assistant**
- **What it does:** Farmer uploads a leaf or crop photo and describes symptoms by voice. Shows possible causes, follow-up questions, and what to check in the field.
- **Needs:** S3 upload via presigned URL; Claude Haiku vision on the image plus symptom text; output framed as "possible causes, consult an agronomist."
- **Free?** Storage and Lambda: free tier. Vision call: a few tenths of a cent per photo.
- **Status:** Roadmap. The image path adds a second feature without changing the core story, so it is discussed rather than built. Add it only if #1 and #12 are finished by 25 Nov.

### Health and emergencies

**#8 Healthcare facility finder**
- **What it does:** Lists nearby PHCs, clinics, and hospitals with contact details, directions, and emergency capability where known.
- **Needs:** A static JSON dataset of facilities with coordinates (from a public facility directory, cited in the build summary); distance calculation in the browser; Leaflet map link for directions.
- **Free?** Yes.
- **Caveats:** Only show "emergency capable" where the dataset says so. Do not guess.
- **Status:** Simple. Use a small district sample, not all of India.

**#9 Emergency SOS**
- **What it does:** One-tap emergency call (112) and a button to share location with saved contacts after consent.
- **Needs:** `tel:112` link; browser Geolocation API; Web Share API or a copyable Google Maps link with the coordinates.
- **Free?** Yes. Sending SMS directly would cost money and needs an SMS provider, so do not build it.
- **Status:** Simple.

**#10 ABHA and ABDM integration**
- **What it does:** Would help users link ABHA IDs and consent to record sharing.
- **Needs:** ABDM sandbox onboarding and HIE-CM registration, which take longer than the hackathon allows.
- **Free?** Sandbox is free, but registration is not realistic in two weeks.
- **Status:** Roadmap. Mention in the Idea Brief as the next integration.

**#11 Village health trends**
- **What it does:** Flags unusual spikes in aggregated symptom reports for public-health review. Publishes nothing until an authority confirms.
- **Needs:** Symptom report form; DynamoDB counts per village per week; a simple z-score threshold in Lambda; an "unconfirmed, for review" status.
- **Free?** Yes.
- **Status:** Mock. Seeded reports, with the review workflow shown in the UI.

### Land, schemes, and civic services

**#12 ★ Land document checker**
- **What it does:** Farmer uploads or pastes a 7/12 extract or property deed. The app extracts survey number, owner name, area, and signature or stamp presence, then compares two documents side by side. It flags mismatches for human verification.
- **Needs:** Text input (typed or PDF text) first; S3 for uploads; Claude Haiku 4.5 for field extraction into JSON; deterministic comparison code, so the LLM does not decide mismatches; a clear "verify with the revenue office" disclaimer.
- **Free?** Extraction: about $0.01 per document. OCR for scans is the weak point; Textract's free tier is limited, so prefer Haiku vision on page images or use clean PDFs in the demo.
- **Status:** Build. Core for the "Working AWS Build" score because it uses Bedrock, S3, and Lambda together.

**#13 Voice-based civic complaints**
- **What it does:** Turns a spoken or typed complaint into a structured draft for review, then links to the grievance portal.
- **Needs:** #1 voice input; Haiku to structure the draft; a deep link to the portal. No CPGRAMS integration exists publicly.
- **Free?** Yes, apart from LLM tokens.
- **Status:** Simple (draft and deep link only). Mention CPGRAMS tracking as roadmap.

**#14 ★ Government scheme eligibility finder**
- **What it does:** Asks a few questions (age, land size, category, income band, state). Lists matching schemes, explains eligibility in the chosen language, and produces a document checklist.
- **Needs:** Scheme rules in JSON, each with the official source URL; a question flow in React; Haiku to write the plain-language explanation in Marathi/Hindi from the rule text; rule matching done in code.
- **Free?** Yes, apart from LLM tokens.
- **Caveats:** Every scheme card must link to the official page and show "last checked on [date]." Do not invent eligibility rules; copy them from official text for 5–8 schemes.
- **Status:** Build.

**#15 Scheme application and payment tracker**
- **What it does:** Saves application reference numbers, shows a status field the user updates by hand, and reminds about deadlines and missing documents.
- **Needs:** DynamoDB table per user; manual status entries; reminders shown in-app (email or SMS reminders are out of scope).
- **Free?** Yes.
- **Caveats:** Live official status requires portal integration, so the status is user-entered. Say so.
- **Status:** Simple.

### Village intelligence and community

**#16 Village digital twin dashboard**
- **What it does:** Map of water points, health facilities, infrastructure, and current weather, with areas of poor healthcare access highlighted.
- **Needs:** Leaflet + OpenStreetMap tiles; GeoJSON or JSON layers (facilities from #8, weather from #5, water points seeded); a simple distance-to-facility calculation to highlight gaps.
- **Free?** Yes. OSM tile usage is fine at demo scale.
- **Status:** Build (the map view for the journey's last step). Infrastructure layers are seeded.

**#17 Water Guardian**
- **What it does:** Supply schedules, outage reports, and water-quality notices, with sensor-based leak detection where sensors exist.
- **Needs:** Seeded schedule data; outage report form; sensor ingestion would need IoT Core, which is not worth it for a demo.
- **Free?** Yes if mocked.
- **Status:** Mock. Show schedules and reports only; sensor leak detection is roadmap.

**#18 Village knowledge network**
- **What it does:** Residents post reports and questions; the app summarises discussions and labels verified expert replies.
- **Needs:** Post and reply tables in DynamoDB; moderation flag; Haiku to summarise a thread on request.
- **Free?** Yes, apart from LLM tokens.
- **Status:** Mock (seeded posts) with summarisation on one thread.

**#19 Jobs, skills, and opportunity matcher**
- **What it does:** Suggests nearby jobs, training, and entrepreneurship programmes from location, skills, and interests.
- **Needs:** A seeded opportunities list; a rule-based matcher on skill tags; no live job-board integration.
- **Free?** Yes.
- **Status:** Roadmap. The rule matcher is small, so build it only if time remains.

**#20 Personalised alerts**
- **What it does:** Users opt into weather, price, scheme-deadline, outage, and emergency alerts relevant to their village.
- **Needs:** Opt-in preferences in DynamoDB; in-app alert feed; web push notifications for opted-in browsers. SMS and WhatsApp cost money and are out of scope.
- **Free?** Web push is free; SMS is not.
- **Status:** Simple (in-app feed plus preferences; web push if time allows).

**#21 Payments and dues tracker (voice too)**
- **What it does:** Tracks money owed by buyers, pending benefit payments, and loan instalments. Records partial payments and sets reminders. Can be entered by voice using #1.
- **Needs:** DynamoDB ledger (amount, due date, paid so far); reminder list in-app; voice entry through the #1 pipeline.
- **Free?** Yes.
- **Status:** Simple.

---

## 3. Architecture (one line per part)

- **Frontend:** React + Vite PWA on S3, delivered by CloudFront (HTTPS, cached).
- **API:** Lambda with a Function URL (no API Gateway needed).
- **Data:** DynamoDB on-demand (mandi prices, user saves, trackers, alerts, reports).
- **Scheduled jobs:** EventBridge rule runs the mandi and weather refresh Lambdas.
- **AI:** Claude Haiku 4.5 on Bedrock, called only from Lambda. The API key never reaches the browser.
- **Files:** S3 bucket with presigned upload URLs for documents and photos.
- **Monitoring:** CloudWatch logs; AWS Budgets alert at $5.
- **Maps:** Leaflet + OpenStreetMap.

**Expected monthly cost during the demo:** infrastructure about $0 within always-free limits; LLM about $1–5 at demo volume.

---

## 4. Build schedule to 30 Nov

Dates are targets. Today is 15 Nov.

| Dates | Work |
|---|---|
| 15–17 Nov | AWS account (Free Plan or Paid Plan, depending on Bedrock access), $5 budget alert, Bedrock model access for Haiku, Builder Center alias, student verification by 27 Nov |
| 17–20 Nov | Frontend shell, Lambda API, DynamoDB tables, one deployed "hello" page on CloudFront |
| 20–23 Nov | #1 voice + Haiku assistant, #14 scheme finder, #4 profit maximizer |
| 23–25 Nov | #3 mandi data, #5 weather, #12 land checker |
| 25–27 Nov | #16 map, #8 facilities, #9 SOS |
| 27–28 Nov | Mock features (#6, #11, #17, #18, #20), #2 offline cache, #15 and #21 trackers |
| 28–29 Nov | Stop new features. Fix bugs, write Idea Brief and Build Summary, record 3-minute demo video |
| 30 Nov | Submit via Techfest portal. Only the Team Leader submits, with the Drive folder link, alias, idea, and live URL |

**Cut order if behind:** #20 → #2 → #15/#21 → #8 detail → #12 image input. Never cut #1, #4, #12, #14, or the live URL.

---

## 5. Deliverables checklist (from the PDF)

- [ ] Live prototype URL on AWS, kept up through Demo Day (17 Dec 2026)
- [ ] Idea brief: problem, who it is for, how it works, impact
- [ ] Build summary: which AWS services were used and why
- [ ] Code repository (public, encouraged)
- [ ] Demo video under 3 minutes: problem, users, how it works, impact, why it matters
- [ ] All of the above in one Google Drive folder, link pasted into the Submission Link field
- [ ] Team Builder Center alias noted for the submission
- [ ] Student verification completed on AWS Builder Center (recommended by 27 Nov)

---

## 6. How the work maps to the judging criteria

| Criterion | Weight | How this plan answers it |
|---|---|---|
| Bharat Impact | 30% | Farmer journey in Marathi; mandi profit ranking; scheme eligibility with official links; land-record mismatch flags |
| Working AWS Build | 25% | Live on CloudFront; Lambda, DynamoDB, S3, EventBridge, Bedrock, CloudWatch all in use; $5 budget alert shows cost discipline |
| Innovation | 25% | Voice-first in regional language; deterministic checks with LLM only for extraction (no LLM guessing on legal records); profit-after-transport ranking |
| Demo & Storytelling | 20% | One farmer's journey in under 3 minutes, shown end to end |

---

## 7. Risks and how we handle them

- **Bedrock blocked on Free Plan:** use Paid Plan (credits still apply) or call the Anthropic API directly with a Haiku key.
- **Chrome Marathi voice is poor on the demo device:** keep the typed fallback on screen; pre-record the voice segment for the video.
- **Mandi API down or stale:** show the cached snapshot with its date; never present old prices as live.
- **Scheme rules wrong:** only include schemes copied from official text; show the source link and check date on every card.
- **Land document OCR fails:** demo with clean PDFs or typed text; say so openly.
- **Mock data mistaken for real:** label every mocked feature "Sample data" in the UI and in the video.
- **Free-tier surprise cost:** $5 budget alert; keep the demo URL low-traffic; check the Billing dashboard daily during the final week.

---

## 8. Open items to confirm

1. Star count: plan.md says five, lists four. Pick the fifth (suggestion: #3 Mandi comparison, since the journey depends on it).
2. Bedrock availability on the chosen AWS plan.
3. Exact Free Tier status of S3 and Amplify for new accounts (sources disagreed); check the official page.
4. Haiku pricing on Bedrock for the chosen region (third-party figure: $1 in / $5 out per million tokens).
5. Bhashini registration, if we want a government-backed Marathi voice option.
6. Who records the 3-minute demo video and who is the Team Leader for submission.

---

## Revision 2 (changes after first build)

- **#6 Irrigation advice removed.** Replaced by **Price outlook**: estimated onion price for a sale 1 to 6 months ahead, from the change over the same months in past years, with a range. Local weather context comes from the Open-Meteo archive (real data by latitude and longitude).
- **#17 Water Guardian removed.**
- **#18 Village knowledge network removed.** The summary endpoint was removed with it.
- **#19 Jobs and training removed.**
- **#16 Village map kept as a simple map** of facilities and villages, with gaps marked. The "digital twin" wording was dropped.
- **Price data status:** official daily mandi prices exist on data.gov.in and Agmarknet, but there is no ready API. Daily Lasalgaon coverage for 2020 to 2026 is not confirmed. The price outlook uses labelled sample history until real prices are loaded.
- **Weather data status:** Open-Meteo historical archive is free for non-commercial use and place-specific. Licence wording on the site is inconsistent, so check it before any commercial use.
- The app now has 18 tabs.

---

## Revision 3 (after the second review, 17 Nov 2026)

- **AWS build added** (`AWS/infra`, see its README): CloudFront + private S3 for the app, Lambda (function URL) for the
  API, Amazon Bedrock (Claude Haiku 4.5) for answers and document and photo reading, DynamoDB for the saved mandi
  report, EventBridge every 30 minutes to refresh it, CloudWatch logs and an error alarm, AWS Budgets at $5, and API
  keys in SSM Parameter Store. Not deployed yet: it needs an AWS account login on the deploying machine.
- **Model provider:** Bedrock on AWS. Gemini is used only for local development and for spoken Marathi, because Amazon
  Polly has no Marathi voice.
- **Land check fixes:** survey numbers keep their separators (12/2 is not 122), Devanagari names compare by whole words,
  and 7/12 area formats (1-20-00, 0.40 H.R., हे.आर) are read correctly. Covered by `app/review/land-parse.test.mjs`.
- **Scheme rules:** PM-KISAN exclusions follow the official FAQ (income tax, government job or pension ≥ ₹10,000,
  registered professionals, office holders); PM-KMY applies them too, plus NPS/EPFO/ESIC/PM-SYM/PM-LVM. Each result
  names where its rule came from.
- **Real data only:** health facilities now come from OpenStreetMap (1,885 named facilities, saved 16 Nov 2026); the
  invented list is gone. The price outlook shows no estimate until real price history is loaded.
- **Translated:** Land records, Schemes, Applications and Complaints now work fully in Marathi and Hindi, alongside the
  assistant and Best mandi.
- **Demo journey:** ask in Marathi → Best mandi (take-home, alternatives, transport check) → Schemes → Add to
  Applications with the checklist → Land records check → saved report. The village map is no longer the last step.
