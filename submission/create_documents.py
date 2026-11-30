"""Generate the four requested submission documents in Word and PDF formats.

Requires python-docx and reportlab. No credentials or API requests are used.
"""
from pathlib import Path
from xml.sax.saxutils import escape
import sys

dependencies = Path(__file__).resolve().parents[2] / '.submission-doc-deps'
if dependencies.exists():
    sys.path.insert(0, str(dependencies))

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, KeepTogether

OUTPUT = Path(__file__).resolve().parent
SITE = 'https://rural-companion-submission.sillyraven2048.chatgpt.site'
REPOSITORY = 'https://github.com/M-Kushaal/AWS-Hackathon-Rural-Companion'
TEAM = [
    'Team ID: TM-878C547CA32',
    'Team Name: Never_Gonna_Give_You_Up',
    'Team Members: Kushaal Matam & Ganesh Preetham Vulise',
]

# Each entry is (paragraph kind, text); links are clickable in both formats.
DOCUMENTS = {
    'Idea Brief': [
        ('subtitle', 'A question in your language. A clearer next step.'),
        ('heading', 'The problem'),
        ('body', 'Farmers and villagers often need several disconnected services to make one everyday decision: find a crop price, estimate what remains after transport, understand a scheme, compare land-record fields, or prepare a complaint. English-heavy interfaces, unfamiliar terminology, inconsistent connectivity, and scattered information make these tasks harder to complete independently.'),
        ('body', 'A quoted mandi price alone is not enough to decide where to sell. Transport costs, market fees, quantities, and the date of the report affect the money a farmer takes home. Similarly, an AI-generated answer is only useful when the person can understand it and move into a practical task.'),
        ('heading', 'Who it is for'),
        ('body', 'The prototype focuses on farmers and villagers in Maharashtra who prefer Marathi, Hindi, or English and may use a phone with limited connectivity. Local assistance workers can also use it to explain and organize a task with a resident.'),
        ('heading', 'The proposed solution'),
        ('body', 'Rural AI Companion combines a multilingual voice and text assistant with task-specific tools. The assistant helps a person start with an everyday question; the tools then support calculations, document checks, drafting, and record keeping. The interface uses large controls, language switching, light and dark themes, and mobile task navigation.'),
        ('bullet', 'Sell a crop: compare reported AGMARKNET prices by estimated take-home earnings after transport, market fees, and deductions. Show report dates and identify saved or incomplete data.'),
        ('bullet', 'Plan farm work: check village weather and submit a crop photo for AI-assisted observations and suggested field checks.'),
        ('bullet', 'Understand documents and support: compare 7/12 and sale-deed fields, explore scheme information, draft a complaint, and find mapped health facilities.'),
        ('bullet', 'Keep useful records: track applications, maintain a money ledger, save reports, and export or restore a browser backup.'),
        ('heading', 'What makes the approach useful'),
        ('body', 'The prototype connects language assistance to concrete actions instead of ending at a chat response. Land-field comparison and cost calculations use deterministic application code, while AI is used for language, extraction, and photo interpretation. Offline access and device-local records support continuity after an online visit. The app shows errors and source dates rather than substituting invented live prices.'),
        ('heading', 'Prototype scope and intended benefit'),
        ('body', 'The current public prototype demonstrates the assistant, calculations, document workflow, record keeping, and external-data integrations. It is intended to reduce the effort needed to understand information and prepare a next step; this benefit has not yet been measured through a farmer field study. Scheme summaries require official confirmation, crop-photo observations are not diagnoses, and document comparison is not legal verification. Sample health trends and alerts are labeled; ABHA linking and a working price forecast remain outside the completed scope.'),
        ('heading', 'Working prototype'),
        ('link', SITE),
    ],
    'Build Summary': [
        ('subtitle', 'Development process, implementation, validation, and current status'),
        ('heading', '1. Define the workflows'),
        ('body', 'We organized the app around five tasks: ask a question, sell a crop, find support, check documents, and keep records. Marathi, Hindi, and English support, phone navigation, clear data dates, and reliable saving were treated as core requirements. Secondary demonstration modules remain accessible and are expanded by default in desktop navigation.'),
        ('heading', '2. Implement the user interface and core tools'),
        ('body', 'The frontend uses React and Vite, with Lucide icons and Leaflet maps. Screens load as separate chunks. Shared components provide village selection, language settings, dictation, and read-aloud controls. Deterministic logic handles land-field comparison, area parsing, market cost calculations, record validation, and backup/restore. AI is used for answers, crop-photo interpretation, document extraction, translation, complaint drafting, and generated speech.'),
        ('heading', '3. Connect services and handle unavailable data'),
        ('body', 'Gemini powers AI and generated speech in the current Sites deployment. AGMARKNET reports are requested through the data.gov.in API, weather comes from Open-Meteo, and facility data is a bundled OpenStreetMap extract. Secrets are configured only on the server. The mandi integration uses the official state filter and pages of at most 1,000 records, with a shared deadline and an explicit partial-coverage indicator. Non-empty price reports are saved to R2 for dated fallback during source outages.'),
        ('heading', '4. Prepare deployment and preserve the AWS version'),
        ('body', 'An AWS CDK implementation was prepared for CloudFront, private S3 hosting, a Lambda API, Bedrock, DynamoDB, and EventBridge. Account-access restrictions prevented completing a live AWS deployment during preparation. The working submission was therefore adapted to ChatGPT Sites: one Worker serves the frontend and API, Gemini replaces Bedrock, and R2 stores price reports. The original AWS source remains in app/ and infra/; the deployed Sites source is in sites/. The current demo does not claim to run on AWS.'),
        ('heading', '5. Iterate through review and corrections'),
        ('body', 'We used repeated technical and visual review, reproduced findings, and retained corrections supported by evidence. Fixes include rejecting malformed model fields, preventing late responses from overwriting edited documents or new crop photos, preserving drafts after failed saves, correcting stale-tab record updates, canceling pending speech and requests, adding request deadlines and retries, fixing small-screen and enlarged-text layouts, and caching lazy-loaded screens for offline visits and upgrades. An independent final reviewer also caught damaged Unicode in newly added translations and an incorrect Sites test path; both were corrected and rechecked.'),
        ('heading', '6. Validate the prototype'),
        ('bullet', 'Automated checks: 34 parsing assertions; 38 Node tests for the AWS app; 21 Node tests for the Sites subset; and packaged Worker route checks with provider/storage fixtures.'),
        ('bullet', 'Browser coverage: 18 screens in three languages at three widths, totaling 162 combinations, without runtime exceptions or horizontal page overflow in the checked build.'),
        ('bullet', 'Workflow checks: real anonymous chat; land comparison/save; reload and backup/restore; keyboard and enlarged-text use; stale-tab records; crop/document cancellation; facilities retry; offline installation and upgrades.'),
        ('bullet', 'Final new-Site checks: anonymous page HTTP 200, working real Gemini chat, exact team details, and demo navigation expanded by default. The original AWS package was synthesized and its bundled SDK paths tested locally with fixtures; no live AWS deployment was verified.'),
        ('heading', '7. Current limits and next steps'),
        ('body', 'The official mandi source is intermittent. An anonymous check on the previous Site returned 1,155 Maharashtra records dated 30 November 2026 with no partial-coverage warning. At the latest new-Site check, the source returned HTTP 521 and no saved report was yet available in the new R2 bucket. The UI reports this explicitly and offers Retry. Browser speech depends on device support, AI calls depend on provider availability and quota, and personal records do not synchronize across devices. Per-instance request throttling is not a global spending cap.'),
        ('body', 'Next steps are to complete the AWS deployment when account access allows, validate real workflows with users in the target villages, improve source monitoring, and evaluate opt-in cross-device record synchronization. Sample or planned modules should be completed only with the necessary real integrations and testing.'),
        ('heading', 'Source and working demo'),
        ('link', REPOSITORY),
        ('link', SITE),
    ],
    'Prototype Link': [
        ('subtitle', 'Live working prototype - public access'),
        ('heading', 'Open the prototype'),
        ('link', SITE),
        ('body', 'The Site is publicly viewable; an AWS account or ChatGPT sign-in is not required to open the demo.'),
        ('heading', 'Suggested walkthrough'),
        ('bullet', 'Open Assistant and ask a farming question. Switch between English, Marathi, and Hindi.'),
        ('bullet', 'Open Best mandi to check report dates and estimated take-home earnings when the official source is available.'),
        ('bullet', 'Compare manually entered land records, save a report, and try record backup and restore.'),
        ('body', 'The current deployment uses ChatGPT Sites and Gemini. Official mandi-feed availability is intermittent; errors and saved-report dates are shown explicitly. Sample-data and planned modules are labeled.'),
    ],
    'Code Repository Link': [
        ('subtitle', 'Source code and reproduction instructions'),
        ('heading', 'Open the code repository'),
        ('link', REPOSITORY),
        ('heading', 'Repository contents'),
        ('bullet', 'sites/: the current ChatGPT Sites frontend, Worker API, R2 adapter, build scripts, and checks.'),
        ('bullet', 'app/ and infra/: the original React application and prepared AWS CDK deployment.'),
        ('bullet', 'docs/review.md: review findings, corrections, verification scope, and limits.'),
        ('bullet', 'SUBMISSION.md and submission/: project handoff and the requested submission documents.'),
        ('body', 'The repository excludes API secrets, installed dependencies, and local build output. See the README files for installation, build, tests, deployment, and server-secret setup.'),
        ('heading', 'Public prototype'),
        ('link', SITE),
    ],
}


