"""Build a private, relocatable site from the current working tree."""
import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("destination",type=Path)
parser.add_argument("--manual",type=Path, default=PROJECT/"docs/校区教务/校区教务操作手册.pdf")
args=parser.parse_args()
dest=args.destination.resolve()
dest.mkdir(parents=True,exist_ok=True)
if any(dest.iterdir()):
    sys.exit("Build destination must be empty")
web=dest/"web"
web.mkdir()
for folder in ("assets","children","diagnose","explore","finals","wrongbook","goods","v2"):
    shutil.copytree(PROJECT/folder,web/folder,ignore=shutil.ignore_patterns(".DS_Store","__pycache__","sponsor","stats.js","stats-config.js","pwa.js"))
for file in ("index.html","LICENSE"):
    shutil.copy2(PROJECT/file,web/file)
(web/"data").mkdir()
for f in ("report-exams.json","exam-evidence-jinan.json","exam-evidence-gaokao.json",
          "exam-evidence-gaokao-subjects.json","topics.json","dependencies.json","questions.json",
          "id-aliases.json","cn-curriculum-standards.json"):
    shutil.copy2(PROJECT/"data"/f,web/"data"/f)
shutil.copytree(PROJECT/"data/mappings",web/"data/mappings",ignore=shutil.ignore_patterns(".DS_Store"))
subprocess.run(["node",str(PROJECT/"scripts/gen-kp-pages.mjs"),"--local","--out",str(web)],check=True)
for f in ("sitemap.xml","robots.txt"):
    (web/f).unlink(missing_ok=True)
for file in web.rglob("*.html"):
    page=file.read_text()
    page=re.sub(r'<script\b[^>]*\bsrc="[^"]*/(?:stats(?:-config)?|pwa)\.js"[^>]*>\s*</script>',"",page,flags=re.I)
    page=re.sub(r'<link\b[^>]*\brel="(?:manifest|canonical)"[^>]*>',"",page,flags=re.I)
    page=re.sub(r'<meta\b[^>]*(?:og:|twitter:)[^>]*>',"",page,flags=re.I)
    page=re.sub(r'\b(href|src|action)="/(?!/)',r'\1="/diagnostics/',page)
    file.write_text(page)
shutil.copy2(HERE/"login.js",web/"login.js")
shutil.copy2(args.manual,web/"manual.pdf")
(web/"credits.txt").write_text("知识图谱、题库和诊断工具源自 cn-math-taxonomy（https://github.com/xiaoyang111222/cn-math-taxonomy）。原项目采用 CC BY-NC 4.0。本校区版本调整了界面、题型、诊断流程和登录接入。原许可见 LICENSE。\n")
for file in ("app.py","bank_bridge.py","bank_items.py","bank_search.py","siyue-diagnostics.service","nginx.conf"):
    shutil.copy2(HERE/file,dest/file)
wheel_dir=dest/"lib"
# Official PyPI wheel, zero third-party runtime dependencies.
subprocess.run([sys.executable,"-m","pip","install","--disable-pip-version-check","--no-deps","--no-compile",
                "--require-hashes","--target",str(wheel_dir),"-r",str(HERE/"requirements.txt")],check=True)

