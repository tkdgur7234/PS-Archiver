# Copyright (c) 2026 Sanghyeok Park (tkdgur7234) - PS-Archiver
# Licensed under the MIT License.

import os
import re
import subprocess
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import quote, unquote

kst = timezone(timedelta(hours=9))
today = datetime.now(kst).strftime("%Y-%m-%d")

PLATFORMS = {
    "baekjoon": {
        "name": "BAEKJOON",
        "color": "0076C0",
        "logo": "",
        "doc": "docs/BAEKJOON.md",
        "badge": "[![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net)",
    },
    "programmers": {
        "name": "PROGRAMMERS",
        "color": "1E2B37",
        "logo": "",
        "doc": "docs/PROGRAMMERS.md",
        "badge": "[![Programmers](https://img.shields.io/badge/Programmers-1E2B37?style=flat-square)](https://school.programmers.co.kr)",
    },
    "swea": {
        "name": "SWEA",
        "color": "0057B8",
        "logo": "",
        "doc": "docs/SWEA.md",
        "badge": "[![SWEA](https://img.shields.io/badge/SWEA-0057B8?style=flat-square)](https://swexpertacademy.com)",
    },
    "leetcode": {
        "name": "LEETCODE",
        "color": "FFA116",
        "logo": "&logo=leetcode&logoColor=white",
        "doc": "docs/LEETCODE.md",
        "badge": "[![LeetCode](https://img.shields.io/badge/LeetCode-FFA116?style=flat-square&logo=leetcode&logoColor=white)](https://leetcode.com)",
    },
}

EXT_LANG_MAP = {
    ".py": "Python",
    ".cpp": "C++",
    ".c": "C",
    ".java": "Java",
    ".js": "JavaScript",
    ".ts": "TypeScript",
    ".kt": "Kotlin",
    ".swift": "Swift",
    ".go": "Go",
    ".rs": "Rust",
    ".cs": "C#",
}

RECENT_LIMIT = 10
ZERO_SHA = "0000000000000000000000000000000000000000"


def encode_path(parts: list[str]) -> str:
    return "/".join(quote(p, safe="") for p in parts)


def decode_path(encoded_rel: str) -> list[str]:
    return [unquote(p) for p in encoded_rel.split("/")]


def format_level(platform: str, raw_level: str) -> str:
    if platform == "programmers":
        m = re.search(r"(\d+)", raw_level)
        return f"Lv. {m.group(1)}" if m else raw_level
    if platform == "swea":
        return raw_level.upper()
    return raw_level.capitalize()


def extract_level_from_header(file_path: str) -> Optional[str]:
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            for _ in range(15):
                line = f.readline()
                if not line:
                    break
                m = re.search(r"-\s*난이도\s*:\s*(.*)", line)
                if m:
                    level = m.group(1).strip()
                    return level if level else None
    except Exception:
        pass
    return None


def resolve_level(platform: str, raw_level: str, file_path: str) -> str:
    if platform == "baekjoon":
        header_level = extract_level_from_header(file_path)
        if header_level:
            return header_level
    return format_level(platform, raw_level)


def get_changed_files() -> set[str]:
    before_sha = os.environ.get("BEFORE_SHA", "").strip()
    target_sha = os.environ.get("TARGET_SHA", "HEAD").strip() or "HEAD"

    try:
        if before_sha and before_sha != ZERO_SHA:
            cmd = [
                "git",
                "-c",
                "core.quotepath=false",
                "diff",
                "--name-only",
                "--diff-filter=AM",
                before_sha,
                target_sha,
            ]
        else:
            cmd = [
                "git",
                "-c",
                "core.quotepath=false",
                "diff-tree",
                "--no-commit-id",
                "--name-only",
                "-r",
                "--diff-filter=AM",
                target_sha,
            ]
        out = subprocess.check_output(cmd).decode("utf-8").splitlines()
        return set(out)
    except Exception:
        return set()


