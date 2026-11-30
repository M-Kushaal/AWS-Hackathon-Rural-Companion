"""Generate the four submission deliverables. Requires python-docx and reportlab."""
from pathlib import Path
import sys
from xml.sax.saxutils import escape

local_deps = Path(__file__).resolve().parents[2] / '.submission-doc-deps'
if local_deps.exists():
    sys.path.insert(0, str(local_deps))

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, Flowable

ROOT = Path(__file__).resolve().parent
SITE = 'https://rural-companion-submission.sillyraven2048.chatgpt.site'
REPO = 'https://github.com/M-Kushaal/AWS-Hackathon-Rural-Companion'
GREEN = '#245C43'
INK = '#172D27'
MUTED = '#53655E'
PALE = '#EEF4F0'
TEAM = 'Never_Gonna_Give_You_Up'
TEAM_ID = 'TM-878C547CA32'
MEMBERS = 'Kushaal Matam & Ganesh Preetham Vulise'

# Structured content is shared by Word and PDF outputs; explicit breaks prevent orphan pages.
CONTENT = {
 'Idea Brief': {
  'label': 'IDEA BRIEF', 'title': 'From a local-language question\nto a practical next step.',
  'subtitle': 'Rural AI Companion | Marathi, Hindi and English',
  'blocks': [
   ('section', 'The problem worth solving', 'A quoted crop price does not show what a farmer takes home after transport, fees and deductions. Scattered information and unfamiliar terms also make land-record checks, schemes and complaints hard to act on.'),
   ('section', 'Who we designed for', 'Farmers and villagers in Maharashtra using Marathi, Hindi or English on a phone, including those with unreliable connectivity.'),
   ('heading', 'One companion, three connected workflows'),
   ('table', ['Need', 'Proposed response'], [
    ['Make a selling decision', 'Compare reported mandi prices by estimated take-home earnings after transport and fees. Keep source dates visible.'],
    ['Understand and prepare', 'Ask by voice or text; check land-record fields, explore scheme summaries, or prepare a complaint draft.'],
    ['Keep the next step', 'Save reports, applications and ledger entries on the device; export a backup for later use.'],
   ]),
   ('section', 'A concrete journey', 'An onion grower asks where to sell, opens Best mandi, checks dated reports, enters quantity and costs, compares estimates and saves the result. Estimated take-home = gross proceeds - transport - fees - deductions. The app does not execute a sale or guarantee a price.'),
   ('section', 'Why this approach', 'AI handles language, extraction and photo interpretation. Tested code handles calculations and land-field comparisons. Cached screens and device-local records support offline continuity; AI inputs are sent to the provider for processing.'),
   ('small', 'Scope and intended value', 'The aim is less effort between a question and an action; field validation is still needed. Sites + Gemini is live. External services can fail. Health trends/alerts are sample data; ABHA linking and forecasting are planned.'),
   ('links', [('Try the public prototype', SITE), ('View the source', REPO)]),
  ]},
 'Build Summary': {
  'label': 'BUILD SUMMARY', 'title': 'Built around the task.\nChecked against real failures.',
  'subtitle': 'Implementation, development decisions and evidence',
  'blocks': [
   ('callout', 'Current working deployment', 'ChatGPT Sites serves the React frontend and Worker API. Gemini handles AI; R2 holds saved price reports. The AWS implementation is prepared separately and is not a verified live deployment.'),
   ('heading', 'System at a glance'),
   ('architecture',),
   ('small', 'Two kinds of storage', 'R2 stores the last non-empty mandi report for source outages. Personal reports, applications and ledger entries remain in browser storage with backup/restore; they do not synchronize across devices.'),
   ('heading', 'How the prototype took shape'),
   ('table', ['Development step', 'Decision and resulting behavior'], [
    ['Start with the user task', 'Organized navigation around asking, selling, support, documents and records. Added three languages, large controls and phone layouts.'],
    ['Separate AI from checks', 'Used Gemini for text, photos and extraction. Kept land comparison, area parsing, price calculations and backup validation in deterministic code.'],
    ['Connect useful sources', 'Integrated AGMARKNET through data.gov.in and Open-Meteo weather. Bundled an OpenStreetMap facility extract; it is not a real-time facility feed.'],
    ['Make the demo deployable', 'Adapted the prepared AWS app to Sites after account access blocked live AWS setup. One Worker serves the UI and API; secrets stay on the server.'],
   ]),
   ('section', 'Continuity on a weak connection', 'Lazy-loaded screens reduce initial JavaScript from about 517 KB to 290 KB. The service worker caches screen assets for offline reopening. AI, fresh weather, map tiles and new price reports still require connectivity.'),
   ('page',),
   ('eyebrow', 'BUILD SUMMARY / REVIEW AND READINESS'),
   ('heading', 'Review findings became specific corrections'),
   ('table', ['Reproduced failure', 'Correction'], [
    ['Old AI response replaced edited input', 'Cancel or invalidate crop and document requests when their inputs change.'],
    ['A failed save looked successful', 'Preserve the draft and show failure; restore validation avoids partial record replacement.'],
    ['A stale tab erased another record', 'Apply updates to the latest stored collection and synchronize record views.'],
    ['Small-screen or keyboard content was hidden', 'Repair wrapping, touch controls and focus placement; check enlarged text and fixed navigation.'],
    ['Prices were incomplete or unavailable', 'Use the documented state filter, paginate in 1,000-record pages, bound deadlines, flag partial coverage and provide Retry.'],
   ]),
   ('heading', 'What we actually verified'),
   ('table', ['Evidence', 'Scope and result'], [
    ['Automated checks', '34 parsing assertions; 38 AWS-app Node tests; 21 Sites-subset Node tests; packaged Worker routes with provider/storage fixtures.'],
    ['Browser matrix', '18 screens x 3 languages x 3 widths = 162 cases with no runtime exceptions or page overflow in the reviewed build.'],
    ['Workflow review', 'Independent checks covered land save/reload, backup/restore, keyboard and enlarged text, cancellation, retries, stale tabs, and offline installation/upgrades.'],
    ['New public Site', 'Anonymous page HTTP 200, real Gemini answer rendered, exact team details visible, and demo modules expanded by default.'],
   ]),
   ('small', 'Live-data evidence and its limit', 'On 30 November 2026, the previous Site retrieved 1,155 real Maharashtra price records reported that day. The new Site subsequently received HTTP 521 from the source and had no saved report yet. Availability is intermittent; the app shows a dated saved copy when available or an explicit error, never invented live prices.'),
   ('section', 'Remaining work', 'Complete and verify the AWS deployment when access allows, test real workflows with target users, and improve data-source monitoring. Device speech and provider quotas vary. Sample/planned modules remain labeled. Per-instance throttling is not a global spending cap.'),
   ('links', [('Open the prototype', SITE), ('Source and reproduction steps', REPO)]),
  ]},
 'Prototype Link': {
  'label': 'WORKING PROTOTYPE', 'title': 'Open Rural AI Companion.',
  'subtitle': 'Public demo | No AWS account or ChatGPT sign-in required',
  'blocks': [
   ('linkcard', 'Launch the public prototype', SITE),
   ('heading', 'A short walkthrough'),
   ('table', ['Open', 'Try'], [
    ['Assistant', 'Ask a farming question. Switch between English, Marathi and Hindi.'],
    ['Best mandi', 'When the official feed responds, compare reported prices and estimated take-home earnings. Check the report date.'],
    ['Land records', 'Enter two example records manually, compare their fields and save the report.'],
    ['Saved items', 'Reload a record and try backup export and restore.'],
   ]),
   ('callout', 'What to expect', 'The app runs on ChatGPT Sites with Gemini. Demo modules are expanded by default in desktop navigation. Sample or planned features retain their labels.'),
   ('small', 'Before judging', 'AI and external data depend on service availability. The mandi feed is intermittent; an error or dated saved report is shown when a fresh report cannot be obtained. Personal records stay in the browser unless exported.'),
  ]},
 'Code Repository Link': {
  'label': 'SOURCE CODE', 'title': 'Explore the implementation.',
  'subtitle': 'Source, deployment paths and reproducible checks',
  'blocks': [
   ('linkcard', 'Open the GitHub repository', REPO),
   ('heading', 'Where to start'),
   ('table', ['Path', 'What it contains'], [
    ['sites/', 'The current Sites frontend, Worker API, R2 adapter, build scripts and checks. Start here to reproduce the public demo.'],
    ['app/ and infra/', 'The original React app and prepared AWS CDK deployment. The AWS path is not a verified live deployment.'],
    ['docs/review.md', 'Reproduced defects, corrections, verification evidence and limits.'],
    ['SUBMISSION.md', 'Project handoff, team details and deployment status.'],
    ['submission/', 'The four submission documents in PDF and editable Word formats.'],
   ]),
   ('callout', 'Reproduce the Sites build', 'From sites/: npm ci, npm run build, npm test, npm run test:worker. Use npm run preview:sites for a local preview without live provider keys.'),
   ('small', 'Server configuration', 'API secrets, installed dependencies and generated builds are excluded from the repository. Configure your own provider keys as server environment variables or hosted secrets; never add them to frontend code.'),
   ('links', [('Open the public prototype', SITE)]),
  ]},
}

