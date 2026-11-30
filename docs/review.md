# Technical and visual review — 30 November 2026

The local application has been reviewed by separate technical and aesthetic reviewers, corrected, and checked in a real Chromium browser. This report describes verified local behavior. Deployment is deferred by the owner; it does not certify the live AWS integration or assign an unconditional 10/10 score.

## Technical findings corrected

- Malformed AI document fields could crash land comparison or treat the string `"false"` as evidence of a signature. Server-side schemas now reject malformed land and complaint responses; empty model answers fail explicitly.
- Invalid report dates could leave mandi grouping empty and crash ranking. Upstream records and older cached dates are validated. Invalid upstream responses use the dated saved-report fallback.
- Land-area parsing could silently ignore part of a compound area or turn a negative area positive. Parsing now consumes the complete input, supports compound units and fractions, and rejects ambiguity. Hindi hectare and full square-metre units are supported.
- Eight sequential price refreshes could exceed the Lambda timeout. Refreshes now run in batches of four; model, secret, and snapshot requests have bounded deadlines.
- Behind CloudFront, client throttling could group unrelated viewers under an edge address. The private-origin stack explicitly trusts CloudFront's validated appended viewer address, with tests against spoofed prefixes.
- Invalid JSON request shapes returned inconsistent errors, and split UTF-8 chunks could damage Marathi input. The local HTTP server now validates object bodies and decodes buffered bytes together.
- Failed record writes could still show success or clear the user's input. Save callers now preserve input and avoid success messages after failure. Malformed stored collections fall back safely; backup validation rejects overpayments, negative counts, invalid links, and partial restores.
- Stopping speech could be followed by delayed playback from a pending voice, translation, or audio request. Speech sessions and read-aloud requests now cancel reliably. Long server speech is split below the API limit, and early browser playback errors terminate the reading.
- The first offline revisit could fail because entry scripts loaded before the service worker controlled the page. Installation now precaches the production entry assets. Cache cleanup only removes this app's caches.
- The build command depended on temporary config bundling that failed under restricted Windows permissions. Build and preview now import the existing ESM Vite configuration directly. CDK commands pin their CLI version; Lambda bundling explicitly uses the app's lockfile.
- Damaged saved language settings could throw an invalid-locale error and blank the app. Language and theme preferences now recover to valid defaults; browser regressions cover null, object, and invalid-string values. Route names also use explicit own-property whitelists.
- Secondary screens now load separately, with translated loading and recovery states. Initial JavaScript fell from roughly 517 KB to 284 KB (about 45% smaller). All screen chunks are precached for offline use, and the build stamps the service worker with the asset revision so an update also caches newly built screens. Hashed assets use the cached copy; network requests have deadlines before fallback.
- Climate summaries now require all 30 days and finite numeric values, rather than presenting partial data as a full-period total. Old partial-data caches are invalidated.

## Visual and usability findings corrected

- Increased body text to 16px, regular labels to 14px, and primary controls to comfortable touch sizes.
- Corrected dark-mode button contrast and made theme controls available on phones and with the desktop sidebar collapsed.
- Corrected facilities filters and scheme grids that caused horizontal overflow at 320–390px.
- Replaced misleading ARIA tabs with task navigation and ensured the active phone sub-navigation item scrolls into view.
- Fixed populated mobile ledger rows that squeezed names into a narrow column despite passing page-overflow checks. Names, balances, and payment controls now have readable space; currency inputs retain decimal amounts.
- Translated weather, crop-photo controls, emergency assistance, facilities, records, ledger, village map, alerts, health trends, ABHA information, About, dictation errors, and read-aloud controls into Marathi and Hindi.
- Completed the price-outlook demo's Marathi and Hindi text, including expanded calculations and climate tables.
- Added explicit map-image failure feedback and a recoverable weather error state. Forecast data is checked before rendering.

The final targeted aesthetic review found no remaining material layout issue in the inspected screens, including the translated price-outlook calculations and recovery panel at 320px. This is a review, not user testing or an accessibility certification. The small-screen brand still truncates to preserve space for language and emergency controls.

## Verification

