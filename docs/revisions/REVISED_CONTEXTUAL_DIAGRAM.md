**Contextual Diagram**

**Figure 11. Contextual Diagram**

```mermaid
flowchart LR
    OP["Operator / school staff"]
    CAM["Camera source<br/>phone via Iriun or webcam"]
    SYS(("SAFETawid Pedestrian Detection<br/>and Alert System"))
    ESP["ESP32-S3 controller<br/>LEDs, resistors, buzzer"]
    PED["Pedestrians and motorists"]
    OP -->|start/stop, camera choice,<br/>zones, threshold and alert settings| SYS
    SYS -->|live preview, detections,<br/>counts, status and event history| OP
    CAM -->|live image frames| SYS
    SYS -->|alert state and duration<br/>over local Wi-Fi| ESP
    ESP -->|completion acknowledgement| SYS
    ESP -->|visible LED and audible buzzer warning| PED
    SYS -->|event CSV or encrypted telemetry CSV| OP
```

The contextual diagram presents SAFETawid as one system and shows its exchanges with external entities. The operator or school staff member starts and stops monitoring, chooses the camera source, configures detection and alert settings, and views the dashboard results and exported records. A phone camera presented through Iriun Webcam, a built-in camera, or a compatible USB camera supplies the live frames.

The SAFETawid system processes the frames locally using the laptop-based dashboard and Python API. It returns person detections, overlays, counts, and alert status to the operator. The local SQLite database stores event and telemetry records and system settings. Operators can request an event-history CSV or encrypted telemetry CSV export.

When physical alerts are enabled, the ESP32-S3 communicates with the backend over local Wi-Fi, operates the connected signal LEDs and passive buzzer, and acknowledges completion of the alert sequence. Pedestrians and motorists are recipients of the visible and audible warning; they do not send information to the system. The current code’s daily schedule plays an alert sound and does not automatically start detection monitoring. Automatic scheduled monitoring shown in the evaluation video belongs to the demonstrated test build and should be distinguished from the current repository behavior.