fonts = Path('C:/Windows/Fonts')
regular = fonts / 'calibri.ttf'
bold = fonts / 'calibrib.ttf'
if regular.exists() and bold.exists():
    pdfmetrics.registerFont(TTFont('Body', str(regular)))
    pdfmetrics.registerFont(TTFont('BodyBold', str(bold)))
else:
    pdfmetrics.registerFontFamily('Helvetica', normal='Helvetica', bold='Helvetica-Bold')
FONT = 'Body' if regular.exists() else 'Helvetica'
BOLD = 'BodyBold' if bold.exists() else 'Helvetica-Bold'
W = A4[0] - 96


def style(name, size=10.5, leading=14, **kw):
    return ParagraphStyle(name, fontName=FONT, fontSize=size, leading=leading, textColor=colors.HexColor(INK), spaceAfter=7, **kw)


ST = {'body': style('BodyText')}
ST['small'] = ParagraphStyle('Small', parent=ST['body'], fontSize=9.2, leading=12, textColor=colors.HexColor(MUTED), spaceAfter=7)
ST['heading'] = ParagraphStyle('Section', parent=ST['body'], fontName=BOLD, fontSize=12.5, leading=16, spaceBefore=8, spaceAfter=6, keepWithNext=True)
ST['cell'] = ParagraphStyle('Cell', parent=ST['body'], fontSize=10, leading=13, spaceAfter=0)
ST['cellbold'] = ParagraphStyle('CellBold', parent=ST['cell'], fontName=BOLD)
ST['label'] = ParagraphStyle('Label', parent=ST['small'], fontName=BOLD, fontSize=8.5, textColor=colors.HexColor(GREEN), charSpace=1)
ST['title'] = ParagraphStyle('Hero', parent=ST['body'], fontName=BOLD, fontSize=29, leading=31, spaceAfter=9)