def add_link(paragraph, url):
    link = OxmlElement('w:hyperlink')
    link.set(qn('r:id'), paragraph.part.relate_to(url, RELATIONSHIP_TYPE.HYPERLINK, is_external=True))
    run = OxmlElement('w:r')
    props = OxmlElement('w:rPr')
    color = OxmlElement('w:color'); color.set(qn('w:val'), '245C43'); props.append(color)
    underline = OxmlElement('w:u'); underline.set(qn('w:val'), 'single'); props.append(underline)
    run.append(props)
    text = OxmlElement('w:t'); text.text = url; run.append(text)
    link.append(run); paragraph._p.append(link)


def word(title, content):
    doc = Document()
    section = doc.sections[0]
    section.top_margin = section.bottom_margin = Inches(.7)
    section.left_margin = section.right_margin = Inches(.8)
    normal = doc.styles['Normal']
    normal.font.name = 'Calibri'; normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(7)
    normal.paragraph_format.line_spacing = 1.12
    for style in ['Title', 'Heading 1']:
        doc.styles[style].font.color.rgb = RGBColor.from_string('245C43')
    doc.core_properties.title = title + ' - Rural AI Companion'
    doc.core_properties.author = 'Kushaal Matam & Ganesh Preetham Vulise'
    doc.add_paragraph('RURAL AI COMPANION', 'Subtitle')
    doc.add_heading(title, 0)
    for line in TEAM:
        p = doc.add_paragraph(line); p.paragraph_format.space_after = Pt(2)
    doc.add_paragraph('')
    for kind, text in content:
        if kind == 'heading': doc.add_heading(text, 1)
        elif kind == 'subtitle': doc.add_paragraph(text, 'Subtitle')
        elif kind == 'bullet': doc.add_paragraph(text, 'List Bullet')
        elif kind == 'link': add_link(doc.add_paragraph(), text)
        else: doc.add_paragraph(text)
    footer = section.footer.paragraphs[0]
    footer.text = 'Never_Gonna_Give_You_Up  |  TM-878C547CA32'
    footer.runs[0].font.size = Pt(9)
    doc.save(OUTPUT / (title + '.docx'))