def parse_existing_rows(path: str) -> list[dict]:
    """기존 docs/ALL.md의 이력을 파싱하되, 디스크에서 삭제된 파일의 깨진 링크는 자동 제외"""
    rows = []
    if not os.path.exists(path):
        return rows

    with open(path, "r", encoding="utf-8") as f:
        lines = f.read().splitlines()

    order = 0
    for line in lines:
        if (
            not line.startswith("|")
            or line.startswith("| 날짜")
            or line.startswith("| :---:")
        ):
            continue
        cols = [c.strip() for c in line.split("|")]
        if len(cols) < 6:
            continue
        date_str = cols[1]
        problem_col = cols[4]
        lang_str = cols[5]

        m = re.search(r"\]\(\.\./([^)]+)\)", problem_col)
        if not m:
            continue

        raw_encoded = m.group(1)
        decoded_parts = decode_path(raw_encoded)
        if len(decoded_parts) != 3 or decoded_parts[0] not in PLATFORMS:
            continue

        disk_path = os.path.join(*decoded_parts)
        if not os.path.exists(disk_path):
            continue

        plat_key, raw_level, dec_filename = decoded_parts
        title_no_ext, ext = os.path.splitext(dec_filename)
        if ext not in EXT_LANG_MAP:
            continue

        normalized_encoded = encode_path(decoded_parts)
        stars = problem_col.count("⭐")

        rows.append(
            {
                "platform": plat_key,
                "badge": PLATFORMS[plat_key]["badge"],
                "level": resolve_level(plat_key, raw_level, disk_path),
                "title": title_no_ext,
                "encoded_path": normalized_encoded,
                "language": lang_str,
                "date": date_str,
                "stars": stars,
                "order": order,
            }
        )
        order += 1
    return rows


def extract_date_from_header(file_path: str) -> str:
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            for _ in range(10):
                line = f.readline()
                if not line:
                    break
                m = re.search(r"풀이 날짜:\s*(\d{4}-\d{2}-\d{2})", line)
                if m:
                    return m.group(1)
    except Exception:
        pass
    return today


