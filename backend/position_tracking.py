"""Lightweight, frame-to-frame person position tracking without appearance models."""
from collections import deque
from math import hypot, log


class PositionTracker:
    def __init__(self, max_gap=2.5, motion_window=0.6, min_motion_time=0.25,
                 motion_threshold=0.025, match_radius=0.15):
        self.max_gap = max_gap
        self.motion_window = motion_window
        self.min_motion_time = min_motion_time
        self.motion_threshold = motion_threshold
        self.match_radius = match_radius
        self.tracks = {}
        self.next_id = 1
        self.frame_size = None

    @staticmethod
    def predict(track, now):
        # Limit extrapolation as confidence in constant velocity decreases.
        horizon = min(max(0.0, now - track["seen"]), 1.5)
        return tuple(max(0.0, min(1.0, p + v * horizon))
                     for p, v in zip(track["point"], track["velocity"]))

    @staticmethod
    def box_size(person, width, height):
        x1, y1, x2, y2 = person["box"]
        return max(1e-6, (x2 - x1) / width), max(1e-6, (y2 - y1) / height)

    def reset(self):
        self.tracks.clear()
        self.frame_size = None

    def update(self, people, width, height, now):
        """Annotate detections in place with temporary IDs and motion estimates."""
        if width <= 0 or height <= 0:
            self.reset()
            return
        size = (width, height)
        if size != self.frame_size:
            self.reset()
            self.frame_size = size
        for track_id, track in list(self.tracks.items()):
            if now < track["seen"] or now - track["seen"] > self.max_gap:
                del self.tracks[track_id]

        points = [((p["box"][0] + p["box"][2]) / (2 * width),
                   p["box"][3] / height) for p in people]
        sizes = [self.box_size(p, width, height) for p in people]
        candidates = []
        for track_id, track in self.tracks.items():
            predicted = self.predict(track, now)
            age = now - track["seen"]
            # Widen the search modestly for a lost track.
            gate = self.match_radius + min(0.10, max(0.0, age - 0.25) * 0.05)
            for index, point in enumerate(points):
                distance = hypot(point[0] - predicted[0], point[1] - predicted[1])
                size_difference = sum(abs(log(a / b)) for a, b in zip(sizes[index], track["size"]))
                if distance <= gate and size_difference <= 2.2:
                    cost = distance + 0.025 * size_difference + 0.01 * age
                    candidates.append((cost, track_id, index))
        matches = {}
        used_ids = set()
        for _, track_id, index in sorted(candidates):
            if track_id not in used_ids and index not in matches:
                matches[index] = track_id
                used_ids.add(track_id)

        for index, (person, point) in enumerate(zip(people, points)):
            track_id = matches.get(index)
            if track_id is None:
                track_id = self.next_id
                self.next_id += 1
                self.tracks[track_id] = {"history": deque(maxlen=64), "velocity": (0.0, 0.0)}
            track = self.tracks[track_id]
            if "seen" in track:
                # Use a time baseline so high frame rates still produce a velocity.
                baseline = next((sample for sample in reversed(track["history"])
                                 if now - sample[0] >= 0.1), None)
                if now - track["seen"] > 0.6:
                    baseline = (track["seen"], track["point"])
                if baseline is not None:
                    dt = now - baseline[0]
                    measured = tuple((p - old) / dt for p, old in zip(point, baseline[1]))
                    speed = hypot(*measured)
                    if speed > 0.8:
                        measured = tuple(v * 0.8 / speed for v in measured)
                    if not track.get("has_velocity"):
                        track["velocity"] = measured
                        track["has_velocity"] = True
                    else:
                        track["velocity"] = tuple(
                            0.65 * new + 0.35 * old for new, old in zip(measured, track["velocity"])
                        )
            history = track["history"]
            history.append((now, point))
            # Keep one sample just before the window boundary for sparse streams.
            while len(history) > 2 and now - history[1][0] >= self.motion_window:
                history.popleft()
            elapsed = now - history[0][0]
            distance = hypot(point[0] - history[0][1][0], point[1] - history[0][1][1])
            motion = "unknown" if elapsed < self.min_motion_time else (
                "moving" if distance >= self.motion_threshold else "stationary"
            )
            track.update(point=point, seen=now, size=sizes[index])
            person.update(trackId=track_id, motion=motion)
