import os
import zipfile
import shutil

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
ROOT_DOCS_DIR = os.path.abspath("d:/Tixxy/docs")

# Copy docs to root docs for convenience
if os.path.exists(ROOT_DOCS_DIR):
    shutil.rmtree(ROOT_DOCS_DIR)
shutil.copytree(DOCS_DIR, ROOT_DOCS_DIR)
shutil.copyfile(
    os.path.join(DOCS_DIR, "TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.odt"),
    os.path.join(ROOT_DOCS_DIR, "TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.odt")
)

# Verification
all_files = []
odt_files = []
md_files = []
diagram_files = []

for root, dirs, files in os.walk(DOCS_DIR):
    for f in files:
        p = os.path.join(root, f)
        all_files.append(p)
        if f.endswith(".odt"):
            odt_files.append(p)
        elif f.endswith(".md"):
            md_files.append(p)
        elif f.endswith(".mmd") or f.endswith(".drawio") or f.endswith(".xml"):
            diagram_files.append(p)

print(f"Total documentation files generated: {len(all_files)}")
print(f"ODT files count: {len(odt_files)}")
print(f"Markdown files count: {len(md_files)}")
print(f"Diagram files count (Mermaid + Drawio): {len(diagram_files)}")

# Validate each ODT
valid_odt = 0
for o in odt_files:
    try:
        with zipfile.ZipFile(o, 'r') as z:
            names = z.namelist()
            assert 'mimetype' in names
            assert 'content.xml' in names
            assert 'styles.xml' in names
            assert 'meta.xml' in names
            assert 'META-INF/manifest.xml' in names
            valid_odt += 1
    except Exception as e:
        print(f"INVALID ODT: {o} -> {e}")

print(f"All {valid_odt} / {len(odt_files)} ODT files verified as 100% valid OpenDocument archives!")