def main():
    os.makedirs("docs", exist_ok=True)
    changed_files = get_changed_files()

    # 1. 기존 아카이브 이력 로드
    history_rows = parse_existing_rows("docs/ALL.md")
    recorded_paths = {r["encoded_path"] for r in history_rows}

    # 2. 아카이브에 아직 없는 기존 파일 초기 등록
    for plat_key, meta in PLATFORMS.items():
        if not os.path.exists(plat_key):
            continue
        for root, _, files in os.walk(plat_key):
            for fname in files:
                full_path = os.path.join(root, fname).replace("\\", "/")
                parts = full_path.split("/")
                if len(parts) != 3:
                    continue
                _, raw_level, filename = parts
                title_no_ext, ext = os.path.splitext(filename)
                if ext not in EXT_LANG_MAP:
                    continue

                encoded = encode_path(parts)
                if encoded not in recorded_paths and full_path not in changed_files:
                    item_date = extract_date_from_header(full_path)
                    history_rows.append(
                        {
                            "platform": plat_key,
                            "badge": meta["badge"],
                            "level": resolve_level(plat_key, raw_level, full_path),
                            "title": title_no_ext,
                            "encoded_path": encoded,
                            "language": EXT_LANG_MAP[ext],
                            "date": item_date,
                            "stars": 0,
                            "order": len(history_rows),
                        }
                    )
                    recorded_paths.add(encoded)

    # 3. 이번 푸시에서 추가/수정된 파일 처리
    for full_path in sorted(changed_files):
        if not os.path.exists(full_path):
            continue
        parts = full_path.split("/")
        if len(parts) != 3 or parts[0] not in PLATFORMS:
            continue
        plat_key, raw_level, filename = parts
        title_no_ext, ext = os.path.splitext(filename)
        if ext not in EXT_LANG_MAP:
            continue

        encoded = encode_path(parts)
        same_problem_rows = [r for r in history_rows if r["encoded_path"] == encoded]
        today_existing = next(
            (r for r in same_problem_rows if r["date"] == today), None
        )

        if today_existing:
            today_existing["level"] = resolve_level(plat_key, raw_level, full_path)
            today_existing["language"] = EXT_LANG_MAP[ext]
            today_existing["order"] = -1
        else:
            prev_count = len(same_problem_rows)
            history_rows.append(
                {
                    "platform": plat_key,
                    "badge": PLATFORMS[plat_key]["badge"],
                    "level": resolve_level(plat_key, raw_level, full_path),
                    "title": title_no_ext,
                    "encoded_path": encoded,
                    "language": EXT_LANG_MAP[ext],
                    "date": today,
                    "stars": prev_count,
                    "order": -1,
                }
            )

    # 4. 최신순 정렬
    history_rows.sort(key=lambda x: (-int(x["date"].replace("-", "")), x["order"]))
    for idx, r in enumerate(history_rows):
        r["order"] = idx

    total_solves = len(history_rows)
    unique_total = len({r["encoded_path"] for r in history_rows})

    # 5. docs/ALL.md 작성
    all_lines = [
        f"### 전체 풀이 기록 · {unique_total}문제 (총 {total_solves}회 풀이)",
        "",
        "[← 메인으로 돌아가기](../README.md)",
        "",
        "| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |",
        "| :---: | :---: | :---: | :--- | :---: |",
    ]
    for it in history_rows:
        star_str = f" {'⭐' * it['stars']}" if it["stars"] > 0 else ""
        link = f"[{it['title']}{star_str}](../{it['encoded_path']})"
        all_lines.append(
            f"| {it['date']} | {it['badge']} | {it['level']} | {link} | {it['language']} |"
        )

    with open("docs/ALL.md", "w", encoding="utf-8") as f:
        f.write("\n".join(all_lines).strip() + "\n")

    # 6. 플랫폼별 docs/{PLATFORM}.md 작성
    plat_stats = {}
    for plat_key, meta in PLATFORMS.items():
        plat_items = [it for it in history_rows if it["platform"] == plat_key]
        u_cnt = len({it["encoded_path"] for it in plat_items})
        t_cnt = len(plat_items)
        plat_stats[plat_key] = (u_cnt, t_cnt)

        p_lines = [
            f"### {meta['badge']} · {u_cnt}문제 (총 {t_cnt}회 풀이)",
            "",
            "[← 메인으로 돌아가기](../README.md)",
            "",
            "| 날짜 | 난이도 | 문제 | 언어 |",
            "| :---: | :---: | :--- | :---: |",
        ]
        for it in plat_items:
            star_str = f" {'⭐' * it['stars']}" if it["stars"] > 0 else ""
            link = f"[{it['title']}{star_str}](../{it['encoded_path']})"
            p_lines.append(
                f"| {it['date']} | {it['level']} | {link} | {it['language']} |"
            )

        with open(meta["doc"], "w", encoding="utf-8") as f:
            f.write("\n".join(p_lines).strip() + "\n")

    # 7. 루트 README.md 작성
    recent_items = history_rows[:RECENT_LIMIT]

    def make_archive_badge(
        label: str, count: int, color: str, doc_path: str, logo: str = ""
    ) -> str:
        url = f"https://img.shields.io/badge/{label}-{count}-374151?style=for-the-badge&labelColor={color}{logo}"
        return f"[![{label}]({url})](./{doc_path})"

    archive_badges = " ".join(
        [
            make_archive_badge("ALL", unique_total, "111827", "docs/ALL.md"),
            make_archive_badge(
                "BAEKJOON",
                plat_stats["baekjoon"][0],
                PLATFORMS["baekjoon"]["color"],
                PLATFORMS["baekjoon"]["doc"],
            ),
            make_archive_badge(
                "PROGRAMMERS",
                plat_stats["programmers"][0],
                PLATFORMS["programmers"]["color"],
                PLATFORMS["programmers"]["doc"],
            ),
            make_archive_badge(
                "SWEA",
                plat_stats["swea"][0],
                PLATFORMS["swea"]["color"],
                PLATFORMS["swea"]["doc"],
            ),
            make_archive_badge(
                "LEETCODE",
                plat_stats["leetcode"][0],
                PLATFORMS["leetcode"]["color"],
                PLATFORMS["leetcode"]["doc"],
                PLATFORMS["leetcode"]["logo"],
            ),
        ]
    )

    is_origin_repo = os.environ.get("GITHUB_REPOSITORY", "") == "tkdgur7234/PS-Archiver"

    intro_lines = [
        "### PS-Archiver",
        "",
        "연동 및 자동 업로드 설정 방법은 [GUIDE.md](https://github.com/tkdgur7234/PS-Archiver/blob/main/GUIDE.md)를 참고하세요.  ",
    ]
    if is_origin_repo:
        intro_lines.append(
            "배포용 템플릿 저장소는 [ps-archiver-template/PS-Archiver](https://github.com/ps-archiver-template/PS-Archiver)에서 `Use this template`으로 바로 사용할 수 있습니다.  "
        )
    intro_lines.append(
        "다른 날짜에 동일 문제를 다시 풀이할 경우 기존 기록은 유지되며, 새 기록의 문제명 우측에 `⭐` 표시가 누적됩니다."
    )

    readme_lines = [
        "### PS-Archiver",
        "",
        "연동 및 자동 업로드 설정 방법은 [GUIDE.md](https://github.com/tkdgur7234/PS-Archiver/blob/main/GUIDE.md)를 참고하세요.  ",
        "다른 날짜에 동일 문제를 다시 풀이할 경우 기존 기록은 유지되며, 새 기록의 문제명 우측에 `⭐` 표시가 누적됩니다.",
        "",
        "<br>",
        "",
        "#### Archive",
        "",
        archive_badges,
        "",
        "<br>",
        "",
        f"#### 최근 풀이 기록 (최대 {RECENT_LIMIT}개)",
        "",
        "| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |",
        "| :---: | :---: | :---: | :--- | :---: |",
    ]

    for it in recent_items:
        star_str = f" {'⭐' * it['stars']}" if it["stars"] > 0 else ""
        link = f"[{it['title']}{star_str}](./{it['encoded_path']})"
        readme_lines.append(
            f"| {it['date']} | {it['badge']} | {it['level']} | {link} | {it['language']} |"
        )

    readme_lines.extend(
        [
            "",
            "<br>",
            "",
            "---",
            "",
            "<details>",
            "<summary><strong>System Architecture & Engineering Notes</strong></summary>",
            "",
            "<br>",
            "",
            "#### 1. 업로드와 문서 집계의 파이프라인 분리",
            "- **Browser (Violentmonkey):** 정답 판정 시 메타데이터 주석이 포함된 단일 소스 파일 1개만 GitHub Contents API로 커밋합니다.",
            "- **CI (GitHub Actions Reusable Workflow):** 문제 디렉터리(`baekjoon/`, `programmers/`, `swea/`, `leetcode/`) 변경을 감지해 루트 `README.md`(최근 10건 대시보드)와 `docs/*.md`(전체·플랫폼별 아카이브)를 일괄 재계산합니다.",
            "- 자동 업로드(BOJ·Programmers)와 수동 푸시(SWEA·LeetCode)가 동일한 집계 로직을 타며, 브라우저와 Actions가 같은 문서를 동시에 수정해 발생하는 Git 충돌을 구조적으로 차단했습니다.",
            "",
            "#### 2. 해결한 주요 예외 및 엣지 케이스",
            "- **연속 제출 시 동시성 충돌 방지:** 짧은 간격으로 여러 문제를 제출할 때 발생하는 `non-fast-forward` 푸시 실패를 Actions `concurrency` 직렬화와 푸시 직전 `git pull --rebase`로 방지했습니다.",
            "- **다중·병합 커밋 누락 방지:** 단일 `HEAD` 비교 대신 `github.event.before..HEAD` 범위를 조회해 여러 문제의 일괄 푸시나 병합 커밋에서도 변경 파일이 누락되지 않도록 처리했습니다.",
            "- **한글·특수문자 경로 파싱 오류 해결:** Git의 한글 경로 옥탈 이스케이프(`core.quotepath=false`)와 파일명 괄호 `()`로 인한 마크다운 링크 파싱 깨짐(`urllib.parse.quote/unquote`)을 보완했습니다.",
            "- **비동기 채점 상태 및 서브태스크 처리:** 백준 채점 현황의 CSS 클래스(`.result-ac`, `.result-pac`)와 오답 종료 키워드를 구분해, 서브태스크 만점은 집계하고 부분 점수·오답 시에는 불필요한 폴링 타이머를 즉시 종료합니다.",
            "- **이력 보존 및 깨진 링크 자가 정리:** 다른 날짜 재풀이 시 기존 기록을 덮어쓰지 않고 `⭐`를 누적하되 당일 중복 제출은 코드만 갱신하며, 파일이 삭제·이름 변경된 경우 디스크 실존 여부를 대조해 깨진 링크를 자동 정리합니다.",
            "",
            "</details>",
            "",
            "<br>",
            "",
            "#### Appendix",
            "",
            "- **Engine:** [tkdgur7234/PS-Archiver](https://github.com/tkdgur7234/PS-Archiver)",
            "- **Public Template:** [ps-archiver-template/PS-Archiver](https://github.com/ps-archiver-template/PS-Archiver)",
            "- **Author:** Sanghyeok Park ([@tkdgur7234](https://github.com/tkdgur7234))",
            "- **License:** MIT License",
        ]
    )

    with open("README.md", "w", encoding="utf-8") as f:
        f.write("\n".join(readme_lines).strip() + "\n")


if __name__ == "__main__":
    main()
