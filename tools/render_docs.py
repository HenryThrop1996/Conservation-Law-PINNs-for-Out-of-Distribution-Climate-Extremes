#!/usr/bin/env python
"""
render_docs.py -- turns the Markdown documents into the static HTML pages that GitHub Pages serves.

    python tools/render_docs.py

    paper/manuscript.md     -> paper/index.html
    article/article.md      -> article/index.html
    study/locked_spec.md    -> study/locked_spec.html
    README.md               -> guide/index.html

The Markdown files are the source; edit those and re-run. Needs the `markdown` package only.
"""
import os
import re

import markdown

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# source, output, page title, key of the navigation entry, wide layout
DOCS = [
    ("paper/manuscript.md", "paper/index.html", "Manuscript", "paper", False),
    ("article/article.md", "article/index.html", "Article", "article", False),
    ("study/locked_spec.md", "study/locked_spec.html", "Locked specification", "spec", True),
    ("README.md", "guide/index.html", "Repository guide", "guide", True),
]
NAV = [("explorer", "Explorer", "index.html"), ("paper", "Manuscript", "paper/index.html"),
       ("article", "Article", "article/index.html"), ("spec", "Locked specification", "study/locked_spec.html"),
       ("guide", "Repository guide", "guide/index.html")]
# links between the Markdown sources are pointed at their rendered pages
RENDERED = {"paper/manuscript.md": "paper/index.html", "article/article.md": "article/index.html",
            "study/locked_spec.md": "study/locked_spec.html", "README.md": "guide/index.html"}

PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="stylesheet" href="{up}site/doc.css">
</head>
<body>
<header class="top"><div>{nav}</div></header>
<main{cls}>
{body}
</main>
<footer>Rendered from <code>{src}</code> by <code>tools/render_docs.py</code>. Data: ERA5, Copernicus Climate Change Service.</footer>
</body>
</html>
"""


def relink(html, src, out):
    """Rewrite relative links so they work from the output location and point at rendered pages."""
    sdir, odir = os.path.dirname(src), os.path.dirname(out)

    def fix(m):
        attr, url = m.group(1), m.group(2)
        if re.match(r"^([a-z]+:|#|//)", url):
            return m.group(0)
        path, _, frag = url.partition("#")
        target = os.path.normpath(os.path.join(sdir, path))           # relative to the repository root
        target = RENDERED.get(target.replace(os.sep, "/"), target)
        rel = os.path.relpath(target, odir or ".").replace(os.sep, "/")
        if path.endswith("/") and not rel.endswith("/"):
            rel += "/"
        return f'{attr}="{rel}{"#" + frag if frag else ""}"'

    return re.sub(r'\b(href|src)="([^"]+)"', fix, html)


def main():
    for src, out, title, key, wide in DOCS:
        text = open(os.path.join(ROOT, src), encoding="utf-8").read()
        md = markdown.Markdown(extensions=["tables", "fenced_code", "sane_lists", "toc"])
        body = md.convert(text)
        body = body.replace("<table>", '<div class="tablewrap"><table>').replace("</table>", "</table></div>")
        body = relink(body, src, out)
        h1 = re.search(r"<h1[^>]*>(.*?)</h1>", body, re.S)
        full = re.sub(r"<[^>]+>", "", h1.group(1)).strip() if h1 else title
        up = os.path.relpath(ROOT, os.path.dirname(os.path.join(ROOT, out))).replace(os.sep, "/") + "/"
        up = "" if up == "./" else up
        nav = "".join(f'<a href="{up}{href}"{" aria-current=page" if k == key else ""}>{name}</a>' for k, name, href in NAV)
        html = PAGE.format(title=full, up=up, nav=nav, body=body, src=src, cls=' class="wide"' if wide else "")
        os.makedirs(os.path.dirname(os.path.join(ROOT, out)), exist_ok=True)
        with open(os.path.join(ROOT, out), "w", encoding="utf-8") as fh:
            fh.write(html)
        print(f"{src:24s} -> {out:26s} {len(html) / 1e3:6.1f} kB")


if __name__ == "__main__":
    main()
