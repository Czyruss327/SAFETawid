**Hierarchical Input-Process-Output**

**Figure 10. Hierarchical Input-Process-Output**

```mermaid
flowchart TD
    S0["0.0 SAFETawid School Zone Monitor"]
    S0 --> S1["1.0 Camera and Dashboard Input"]
    S0 --> S2["2.0 Person Detection"]
    S0 --> S3["3.0 Zone and Alert Processing"]
    S0 --> S4["4.0 Event and Telemetry Storage / Export"]
    S0 --> S5["5.0 Optional ESP32-S3 Hardware Output"]

    S1 --> I1["Camera source, operator controls,<br/>configured detection areas"]
    I1 --> P1["Preview stream, sample frames,<br/>encode JPEG, send to local API"]
    P1 --> O1["JPEG frames and area settings"]

    S2 --> I2["JPEG frame and selected YOLO11 model"]
    I2 --> P2["Run person inference;<br/>filter by editable confidence threshold"]
    P2 --> O2["Person boxes, confidence scores,<br/>count and inference measures"]

    S3 --> I3["Detections, optional rectangular areas,<br/>alert settings and current state"]
    I3 --> P3["Check box centers against areas;<br/>apply count, dwell, duration, cooldown"]
    P3 --> O3["Dashboard result, browser audio,<br/>alert state and detection event"]

    S4 --> I4["Events, per-frame telemetry,<br/>settings and presets"]
    I4 --> P4["Write/read SQLite records;<br/>prepare requested exports"]
    P4 --> O4["Event history CSV;<br/>encrypted telemetry CSV"]

    S5 --> I5["Backend alert state over local Wi-Fi"]
    I5 --> P5["ESP32-S3 polls, drives GPIO outputs,<br/>acknowledges completion"]
    P5 --> O5["LED and passive buzzer signals"]
```

The HIPO framework organizes the SAFETawid system into a hierarchy of functions and summarizes the input, processing, and output of each function. The system uses a laptop-based dashboard and local Python API for image processing; the ESP32-S3 is an optional networked alert controller and does not run the YOLO model.

| Module | Input | Process | Output |
| --- | --- | --- | --- |
| **1.0 Camera and Dashboard Input** | Camera feed; operator controls; optional user-defined detection areas | Display preview, sample frames, encode frames as JPEG, and submit them to the local API | JPEG frame and detection-area settings |
| **2.0 Person Detection** | JPEG frame; selected YOLO11 model; confidence threshold | Run inference and filter person detections below the configured confidence | Bounding boxes, confidence values, people count, and inference measures |
| **3.0 Zone and Alert Processing** | Person detections; optional rectangular areas; count and alert settings | Check bounding-box centers against configured areas; apply dwell-time, alert-duration, and cooldown rules | Detection status, dashboard overlay, browser audio alert, and backend alert state |
| **4.0 Event and Telemetry Storage / Export** | Detection events, processed-frame telemetry, alert settings, and presets | Store and retrieve records in SQLite; create exports when requested | Manually exported event CSV and encrypted telemetry CSV |
| **5.0 Optional ESP32-S3 Hardware Output** | Active alert state provided by the backend over local Wi-Fi | Poll the backend, control output pins, run the alert sequence, and acknowledge completion | LED and passive buzzer signals |

In normal operation, the dashboard and backend process camera frames in memory. The database stores records and configuration, not the raw camera stream. The dashboard can play a scheduled alert sound, but the current repository does not use a schedule to start detection monitoring. Automatic scheduled monitoring was shown in the evaluation demonstration build and is not represented as a current-code function in this HIPO description.