| Check | Evidence and scope |
| --- | --- |
| Production build | `cd app` then `npm run build` succeeds without the large-chunk warning. Initial JS is approximately 290 KB / 105 KB gzip, down from 517 KB / 169 KB gzip. Maps and secondary tools load as separate chunks. |
| Parsing | 34 deterministic assertions, including Marathi numerals, owner overlap, compound areas, fractions, negatives, and ambiguous input. |
| Regression tests | 38 Node tests cover backend validation, scheduled-refresh concurrency, CloudFront viewer identity, storage/restore failures, speech cancellation/chunking, browser price-cache expiry, paginated secrets, stalled HTTP headers/bodies, facility validation/retry, and a real local HTTP request split inside a Marathi character. They also check JSON content types and oversized-body responses. External providers are mocked. |
| Browser matrix | 18 screens × 3 languages × 3 widths (1440, 390, 320): 162 combinations with no runtime exceptions or page-level horizontal overflow. |
| User journeys | Chat response, weather chart, mandi ranking, manual land comparison/save, backup download/restore, ledger overpayment/reload, populated mobile ledger readability, map failure feedback, storage failure preserving a draft, invalid forecast recovery, invalid preference recovery, and unknown route handling. Live answers and weather are fixtures for these checks. |
| Recovery and climate | `npm run test:browser:edge` verifies failed screen-chunk recovery and complete, missing-day, and invalid-number climate responses. |
| Offline | Real service-worker installation, first-visit JS/CSS caching, opening an unvisited screen offline, offline reload, writing an offline draft, and persistence across a second offline reload all pass. |
| Offline updates | `npm run test:offline:upgrade` serves two versions of the real build in memory with changed chunk names. A real worker update precaches the new unvisited screen and preserves offline records/reloads. Three consecutive runs passed. |
| Visual inspection | Desktop, phone, light/dark, long Marathi/Hindi labels, populated records, and enlarged text inspected separately. Screenshots are in ignored `app/review/`. |
| AWS template | `cd infra` then `npm test` checks private origins, signed function URL, required invocation permission, disabled API caching, concurrency, refresh schedule, and optional budget. It deliberately skips bundling. |
| Actual Lambda package | `cd infra` then `npm run test:package` performs full CDK synthesis and real esbuild bundling, imports the generated Lambda asset, and checks 200/400/404 API responses. The real bundled Bedrock SDK also serializes text and PNG Converse requests and reads fixture responses over loopback HTTP/2 with fake credentials. These exercised paths do not contact AWS. |

## Additional reviewer iteration

Suggestions were checked against the running production build before editing. This round deliberately tested populated content, keyboard navigation, enlarged text, and stale open tabs that the earlier route matrix did not cover.

| Finding | Evidence before correction | Correction and recheck |
| --- | --- | --- |
| Phone keyboard focus hidden by navigation | At 390×640, Tab from `q-land` focused `q-gender` at y=596.5–640.5 while the bottom bar covered y=575–640. | Mobile scroll padding reserves room for the fixed bars. The same focused field now sits at y=290.5–334.5; a full keyboard sequence checks both header and footer bounds. |
| Realistic saved URL breaks the layout | Saving a 158-character government application URL widened the 390px page to 752px. | Long content wraps within the main area. The exact URL now leaves document width at 390px. |
| Stale tab erases another tab's draft | Open Saved in two tabs; save A then B. Canonical storage previously contained only B. | Record mutations now operate on the latest stored list; record views listen for storage changes. New records use unique IDs. Tests deliberately suppress B's storage events to keep its render stale, then verify that A and B both survive, deletes synchronize, and other records remain. |
| Shared payments use an old balance | The ledger mutation previously calculated from the rendered list, which can lag another tab. | Payment amounts and caps are calculated inside the update against the latest stored record. Two-tab payments of ₹600 then ₹500 against ₹1,000 finish at ₹1,000, with both views settled. |
| Read-aloud language label clips at 200% text | At 320px and a 32px root font, the English language label was clipped in the fixed toolbar. | Controls wrap without shrinking labels; placement uses the actual toolbar size and reserves header/footer space. All three language buttons fit and remain readable in the browser recheck. |

`npm run test:browser:iteration` preserves these reproductions as regressions. It covers stale-tab/sequential edits, not a claim of database-style atomicity for simultaneous writes across independent browser tabs; storage is still browser-local.

The review also distinguished hardening from a demonstrated bug: inherited hash names such as `#constructor` were previously reported too strongly. Actual browser tests showed they already fell back to Assistant, so own-property route checks are recorded as hardening rather than a repaired crash. A possible public-site-to-local-API billing issue was not reproduced from a public browser origin and was not presented as a confirmed exploit or used to justify an authentication redesign.

