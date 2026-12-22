import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock


def load_sync_ps_module():
    script_path = (
        Path(__file__).resolve().parent.parent / ".github" / "scripts" / "sync_ps.py"
    )
    spec = importlib.util.spec_from_file_location("sync_ps", script_path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


sync_ps = load_sync_ps_module()


class TestExtractLevelFromHeader(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)

    def tearDown(self):
        self.tmpdir.cleanup()

    def test_extracts_detailed_tier_from_python_header(self):
        file_path = self.root / "1157. 단어 공부.py"
        file_path.write_text(
            "# ==============================================================================\n"
            "# [Bronze 1] 1157. 단어 공부\n"
            "# - 플랫폼: Baekjoon\n"
            "# - 난이도: Bronze 1\n"
            "# - 풀이 날짜: 2026-12-22 17:43\n"
            "# ==============================================================================\n"
            "print('hello')\n",
            encoding="utf-8",
        )
        self.assertEqual(sync_ps.extract_level_from_header(str(file_path)), "Bronze 1")

    def test_extracts_detailed_tier_from_cpp_header_with_whitespace(self):
        file_path = self.root / "1000. A+B.cpp"
        file_path.write_text(
            "// ==============================================================================\n"
            "// - 플랫폼: Baekjoon\n"
            "// - 난이도:   Gold 5   \n"
            "// ==============================================================================\n",
            encoding="utf-8",
        )
        self.assertEqual(sync_ps.extract_level_from_header(str(file_path)), "Gold 5")

    def test_returns_none_when_level_value_is_empty(self):
        file_path = self.root / "empty_level.py"
        file_path.write_text(
            "# - 플랫폼: Baekjoon\n"
            "# - 난이도:    \n"
            "# - 풀이 날짜: 2026-12-22 17:43\n",
            encoding="utf-8",
        )
        self.assertIsNone(sync_ps.extract_level_from_header(str(file_path)))

    def test_returns_none_when_header_has_no_level_comment(self):
        file_path = self.root / "no_header.py"
        file_path.write_text("a, b = map(int, input().split())\nprint(a + b)\n", encoding="utf-8")
        self.assertIsNone(sync_ps.extract_level_from_header(str(file_path)))

    def test_returns_none_when_file_does_not_exist(self):
        missing = self.root / "nonexistent.py"
        self.assertIsNone(sync_ps.extract_level_from_header(str(missing)))


class TestResolveLevel(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)

    def tearDown(self):
        self.tmpdir.cleanup()

    def test_baekjoon_prefers_header_tier_over_folder(self):
        file_path = self.root / "1157. 단어 공부.py"
        file_path.write_text("# - 난이도: Bronze 1\n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("baekjoon", "bronze", str(file_path)),
            "Bronze 1",
        )

    def test_baekjoon_falls_back_to_folder_when_header_missing_or_empty(self):
        no_comment = self.root / "no_comment.py"
        no_comment.write_text("print(1)\n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("baekjoon", "bronze", str(no_comment)),
            "Bronze",
        )

        empty_comment = self.root / "empty_comment.py"
        empty_comment.write_text("# - 난이도:   \n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("baekjoon", "silver", str(empty_comment)),
            "Silver",
        )

        missing = self.root / "missing.py"
        self.assertEqual(
            sync_ps.resolve_level("baekjoon", "gold", str(missing)),
            "Gold",
        )

    def test_programmers_and_swea_keep_existing_behavior(self):
        prog_file = self.root / "181871. 문제.py"
        prog_file.write_text("# - 난이도: Bronze 1\n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("programmers", "lv1", str(prog_file)),
            "Lv. 1",
        )
        self.assertEqual(
            sync_ps.resolve_level("programmers", "lv0", str(prog_file)),
            "Lv. 0",
        )

        swea_file = self.root / "2001. 파리 퇴치.py"
        swea_file.write_text("# - 난이도: Silver 3\n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("swea", "d2", str(swea_file)),
            "D2",
        )

        lc_file = self.root / "1. Two Sum.py"
        lc_file.write_text("# - 난이도: Gold 1\n", encoding="utf-8")
        self.assertEqual(
            sync_ps.resolve_level("leetcode", "medium", str(lc_file)),
            "Medium",
        )


class TestArchiveSyncWorkflow(unittest.TestCase):
    def setUp(self):
        self.orig_cwd = os.getcwd()
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(self.orig_cwd)
        self.tmpdir.cleanup()

    def _create_solution(self, rel_path: str, content: str) -> str:
        path = self.root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return rel_path

    def test_parse_existing_rows_removes_broken_links_and_resolves_baekjoon_tier(self):
        valid_rel = self._create_solution(
            "baekjoon/bronze/1157. 단어 공부.py",
            "# - 플랫폼: Baekjoon\n"
            "# - 난이도: Bronze 1\n"
            "# - 풀이 날짜: 2026-12-22 17:43\n",
        )
        valid_enc = sync_ps.encode_path(valid_rel.split("/"))
        broken_enc = sync_ps.encode_path(["baekjoon", "silver", "9999. 삭제된 문제.py"])

        docs_dir = self.root / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        all_md = docs_dir / "ALL.md"
        all_md.write_text(
            "### 전체 풀이 기록 · 2문제 (총 2회 풀이)\n\n"
            "[← 메인으로 돌아가기](../README.md)\n\n"
            "| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |\n"
            "| :---: | :---: | :---: | :--- | :---: |\n"
            f"| 2026-12-22 | {sync_ps.PLATFORMS['baekjoon']['badge']} | Bronze | [1157. 단어 공부](../{valid_enc}) | Python |\n"
            f"| 2026-12-20 | {sync_ps.PLATFORMS['baekjoon']['badge']} | Silver | [9999. 삭제된 문제](../{broken_enc}) | Python |\n",
            encoding="utf-8",
        )

        rows = sync_ps.parse_existing_rows("docs/ALL.md")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "1157. 단어 공부")
        self.assertEqual(rows[0]["level"], "Bronze 1")
        self.assertEqual(rows[0]["date"], "2026-12-22")

    def test_main_cleans_broken_links_and_preserves_table_format(self):
        boj_detailed = self._create_solution(
            "baekjoon/bronze/1157. 단어 공부.py",
            "# - 플랫폼: Baekjoon\n"
            "# - 난이도: Bronze 1\n"
            "# - 풀이 날짜: 2026-12-22 17:43\n",
        )
        boj_fallback = self._create_solution(
            "baekjoon/silver/1003. 피보나치 함수.py",
            "print('no header')\n",
        )
        prog_file = self._create_solution(
            "programmers/lv1/12906. 같은 숫자는 싫어.py",
            "# - 풀이 날짜: 2026-12-21 10:00\n",
        )
        swea_file = self._create_solution(
            "swea/d2/2001. 파리 퇴치.py",
            "# - 풀이 날짜: 2026-12-20 10:00\n",
        )

        broken_enc = sync_ps.encode_path(["baekjoon", "gold", "1234. 사라진 파일.py"])
        (self.root / "docs").mkdir(parents=True, exist_ok=True)
        (self.root / "docs" / "ALL.md").write_text(
            "### 전체 풀이 기록 · 1문제 (총 1회 풀이)\n\n"
            "[← 메인으로 돌아가기](../README.md)\n\n"
            "| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |\n"
            "| :---: | :---: | :---: | :--- | :---: |\n"
            f"| 2026-12-10 | {sync_ps.PLATFORMS['baekjoon']['badge']} | Gold | [1234. 사라진 파일](../{broken_enc}) | Python |\n",
            encoding="utf-8",
        )

        with (
            mock.patch.object(sync_ps, "today", "2026-12-22"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_detailed}),
        ):
            sync_ps.main()

        all_content = (self.root / "docs" / "ALL.md").read_text(encoding="utf-8")
        boj_content = (self.root / "docs" / "BAEKJOON.md").read_text(encoding="utf-8")
        readme_content = (self.root / "README.md").read_text(encoding="utf-8")

        # Broken link removed
        self.assertNotIn("1234. 사라진 파일", all_content)
        self.assertNotIn("1234. 사라진 파일", boj_content)
        self.assertNotIn("1234. 사라진 파일", readme_content)

        # Table header columns strictly preserved
        self.assertIn("| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |", all_content)
        self.assertIn("| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |", readme_content)
        self.assertIn("| 날짜 | 난이도 | 문제 | 언어 |", boj_content)

        # Detailed tier vs folder fallback vs other platforms
        self.assertIn("| Bronze 1 | [1157. 단어 공부](../baekjoon/bronze/", all_content)
        self.assertIn("| Silver | [1003. 피보나치 함수](../baekjoon/silver/", all_content)
        self.assertIn("| Lv. 1 | [12906. 같은 숫자는 싫어](../programmers/lv1/", all_content)
        self.assertIn("| D2 | [2001. 파리 퇴치](../swea/d2/", all_content)

        # Relative link prefix in README vs docs
        self.assertIn("[1157. 단어 공부](./baekjoon/bronze/", readme_content)
        self.assertIn("| 2026-12-22 | Bronze 1 | [1157. 단어 공부](../baekjoon/bronze/", boj_content)

        # Sanity check all created files registered (4 unique, 4 total)
        self.assertIn("4문제 (총 4회 풀이)", all_content)
        self.assertTrue((self.root / boj_fallback).exists())
        self.assertTrue((self.root / prog_file).exists())
        self.assertTrue((self.root / swea_file).exists())

    def test_main_same_day_resubmission_does_not_create_duplicate_row(self):
        boj_rel = self._create_solution(
            "baekjoon/bronze/1157. 단어 공부.py",
            "# - 난이도: Bronze 2\n# - 풀이 날짜: 2026-12-22 10:00\n",
        )

        # First submission on 2026-12-22
        with (
            mock.patch.object(sync_ps, "today", "2026-12-22"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_rel}),
        ):
            sync_ps.main()

        # Second submission on the same day with updated header tier
        self._create_solution(
            "baekjoon/bronze/1157. 단어 공부.py",
            "# - 난이도: Bronze 1\n# - 풀이 날짜: 2026-12-22 18:00\n",
        )
        with (
            mock.patch.object(sync_ps, "today", "2026-12-22"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_rel}),
        ):
            sync_ps.main()

        rows = sync_ps.parse_existing_rows("docs/ALL.md")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["date"], "2026-12-22")
        self.assertEqual(rows[0]["stars"], 0)
        self.assertEqual(rows[0]["level"], "Bronze 1")

        all_content = (self.root / "docs" / "ALL.md").read_text(encoding="utf-8")
        self.assertIn("1문제 (총 1회 풀이)", all_content)
        self.assertNotIn("⭐", all_content)

    def test_main_different_day_resubmission_accumulates_stars(self):
        boj_rel = self._create_solution(
            "baekjoon/bronze/1157. 단어 공부.py",
            "# - 난이도: Bronze 1\n# - 풀이 날짜: 2026-12-20 10:00\n",
        )

        # Day 1 solve
        with (
            mock.patch.object(sync_ps, "today", "2026-12-20"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_rel}),
        ):
            sync_ps.main()

        # Day 2 re-solve -> 1 star
        with (
            mock.patch.object(sync_ps, "today", "2026-12-21"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_rel}),
        ):
            sync_ps.main()

        # Day 3 re-solve -> 2 stars
        with (
            mock.patch.object(sync_ps, "today", "2026-12-22"),
            mock.patch.object(sync_ps, "get_changed_files", return_value={boj_rel}),
        ):
            sync_ps.main()

        rows = sync_ps.parse_existing_rows("docs/ALL.md")
        self.assertEqual(len(rows), 3)
        self.assertEqual([(r["date"], r["stars"], r["level"]) for r in rows], [
            ("2026-12-22", 2, "Bronze 1"),
            ("2026-12-21", 1, "Bronze 1"),
            ("2026-12-20", 0, "Bronze 1"),
        ])

        all_content = (self.root / "docs" / "ALL.md").read_text(encoding="utf-8")
        boj_content = (self.root / "docs" / "BAEKJOON.md").read_text(encoding="utf-8")
        readme_content = (self.root / "README.md").read_text(encoding="utf-8")

        self.assertIn("1문제 (총 3회 풀이)", all_content)
        self.assertIn("[1157. 단어 공부 ⭐⭐](../baekjoon/bronze/", all_content)
        self.assertIn("[1157. 단어 공부 ⭐](../baekjoon/bronze/", all_content)
        self.assertIn("[1157. 단어 공부](../baekjoon/bronze/", all_content)
        self.assertIn("[1157. 단어 공부 ⭐⭐](../baekjoon/bronze/", boj_content)
        self.assertIn("[1157. 단어 공부 ⭐⭐](./baekjoon/bronze/", readme_content)


if __name__ == "__main__":
    unittest.main()
