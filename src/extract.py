"""Plain text from uploaded documents. Uploads are untrusted and never written to disk.

Anything a person might not notice but an AI reading the file would (table cells, headers, footers,
hidden HTML, HTML comments) is kept, so the scanner and the rules judge the same text the agent reads."""
import codecs
import io
import re
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser

TEXT_TYPES = {".txt", ".md", ".csv"}
BOMS = [(codecs.BOM_UTF32_LE, "utf-32"), (codecs.BOM_UTF32_BE, "utf-32"), (codecs.BOM_UTF8, "utf-8-sig"),
        (codecs.BOM_UTF16_LE, "utf-16"), (codecs.BOM_UTF16_BE, "utf-16")]  # UTF-32 first: its BOM starts like UTF-16's


class Unsupported(ValueError):
    """The file type cannot be read."""


def decode_text(data: bytes) -> str:
    """UTF-8, UTF-16/32 with a byte-order mark, or else Windows "ANSI" (cp1252)."""
    for bom, encoding in BOMS:
        if data.startswith(bom):
            return data.decode(encoding, errors="replace")
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


BLOCK_TAGS = {"p", "div", "br", "li", "tr", "td", "th", "table", "section", "article", "header", "footer",
              "blockquote", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "title"}


class _HTMLText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self._skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._skip += 1
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._skip = max(0, self._skip - 1)
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)

    def handle_comment(self, data):  # invisible in a browser, but an AI reading the source sees it
        self.parts.append(f"\n{data.strip()}\n")


def html_to_text(html: str) -> str:
    p = _HTMLText()
    p.feed(html)
    p.close()
    lines = [re.sub(r"[ \t\r\f\v]+", " ", line).strip() for line in "".join(p.parts).split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def eml_text(data: bytes) -> str:
    msg = BytesParser(policy=policy.default).parsebytes(data)
    body = msg.get_body(preferencelist=("plain", "html"))
    content = ""
    if body is not None:
        content = body.get_content()
        if body.get_content_type() == "text/html":
            content = html_to_text(content)
    header = "\n".join(f"{h}: {msg[h]}" for h in ("Subject", "From", "To") if msg[h])
    return f"{header}\n\n{content}"


MC_FALLBACK = "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback"
DOCX_PARTS = {"header", "footer", "footnotes", "endnotes", "comments"}


def docx_text(data: bytes) -> str:
    """Every paragraph in reading order (body, tables, text boxes), then headers, footers, notes and comments."""
    from docx import Document
    from docx.oxml.ns import qn
    from docx.oxml.parser import parse_xml

    def paragraphs(root):
        for p in root.iter(qn("w:p")):
            if any(a.tag == MC_FALLBACK for a in p.iterancestors()):  # duplicate copy for old Word versions
                continue
            text = "".join(t.text or "" for t in p.iter(qn("w:t")))
            if text.strip():
                yield text

    doc = Document(io.BytesIO(data))
    out = list(paragraphs(doc.element.body))
    for rel in doc.part.rels.values():
        if rel.is_external or rel.reltype.rsplit("/", 1)[-1] not in DOCX_PARTS:
            continue
        part = rel.target_part
        out += paragraphs(part.element if hasattr(part, "element") else parse_xml(part.blob))
    return "\n".join(out)


def pdf_text(data: bytes) -> str:
    from pypdf import PdfReader

    return "\n\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages)


def extract_text(name: str, data: bytes) -> str:
    ext = name[name.rfind("."):].lower() if "." in name else ""
    if ext in TEXT_TYPES:
        return decode_text(data)
    if ext == ".eml":
        return eml_text(data)
    if ext == ".pdf":
        return pdf_text(data)
    if ext == ".docx":
        return docx_text(data)
    raise Unsupported(ext)