def para(text, kind='body'):
    return Paragraph(escape(text).replace('\n', '<br/>'), ST[kind])


def table(headers, rows):
    cells = [[para(t, 'cellbold') for t in headers]]
    cells += [[para(str(t), 'cellbold' if i == 0 else 'cell') for i, t in enumerate(row)] for row in rows]
    t = Table(cells, colWidths=[W * .28, W * .72], hAlign='LEFT', repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor(PALE)),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 10), ('RIGHTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 8), ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ('LINEBELOW', (0, 0), (-1, 0), .6, colors.HexColor('#C6D5CC')),
        ('LINEBELOW', (0, 1), (-1, -1), .4, colors.HexColor('#DDE5DF')),
    ]))
    return t


class Architecture(Flowable):
    def __init__(self):
        Flowable.__init__(self); self.width = W; self.height = 126

    def draw(self):
        c = self.canv
        boxes = [(0, 74, W, 43, 'React interface', 'Browser records | Open-Meteo weather | bundled OSM facilities and map display'),
                 (0, 11, 145, 45, 'Sites Worker API', 'Validation and request limits'),
                 (162, 11, W - 162, 45, 'Server-side services', 'Gemini | data.gov.in | R2 saved reports')]
        c.setStrokeColor(colors.HexColor('#B7CFC0')); c.setLineWidth(.8)
        c.line(72, 74, 72, 56); c.line(145, 33, 162, 33)
        for x, y, w, h, title, sub in boxes:
            c.setFillColor(colors.HexColor(PALE)); c.roundRect(x, y, w, h, 7, stroke=0, fill=1)
            c.setFillColor(colors.HexColor(GREEN)); c.setFont(BOLD, 11); c.drawString(x + 12, y + h - 17, title)
            c.setFillColor(colors.HexColor(MUTED)); c.setFont(FONT, 8.5); c.drawString(x + 12, y + 11, sub)


