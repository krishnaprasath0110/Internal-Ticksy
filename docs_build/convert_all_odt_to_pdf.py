import os
import sys
import zipfile
import xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(__file__))
from pdf_engine import PdfDocument, format_xml

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
ROOT_DOCS = os.path.abspath("d:/Tixxy/docs")

# XML Namespaces
NS = {
    'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
    'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
    'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
}

def extract_text(elem):
    """Recursively extract text from an element, preserving inline formatting tags."""
    if elem is None:
        return ""
    text = elem.text or ""
    for child in elem:
        tag = child.tag.split('}')[-1]
        style = child.attrib.get(f"{{{NS['text']}}}style-name", "")
        child_text = extract_text(child)
        if style == "Bold":
            text += f"**{child_text}**"
        elif style == "InlineCode":
            text += f"`{child_text}`"
        else:
            text += child_text
        if child.tail:
            text += child.tail
    return text

def convert_odt_to_pdf(odt_path, pdf_path):
    print(f"Converting: {os.path.basename(odt_path)} -> {os.path.basename(pdf_path)}")
    try:
        with zipfile.ZipFile(odt_path, 'r') as z:
            content_xml = z.read('content.xml')
        
        root = ET.fromstring(content_xml)
        body = root.find('.//office:text', NS)
        if body is None:
            print(f"No office:text found in {odt_path}")
            return
        
        doc_title = os.path.splitext(os.path.basename(odt_path))[0].replace("_", " ")
        pdf = PdfDocument(pdf_path, doc_title)
        
        title = None
        subtitle = ""
        doc_info = {}
        in_title_page = True
        
        # We will parse children in order
        children = list(body)
        idx = 0
        while idx < len(children):
            elem = children[idx]
            tag = elem.tag.split('}')[-1]
            style = elem.attrib.get(f"{{{NS['text']}}}style-name", "")
            
            if in_title_page:
                if tag == "p" and style == "Title":
                    title = extract_text(elem)
                elif tag == "p" and style == "Subtitle":
                    subtitle = extract_text(elem)
                elif tag == "p" and style == "CoverMeta":
                    t = extract_text(elem)
                    if ":" in t:
                        parts = t.split(":", 1)
                        doc_info[parts[0].replace("**", "").strip()] = parts[1].strip()
                elif tag == "p" and style == "PageBreak":
                    in_title_page = False
                    pdf.add_title_page(title or doc_title, subtitle, doc_info)
                idx += 1
                continue
            
            # Post title-page elements
            if tag == "h":
                level = int(elem.attrib.get(f"{{{NS['text']}}}outline-level", "1"))
                pdf.add_heading(extract_text(elem), level)
            elif tag == "p":
                if style == "PageBreak":
                    pdf.add_page_break()
                elif style == "HorizontalRule" or style == "HorizontalRuleThin":
                    pass
                elif style.startswith("Heading"):
                    lvl = 1
                    try:
                        lvl = int(style.split("_")[-1])
                    except:
                        pass
                    pdf.add_heading(extract_text(elem), lvl)
                elif style == "BulletItem" or style == "BulletIndent":
                    raw = extract_text(elem).lstrip("•").strip()
                    pdf.add_bullet(raw)
                elif style.startswith("AlertBox"):
                    raw = extract_text(elem)
                    alert_type = "note"
                    alert_title = "NOTE"
                    if "[" in raw and "]" in raw:
                        alert_title = raw[raw.find("[")+1:raw.find("]")].replace(":", "").strip()
                        raw = raw[raw.find("]")+1:].lstrip(":").strip()
                    if "WARNING" in alert_title or "CAUTION" in alert_title:
                        alert_type = "warning"
                    elif "CRITICAL" in alert_title or "DANGER" in alert_title:
                        alert_type = "critical"
                    elif "IMPORTANT" in alert_title:
                        alert_type = "important"
                    pdf.add_alert(raw, alert_type=alert_type, title=alert_title)
                elif style == "CodeBlockHeader" or style == "DiagramHeader":
                    # Collect upcoming CodeBlock or DiagramLine elements
                    header_text = extract_text(elem)
                    code_lines = []
                    while idx + 1 < len(children):
                        next_elem = children[idx + 1]
                        next_style = next_elem.attrib.get(f"{{{NS['text']}}}style-name", "")
                        if next_style in ["CodeBlock", "DiagramLine"]:
                            code_lines.append(extract_text(next_elem))
                            idx += 1
                        else:
                            break
                    pdf.add_code_block("\n".join(code_lines), title=header_text)
                elif style == "CodeBlock" or style == "DiagramLine":
                    code_lines = [extract_text(elem)]
                    while idx + 1 < len(children):
                        next_elem = children[idx + 1]
                        next_style = next_elem.attrib.get(f"{{{NS['text']}}}style-name", "")
                        if next_style in ["CodeBlock", "DiagramLine"]:
                            code_lines.append(extract_text(next_elem))
                            idx += 1
                        else:
                            break
                    pdf.add_code_block("\n".join(code_lines))
                elif style == "TocItem":
                    pass  # Header/footer will track pages
                else:
                    text_p = extract_text(elem)
                    if text_p.strip():
                        pdf.add_paragraph(text_p)
            elif tag == "table":
                # Extract headers and rows
                headers = []
                rows = []
                # Find header rows
                header_rows = elem.findall('.//table:table-header-rows/table:table-row', NS)
                for hr in header_rows:
                    headers = [extract_text(cell.find('.//text:p', NS)) for cell in hr.findall('.//table:table-cell', NS)]
                
                # If no formal header row, check first row
                all_rows = elem.findall('.//table:table-row', NS)
                start_r = 0
                if not headers and all_rows:
                    headers = [extract_text(cell.find('.//text:p', NS)) for cell in all_rows[0].findall('.//table:table-cell', NS)]
                    start_r = 1
                
                for r in all_rows[start_r:]:
                    cells = [extract_text(cell.find('.//text:p', NS)) for cell in r.findall('.//table:table-cell', NS)]
                    if cells:
                        rows.append(cells)
                
                if headers and rows:
                    pdf.add_table(headers, rows)
            
            idx += 1
        
        pdf.save()
    except Exception as e:
        print(f"Error converting {odt_path}: {e}")

# Find all ODT files
odt_count = 0
pdf_count = 0
for root, dirs, files in os.walk(DOCS_DIR):
    for f in files:
        if f.endswith(".odt"):
            odt_count += 1
            odt_p = os.path.join(root, f)
            pdf_p = os.path.splitext(odt_p)[0] + ".pdf"
            convert_odt_to_pdf(odt_p, pdf_p)
            pdf_count += 1

print(f"\nBatch conversion complete: {pdf_count} / {odt_count} PDFs generated!")

# Mirror all PDFs to root docs D:/Tixxy/docs
import shutil
for root, dirs, files in os.walk(DOCS_DIR):
    for f in files:
        if f.endswith(".pdf"):
            src = os.path.join(root, f)
            rel = os.path.relpath(src, DOCS_DIR)
            dst = os.path.join(ROOT_DOCS, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)

print("All PDFs successfully mirrored to D:/Tixxy/docs as well.")
