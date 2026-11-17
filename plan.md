Yes, the **Rural AI Companion** comes to **20 features** once the overlapping ideas are combined. **★ marks the five I’d build for the hackathon.**

## Voice and offline access

1. **★ Multilingual voice and text assistant** — Ask questions about farming, healthcare, land records, schemes, or civic services. Use Bhashini for speech input and spoken replies in supported Indian languages.
2. **Offline mode and sync** — Open saved mandi prices, contacts, and guides with their last-updated time. Save drafts offline and sync them when connectivity returns.

## Agriculture

3. **Mandi price comparison** — Compare the latest reported prices for a crop across nearby markets. Show the price, distance, and reporting date for each mandi.
4. **★ Farmer Profit Maximizer** — Rank markets by estimated take-home proceeds after transport and market fees. Compare selling now versus waiting when enough historical price data is available.
5. **Local weather dashboard** — Show village-level forecasts where available, including rainfall, temperature, and severe-weather alerts.
6. **Irrigation and crop advisory** — Combine expected rainfall, crop stage, last irrigation, and available soil-moisture data to suggest when to irrigate and what to check in the field.
7. **Crop photo assistant** — Let farmers upload a photo and describe symptoms by voice. Show possible causes, follow-up questions, and next steps for getting the issue checked.

## Health and emergencies

8. **Healthcare facility finder** — Find nearby PHCs, clinics, and hospitals. Show contact details, directions, and emergency capabilities where verified.
9. **Emergency SOS** — Provide quick access to emergency calling and let users share their location with selected contacts after consent.
10. **ABHA and ABDM integration** — Help users access ABHA services and enable consent-based medical record sharing where ABDM integration is available.
11. **Village health trends** — Flag unusual patterns in aggregated symptom reports for public-health review. Publish outbreak alerts only after authority confirmation.

## Land, schemes, and civic services

12. **★ Land document checker** — Extract key fields from 7/12 extracts and property deeds. Compare records side by side and highlight mismatched survey numbers, conflicting owner names, and potentially missing signatures or stamps for human verification.
13. **Voice-based civic complaints** — Turn a spoken or typed complaint into a structured draft users can review. Guide users to the relevant grievance portal and support CPGRAMS submission and tracking where integration is available.
14. **★ Government scheme eligibility finder** — Ask a few questions, match users to potentially relevant schemes, explain eligibility in their language, and generate a document checklist.
15. **Scheme application and payment tracker** — Save application references, show official status where available, and remind users about missing documents or deadlines.

## Village intelligence and community

16. ** Village digital twin dashboard** — Map water points, health facilities, infrastructure, and weather conditions. Highlight areas with poor healthcare access or potential water shortages when the underlying data supports it.
17. **Water Guardian** — Show supply schedules, reported outages, and verified water-quality notices. Use sensor data, where available, to flag possible leaks or supply drops.
18. **Village knowledge network** — Let residents post local reports, share farming tips, and ask questions. Summarize discussions and label verified expert replies.
19. **Jobs, skills, and opportunity matcher** — Suggest nearby jobs, training, and entrepreneurship programs based on a user’s location, skills, and interests.
20. **Personalized alerts** — Let users opt into updates on weather, crop prices, scheme deadlines, water outages, and emergencies relevant to their village.
21. **Payments and dues tracker with voice too** — Track money owed by crop buyers, pending benefit payments, and upcoming loan instalments. Record partial payments and set reminders for due dates.

For the hackathon demo, connect the starred features through **one farmer’s journey**. They ask in Marathi where to sell their onions, hear which mandi leaves them with the most money after transport, discover a scheme they may qualify for, check whether their land records agree, and see the relevant village conditions on the map.
---

## Design rules (from the anti-slop rulebook)

Source: `Hackathons/anti-slop/`. Applied to every screen in `app/`.

- **Colour:** neutral graphite ramp for light and dark, with one moss accent (`#2e6b40` light, `#7cc393` dark) used only for the primary action and the selected state. Text contrast at least 4.5:1. State is never shown by colour alone.
- **Type:** four sizes (12, 14, 16, 22 px) and two weights (400, 600). Tabular numerals for prices and counts. Sentence case. No italics.
- **Layout:** 4 px grid. Radii 4, 6, 8 px. One card level only. Sidebar tabs on the left, phone width collapses to a top strip.
- **Copy:** no hype words, no exclamation marks, no trailing periods on labels, no placeholders in place of labels. Every error says what happened, what was done, and the state of the user's data.
- **Honesty:** sample data is labelled "Sample data" in the feature header and near the data. Mock or roadmap features say so.
- **Motion:** one ease-out curve, 120–180 ms, colour and surface changes only, reduced-motion respected.

## Build status (app/)

| Tab | Status |
|---|---|
| Voice assistant | Working (needs ANTHROPIC_API_KEY for live answers) |
| Offline mode | Basic |
| Mandi prices | Sample data |
| Profit ranking | Sample data |
| Local weather | Working (live Open-Meteo) |
| Price outlook | Sample data (replaces irrigation advice) |
| Crop photo | Basic (needs API key) |
| Health facilities | Sample data |
| Emergency SOS | Basic |
| ABHA and ABDM | Roadmap |
| Village health trends | Sample data |
| Land record check | Working with API key; manual entry otherwise |
| Civic complaints | Basic |
| Scheme finder | Working (rules to verify) |
| Application tracker | Basic |
| Village map | Sample data |
| Alerts | Basic |
| Dues ledger | Basic |