def pdf(name, data):
    story = [para(data['label'], 'label'), para(data['title'], 'title'), para(data['subtitle'], 'small')]
    meta = Table([[para(TEAM, 'cellbold'), para('TEAM ID  ' + TEAM_ID, 'small')],
                  [para(MEMBERS, 'small'), para('30 NOVEMBER 2026', 'small')]], colWidths=[W * .65, W * .35])
    meta.setStyle(TableStyle([('LEFTPADDING', (0, 0), (-1, -1), 0), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('BOTTOMPADDING', (0, -1), (-1, -1), 9), ('LINEBELOW', (0, -1), (-1, -1), .6, colors.HexColor('#CEDBD2'))]))
    story.extend([meta, Spacer(1, 9)])
    for block in data['blocks']:
        kind, *args = block
        if kind == 'page': story.append(PageBreak())
        elif kind == 'eyebrow': story.extend([para(args[0], 'label'), Spacer(1, 9)])
        elif kind == 'heading': story.append(para(args[0], 'heading'))
        elif kind == 'section': story.extend([para(args[0], 'heading'), para(args[1])])
        elif kind == 'small': story.append(para(args[0] + ' - ' + args[1], 'small'))
        elif kind == 'table': story.extend([table(args[0], args[1]), Spacer(1, 6)])
        elif kind == 'architecture': story.append(Architecture())
        elif kind == 'callout':
            t = Table([[para(args[0], 'cellbold')], [para(args[1], 'cell')]], colWidths=[W])
            t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), colors.HexColor(PALE)), ('BOX', (0, 0), (-1, -1), .4, colors.HexColor('#D7E3DA')), ('LEFTPADDING', (0, 0), (-1, -1), 12), ('RIGHTPADDING', (0, 0), (-1, -1), 12), ('TOPPADDING', (0, 0), (-1, 0), 9), ('BOTTOMPADDING', (0, -1), (-1, -1), 10)]))
            story.extend([t, Spacer(1, 8)])
        elif kind in ('links', 'linkcard'):
            links = args[0] if kind == 'links' else [(args[0], args[1])]
            for label, url in links:
                story.append(Paragraph(f'<font color="{GREEN}">{escape(label)}</font><br/><link href="{escape(url)}" color="{GREEN}"><u>{escape(url)}</u></link>', ST['small' if kind == 'links' else 'body']))
            story.append(Spacer(1, 5))

    def page(c, doc):
        c.setFillColor(colors.HexColor(GREEN)); c.rect(0, A4[1] - 7, A4[0], 7, fill=1, stroke=0)
        c.setStrokeColor(colors.HexColor('#D7E3DA')); c.line(48, 40, A4[0] - 48, 40)
        c.setFillColor(colors.HexColor(MUTED)); c.setFont(FONT, 8)
        c.drawString(48, 27, f'Rural AI Companion  /  {name}')
        c.drawRightString(A4[0] - 48, 27, f'{TEAM_ID}  |  {doc.page}')

    SimpleDocTemplate(str(ROOT / (name + '.pdf')), pagesize=A4, leftMargin=48, rightMargin=48, topMargin=37, bottomMargin=54,
                      title=name + ' - Rural AI Companion', author=MEMBERS).build(story, onFirstPage=page, onLaterPages=page)


