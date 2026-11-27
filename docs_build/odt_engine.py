import zipfile
import io
import os
import xml.sax.saxutils as saxutils
import re

class OdtDocument:
    def __init__(self, title="Document", author="Futurense Engineering & Architecture Team"):
        self.title = title
        self.author = author
        self.body_elements = []
        self.table_counter = 0

    def escape(self, text):
        if text is None:
            return ""
        return saxutils.escape(str(text))

    def format_text(self, text):
        if not text:
            return ""
        escaped = self.escape(text)
        escaped = re.sub(r'\*\*(.+?)\*\*', r'<text:span text:style-name="Bold">\1</text:span>', escaped)
        escaped = re.sub(r'`(.+?)`', r'<text:span text:style-name="InlineCode">\1</text:span>', escaped)
        return escaped

    def add_title_page(self, title, subtitle="", doc_info=None):
        info_rows = ""
        if doc_info:
            info_rows = "\n".join([
                f'<text:p text:style-name="CoverMeta"><text:span text:style-name="Bold">{self.escape(k)}:</text:span> {self.escape(v)}</text:p>'
                for k, v in doc_info.items()
            ])
        
        block = f"""
<text:p text:style-name="Title">{self.escape(title)}</text:p>
<text:p text:style-name="Subtitle">{self.escape(subtitle)}</text:p>
<text:p text:style-name="HorizontalRule"/>
<text:p text:style-name="CoverMeta"><text:span text:style-name="Bold">Organization:</text:span> Futurense Technologies</text:p>
<text:p text:style-name="CoverMeta"><text:span text:style-name="Bold">Project:</text:span> Ticksy Enterprise Helpdesk Platform</text:p>
<text:p text:style-name="CoverMeta"><text:span text:style-name="Bold">Engineering Team:</text:span> {self.escape(self.author)}</text:p>
<text:p text:style-name="CoverMeta"><text:span text:style-name="Bold">Document Status:</text:span> APPROVED / PRODUCTION SPECIFICATION</text:p>
{info_rows}
<text:p text:style-name="PageBreak"/>
"""
        self.body_elements.append(block)

    def add_toc(self, items):
        toc_xml = ['<text:h text:style-name="Heading_2" text:outline-level="2">Table of Contents</text:h>']
        for idx, item in enumerate(items, 1):
            esc = self.format_text(item)
            toc_xml.append(f'<text:p text:style-name="TocItem">{idx}.  {esc}</text:p>')
        toc_xml.append('<text:p text:style-name="HorizontalRuleThin"/>')
        self.body_elements.append("\n".join(toc_xml))

    def add_heading(self, text, level=1):
        outline = max(1, min(level, 4))
        style = f"Heading_{outline}"
        self.body_elements.append(f'<text:h text:style-name="{style}" text:outline-level="{outline}">{self.escape(text)}</text:h>')

    def add_paragraph(self, text, style="Standard"):
        if not text:
            self.body_elements.append('<text:p text:style-name="Standard"/>')
            return
        formatted = self.format_text(text)
        self.body_elements.append(f'<text:p text:style-name="{style}">{formatted}</text:p>')

    def add_bullet(self, text, level=0):
        formatted = self.format_text(text)
        indent = "BulletIndent" if level > 0 else "BulletItem"
        self.body_elements.append(f'<text:p text:style-name="{indent}">•  {formatted}</text:p>')

    def add_alert(self, text, alert_type="note", title="NOTE"):
        style = "AlertBox"
        if alert_type.lower() in ["warning", "caution"]:
            style = "AlertBoxWarning"
        elif alert_type.lower() in ["critical", "danger"]:
            style = "AlertBoxCritical"
        elif alert_type.lower() in ["important"]:
            style = "AlertBoxImportant"
        
        formatted = self.format_text(text)
        alert_xml = f"""
<text:p text:style-name="{style}">
<text:span text:style-name="Bold">[{self.escape(title.upper())}]: </text:span>{formatted}
</text:p>
"""
        self.body_elements.append(alert_xml)

    def add_code_block(self, code_text, title=None):
        lines = code_text.split("\n")
        xml_lines = []
        if title:
            xml_lines.append(f'<text:p text:style-name="CodeBlockHeader">{self.escape(title)}</text:p>')
        for line in lines:
            line_esc = self.escape(line).replace(" ", "&#160;").replace("\t", "&#160;&#160;&#160;&#160;")
            xml_lines.append(f'<text:p text:style-name="CodeBlock">{line_esc}</text:p>')
        self.body_elements.append("\n".join(xml_lines))

    def add_diagram(self, title, diagram_ascii):
        lines = diagram_ascii.split("\n")
        xml_lines = [f'<text:p text:style-name="DiagramHeader">Figure: {self.escape(title)}</text:p>']
        for line in lines:
            line_esc = self.escape(line).replace(" ", "&#160;").replace("\t", "&#160;&#160;&#160;&#160;")
            xml_lines.append(f'<text:p text:style-name="DiagramLine">{line_esc}</text:p>')
        self.body_elements.append("\n".join(xml_lines))

    def add_table(self, headers, rows):
        self.table_counter += 1
        tname = f"Table_{self.table_counter}"
        
        table_xml = [f'<table:table table:name="{tname}" table:style-name="StandardTable">']
        for _ in headers:
            table_xml.append('<table:table-column table:style-name="TableCol"/>')
        
        # Header Row
        table_xml.append('<table:table-header-rows>')
        table_xml.append('<table:table-row table:style-name="TableRowHeader">')
        for h in headers:
            table_xml.append(f'<table:table-cell table:style-name="TableCellHeader" office:value-type="string"><text:p text:style-name="TableTextHeader">{self.escape(h)}</text:p></table:table-cell>')
        table_xml.append('</table:table-row>')
        table_xml.append('</table:table-header-rows>')
        
        # Data Rows
        for r_idx, r in enumerate(rows):
            cell_style = "TableCellAlt" if r_idx % 2 == 1 else "TableCell"
            table_xml.append(f'<table:table-row table:style-name="TableRow">')
            for cell in r:
                esc = self.format_text(cell)
                table_xml.append(f'<table:table-cell table:style-name="{cell_style}" office:value-type="string"><text:p text:style-name="TableText">{esc}</text:p></table:table-cell>')
            table_xml.append('</table:table-row>')
            
        table_xml.append('</table:table>')
        self.body_elements.append("\n".join(table_xml))

    def add_page_break(self):
        self.body_elements.append('<text:p text:style-name="PageBreak"/>')

    def save(self, filepath):
        os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
        mimetype = b"application/vnd.oasis.opendocument.text"
        
        manifest = """<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>"""

        meta = f"""<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
 <office:meta>
  <dc:title>{self.escape(self.title)}</dc:title>
  <dc:creator>{self.escape(self.author)}</dc:creator>
  <meta:creation-date>2026-11-20T00:00:00Z</meta:creation-date>
  <dc:date>2026-11-20T00:00:00Z</dc:date>
 </office:meta>
</office:document-meta>"""

        styles = f"""<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
 xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
 office:version="1.2">
 <office:styles>
  <style:default-style style:family="paragraph">
   <style:paragraph-properties fo:line-height="125%" fo:margin-bottom="0.25cm"/>
   <style:text-properties fo:font-size="10.5pt" fo:color="#1E293B" style:font-name="Segoe UI"/>
  </style:default-style>
 </office:styles>
 <office:automatic-styles>
  <style:page-layout style:name="PM1">
   <style:page-layout-properties fo:page-width="21.001cm" fo:page-height="29.7cm"
    fo:margin-top="2.0cm" fo:margin-bottom="2.0cm" fo:margin-left="2.2cm" fo:margin-right="2.2cm"/>
   <style:header-style>
    <style:header-footer-properties fo:min-height="0.7cm" fo:margin-bottom="0.5cm" fo:border-bottom="0.5pt solid #CBD5E1"/>
   </style:header-style>
   <style:footer-style>
    <style:header-footer-properties fo:min-height="0.7cm" fo:margin-top="0.5cm" fo:border-top="0.5pt solid #CBD5E1"/>
   </style:footer-style>
  </style:page-layout>
 </office:automatic-styles>
 <office:master-styles>
  <style:master-page style:name="Standard" style:page-layout-name="PM1">
   <style:header>
    <text:p text:style-name="HeaderFooterText">Ticksy Technical Specification — {self.escape(self.title)}</text:p>
   </style:header>
   <style:footer>
    <text:p text:style-name="HeaderFooterRight">Page <text:page-number/> of <text:page-count/> | Futurense Technologies</text:p>
   </style:footer>
  </style:master-page>
 </office:master-styles>
</office:document-styles>"""

        content = f"""<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
 xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
 office:version="1.2">
 <office:automatic-styles>
  <style:style style:name="Standard" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.25cm" fo:line-height="125%"/>
   <style:text-properties fo:font-size="10.5pt" fo:color="#1E293B" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Title" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="2.0cm" fo:margin-bottom="0.4cm"/>
   <style:text-properties fo:font-size="24pt" fo:font-weight="bold" fo:color="#1E3A8A" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Subtitle" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.8cm"/>
   <style:text-properties fo:font-size="13pt" fo:color="#475569" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="CoverMeta" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.15cm"/>
   <style:text-properties fo:font-size="10pt" fo:color="#334155" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="HorizontalRule" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="0.4cm" fo:margin-bottom="0.6cm" fo:border-bottom="2pt solid #2563EB"/>
  </style:style>
  <style:style style:name="HorizontalRuleThin" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="0.3cm" fo:margin-bottom="0.4cm" fo:border-bottom="0.5pt solid #CBD5E1"/>
  </style:style>
  <style:style style:name="PageBreak" style:family="paragraph">
   <style:paragraph-properties fo:break-before="page"/>
  </style:style>
  <style:style style:name="TocItem" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.15cm" fo:margin-left="0.2cm"/>
   <style:text-properties fo:font-size="10pt" fo:color="#1D4ED8" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Heading_1" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="0.8cm" fo:margin-bottom="0.3cm" fo:border-bottom="1pt solid #E2E8F0" fo:keep-with-next="always"/>
   <style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#1E3A8A" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Heading_2" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="0.6cm" fo:margin-bottom="0.25cm" fo:keep-with-next="always"/>
   <style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#2563EB" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Heading_3" style:family="paragraph">
   <style:paragraph-properties fo:margin-top="0.4cm" fo:margin-bottom="0.2cm" fo:keep-with-next="always"/>
   <style:text-properties fo:font-size="11pt" fo:font-weight="bold" fo:color="#0F766E" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="BulletItem" style:family="paragraph">
   <style:paragraph-properties fo:margin-left="0.4cm" fo:margin-bottom="0.15cm" fo:line-height="120%"/>
   <style:text-properties fo:font-size="10pt" fo:color="#1E293B" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="BulletIndent" style:family="paragraph">
   <style:paragraph-properties fo:margin-left="1.0cm" fo:margin-bottom="0.15cm" fo:line-height="120%"/>
   <style:text-properties fo:font-size="9.5pt" fo:color="#334155" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="AlertBox" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#EFF6FF" fo:border-left="3.5pt solid #2563EB" fo:padding="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.3cm"/>
   <style:text-properties fo:font-size="9.5pt" fo:color="#1E3A8A" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="AlertBoxWarning" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#FFFBEB" fo:border-left="3.5pt solid #D97706" fo:padding="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.3cm"/>
   <style:text-properties fo:font-size="9.5pt" fo:color="#92400E" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="AlertBoxCritical" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#FEF2F2" fo:border-left="3.5pt solid #DC2626" fo:padding="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.3cm"/>
   <style:text-properties fo:font-size="9.5pt" fo:color="#991B1B" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="AlertBoxImportant" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#F5F3FF" fo:border-left="3.5pt solid #7C3AED" fo:padding="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.3cm"/>
   <style:text-properties fo:font-size="9.5pt" fo:color="#5B21B6" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="CodeBlockHeader" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#E2E8F0" fo:padding-top="0.15cm" fo:padding-bottom="0.15cm" fo:padding-left="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.0cm" fo:keep-with-next="always"/>
   <style:text-properties fo:font-size="8.5pt" fo:font-weight="bold" fo:color="#334155" style:font-name="Consolas"/>
  </style:style>
  <style:style style:name="CodeBlock" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#F8FAFC" fo:padding-left="0.25cm" fo:padding-right="0.25cm" fo:margin-bottom="0.0cm" fo:line-height="115%"/>
   <style:text-properties fo:font-size="8.5pt" fo:color="#0F172A" style:font-name="Consolas"/>
  </style:style>
  <style:style style:name="DiagramHeader" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#E2E8F0" fo:padding="0.15cm" fo:margin-top="0.3cm" fo:margin-bottom="0.0cm" fo:keep-with-next="always"/>
   <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#1E3A8A" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="DiagramLine" style:family="paragraph">
   <style:paragraph-properties fo:background-color="#F1F5F9" fo:padding-left="0.25cm" fo:margin-bottom="0.0cm" fo:line-height="115%"/>
   <style:text-properties fo:font-size="8pt" fo:color="#0F172A" style:font-name="Consolas"/>
  </style:style>
  <style:style style:name="HeaderFooterText" style:family="paragraph">
   <style:text-properties fo:font-size="8.5pt" fo:color="#64748B" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="HeaderFooterRight" style:family="paragraph">
   <style:paragraph-properties fo:text-align="end"/>
   <style:text-properties fo:font-size="8.5pt" fo:color="#64748B" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="Bold" style:family="text">
   <style:text-properties fo:font-weight="bold"/>
  </style:style>
  <style:style style:name="InlineCode" style:family="text">
   <style:text-properties fo:font-size="9pt" fo:color="#BE185D" style:font-name="Consolas"/>
  </style:style>
  
  <!-- Table Styles -->
  <style:style style:name="StandardTable" style:family="table">
   <style:table-properties fo:margin-top="0.3cm" fo:margin-bottom="0.4cm" table:align="margins"/>
  </style:style>
  <style:style style:name="TableCol" style:family="table-column">
   <style:table-column-properties style:column-width="auto"/>
  </style:style>
  <style:style style:name="TableRowHeader" style:family="table-row">
   <style:table-row-properties fo:keep-together="always"/>
  </style:style>
  <style:style style:name="TableRow" style:family="table-row">
   <style:table-row-properties fo:keep-together="always"/>
  </style:style>
  <style:style style:name="TableCellHeader" style:family="table-cell">
   <style:table-cell-properties fo:background-color="#1E3A8A" fo:padding="0.2cm" fo:border="0.5pt solid #CBD5E1"/>
  </style:style>
  <style:style style:name="TableCell" style:family="table-cell">
   <style:table-cell-properties fo:background-color="#FFFFFF" fo:padding="0.18cm" fo:border="0.5pt solid #E2E8F0"/>
  </style:style>
  <style:style style:name="TableCellAlt" style:family="table-cell">
   <style:table-cell-properties fo:background-color="#F8FAFC" fo:padding="0.18cm" fo:border="0.5pt solid #E2E8F0"/>
  </style:style>
  <style:style style:name="TableTextHeader" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.0cm"/>
   <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#FFFFFF" style:font-name="Segoe UI"/>
  </style:style>
  <style:style style:name="TableText" style:family="paragraph">
   <style:paragraph-properties fo:margin-bottom="0.0cm" fo:line-height="115%"/>
   <style:text-properties fo:font-size="9pt" fo:color="#1E293B" style:font-name="Segoe UI"/>
  </style:style>
 </office:automatic-styles>
 <office:body>
  <office:text>
   {"".join(self.body_elements)}
  </office:text>
 </office:body>
</office:document-content>"""

        with zipfile.ZipFile(filepath, 'w') as z:
            z.writestr('mimetype', mimetype, compress_type=zipfile.ZIP_STORED)
            z.writestr('META-INF/manifest.xml', manifest.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
            z.writestr('meta.xml', meta.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
            z.writestr('styles.xml', styles.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
            z.writestr('content.xml', content.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
        print(f"Generated: {filepath} ({os.path.getsize(filepath):,} bytes)")