The independent follow-up agents reached the workspace credit limit during that iteration. After credits were restored, both reviewers completed the independent checks recorded in the next section.

## Fresh full review after credits were restored

Both reviewers revisited the actual worktree and running production bundle. The earlier keyboard, long-URL, stale-tab, and enlarged-toolbar corrections held up. This review found additional defects, reproduced them before correction, and independently checked the resulting fixes.

| Confirmed finding | Reproduction and correction | Verification |
| --- | --- | --- |
| Crop advice could belong to a different photo | Start a request for photo A, select photo B, then release A's response: the old advice appeared under the new file. Changing photo, symptoms, or reply language now cancels and invalidates the request/result. | `test:browser:crop` covers all three changes and asserts the second request contains different, valid PNG bytes rather than merely a different filename. |
| Complaint draft could mix old and new metadata | Start a water complaint for Nashik, switch to Electricity/Pune and new text, then save the old response: the stored letter combined old content with the new category/district. Drafts now invalidate on text, category, district, language, and dictation changes. | `test:browser:documents` checks pending/completed drafts, all input mutation paths, retry, and error alerts. |
| Land extraction overwrote manual corrections | Edit the requested document's owner while extraction is pending; the late response previously replaced it. Editing that document's raw text or manual fields now cancels extraction; editing the other document does not. | The document suite checks manual/raw edits, unrelated-document edits, retries, and alert semantics. |
| Browser price cache never expired | Advance the clock 40 minutes, change the feed fixture from ₹1,000 to ₹2,000, then reopen Sell: only one request occurred and the old comparison remained. Live results now expire after five minutes, empty results after 30 seconds; focus/reconnect/visible polling revalidate with in-flight deduplication. | Six cache tests plus `test:browser:mandi`. The original reproduction now makes two requests and changes the fixture net proceeds from ₹9,840 to ₹19,690. Going offline updates the notice immediately while preserving the last comparison. |
| Assistant failures lost usable keyboard retry | A 503 response had no alert region and left focus on BODY. The initial correction preserved focus identity, but a stronger check found the input off-screen at 200% text. The final correction provides a persistent alert, preserves the editable question, and reveals the still-focused composer using actual header/footer bounds without overriding a deliberate focus change. | `test:browser:voice` covers 403/429/503, keyboard Send/Enter, success, moved focus, long-chat scroll, Stop/New conversation, and six language/orientation cases at 200% text. In the English 320×640 reproduction, the retry field moved from y=1248.8–1318 to y=256.8–326, inside the usable y=74–507 area. |
| Later Parameter Store pages were skipped | A mocked first page returned the mandi key and a token; a second page held the speech key. Only one call occurred and the speech key stayed missing. Loading now follows every token with a single shared three-second deadline. | Three SDK-mocked tests cover two pages, an empty page with a token, later-page failure/retry, and warm reuse. The replay now loads both keys. The generated Lambda was inspected to confirm the loop and deadline are packaged. |

The local API also now requires `application/json` before parsing or invoking a provider. A synthetic HTTPS-origin browser request using `text/plain` reached the old local API with status 200 despite its unreadable CORS response; the same request now receives 415. This demonstrates a corrected protocol weakness, not a claim that every public-network browser policy permits that localhost request. Normal app JSON calls and the split-Marathi-byte HTTP test still pass. An additional oversized-body concern was rejected after the existing server correctly returned 413; no production change was made for that hypothesis.

The stronger package smoke test initially used an HTTP/1 fixture, which produced a protocol error because the installed Bedrock SDK uses HTTP/2. The fixture was corrected; this was a test-harness issue, not a production SDK defect. Both packaged text and image paths now pass against the local HTTP/2 fixture. Its guards cover the exercised SDK transports; the helper is not a general network sandbox for arbitrary future Node code.

**Independent final result:** the technical reviewer reran all 32 Node tests, document/price browser checks, pagination replay, and package smoke. The aesthetic reviewer reran the corrected Voice suite, six enlarged-text language/orientation cases, toolbar/resize checks, and inspected desktop/phone error screenshots. Neither found an additional confirmed material regression in the inspected paths. Physical-device speech, auditory screen-reader behavior, and live AWS/provider access remain unverified.

## Checks still needed when deploying

Outbound provider requests are blocked in this execution environment. Direct Gemini and data.gov.in checks were attempted and failed at the network layer; this does not establish whether the configured credentials are valid. Real microphone recognition and audible playback also need testing on the target phone/browser.

