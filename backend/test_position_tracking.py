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
        tracker.update(later, 100, 100, 3)
        self.assertNotEqual(later[0]["trackId"], first[0]["trackId"])

    def test_recovers_id_after_occlusion_using_prediction(self):
        tracker = PositionTracker()
        first = [person(10)]
        tracker.update(first, 100, 100, 0)
        second = [person(16)]
        tracker.update(second, 100, 100, 0.3)
        tracker.update([], 100, 100, 0.8)
        returned = [person(40)]
        tracker.update(returned, 100, 100, 1.5)
        self.assertEqual(returned[0]["trackId"], first[0]["trackId"])
        self.assertEqual(returned[0]["motion"], "moving")

    def test_prediction_preserves_ids_when_paths_cross(self):
        tracker = PositionTracker()
        first = [person(20), person(50)]
        tracker.update(first, 100, 100, 0)
        tracker.update([person(26), person(44)], 100, 100, 0.3)
        tracker.update([], 100, 100, 0.5)
        crossed = [person(38), person(32)]
        tracker.update(crossed, 100, 100, 0.9)
        self.assertEqual(crossed[0]["trackId"], first[0]["trackId"])
        self.assertEqual(crossed[1]["trackId"], first[1]["trackId"])

    def test_expired_track_is_not_recovered(self):
        tracker = PositionTracker()
        first = [person(20)]
        tracker.update(first, 100, 100, 0)
        returned = [person(20)]
        tracker.update(returned, 100, 100, 2.6)
        self.assertNotEqual(returned[0]["trackId"], first[0]["trackId"])

    def test_velocity_at_high_frame_rate(self):
        tracker = PositionTracker()
        for frame in range(21):
            tracker.update([person(10 + frame)], 100, 100, frame * 0.01)
        track = next(iter(tracker.tracks.values()))
        self.assertGreater(track["velocity"][0], 0)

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
