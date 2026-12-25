**Data Flow Diagram**

**Figure 9. Data Flow Diagram**

```mermaid
flowchart LR
    OP["Operator"]
    CAM["Camera source<br/>phone via Iriun or webcam"]
    ESP["ESP32-S3 alert controller"]
    USERS["Pedestrians and motorists<br/>(see/hear physical alerts)"]

    P1(("1.0 Capture and prepare frames<br/>Dashboard"))
    P2(("2.0 Detect people<br/>FastAPI + YOLO11"))
    P3(("3.0 Apply zone and alert rules<br/>Confidence, count, dwell, cooldown"))
    P4(("4.0 Store and export records"))

    D1[("D1 Local SQLite database<br/>events, telemetry, settings, presets")]
    D2[("D2 Browser local storage<br/>detection areas and interface preferences")]
    FILES[("Export files<br/>event CSV; encrypted telemetry CSV")]

    OP -->|start/stop, alert settings,<br/>zone setup, export request| P1
    CAM -->|live camera frames| P1
    P1 -->|sampled JPEG frame + configured rectangles| P2
    P2 -->|person boxes, confidence, count,<br/>inference measurements| P3
    P3 -->|detections, zone status,<br/>alert state and settings| P1
    P3 -->|detection events and per-frame telemetry| P4
    P4 <--> D1
    P1 <--> D2
    P4 -->|requested event or telemetry export| FILES
    FILES -->|downloaded CSV file| OP
    P3 -->|active alert state over local Wi-Fi| ESP
    ESP -->|status and completion acknowledgement| P3
    ESP -->|LED and buzzer signals| USERS
    P1 -->|preview, overlays, counts, browser audio| OP
```

The Level 1 Data Flow Diagram shows how the current SAFETawid implementation moves data from a camera source through detection, alert processing, local storage, and output. The operator starts or stops monitoring, selects an available camera, configures alert settings, and may define up to two rectangular detection areas. The dashboard samples camera frames, encodes them as JPEG images, and sends them to the local FastAPI service.

The backend applies the selected YOLO11 model to detect people. It filters detections according to the editable confidence threshold and checks whether a detection-box center falls inside a configured detection area. If no area is configured, it uses the full frame. The alert logic uses the detected count and configured dwell-time and cooldown rules. Results return to the dashboard for live overlays, counts, status, and browser audio. When hardware alerts are enabled, the ESP32-S3 polls the backend over local Wi-Fi, operates the connected LEDs and buzzer, and acknowledges completion.

Detection events, per-frame telemetry, alert settings, and presets are stored in SQLite. Event history can be exported manually as CSV; telemetry can be exported as an encrypted CSV file. Camera frames are processed in memory by the normal detection workflow and are not stored as video files. The DFD does not include PIR or ultrasonic sensors, a daily report generator, risk or distance estimation, or automated reports to a local government agency because these are not part of the current codebase.

The current repository’s dashboard can play an alert sound at a configured daily time, but this schedule does not start detection monitoring. The evaluation video showed automatic scheduled start of monitoring in the demonstrated test build; that behavior should be identified as version-specific if represented in the study’s evaluation narrative.