def word_link(p, label, url):
    p.add_run(label + '\n').bold = True
    link = OxmlElement('w:hyperlink'); link.set(qn('r:id'), p.part.relate_to(url, RELATIONSHIP_TYPE.HYPERLINK, is_external=True))
    run = OxmlElement('w:r'); props = OxmlElement('w:rPr'); color = OxmlElement('w:color'); color.set(qn('w:val'), '245C43'); props.append(color); run.append(props)
    text = OxmlElement('w:t'); text.text = url; run.append(text); link.append(run); p._p.append(link)


def word(name, data):
    doc = Document(); sec = doc.sections[0]
    sec.page_width, sec.page_height = Inches(8.27), Inches(11.69)
    sec.top_margin, sec.bottom_margin = Inches(.55), Inches(.65)
    sec.left_margin = sec.right_margin = Inches(.67)
    normal = doc.styles['Normal']; normal.font.name = 'Calibri'; normal.font.size = Pt(10.5)
    normal.paragraph_format.space_after = Pt(6); normal.paragraph_format.line_spacing = 1.06
    for n in ['Title', 'Heading 1', 'Heading 2']:
        doc.styles[n].font.name = 'Calibri'; doc.styles[n].font.color.rgb = RGBColor.from_string('245C43')
        doc.styles[n].paragraph_format.keep_with_next = True
    doc.styles['Title'].font.size = Pt(28)
    doc.styles['Heading 1'].font.size = Pt(12)
    doc.styles['Heading 1'].paragraph_format.space_before = Pt(9)
    doc.styles['Heading 1'].paragraph_format.space_after = Pt(4)
    doc.add_paragraph(data['label'], 'Subtitle')
    doc.add_paragraph(data['title'], 'Title')
    doc.add_paragraph(data['subtitle'])
    p = doc.add_paragraph(); p.add_run(TEAM + '  |  ' + TEAM_ID).bold = True
    doc.add_paragraph(MEMBERS)
    for block in data['blocks']:
        kind, *args = block
        if kind == 'page': doc.add_page_break()
        elif kind in ['heading', 'eyebrow']: doc.add_heading(args[0], 1)
        elif kind in ['section', 'small', 'callout']:
            doc.add_heading(args[0], 1); doc.add_paragraph(args[1])
        elif kind in ['table', 'architecture']:
            headers, rows = args if kind == 'table' else (['Layer', 'Responsibility'], [['React interface', 'Three languages, phone navigation, device-local records'], ['Sites Worker API', 'Validation, request limits and server-only provider access'], ['Services and storage', 'Gemini; data.gov.in; R2 saved reports']])
            t = doc.add_table(rows=1, cols=2); t.style = 'Light Shading Accent 1'
            for i, text in enumerate(headers): t.rows[0].cells[i].text = text
            for cell in t.rows[0].cells:
                shade = OxmlElement('w:shd'); shade.set(qn('w:fill'), 'EEF4F0'); cell._tc.get_or_add_tcPr().append(shade)
                for paragraph in cell.paragraphs:
                    for run in paragraph.runs:
                        run.font.color.rgb = RGBColor.from_string('245C43'); run.bold = True
            for row in rows:
                cells = t.add_row().cells
                for i, text in enumerate(row): cells[i].text = text
                trpr = t.rows[-1]._tr.get_or_add_trPr(); trpr.append(OxmlElement('w:cantSplit'))
            doc.add_paragraph('')
        elif kind in ['links', 'linkcard']:
            for label, url in (args[0] if kind == 'links' else [(args[0], args[1])]): word_link(doc.add_paragraph(), label, url)
    doc.core_properties.title = name + ' - Rural AI Companion'; doc.core_properties.author = MEMBERS
    foot = sec.footer.paragraphs[0]; foot.text = f'Rural AI Companion | {TEAM_ID}'
    foot.runs[0].font.size = Pt(8)
    doc.save(ROOT / (name + '.docx'))


if __name__ == '__main__':
    for name, data in CONTENT.items():
        pdf(name, data); word(name, data)
    print('Generated four redesigned PDFs and editable Word documents.')
