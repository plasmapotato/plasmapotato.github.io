import json
import random
import unittest
from pathlib import Path

import glow

CASES = Path(__file__).parent.parent / "services/glow/fixtures/cases.json"


class GlowTest(unittest.TestCase):
    def test_agrees_with_the_shared_cases(self):
        for case in json.loads(CASES.read_text()):
            got = glow.late_better(tuple(case["early"]), tuple(case["late"]), 20_000)
            self.assertAlmostEqual(got, case["late_better"], places=5, msg=case)

    def test_finds_a_strong_preference_for_earlier(self):
        rng = random.Random(1)
        centres = glow.simulate(lambda d: 0.3 if d < 30 else 0.1, 1000, rng)
        self.assertEqual(centres[1], 25)

    def test_waits_for_enough_views(self):
        self.assertEqual(glow.next_centre(30, (0, 199), (199, 199)), 30)


if __name__ == "__main__":
    unittest.main()