Full CDK synthesis and Lambda packaging now pass locally. The package verifier uses a temporary workspace drive alias when Windows ancestor-directory permissions prevent native esbuild resolution, then removes the alias in a `finally` block. It uses an inert account ID and performs no deployment. On the deployment machine, still run the normal `npm run synth` against the intended account and context before deploying.

After deployment, verify the real CloudFront GET and signed POST paths, Bedrock access in the selected account/region, SSM secrets, DynamoDB snapshots/shared throttling, scheduled refresh, live mandi dates, crop-photo reading, and Marathi speech. Confirm the build being tested is the version deployed.

Prototype boundaries remain explicit: price forecasting needs genuine historical data; health trends and alerts include sample data; ABHA linking is planned; the village list contains four locations. Local records have backup/restore but no account-based cloud synchronization.

## Reproduce locally

### Polish and connection recovery

The latest pass adds a shared rounded surface style, clearer header hierarchy, restrained hover motion, illustrated assistant prompts, and working shortcuts to mandi prices, weather, and land records. These are custom React/CSS components inspired by the supplied React Bits references; no paid component package or additional runtime dependency is required. Reduced-motion settings disable transitions. Desktop, phone, light, and dark screenshots were inspected.

Two recovery gaps were confirmed in the source and exercised with new regressions: POST requests had no client deadline, and facilities failures offered no in-place retry or response validation. API requests now have a 65-second deadline covering both headers and body; caller cancellation remains distinct. Facility downloads have a 15-second deadline, validate the fields consumed by maps/lists, share successful requests, and allow retry after a failure. Both the facilities and village-map screens expose translated retry controls.

The current production build passed the 162-case route/language/width matrix, keyboard/stale-tab/enlarged-text regressions, assistant error/cancellation/focus tests, both facility recovery journeys, and offline installation/update checks. The source ZIP must be regenerated after changes so the friend receives this version. Live AWS permissions, quotas, model access, and provider responses still require the deployment checks in `infra/README.md`.

### Commands

From `app/`, run `npm test` and `npm run build`. Start `npm run preview` in another terminal, then run:

```text
npm run test:browser
npm run test:browser:edge
npm run test:browser:iteration
npm run test:browser:crop
npm run test:browser:documents
npm run test:browser:mandi
npm run test:browser:voice
npm run test:browser:facilities
npm run test:offline
npm run test:offline:upgrade
```

The upgrade test starts its own local fixture server. Browser tests expect the installed Playwright Chromium; `REVIEW_URL` can override the preview default `http://127.0.0.1:4173`. The fixture-based tests do not need API keys. Start `npm run server` separately to manually exercise configured live providers through the preview proxy.

From `infra/`, run `npm test` and `npm run test:package` after building the web app. Also run `npm run synth` with the intended account configuration before deployment.


## Submission review and mandi source check

The submission includes Team ID TM-878C547CA32, Team Name Never_Gonna_Give_You_Up, and members Kushaal Matam & Ganesh Preetham Vulise. The Sites release is public and anonymous chat was verified with the actual Gemini provider. An independent reviewer tested anonymous chat UI, all team details in three languages at 320/390px, land comparison/save, reload and backup/restore, 162 local route/language/width cases, keyboard/enlarged-text/stale-tab behavior, crop/document cancellation, facility recovery, and offline installation/upgrades. No further material defect was confirmed in those paths.

The reviewer found and rechecked two genuine corrections: damaged Unicode in newly added About strings and a Sites-specific offline test build path. The production mandi source initially returned HTTP 521, while direct requests timed out. The official swagger specifies `filters[state.keyword]` and a maximum page size of 1000; both deployment versions now follow that schema, paginate within one deadline, flag partial coverage, and expose an in-place retry. New tests cover subsequent pages, source outages, bounded coverage, and R2 saved-report fallback retaining its date. After the corrected deployment, the final anonymous hosted API check succeeded: 1,155 Maharashtra records dated 30/11/2026, HTTP 200, `mode: live`, `stale: false`, `coverageLimited: false`, fetched at 2026-11-30T16:36:05.893Z. This confirms actual source data and retrieval beyond the first 1,000-record page; it does not guarantee future source availability.

Official API schema: https://www.data.gov.in/backend/dataapi/v1/swagger/9ef84268-d588-465a-a308-a864a43d0070
