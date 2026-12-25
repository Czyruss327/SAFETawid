# SAFETawid Master Roadmap and AI Agent Prompts

All features below are proposals. The team may revise, defer, or remove any feature. Preserve the working prototype and keep changes independently removable where practical.

## Master roadmap

| ID | Feature | Priority | Status |
| --- | --- | --- | --- |
| F01 | Full UI Utilization | High | Proposed |
| F02 | Improved Reports | High | Proposed |
| F03 | Potential Jaywalking Detection | High | Proposed |
| F04 | Local Image and Short Video Evidence | High | Proposed, video subject to feasibility |
| F05 | Multiple Local Camera Inputs | High | Proposed, processing mode undecided |
| F06 | Vehicle Signal Transition | Medium | Design undecided |

### Implementation order

- [ ] Review the existing application and record the baseline behavior.
- [ ] F01 — Improve navigation and the authorized operator workflow.
- [ ] F02 — Improve event reports and exports.
- [ ] F03 — Define and implement a limited rule for potential jaywalking.
- [ ] F04 — Link locally saved images to events and assess short clips.
- [ ] F05 — Add a second local camera and assess simultaneous processing.
- [ ] F06 — Propose a signal transition design and record the team's decision before changing physical outputs.
- [ ] Record implemented, deferred, and removed features for the paper.
- [ ] Collect demonstration evidence and distinguish post-survey changes from the version participants evaluated.

### Shared project context

SAFETawid uses React, FastAPI, YOLO11, SQLite, Electron, and an ESP32-S3 alert controller. The backend currently detects the person class and receives sampled frames from the browser. The camera interface selects video devices exposed to the computer. The firmware controls red and green LEDs and a buzzer.

User-admin means designated school personnel authorized to operate the system. The term does not imply that the application has accounts or role management. Evidence is intended to remain on the local computer, with operator-managed deletion. The original survey did not evaluate these proposed changes.

Vehicle blocking detection, remote-site cameras, recognition of responders or hi-vis clothing, and autonomous self-learning signal control remain future recommendations unless the team changes the scope.

## F01 — Full UI Utilization

```text
You are working on the SAFETawid capstone project. Implement the proposed Full UI Utilization feature if selected by the team.

Review the React dashboard and its existing API connections. Improve navigation for designated school operators to access live monitoring, camera selection, detection areas, alert settings, manual controls, reports, and hardware status.

Make camera offline, backend unavailable, hardware disconnected, empty reports, and saving states clear. Preserve the visual identity and existing monitoring behavior. User-admin refers to authorized school operators. Account registration and role management are outside this feature.

Relevant files include frontend/src/components/Cam.jsx, CameraFeed.jsx, AlertSettingsPanel.jsx, RecentDetectionsPanel.jsx, frontend/src/App.css, and frontend/src/App.jsx.

Completion criteria
- Main functions are easy to locate on a laptop screen.
- Camera and alert states are visible.
- Existing monitoring and alert controls remain available.
- Unavailable functions are clearly indicated.

Summarize changed files, the operator workflow, and remaining limitations.
```

## F02 — Improved Reports

```text
You are working on the SAFETawid capstone project. Implement the proposed reporting improvements if selected by the team.

Review the SQLite detection_events schema, event creation logic, report UI, and CSV exports. Provide a report view with date and event type filters, summary counts for the selected period, and CSV export of stored records.

Show available timestamps, event types, confidence, camera identifiers, detection areas, and evidence references. Distinguish general person detections from potential jaywalking. Handle older records and missing or deleted evidence gracefully. Counts represent events, not necessarily unique people.

Relevant files include backend/main.py, frontend/src/components/RecentDetectionsPanel.jsx, frontend/src/components/Cam.jsx, and frontend/src/api.js.

Completion criteria
- Stored events appear in the report and filters select the correct records.
- Summary counts and CSV exports match the selected records.
- Evidence can be opened when available.
- Older records remain usable.

Summarize report fields, event grouping, and limitations.
```

## F03 — Potential Jaywalking Detection

```text
You are working on the SAFETawid capstone project. Develop a limited prototype for potential jaywalking detection if selected by the team.

Review the YOLO11 person detection pipeline and configurable detection areas. Define a relevant road or crossing area and an explicit event rule. Consider movement across frames and pedestrian signal state where available. Document the narrower behavior possible when those inputs are absent.

Create a reviewable event when the rule is met. Avoid duplicate events for the same continuous occurrence. Include information needed for F02 reports and provide an evidence capture hook for F04. Preserve general pedestrian detection and alerts.

The model detects people generally. A person in a road area may be crossing legally or following an enforcer's directions. Label events as potential jaywalking and explain the inference limits.

Relevant files include backend/main.py, backend/alert_logic.py, frontend/src/components/CameraFeed.jsx, frontend/src/components/Cam.jsx, and frontend/src/hooks/useCameraStream.js.

Completion criteria
- The area and event rule are clearly defined.
- Potential events appear in reports without excessive duplicates.
- Existing person detection remains available.

Document the implemented rule, limitations, and missing inputs for stronger classification.
```

