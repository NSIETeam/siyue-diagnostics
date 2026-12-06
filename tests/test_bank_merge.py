"""Exercise the wire format and the permission boundary of the live question sources."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

project = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(project/"deploy"/"production"))
import bank_search
from bank_bridge import BankForbidden
from bank_items import adapt

catalog_path = project/"data"/"topics.json"
row = dict(id="q17", subject="数学", stage="初中", type="选择题", stem="哪个是负数？\nA．−2  B．3",
           answer="A", tags=["正数与负数的概念"], reviewed=True, source="练习册第17题")


class TestMergedBank(unittest.TestCase):
    def test_mark_only_answerable_questions_with_exact_metadata(self):
        topics = bank_search.catalog(catalog_path)
        q = adapt(row, "platform", topics, "math")
        self.assertTrue(q["autoGrade"])
        self.assertEqual((q["options"], q["pointId"]), (["−2", "3"], "cnm_001"))
        for change in ({"answer":"C"}, {"answer":"AB"}, {"images":["image"]}, {"tags":[]}, {"reviewed":False}):
            self.assertFalse(adapt({**row, **change}, "platform", topics, "math")["autoGrade"])
        math_fill = {**row, "type":"填空题", "answer":"−√2"}
        self.assertFalse(adapt(math_fill,"platform",topics,"math")["autoGrade"])

    def test_material_scope_and_upstream_identity(self):
        topic = dict(q=["正数"], subject=["数学"], stage=["初中"])
        with patch("bank_search.bridge.shared", return_value=[row]) as shared, \
             patch("bank_search.bridge.materials", side_effect=BankForbidden()) as materials:
            result = bank_search.search("test-session",topic,catalog_path,{"math":"数学"})
        self.assertEqual(result["sources"]["materials"]["status"], "forbidden")
        self.assertEqual([q["sourceKey"] for q in result["items"]], ["platform"])
        self.assertEqual(shared.call_args.args[0], "test-session")
        self.assertEqual(materials.call_args.args[0], "test-session")

    def test_matching_ids_keep_different_provenance(self):
        material = dict(id=row["id"], text="资料题", subject="数学", grade="初一", sourceTitle="第一讲", label="例2")
        topics = bank_search.catalog(catalog_path)
        a, b = adapt(row,"platform",topics,"math"), adapt(material,"materials",topics,"math")
        self.assertNotEqual(a["id"], b["id"])
        self.assertIn("第一讲 · 例2", b["sourceRef"])
        self.assertFalse(b["autoGrade"])
        self.assertTrue(b["requiresOriginal"])


if __name__ == "__main__":
    unittest.main()
