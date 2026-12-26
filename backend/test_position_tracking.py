import unittest

try:
    from .position_tracking import PositionTracker
    from .potential_jaywalking import TrackedRoadDetector
except ImportError:
    from position_tracking import PositionTracker
    from potential_jaywalking import TrackedRoadDetector


def person(x):
    return {"box": [x, 10, x + 10, 60], "confidence": 90}


class TrackingTests(unittest.TestCase):
    def test_motion_identity_and_expiry(self):
        tracker = PositionTracker()
        first = [person(20), person(70)]
        tracker.update(first, 100, 100, 0)
        self.assertEqual(first[0]["motion"], "unknown")
        second = [person(69), person(25)]
        tracker.update(second, 100, 100, 0.3)
        self.assertEqual(second[0]["trackId"], first[1]["trackId"])
        self.assertEqual(second[0]["motion"], "stationary")
        self.assertEqual(second[1]["motion"], "moving")
        later = [person(25)]
        tracker.update(later, 100, 100, 2)
        self.assertNotEqual(later[0]["trackId"], first[0]["trackId"])

    def test_tracked_road_requires_motion_and_deduplicates(self):
        detector = TrackedRoadDetector()
        area = {"x": 0.1, "y": 0.4, "width": 0.8, "height": 0.5}
        p = dict(person(20), trackId=1, motion="stationary")
        self.assertEqual(detector.update([p], area, 100, 100, 0), [])
        self.assertEqual(detector.update([p], area, 100, 100, 1), [])
        p["motion"] = "moving"
        self.assertEqual(len(detector.update([p], area, 100, 100, 1.1)), 1)
        self.assertEqual(detector.update([p], area, 100, 100, 1.5), [])
        detector.update([], area, 100, 100, 2.6)
        detector.update([p], area, 100, 100, 3)
        self.assertEqual(len(detector.update([p], area, 100, 100, 4)), 1)


if __name__ == "__main__":
    unittest.main()