def pdf(title, content):
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name='BodyCustom', fontName='Helvetica', fontSize=10.5, leading=15, spaceAfter=8))
    styles.add(ParagraphStyle(name='TeamCustom', fontName='Helvetica', fontSize=9, leading=13, spaceAfter=2))
    styles.add(ParagraphStyle(name='LinkCustom', parent=styles['BodyCustom'], fontSize=9.5, splitLongWords=True))
    styles['Title'].textColor = colors.HexColor('#245C43')
    styles['Title'].alignment = TA_LEFT
    styles['Heading2'].textColor = colors.HexColor('#245C43')
    story = [Paragraph('RURAL AI COMPANION', styles['Heading3']), Paragraph(escape(title), styles['Title'])]
    story += [Paragraph(escape(line), styles['TeamCustom']) for line in TEAM]
    story.append(Spacer(1, 15))
    for kind, text in content:
        if kind == 'heading': story.append(Paragraph(escape(text), styles['Heading2']))
        elif kind == 'link': story.append(Paragraph(f'<link href="{escape(text)}" color="#245C43"><u>{escape(text)}</u></link>', styles['LinkCustom']))
        elif kind == 'subtitle': story.append(Paragraph(escape(text), styles['Italic'])); story.append(Spacer(1, 9))
        else: story.append(Paragraph(('&#8226; ' if kind == 'bullet' else '') + escape(text), styles['BodyCustom']))

    def footer(canvas, document):
        canvas.setFont('Helvetica', 8)
        canvas.setFillColor(colors.HexColor('#65726B'))
        canvas.drawString(48, 30, 'Never_Gonna_Give_You_Up | TM-878C547CA32')
        canvas.drawRightString(A4[0] - 48, 30, str(document.page))

    SimpleDocTemplate(str(OUTPUT / (title + '.pdf')), pagesize=A4, rightMargin=48, leftMargin=48, topMargin=42, bottomMargin=48,
                      title=title + ' - Rural AI Companion', author='Kushaal Matam & Ganesh Preetham Vulise').build(story, onFirstPage=footer, onLaterPages=footer)


if __name__ == '__main__':
    for title, content in DOCUMENTS.items():
        word(title, content)
        pdf(title, content)
    print('Generated four Word documents and four PDFs with clickable links.')
