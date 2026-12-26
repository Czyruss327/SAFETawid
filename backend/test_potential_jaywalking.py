import unittest

try:
    from .potential_jaywalking import PotentialJaywalkingDetector
except ImportError:
    from potential_jaywalking import PotentialJaywalkingDetector


class RoadDetectorTests(unittest.TestCase):
    area = {"x": 0.2, "y": 0.4, "width": 0.6, "height": 0.5}
    person = {"box": [40, 20, 60, 60], "confidence": 87.5}

    def setUp(self):
        self.detector = PotentialJaywalkingDetector()

    def update(self, time, people=None, area=None):
        return self.detector.update(
            [self.person] if people is None else people,
            self.area if area is None else area, 100, 100, time,
        )

    def test_dwell_and_duplicate_suppression(self):
        self.assertIsNone(self.update(0))
        self.assertIsNone(self.update(0.5))
        self.assertIsNotNone(self.update(1))
        self.assertIsNone(self.update(1.5))
        self.assertIsNone(self.update(2))

    def test_short_dropout_and_new_episode(self):
        self.update(0)
        self.update(0.5, [])
        self.assertIsNotNone(self.update(1))
        self.update(2.1, [])
        self.update(3)
        self.assertIsNotNone(self.update(4))

    def test_outside_disabled_and_changed_area(self):
        outside = {"box": [0, 0, 10, 20], "confidence": 90}
        self.assertIsNone(self.update(0, [outside]))
        self.assertIsNone(self.update(2))
        self.assertIsNone(self.detector.update([self.person], None, 100, 100, 3))
        self.assertIsNone(self.update(4))
        self.assertIsNone(self.update(5, area={"x": 0, "y": 0, "width": 1, "height": 1}))


if __name__ == "__main__":
    unittest.main()
