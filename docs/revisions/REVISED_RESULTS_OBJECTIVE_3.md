**Objective 3: Design and Development of the Pedestrian Detection and Alert Prototype**

SAFETawid was developed as a laptop-based camera detection and alert prototype. The test laptop specifications and evaluated YOLO11 model are stated in the Hardware Specification Requirements section. An external smartphone supplied camera video through Iriun Webcam; the installer also offers Nano, Small, Medium, and Large model choices.

The dashboard displays the camera feed and person detections and allows an operator to configure detection confidence and up to two rectangular detection areas. The default confidence threshold is 0.65 and can be edited. The backend applies configurable dwell-time and cooldown rules. Browser audio provides an alert, and the ESP32-S3 controller operates the connected signal LEDs and passive buzzer over local Wi-Fi when physical alerts are enabled. Event history can be exported manually as CSV, and telemetry can be exported as an encrypted CSV file.

The evaluation video shown to respondents was recorded from the test-laptop demonstration and showed automatic start of detection monitoring at a configured schedule. Respondents rated this behavior in the survey. The current repository version examined for the software specification provides a scheduled alert sound but does not automatically start detection monitoring; the scheduled-monitoring behavior is therefore reported as part of the demonstrated evaluation build and should not be described as a capability of the current code version.

This objective reports development and demonstrated functions. The study does not report measured FPS, mAP@0.5, or end-to-end alert latency. Those technical benchmarks are reserved for future work.
