# F03 Potential jaywalking prototype

## Setup

Start the camera, open **Detection areas**, and draw a road area over the road or crossing in the live view. The rectangle is saved in browser storage. Remove it with **Disable road area**. No road events are generated until a road area is configured. General detection areas and pedestrian alerts retain their existing behavior.

Draw the area for the current camera view and verify it after changing cameras. Use a stable camera and avoid including sidewalks where possible.

## Rule and reporting

YOLO11 predicts the person class on each submitted frame. A lightweight tracker matches the bottom centers of boxes to predicted positions across frames. It estimates velocity from recent samples, extrapolates for up to 1.5 seconds, and retains unmatched tracks for 2.5 seconds. Matching considers box size and distance to the predicted position. The search area expands modestly as tracks age. Reappearing people can recover their previous temporary ID.

Motion classification uses displacement over approximately 0.6 seconds. A displacement of at least 0.025 in normalized image coordinates is moving. Estimates remain unknown until at least 0.25 seconds of history is available.

The road rule uses the bottom center as an approximate ground contact point, independently of the general detection-area filter. During the active schedule, a tracked person must remain in the road area for at least one second and be observed moving during that visit. One event is emitted per track per visit. Brief boundary jitter is tolerated for up to 0.5 seconds. A detection gap over 2.5 seconds ends the visit. Changing or disabling the area resets visits.

The tracker uses nearest-position matching and has no appearance recognition. IDs may switch when people overlap or move quickly, producing missed or duplicate events. Motion can be caused by camera movement or box jitter. The rule does not establish that an individual crossed the road. The Performance panel shows position tracking time separately from model inference time.

Reports show **Potential jaywalking**, local display time, confidence and the rule result. CSV export includes the UTC event ID and report fields. Confidence is the tracked person's detection confidence at trigger time, and is not a probability of an offence.

The triggering JPEG and normalized area are stored with the event in the local database through `capture_road_evidence`. **Review frame** opens the image. Evidence is deleted alongside expired events when data retention is configured. Retention defaults to unlimited, so operators should set an appropriate retention period and manage access to the database and dashboard before deployment.

## Inference limits

A person in the road may be crossing legally, following an enforcer, responding to an emergency, or standing in the area. The model does not determine intent, legality, signal phase, or an enforcer's directions. Human review is required.

Stronger classification would require calibrated crossing boundaries, more reliable tracking and crossing direction, synchronized pedestrian signal state and local rules, and a way to account for traffic enforcers. The prototype does not infer signal state from person detections.

## Verification

Run `python -m unittest discover -s backend` for the detector and existing backend unit tests. With a live feed, draw a road area and have a person move within it for over a second. Inspect Reports for one potential event and a review frame. A stationary person should not trigger an event. Leave the area empty for over a second and repeat to start another episode. Disable the road area and verify ordinary pedestrian detection and alerts remain available.
