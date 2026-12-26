"""Lightweight, frame-to-frame person position tracking without appearance models."""
from collections import deque
from math import hypot


class PositionTracker:
    def __init__(self, max_gap=1.0, motion_window=0.6, min_motion_time=0.25,
                 motion_threshold=0.025, match_radius=0.15):
        self.max_gap = max_gap
        self.motion_window = motion_window
        self.min_motion_time = min_motion_time
        self.motion_threshold = motion_threshold
        self.match_radius = match_radius
        self.tracks = {}
        self.next_id = 1
        self.frame_size = None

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
        candidates = []
        for track_id, track in self.tracks.items():
            for index, point in enumerate(points):
                distance = hypot(point[0] - track["point"][0], point[1] - track["point"][1])
                if distance <= self.match_radius:
                    candidates.append((distance, track_id, index))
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
                self.tracks[track_id] = {"history": deque(maxlen=64)}
            track = self.tracks[track_id]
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
            track.update(point=point, seen=now)
            person.update(trackId=track_id, motion=motion)
