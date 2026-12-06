#!/usr/bin/env python3
"""Build the national Gaokao math evidence index from reviewed question mappings."""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CORPUS = (
    "https://github.com/TsubameHata/gaokao_math_corpus/"
    "blob/fb53cf48eeadf1520109f55a9852e9465ae1d6bd"
)
PAPERS = {
    "2020-I": "https://gaokao.eol.cn/shiti/zhenti/202007/t20200711_1737835.shtml",
    "2020-II": "https://gaokao.eol.cn/shiti/sx/202102/t20210222_2077788.shtml",
    "2021-I": None,
    "2021-II": "https://www.91apu.cn/shuxue/gkt/2021/2021xgk2/",
    "2022-I": None,
    "2022-II": None,
    "2023-I": None,
    "2023-II": None,
    "2024-I": None,
    "2024-II": None,
    "2025-I": "https://www.xuedaozhenti.com/papers/28",
    "2025-II": "https://www.xuedaozhenti.com/papers/29",
    "2026-I": "https://www.jhgk.cn/upload/file/20260608/1780886746084032608.pdf",
    "2026-II": "https://www.jhgk.cn/upload/file/20260608/1780886914684033564.pdf",
}
# Source question IDs were checked against the visible question numbers.
XUEDAO_FIRST_QUESTION_ID = {"2025-I": 1076, "2025-II": 1095}
JHGK_PAGE_LAST_NUMBERS = (5, 10, 16, 19)
JHGK_II_PAGE_LAST_NUMBERS = (5, 11, 16, 19)
# 2021-II #12 concerns binary representation, which has no matching graph topic.
UNMAPPED = {"2021-II": {12}}
# Original numbering and maximum points per section or question.
# 2020: China Education Online source paper and answer sheets.
# 2021–2024: the pinned corpus config/paper_schemes and 2021-II paper.
# 2025–2026: the scoring sections and explicit problem maxima of the cited papers.
LEGACY = (
    (1, 8, 5, "单选题"),
    (9, 12, 5, "多选题"),
    (13, 16, 5, "填空题"),
    (17, 17, 10, "解答题"),
    (18, 22, 12, "解答题"),
)
CURRENT = (
    (1, 8, 5, "单选题"),
    (9, 11, 6, "多选题"),
    (12, 14, 5, "填空题"),
    (15, 15, 13, "解答题"),
    (16, 17, 15, "解答题"),
    (18, 19, 17, "解答题"),
)


def load_mappings():
    with (ROOT / "data/topics.json").open(encoding="utf-8") as stream:
        topics = json.load(stream)
    known = {
        topic["id"] for topic in topics
        if topic.get("subject", "math") == "math" and topic["id"].startswith("cnm_")
    }
    tags = defaultdict(dict)
    path = Path(__file__).with_name("gaokao-math-topics.tsv")
    with path.open(encoding="utf-8", newline="") as stream:
        next(stream)
        for key, number, topic_ids in csv.reader(stream, delimiter="\t"):
            number = int(number)
            ids = topic_ids.split(",")
            if key not in PAPERS or number in tags[key]:
                raise ValueError(f"Unknown paper or duplicate question {key} #{number}")
            if set(ids) - known or len(ids) != len(set(ids)):
                raise ValueError(f"Unknown or repeated topic in {key} #{number}: {ids}")
            tags[key][number] = sorted(ids)
    return tags


def build_index():
    tags = load_mappings()
    papers, items = [], []
    for key, external_url in PAPERS.items():
        year_text, volume = key.split("-")
        year = int(year_text)
        volume_number, numeral = (1, "Ⅰ") if volume == "I" else (2, "Ⅱ")
        paper_id = f"gk{year}new{volume_number}math"
        if year >= 2025:
            label = f"全国{'一' if volume == 'I' else '二'}卷"
        elif year >= 2023:
            label = f"新课标全国{numeral}卷"
        else:
            label = f"新高考全国{numeral}卷"
        series = f"新高考全国{numeral}卷（{'22' if year < 2024 else '19'}题制）"
        folder = f"{CORPUS}/corpus/papers/{year}/{volume}"
        source = external_url or f"{folder}/paper.yml"

        scheme = LEGACY if year < 2024 else CURRENT
        scoring = {
            number: (points, kind)
            for start, end, points, kind in scheme
            for number in range(start, end + 1)
        }
        total = 150
        if list(scoring) != list(range(1, scheme[-1][1] + 1)):
            raise ValueError(f"Unexpected scoring sequence for {key}")
        if sum(points for points, _ in scoring.values()) != total:
            raise ValueError(f"Unexpected scoring total for {key}")
        if set(tags[key]) != set(scoring) - UNMAPPED.get(key, set()):
            raise ValueError(f"Unexpected topic mapping coverage for {key}")

        papers.append(dict(id=paper_id, year=year, label=label, subject="math",
                           total=total, source=source, series=series))
        for number, topics in sorted(tags[key].items()):
            points, kind = scoring[number]
            item = dict(paper=paper_id, number=number, points=points, topics=topics, kind=kind)
            if not external_url:
                item["source"] = f"{folder}/items/{number:02d}.md"
            elif key == "2020-I":
                item["source"] = "https://zy.21cnjy.com/7715058"
            elif key == "2020-II":
                item["source"] = "https://gaokao.eol.cn/shiti/zhenti/202206/t20220602_2229840.shtml"
            elif key == "2021-II":
                item["source"] = f"{source}2022-04-29/{33156 + number}.html"
            elif key in XUEDAO_FIRST_QUESTION_ID:
                anchor = XUEDAO_FIRST_QUESTION_ID[key] + number - 1
                item["source"] = f"{source}#question-{anchor}"
            elif year == 2026:
                page_ends = JHGK_PAGE_LAST_NUMBERS if volume == "I" else JHGK_II_PAGE_LAST_NUMBERS
                page = next(page for page, end in enumerate(page_ends, 1) if number <= end)
                item["source"] = f"{source}#page={page}"
            items.append(item)
    return dict(papers=papers, items=items)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check that the index is up to date.")
    args = parser.parse_args()
    index = build_index()
    output = ROOT / "data/exam-evidence-gaokao.json"
    content = json.dumps(index, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if not output.exists() or output.read_text(encoding="utf-8") != content:
            parser.exit(1, f"{output} needs regeneration\n")
    else:
        output.write_text(content, encoding="utf-8")
    coverage = Counter(topic for item in index["items"] for topic in item["topics"])
    print(f'{len(index["papers"])} papers, {len(index["items"])} questions, {len(coverage)} topic IDs')


if __name__ == "__main__":
    main()
