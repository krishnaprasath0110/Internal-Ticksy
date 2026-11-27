import zipfile
import xml.sax.saxutils as saxutils

def make_test_odt(path):
    mimetype = b"application/vnd.oasis.opendocument.text"
    manifest = """<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>"""
    meta = """<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
 <office:meta>
  <dc:title>Test Document</dc:title>
  <dc:creator>Ticksy Reverse Engineering</dc:creator>
 </office:meta>
</office:document-meta>"""
    styles = """<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 office:version="1.2">
 <office:styles>
  <style:default-style style:family="paragraph">
   <style:paragraph-properties fo:line-height="120%" fo:margin-bottom="0.2cm"/>
   <style:text-properties fo:font-size="10.5pt" fo:color="#1e293b" style:font-name="Segoe UI"/>
  </style:default-style>
 </office:styles>
 <office:master-styles>
  <style:master-page style:name="Standard" style:page-layout-name="PM1"/>
 </office:master-styles>
</office:document-styles>"""
    content = """<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 office:version="1.2">
 <office:body>
  <office:text>
   <text:h text:outline-level="1">Ticksy Architecture Test</text:h>
   <text:p>This is a test paragraph for verifying OpenDocument generation.</text:p>
  </office:text>
 </office:body>
</office:document-content>"""

    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('mimetype', mimetype, compress_type=zipfile.ZIP_STORED)
        z.writestr('META-INF/manifest.xml', manifest.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr('meta.xml', meta.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr('styles.xml', styles.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr('content.xml', content.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)

make_test_odt("d:/Tixxy/Internal-Ticksy/docs_build/test.odt")
print("Test ODT created successfully!")