## F04 — Local Image and Short Video Evidence

```text
You are working on the SAFETawid capstone project. Implement feasible local evidence capture for potential jaywalking events if selected by the team.

Review the existing frame processing and event workflow. Save a still image locally for a qualifying event, link it to the event record, and make it viewable in the report. Provide an operator action to delete evidence and handle missing files gracefully. Avoid continuous recording.

Assess whether a short clip is practical with the existing browser and desktop architecture. Consider recording support, a temporary buffer for context before and after the event, playback compatibility, storage, processing overhead, and deletion. If practical, add optional clip evidence. Otherwise retain still images and explain the limitation.

Keep evidence on the local computer. Document its storage location, who can access the device, and operator-managed deletion. Local storage alone does not guarantee privacy. Record any ethics decisions needed before use with identifiable footage.

Relevant files include backend/main.py, frontend/src/components/Cam.jsx, frontend/src/components/RecentDetectionsPanel.jsx, and desktop/main.cjs where necessary.

Completion criteria
- Evidence corresponds to the triggering event and remains available after restarting.
- Reports reference the correct evidence and handle deleted files.
- Deletion removes the stored evidence.
- Optional clips and their limitations are clearly documented.

Report which formats are supported and how local storage and deletion work.
```

## F05 — Multiple Local Camera Inputs

```text
You are working on the SAFETawid capstone project. Develop support for an additional local camera if selected by the team.

Review browser camera capture, device selection, frame sampling, and backend inference. Support a second USB camera and assess local Wi-Fi camera compatibility based on its actual device or stream interface. A general IP stream may require a separate bridge.

Give each camera a recognizable identifier, associate events with their source, and keep detection areas separate per camera. Assess simultaneous processing on the host computer using available performance information. Consider inference time, CPU or GPU capacity, memory, and response delay.

If simultaneous detection is practical, provide separate views and detection state. Otherwise provide camera switching. Preserve single-camera operation. Two views may observe the same person, so avoid counting them as unique people without a supported method.

Relevant files include frontend/src/hooks/useCameraStream.js, frontend/src/components/CameraFeed.jsx, frontend/src/components/Cam.jsx, and backend/main.py.

Completion criteria
- A second compatible local camera can be selected and identified.
- Events and detection areas retain the correct camera association.
- The chosen processing mode and performance limitations are documented.
- Single-camera operation remains available.

Summarize supported connections and the reason for choosing simultaneous processing or switching.
```

## F06 — Vehicle Signal Transition

```text
You are working on the SAFETawid capstone project. Assess the proposed smoother vehicle signal transition.

Review hardware/src/main.cpp and hardware/README.md. The current firmware uses vehicle green and pedestrian red at idle, then vehicle red and pedestrian green during an alert. It turns green outputs off before switching and blinks during the final alert interval.

Compare feasible prototype designs, including a warning phase, a yellow light if supported by the hardware, a clearance interval, or a simulation. Explain required hardware, firmware, backend, and timing changes for each option. Consider cancellation, repeated alerts, communication loss, and return to idle.

The team has not selected a transition. Prepare the design proposal first. Implement physical changes only after the team selects the design and confirms the hardware. Keep proposed timing changes in a controlled prototype or simulation until the intended signal design has been reviewed. Avoid conflicting green states.

Relevant files include hardware/src/main.cpp, hardware/README.md, backend/main.py, backend/alert_logic.py, and frontend/src/components/AlertSettingsPanel.jsx.

Deliver the design options and limitations. After a design is selected, document the implemented phases and timing.
```

## Paper revision checklist

- [ ] Update the abstract, objectives, scope, and terms to match the final feature inventory.
- [ ] Update literature on evidence handling and local camera monitoring where relevant.
- [ ] Revise Chapter 3 ethics, requirements, architecture, data flow, and implementation plan.
- [ ] In Chapter 4, separate post-survey prototype demonstrations from the original survey results.
- [ ] Update Chapter 5 conclusions and recommendations using only supported findings.
- [ ] Keep deferred features in future recommendations and refresh tables and figures.
