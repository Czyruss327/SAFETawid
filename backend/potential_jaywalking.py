"""Conservative scene-level road occupancy episodes for human review."""


class PotentialJaywalkingDetector:
    """One event per continuous occupied road area, with a short dropout grace."""

    def __init__(self, dwell_seconds=1.0, gap_seconds=1.0):
        self.dwell_seconds = dwell_seconds
        self.gap_seconds = gap_seconds
        self.reset()

    def reset(self):
        self.area_key = None
        self.started_at = None
        self.last_seen = None
        self.emitted = False

    def update(self, people, area, width, height, now):
        """Use each box's bottom center as an approximate ground contact point."""
        key = tuple(area[k] for k in ("x", "y", "width", "height")) if area else None
        if key != self.area_key:
            self.reset()
            self.area_key = key
        if key is None:
            return None
        if self.last_seen is not None and now - self.last_seen > self.gap_seconds:
            self.started_at = self.last_seen = None
            self.emitted = False
        x, y, w, h = key
        inside = [
            person for person in people
            if x <= (person["box"][0] + person["box"][2]) / (2 * width) <= x + w
            and y <= person["box"][3] / height <= y + h
        ]
        if not inside:
            return None
        if self.started_at is None:
            self.started_at = now
        self.last_seen = now
        if self.emitted or now - self.started_at < self.dwell_seconds:
            return None
        self.emitted = True
        return {"confidence": round(max(p["confidence"] for p in inside)),
                "count": len(inside)}


class TrackedRoadDetector:
    """Emit once per tracked person per road visit after dwell and observed motion."""

    def __init__(self, dwell_seconds=1.0, gap_seconds=1.0):
        self.dwell_seconds = dwell_seconds
        self.gap_seconds = gap_seconds
        self.area_key = None
        self.visits = {}

    def update(self, people, area, width, height, now):
        key = tuple(area[k] for k in ("x", "y", "width", "height")) if area else None
        if key != self.area_key:
            self.visits.clear()
            self.area_key = key
        if key is None or width <= 0 or height <= 0:
            self.visits.clear()
            return []
        for track_id, visit in list(self.visits.items()):
            if now - visit["seen"] > self.gap_seconds:
                del self.visits[track_id]
        x, y, w, h = key
        events = []
        for person in people:
            track_id = person["trackId"]
            box = person["box"]
            inside = (x <= (box[0] + box[2]) / (2 * width) <= x + w
                      and y <= box[3] / height <= y + h)
            if not inside:
                # Tolerate brief boundary jitter before ending a visit.
                visit = self.visits.get(track_id)
                if visit and now - visit["seen"] > min(0.5, self.gap_seconds):
                    del self.visits[track_id]
                continue
            visit = self.visits.setdefault(track_id, {
                "start": now, "seen": now, "moving": False, "emitted": False,
            })
            visit["seen"] = now
            visit["moving"] |= person["motion"] == "moving"
            if visit["moving"] and not visit["emitted"] and now - visit["start"] >= self.dwell_seconds:
                visit["emitted"] = True
                events.append({"trackId": track_id, "confidence": round(person["confidence"])})
        return events
