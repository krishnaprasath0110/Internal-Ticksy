import os
import sys
import re
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, inch, mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Preformatted, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

def format_xml(text):
    if not text:
        return ""
    # escape xml special chars
    t = str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    # formatted bold
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    # formatted code
    t = re.sub(r'`(.+?)`', r'<font face="Courier" color="#BE185D">\1</font>', t)
    return t

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_number(num_pages)
            super().showPage()
        super().save()

    def draw_page_number(self, page_count):
        if self._pageNumber == 1:
            return  # Suppress on cover page
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))
        
        # Header
        self.drawString(2.0 * cm, 28.2 * cm, "Ticksy by Futurense — Enterprise Technical Documentation")
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(2.0 * cm, 28.0 * cm, 19.0 * cm, 28.0 * cm)
        
        # Footer
        self.line(2.0 * cm, 1.8 * cm, 19.0 * cm, 1.8 * cm)
        page_text = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(19.0 * cm, 1.3 * cm, page_text)
        self.drawString(2.0 * cm, 1.3 * cm, "Futurense Technologies • Internal Engineering Specification")
        self.restoreState()

class PdfDocument:
    def __init__(self, filepath, title="Ticksy Documentation"):
        self.filepath = filepath
        self.title = title
        self.story = []
        self.styles = getSampleStyleSheet()
        self._init_custom_styles()

    def _init_custom_styles(self):
        self.title_style = ParagraphStyle(
            'CoverTitle',
            parent=self.styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=24,
            leading=30,
            textColor=colors.HexColor('#1E3A8A'),
            spaceAfter=10
        )
        self.subtitle_style = ParagraphStyle(
            'CoverSubtitle',
            parent=self.styles['Normal'],
            fontName='Helvetica',
            fontSize=12,
            leading=16,
            textColor=colors.HexColor('#475569'),
            spaceAfter=20
        )
        self.meta_style = ParagraphStyle(
            'CoverMeta',
            parent=self.styles['Normal'],
            fontName='Helvetica',
            fontSize=9.5,
            leading=14,
            textColor=colors.HexColor('#334155')
        )
        self.h1_style = ParagraphStyle(
            'Heading1_Custom',
            parent=self.styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=15,
            leading=19,
            textColor=colors.HexColor('#1E3A8A'),
            spaceBefore=14,
            spaceAfter=8,
            keepWithNext=True
        )
        self.h2_style = ParagraphStyle(
            'Heading2_Custom',
            parent=self.styles['Heading2'],
            fontName='Helvetica-Bold',
            fontSize=12,
            leading=16,
            textColor=colors.HexColor('#2563EB'),
            spaceBefore=10,
            spaceAfter=5,
            keepWithNext=True
        )
        self.h3_style = ParagraphStyle(
            'Heading3_Custom',
            parent=self.styles['Heading3'],
            fontName='Helvetica-Bold',
            fontSize=10.5,
            leading=14,
            textColor=colors.HexColor('#0F766E'),
            spaceBefore=8,
            spaceAfter=4,
            keepWithNext=True
        )
        self.body_style = ParagraphStyle(
            'Body_Custom',
            parent=self.styles['Normal'],
            fontName='Helvetica',
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor('#1E293B'),
            spaceAfter=6
        )
        self.bullet_style = ParagraphStyle(
            'Bullet_Custom',
            parent=self.styles['Normal'],
            fontName='Helvetica',
            fontSize=9,
            leading=13,
            textColor=colors.HexColor('#1E293B'),
            leftIndent=15,
            spaceAfter=4
        )
        self.code_style = ParagraphStyle(
            'Code_Custom',
            parent=self.styles['Code'],
            fontName='Courier',
            fontSize=7.5,
            leading=10,
            textColor=colors.HexColor('#0F172A'),
            backColor=colors.HexColor('#F8FAFC')
        )
        self.table_header_style = ParagraphStyle(
            'TH_Custom',
            parent=self.styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8.5,
            leading=11,
            textColor=colors.white
        )
        self.table_cell_style = ParagraphStyle(
            'TC_Custom',
            parent=self.styles['Normal'],
            fontName='Helvetica',
            fontSize=8,
            leading=10.5,
            textColor=colors.HexColor('#1E293B')
        )

    def add_title_page(self, title, subtitle="", doc_info=None):
        self.story.append(Spacer(1, 3.5 * cm))
        self.story.append(Paragraph(format_xml(title), self.title_style))
        if subtitle:
            self.story.append(Paragraph(format_xml(subtitle), self.subtitle_style))
        self.story.append(HRFlowable(width="100%", thickness=2, color=colors.HexColor("#2563EB"), spaceBefore=10, spaceAfter=20))
        
        info_lines = [
            "<b>Organization:</b> Futurense Technologies",
            "<b>Platform:</b> Ticksy Helpdesk System",
            "<b>Specification Type:</b> Official Reverse-Engineered Architecture Specification",
            "<b>Status:</b> PRODUCTION VERIFIED"
        ]
        if doc_info:
            for k, v in doc_info.items():
                info_lines.append(f"<b>{format_xml(k)}:</b> {format_xml(v)}")
        
        for line in info_lines:
            self.story.append(Paragraph(line, self.meta_style))
            self.story.append(Spacer(1, 2))
        
        self.story.append(PageBreak())

    def add_heading(self, text, level=1):
        if level == 1:
            self.story.append(Paragraph(format_xml(text), self.h1_style))
            self.story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#E2E8F0"), spaceBefore=2, spaceAfter=6))
        elif level == 2:
            self.story.append(Paragraph(format_xml(text), self.h2_style))
        else:
            self.story.append(Paragraph(format_xml(text), self.h3_style))

    def add_paragraph(self, text):
        self.story.append(Paragraph(format_xml(text), self.body_style))

    def add_bullet(self, text):
        self.story.append(Paragraph(f"•  {format_xml(text)}", self.bullet_style))

    def add_alert(self, text, alert_type="note", title="NOTE"):
        bg = "#EFF6FF"
        bar = "#2563EB"
        if alert_type.lower() in ["warning", "caution"]:
            bg = "#FFFBEB"
            bar = "#D97706"
        elif alert_type.lower() in ["critical", "danger"]:
            bg = "#FEF2F2"
            bar = "#DC2626"
        elif alert_type.lower() in ["important"]:
            bg = "#F5F3FF"
            bar = "#7C3AED"
        
        content = f"<b>[{title.upper()}]:</b> {format_xml(text)}"
        p = Paragraph(content, self.body_style)
        
        t = Table([[p]], colWidths=[17.0 * cm])
        t.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor(bg)),
            ('LINELEFT', (0,0), (0,-1), 3.0, colors.HexColor(bar)),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        self.story.append(Spacer(1, 4))
        self.story.append(t)
        self.story.append(Spacer(1, 6))

    def add_code_block(self, code_text, title=None):
        flowables = []
        if title:
            flowables.append(Paragraph(f"<b>{format_xml(title)}</b>", ParagraphStyle('CodeTitle', parent=self.styles['Normal'], fontName='Helvetica-Bold', fontSize=8, textColor=colors.HexColor('#334155'), spaceAfter=2)))
        
        clean_code = code_text.replace("\t", "    ")
        flowables.append(Preformatted(clean_code, self.code_style))
        
        wrapper = Table([[flowables]], colWidths=[17.0 * cm])
        wrapper.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
            ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        self.story.append(Spacer(1, 4))
        self.story.append(wrapper)
        self.story.append(Spacer(1, 6))

    def add_table(self, headers, rows):
        col_count = len(headers)
        total_width = 17.0 * cm
        col_w = total_width / col_count
        
        table_data = []
        # Header
        h_row = [Paragraph(f"<b>{format_xml(h)}</b>", self.table_header_style) for h in headers]
        table_data.append(h_row)
        
        # Rows
        for r_idx, row in enumerate(rows):
            r_data = []
            for cell in row:
                r_data.append(Paragraph(format_xml(cell), self.table_cell_style))
            table_data.append(r_data)
        
        t = Table(table_data, colWidths=[col_w] * col_count, repeatRows=1)
        t_style = [
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E3A8A')),
            ('ALIGN', (0,0), (-1,-1), 'LEFT'),
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 5),
            ('RIGHTPADDING', (0,0), (-1,-1), 5),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
        ]
        # Alternating rows
        for i in range(1, len(table_data)):
            if i % 2 == 0:
                t_style.append(('BACKGROUND', (0, i), (-1, i), colors.HexColor('#F8FAFC')))
        
        t.setStyle(TableStyle(t_style))
        self.story.append(Spacer(1, 4))
        self.story.append(t)
        self.story.append(Spacer(1, 6))

    def add_page_break(self):
        self.story.append(PageBreak())

    def save(self):
        os.makedirs(os.path.dirname(os.path.abspath(self.filepath)), exist_ok=True)
        doc = SimpleDocTemplate(
            self.filepath,
            pagesize=A4,
            leftMargin=2.0 * cm,
            rightMargin=2.0 * cm,
            topMargin=2.2 * cm,
            bottomMargin=2.2 * cm
        )
        doc.build(self.story, canvasmaker=NumberedCanvas)
        print(f"Generated PDF: {self.filepath} ({os.path.getsize(self.filepath):,} bytes)")

if __name__ == '__main__':
    p = PdfDocument("D:/Tixxy/Internal-Ticksy/docs_build/test_reportlab.pdf", "Sample PDF")
    p.add_title_page("Ticksy Engineering Guide", "Testing ReportLab PDF Generator")
    p.add_heading("1. Executive Architecture Summary", 1)
    p.add_paragraph("This is a paragraph with **bold text** and `inline_code()`.")
    p.add_alert("Always review query performance before applying migrations.", "warning", "Performance Caution")
    p.add_table(["Endpoint", "Method", "Auth"], [
        ["/api/auth/login", "POST", "Public"],
        ["/api/tickets/", "GET", "Bearer JWT"]
    ])
    p.add_code_block("def hello():\n    print('world')", "Python Code Example")
    p.save()
