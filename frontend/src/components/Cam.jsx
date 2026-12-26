import { useEffect, useRef, useState } from "react";
import useCameraStream from "../hooks/useCameraStream.js";
import AIRecognitionPanel from "./AIRecognitionPanel.jsx";
import CameraFeed from "./CameraFeed.jsx";
import DetectionAreaPreview from "./DetectionAreaPreview.jsx";
import ClockBadge from "./ClockBadge.jsx";
import HardwareAlertNote from "./HardwareAlertNote.jsx";
import Icon from "./Icon.jsx";
import RecentDetectionsPanel from "./RecentDetectionsPanel.jsx";
import PerformanceDashboard from "./PerformanceDashboard.jsx";
import AlertSettingsPanel from "./AlertSettingsPanel.jsx";
import { apiUrl } from "../api.js";

const DETECTION_ZONE_STORAGE_KEY = "school-zone-detection-area";
const ALERT_SOUND_STORAGE_KEY = "school-zone-alert-sound-enabled";
const ALERT_SCHEDULE_STORAGE_KEY = "school-zone-daily-alert-window";
const ALERT_MODE_STORAGE_KEY = "school-zone-alert-manual-mode";
const THEME_STORAGE_KEY = "school-zone-theme";

// The browser owns user preferences and media playback; the API owns detection state and dwell timing.
function loadDetectionZone() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(DETECTION_ZONE_STORAGE_KEY));
    const zones = Array.isArray(stored) ? stored : stored ? [stored] : [];
    return zones.filter((zone) => zone && [zone.x, zone.y, zone.width, zone.height].every(Number.isFinite)
      && zone.x >= 0 && zone.y >= 0 && zone.width > 0 && zone.height > 0
      && zone.x + zone.width <= 1 && zone.y + zone.height <= 1).slice(0, 2);
  } catch {
    return null;
  }
}

export default function Cam() {
  const camera = useCameraStream();
  const [clock, setClock] = useState(() => new Date());
  const canvasRef = useRef(null);
  const dialogRef = useRef(null);
  const standbyTimerRef = useRef(null);
  const standbyAudioRef = useRef(null);
  const playAlertSoundRef = useRef(null);
  const startStandbySoundRef = useRef(null);
  const standbyPlayingRef = useRef(false);
  const standbyGenerationRef = useRef(0);
  const standbyWantedRef = useRef(false);
  const alertAudioRef = useRef(null);
  const alertPlayingRef = useRef(false);
  const alertPlaybackGenerationRef = useRef(0);
  const manualAlertTimerRef = useRef(null);
  const alertDurationRef = useRef(12);
  const manualHardwareAlertRef = useRef(false);
  const manualAlertRequestRef = useRef(0);
  const previousManualModeRef = useRef(false);
  const standbyDelayRef = useRef(1);
  const lastPerformanceSampleRef = useRef(0);
  const [serviceState, setServiceState] = useState("checking");
  const [serviceMessage, setServiceMessage] = useState("Checking Python detection service…");
  const [result, setResult] = useState(null);
  const [events, setEvents] = useState([]);
  const [performanceSamples, setPerformanceSamples] = useState([]);
  const [cameraFps, setCameraFps] = useState(0);
  const [detectionZone, setDetectionZone] = useState(loadDetectionZone);
  const [roadArea, setRoadArea] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem("safetawid-road-area")) || null; }
    catch { return null; }
  });
  const [editingZone, setEditingZone] = useState(false);
  const [editingZoneIndex, setEditingZoneIndex] = useState(0);
  const [alertSchedule, setAlertSchedule] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(ALERT_SCHEDULE_STORAGE_KEY) || "null");
      return saved?.start && saved?.end ? saved : null;
    }
    catch { return ""; }
  });
  const [manualMode, setManualMode] = useState(() => {
    try { return window.localStorage.getItem(ALERT_MODE_STORAGE_KEY) === "true"; }
    catch { return false; }
  });
  const scheduledMode = Boolean(alertSchedule?.start && alertSchedule?.end);
  const effectiveManualMode = scheduledMode ? false : manualMode;
  const [manualAlertActive, setManualAlertActive] = useState(false);
  const [manualAlertStatus, setManualAlertStatus] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return window.localStorage.getItem(ALERT_SOUND_STORAGE_KEY) !== "false"; }
    catch { return true; }
  });
  const [darkMode, setDarkMode] = useState(() => {
    try { return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"; }
    catch { return false; }
  });
  const [wideScreen, setWideScreen] = useState(() => window.matchMedia("(min-width: 1200px)").matches);
  const [activePanel, setActivePanel] = useState(null);
  const [backendState, setBackendState] = useState("checking");
  const [hardware, setHardware] = useState(undefined);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);
  const [installHelp, setInstallHelp] = useState(false);

  useEffect(() => {
    const captureInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const markInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    window.addEventListener("appinstalled", markInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
      window.removeEventListener("appinstalled", markInstalled);
    };
  }, []);

  const installWebsite = async () => {
    if (!installPrompt) {
      setInstallHelp((visible) => !visible);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setIsInstalled(true);
    setInstallPrompt(null);
  };

  useEffect(() => {
    const screenQuery = window.matchMedia("(min-width: 1200px)");
    const updateLayout = (event) => {
      setWideScreen(event.matches);
      if (event.matches) setActivePanel(null);
    };
    screenQuery.addEventListener("change", updateLayout);
    return () => screenQuery.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    if (!activePanel) return undefined;
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.querySelector("button")?.focus();
    const handleKeys = (event) => {
      if (event.key === "Escape") setActivePanel(null);
      if (event.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
    };
    window.addEventListener("keydown", handleKeys);
    return () => { window.removeEventListener("keydown", handleKeys); previous?.focus?.(); };
  }, [activePanel]);

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light"); }
    catch { /* Theme preference still applies for this session. */ }
  }, [darkMode]);

  const stopStandbySound = () => {
    // Invalidating the generation prevents a late ended/error callback from restarting a stopped loop.
    standbyGenerationRef.current += 1;
    window.clearTimeout(standbyTimerRef.current);
    standbyTimerRef.current = null;
    standbyPlayingRef.current = false;
    if (standbyAudioRef.current) {
      standbyAudioRef.current.onended = null;
      standbyAudioRef.current.onerror = null;
      standbyAudioRef.current.pause();
      standbyAudioRef.current.currentTime = 0;
    }
  };

  const startStandbySound = (delaySeconds) => {
    if (!soundEnabled || alertPlayingRef.current) return;
    if (standbyTimerRef.current !== null || standbyPlayingRef.current) return;
    const audio = standbyAudioRef.current || new Audio(apiUrl("/api/audio/beep1.mp3"));
    standbyAudioRef.current = audio;
    const generation = ++standbyGenerationRef.current;
    const scheduleNext = () => {
      if (generation !== standbyGenerationRef.current) return;
      standbyPlayingRef.current = false;
      if (!standbyWantedRef.current || alertPlayingRef.current || !soundEnabled) return;
      if (standbyTimerRef.current !== null) return;
      standbyTimerRef.current = window.setTimeout(() => {
        standbyTimerRef.current = null;
        play();
      }, Math.max(0.1, delaySeconds) * 1000);
    };
    const play = () => {
      if (generation !== standbyGenerationRef.current) return;
      if (alertPlayingRef.current || !soundEnabled) return;
      standbyPlayingRef.current = true;
      audio.currentTime = 0;
      audio.onended = scheduleNext;
      audio.onerror = scheduleNext;
      audio.play().catch(scheduleNext);
    };
    play();
  };

  const playAlertSound = async (repeatUntilStopped = false, durationSeconds = 0) => {
    if (alertPlayingRef.current) return false;
    if (!soundEnabled) {
      await fetch(apiUrl("/api/alert-finished"), { method: "POST" }).catch(() => {});
      return false;
    }
    stopStandbySound();
    const audio = alertAudioRef.current || new Audio(apiUrl("/api/audio/beep3.mp3"));
    alertAudioRef.current = audio;
    const generation = ++alertPlaybackGenerationRef.current;
    const durationMs = Math.max(0, Number(durationSeconds) * 1000);
    audio.currentTime = 0;
    alertPlayingRef.current = true;
    setManualAlertActive(true);
    let playbackSucceeded = false;
    try {
      if (durationMs > 0) {
        audio.loop = true;
        await new Promise((resolve, reject) => {
          audio.onerror = () => reject(new Error("Alert audio could not be played."));
          audio.play().then(() => {
            playbackSucceeded = true;
            window.setTimeout(resolve, durationMs);
          }).catch(reject);
        });
        audio.pause();
        audio.currentTime = 0;
        audio.loop = false;
      } else {
        do {
          await new Promise((resolve, reject) => {
            audio.onended = resolve;
            audio.onerror = () => reject(new Error("Alert audio could not be played."));
            audio.play().then(() => { playbackSucceeded = true; }).catch(reject);
          });
          if (repeatUntilStopped && manualMode && alertPlayingRef.current) audio.currentTime = 0;
        } while (repeatUntilStopped && manualMode && alertPlayingRef.current);
      }
    } catch {
      // A blocked or unavailable alert sound should not prevent standby mode.
    } finally {
      audio.loop = false;
      // Only the current playback may unlock the backend or restart standby audio.
      if (generation === alertPlaybackGenerationRef.current) {
        await fetch(apiUrl("/api/alert-finished"), { method: "POST" }).catch(() => {});
        alertPlayingRef.current = false;
        setManualAlertActive(manualHardwareAlertRef.current);
        if (standbyWantedRef.current && soundEnabled) startStandbySound(standbyDelayRef.current);
      }
    }
    return playbackSucceeded;
  };

  const stopAlertSound = () => {
    const wasPlaying = alertPlayingRef.current;
    const cancelHardware = manualHardwareAlertRef.current;
    manualAlertRequestRef.current += 1;
    manualHardwareAlertRef.current = false;
    if (manualAlertTimerRef.current) window.clearTimeout(manualAlertTimerRef.current);
    manualAlertTimerRef.current = null;
    alertPlaybackGenerationRef.current += 1;
    alertPlayingRef.current = false;
    setManualAlertActive(false);
    if (alertAudioRef.current) {
      alertAudioRef.current.pause();
      alertAudioRef.current.currentTime = 0;
      alertAudioRef.current.loop = false;
    }
    if (wasPlaying) fetch(apiUrl("/api/alert-finished"), { method: "POST" }).catch(() => {});
    if (cancelHardware) {
      fetch(apiUrl("/api/hardware-alert/cancel"), { method: "POST" }).catch(() => {});
      setManualAlertStatus("Manual hardware alert stopped.");
    }
  };

  useEffect(() => {
    playAlertSoundRef.current = playAlertSound;
    startStandbySoundRef.current = startStandbySound;
  });

  const startManualAlert = () => {
    if (manualHardwareAlertRef.current || alertPlayingRef.current) {
      stopAlertSound();
      return;
    }
    standbyWantedRef.current = false;
    stopStandbySound();
    const requestId = ++manualAlertRequestRef.current;
    manualHardwareAlertRef.current = true;
    setManualAlertActive(true);
    setManualAlertStatus("Sending manual alert to the hardware…");
    // Start browser playback directly from the click so browser audio permission is preserved.
    void playAlertSound(true);
    fetch(apiUrl("/api/hardware-alert/manual"), { method: "POST" })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.detail || `Hardware alert request failed (${response.status}).`);
        }
        if (requestId !== manualAlertRequestRef.current) {
          fetch(apiUrl("/api/hardware-alert/cancel"), { method: "POST" }).catch(() => {});
          return;
        }
        manualHardwareAlertRef.current = true;
        setManualAlertActive(true);
        setManualAlertStatus("Manual alert queued for the ESP32.");
      })
      .catch((error) => {
        if (requestId === manualAlertRequestRef.current) {
          manualHardwareAlertRef.current = false;
          stopAlertSound();
          setManualAlertStatus(error.message || "Could not reach the hardware alert service.");
        }
      });
  };

  useEffect(() => {
    try { window.localStorage.setItem(ALERT_SOUND_STORAGE_KEY, String(soundEnabled)); }
    catch { /* Sound preference still applies for this session. */ }
  }, [soundEnabled]);

  useEffect(() => {
    try {
      if (alertSchedule?.start && alertSchedule?.end) window.localStorage.setItem(ALERT_SCHEDULE_STORAGE_KEY, JSON.stringify(alertSchedule));
      else window.localStorage.removeItem(ALERT_SCHEDULE_STORAGE_KEY);
      window.localStorage.setItem(ALERT_MODE_STORAGE_KEY, String(manualMode));
    } catch { /* Alert preferences still apply for this session. */ }
  }, [alertSchedule, manualMode]);

  useEffect(() => {
    fetch(apiUrl("/api/schedule"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alertSchedule?.start && alertSchedule?.end ? alertSchedule : { start: null, end: null }),
    }).then(() => fetch(apiUrl("/api/hardware-alert/manual-mode"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: effectiveManualMode }),
    })).catch(() => {});
  }, [alertSchedule, effectiveManualMode]);

  useEffect(() => {
    const modeChanged = previousManualModeRef.current !== effectiveManualMode;
    previousManualModeRef.current = effectiveManualMode;
    if (effectiveManualMode) {
      standbyWantedRef.current = false;
      stopStandbySound();
    }
    if (modeChanged && alertPlayingRef.current) {
      stopAlertSound();
    }
    return undefined;
  }, [effectiveManualMode]);

  useEffect(() => {
    try {
      if (roadArea) window.localStorage.setItem("safetawid-road-area", JSON.stringify(roadArea));
      else window.localStorage.removeItem("safetawid-road-area");
    } catch { /* Session-only configuration if storage is unavailable. */ }
  }, [roadArea]);

  useEffect(() => {
    try {
      if (detectionZone.some(Boolean)) window.localStorage.setItem(DETECTION_ZONE_STORAGE_KEY, JSON.stringify(detectionZone.filter(Boolean)));
      else window.localStorage.removeItem(DETECTION_ZONE_STORAGE_KEY);
    } catch {
      // The zone still works for this session when browser storage is unavailable.
    }
  }, [detectionZone]);

  useEffect(() => {
    const video = camera.videoRef.current;
    if (camera.status !== "live" || !video) {
      return undefined;
    }

    let callbackId;
    let sampleTimer;
    let frameCount = 0;
    let sampleStartedAt = performance.now();
    let previousTotalFrames = video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0;

    if (video.requestVideoFrameCallback) {
      const countFrame = (now) => {
        frameCount += 1;
        const elapsed = now - sampleStartedAt;
        if (elapsed >= 1000) {
          setCameraFps(Math.round((frameCount * 1000) / elapsed));
          frameCount = 0;
          sampleStartedAt = now;
        }
        callbackId = video.requestVideoFrameCallback(countFrame);
      };
      callbackId = video.requestVideoFrameCallback(countFrame);
    } else {
      sampleTimer = window.setInterval(() => {
        const totalFrames = video.getVideoPlaybackQuality?.().totalVideoFrames;
        const now = performance.now();
        const elapsed = now - sampleStartedAt;
        if (totalFrames != null && elapsed > 0) {
          setCameraFps(Math.round(((totalFrames - previousTotalFrames) * 1000) / elapsed));
          previousTotalFrames = totalFrames;
          sampleStartedAt = now;
        }
      }, 1000);
    }

    return () => {
      if (callbackId != null) video.cancelVideoFrameCallback?.(callbackId);
      window.clearInterval(sampleTimer);
    };
  }, [camera.status, camera.videoRef]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (camera.status === "live") return undefined;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setServiceState("checking");
      setResult(null);
      setEditingZone(false);
    });
    return () => { active = false; };
  }, [camera.status]);

  useEffect(() => {
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch(apiUrl("/api/summary"));
        if (!response.ok) throw new Error("Service unavailable");
        const data = await response.json();
        if (active) { setBackendState("online"); if (camera.status !== "live") setEvents(data.events || []); }
      } catch {
        if (active) { setBackendState("offline"); setHardware(null); }
      } finally { busy = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [camera.status]);

  useEffect(() => {
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch(apiUrl("/api/hardware-alert"));
        if (!response.ok) throw new Error("Hardware status unavailable");
        const data = await response.json();
        if (active) setHardware(data);
      } catch { if (active) setHardware(null); }
      finally { busy = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    let active = true;
    // A single in-flight request bounds memory and ensures displayed boxes belong to a recent frame.
    let busy = false;
    let timer;
    const processFrame = async () => {
      const video = camera.videoRef.current;
      // Do not queue stale frames: inference runs as fast as the previous request allows.
      if (!active || busy || camera.status !== "live" || !video || video.readyState < 2) return;
      busy = true;
      try {
        const canvas = canvasRef.current;
        const scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
        if (!frame) return;
        const requestStartedAt = performance.now();
        const response = await fetch(apiUrl("/api/detect"), {
          method: "POST",
          headers: {
            "Content-Type": "image/jpeg",
            "X-Detection-Zone": JSON.stringify(detectionZone.filter(Boolean)),
            "X-Road-Area": JSON.stringify(roadArea),
          },
          body: frame,
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.detail || `Detection service returned ${response.status}`);
        }
        const data = await response.json();
        data.round_trip_ms = performance.now() - requestStartedAt;
        if (!active) return;
        setResult(data);
        setEvents(data.events || []);
        const sampleTime = Date.now();
        if (sampleTime - lastPerformanceSampleRef.current >= 1000) {
          lastPerformanceSampleRef.current = sampleTime;
          setPerformanceSamples((samples) => [...samples, {
            time: sampleTime,
            fps: Number(data.inference_fps),
            latencyMs: Number(data.inference_ms),
            trackingMs: Number(data.tracking_ms),
            people: Number(data.count),
          }].slice(-30));
        }
        setBackendState("online");
        setServiceState("live");
        setServiceMessage("Python is processing the live camera feed.");
        const settings = data.alert_settings || {};
        if (Number.isFinite(Number(settings.alert_duration_seconds))) {
          alertDurationRef.current = Math.max(1, Number(settings.alert_duration_seconds));
        }
        standbyDelayRef.current = settings.standby_beep_delay_seconds || 1;
        if (data.scheduled && !data.schedule_active) {
          standbyWantedRef.current = false;
          stopStandbySound();
          stopAlertSound();
        }
        standbyWantedRef.current = (!data.scheduled || data.schedule_active) && !effectiveManualMode && (data.alert_pending || data.count === 0);
        if (effectiveManualMode) {
          stopStandbySound();
          if (data.alert_trigger) fetch(apiUrl("/api/alert-finished"), { method: "POST" }).catch(() => {});
        } else if (data.alert_trigger) {
          void playAlertSoundRef.current(false, alertDurationRef.current);
        } else if (standbyWantedRef.current) {
          startStandbySoundRef.current(settings.standby_beep_delay_seconds || 3);
        } else {
          stopStandbySound();
        }
      } catch (error) {
        if (active) {
          setBackendState("offline");
          setServiceState("error");
          setServiceMessage(error.message || "Unable to reach the Python detection service.");
        }
      } finally { busy = false; }
    };
    if (camera.status === "live") {
      processFrame();
      timer = window.setInterval(processFrame, 5);
    }
    return () => {
      active = false;
      window.clearInterval(timer);
      stopStandbySound();
    };
  }, [camera.status, camera.videoRef, detectionZone, roadArea, soundEnabled, effectiveManualMode]);

  const detectionLive = camera.status === "live" && serviceState === "live" && backendState === "online";
  const systemStatusPanel = <AIRecognitionPanel
    modelName={result?.model || "YOLO11m"}
    modelDescription={result?.device ? `Python person detection model · ${result.device} inference` : "Python person detection model · automatic device selection"}
    status={detectionLive ? "LIVE" : backendState === "offline" || serviceState === "error" ? "OFFLINE" : "STANDBY"}
    statusMessage={detectionLive ? "Detection feed active" : backendState === "offline" || serviceState === "error" ? "Detection service unavailable" : "Waiting for live detection"}
    statusDetail={serviceState === "error" ? serviceMessage : backendState === "offline" ? "Check that the detection service is running." : detectionLive ? serviceMessage : "Start the camera to process live frames."}
    detectionZone={!detectionLive ? "Waiting for feed" : result?.count ? "Person detected" : "Clear"}
    schoolSchedule={alertSchedule}
    onSchoolScheduleChange={(schedule) => setAlertSchedule(schedule?.start ? schedule : null)}
    manualMode={effectiveManualMode}
    onManualModeChange={setManualMode}
    onManualAlertStart={startManualAlert}
    onManualAlertStop={stopAlertSound}
    manualAlertActive={manualAlertActive}
    manualAlertStatus={manualAlertStatus}
    inferenceRate={result?.inference_fps ?? "—"}
    inferenceMs={result?.inference_ms}
    requestMs={result?.request_ms}
    roundTripMs={result?.round_trip_ms}
    zoneIntersections={result?.count ?? "—"}
  />;
  const performanceDashboard = <PerformanceDashboard samples={performanceSamples} live={detectionLive} />;
  const recentEventsPanel = <RecentDetectionsPanel events={events} unavailable={backendState !== "online"} />;
  const deviceSetupPanels = <HardwareAlertNote hardware={hardware} />;
  const openPanel = (panel) => {
    setActivePanel(panel);

  };

  return (
    <main className={`monitor-app${darkMode ? " theme-dark" : ""}`}>
      <div className="monitor-content">
        <div className="page-intro">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" />SCHOOL ZONE SAFETY SYSTEM</div>
            <h1>Live monitoring</h1>
            <p>Real-time pedestrian safety monitoring and AI event overview.</p>
          </div>
          <div className="intro-status">
            {!window.__SCHOOL_ZONE_DESKTOP__ && !isInstalled && <div className="install-action-wrap">
              <button type="button" className="install-app-button" onClick={installWebsite} aria-expanded={installHelp}>
                Install app
              </button>
              {installHelp && <div className="install-app-help" role="status">
                Use your browser menu and choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>.
              </div>}
            </div>}
            <button
              type="button"
              className="theme-toggle"
              aria-label={`Switch to ${darkMode ? "light" : "dark"} mode`}
              aria-pressed={darkMode}
              title={`Switch to ${darkMode ? "light" : "dark"} mode`}
              onClick={() => setDarkMode((enabled) => !enabled)}
            >
              <Icon name={darkMode ? "sun" : "moon"} size={15} />
              <span>{darkMode ? "Light mode" : "Dark mode"}</span>
            </button>
            <button
              type="button"
              className={`sound-toggle ${soundEnabled ? "is-enabled" : ""}`}
              aria-label={`Alert sound ${soundEnabled ? "on" : "off"}`}
              aria-pressed={soundEnabled}
              title={`Turn alert sound ${soundEnabled ? "off" : "on"}`}
              onClick={() => {
                if (soundEnabled) {
                  standbyWantedRef.current = false;
                  stopStandbySound();
                  stopAlertSound();
                }
                setSoundEnabled((enabled) => !enabled);
              }}
            >
              <Icon name={soundEnabled ? "volume" : "muted"} size={15} />
              <span>Sound {soundEnabled ? "on" : "off"}</span>
            </button>
            <ClockBadge date={clock} />

          </div>
        </div>

        <div className="operator-bar">
          <nav className="operator-nav" aria-label="Operator functions">
            <button type="button" className={!activePanel ? "selected" : ""} onClick={() => { setActivePanel(null); document.getElementById("live-monitoring")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Live monitoring</button>
            {[["device", "Cameras & hardware"], ["areas", "Detection areas"], ["alerts", "Alert settings"], ["status", "Manual controls & status"], ["events", "Reports"], ["performance", "Performance"]].map(([key, label]) =>
              <button type="button" key={key} className={activePanel === key ? "selected" : ""} onClick={() => openPanel(key)}>{label}</button>
            )}
          </nav>
          <div className="operator-health" aria-label="System indicators" aria-live="polite">
            <span><i className={camera.status === "live" ? "healthy" : ""} />Camera {camera.status === "live" ? "live" : camera.status === "starting" ? "connecting" : "offline"}</span>
            <span><i className={backendState === "online" ? "healthy" : ""} />API {backendState}</span>
            <span><i className={hardware?.enabled && hardware?.hardware_connected ? "healthy" : ""} />Hardware {hardware === undefined ? "checking" : !hardware ? "unknown" : !hardware.enabled ? "disabled" : hardware.hardware_connected ? "connected" : "disconnected"}</span>
            <span><i className={detectionLive ? "healthy" : ""} />Alerts {manualMode ? "manual" : detectionLive ? "automatic" : "standby"}</span>
          </div>
        </div>

        <section id="live-monitoring" className="overview-grid" aria-label="Live camera monitoring dashboard">
          <div className="camera-column">
            <CameraFeed
              videoRef={camera.videoRef}
              status={camera.status}
              error={camera.error}
              cameras={camera.cameras}
              cameraId={camera.cameraId}
              onCameraChange={(deviceId) => {
                camera.setCameraId(deviceId);
                camera.start(deviceId);
              }}
              onStart={() => {
                standbyWantedRef.current = true;
                startStandbySound(standbyDelayRef.current);
                camera.start(camera.cameraId);
              }}
              onStop={() => { standbyWantedRef.current = false; stopStandbySound(); stopAlertSound(); setCameraFps(0); camera.stop(); }}
              clock={clock}
              detections={detectionLive ? result?.detections ?? [] : []}
              frameWidth={result?.frame_width}
              frameHeight={result?.frame_height}
              cameraFps={cameraFps}
              detectionZone={detectionZone}
              roadArea={roadArea}
              editingZone={editingZone}
              editingZoneIndex={editingZoneIndex}
              onEditingZoneChange={setEditingZone}
              onEditDetectionZone={(index) => { setEditingZoneIndex(index); setEditingZone(true); }}
              onDetectionZoneChange={(zone, index) => index === -1 ? setRoadArea(zone) : setDetectionZone((zones) => {
                const next = [...zones];
                next[index] = zone;
                return next.slice(0, 2);
              })}
              onAddDetectionZone={() => { setDetectionZone((zones) => zones.length < 2 ? [...zones, null] : zones); setEditingZoneIndex(1); setEditingZone(true); }}
              onDetectionZoneReset={() => {
                setDetectionZone([]);
                setEditingZone(false);
              }}
            />
          </div>
          {wideScreen && <aside className="performance-sidebar" aria-label="Live system performance">{performanceDashboard}</aside>}
        </section>

        {activePanel && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setActivePanel(null); }}>
          <section ref={dialogRef} className="dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="dashboard-modal-title">
            <div className="modal-heading">
              <div><div className="section-kicker">DASHBOARD DETAILS</div><h2 id="dashboard-modal-title">{activePanel === "status" ? "System status" : activePanel === "events" ? "Event activity" : activePanel === "performance" ? "System performance" : activePanel === "alerts" ? "Alert settings" : activePanel === "areas" ? "Detection areas" : "Cameras & hardware"}</h2></div>
              <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => setActivePanel(null)}>×</button>
            </div>
            <div className="modal-content">
            {activePanel === "status" && systemStatusPanel}
            {activePanel === "events" && recentEventsPanel}
            {activePanel === "performance" && performanceDashboard}
            {activePanel === "alerts" && <AlertSettingsPanel />}
            {activePanel === "areas" && <section className="panel operator-panel">
              <h3>Detection areas</h3>
              <p>{detectionZone.filter(Boolean).length ? `${detectionZone.filter(Boolean).length} area(s) configured.` : "Full frame is used for detection."} Areas are saved on this device.</p>
              <div className="area-preview-grid">
                {detectionZone.some(Boolean)
                  ? detectionZone.map((zone, index) => zone && <DetectionAreaPreview key={index} videoRef={camera.videoRef} cameraStatus={camera.status} zone={zone} index={index} />)
                  : <DetectionAreaPreview videoRef={camera.videoRef} cameraStatus={camera.status} />}
              </div>
              {camera.status !== "live" && <p role="status">Start the camera before drawing an area.</p>}
              {[0, 1].map((index) => (index === 0 || detectionZone[0]) && <button type="button" className="camera-action" key={index} disabled={camera.status !== "live"} onClick={() => {
                if (index === 1 && !detectionZone[1]) setDetectionZone((zones) => [zones[0], null]);
                setEditingZoneIndex(index); setEditingZone(true); setActivePanel(null);
                document.getElementById("live-monitoring")?.scrollIntoView({ behavior: "smooth" });
              }}>{detectionZone[index] ? "Edit" : "Draw"} area {index + 1}</button>)}
              {detectionZone.some(Boolean) && <button type="button" className="camera-action" onClick={() => { setDetectionZone([]); setEditingZone(false); }}>Use full frame</button>}
              <h3>Potential jaywalking</h3>
              <p>{roadArea ? "Road area enabled." : "Road area disabled."} Draw a rectangle over the road or crossing to enable review events. Sustained presence can be legal or directed by an enforcer. Triggering frames are saved as evidence.</p>
              <button type="button" className="camera-action" disabled={camera.status !== "live"} onClick={() => {
                setEditingZoneIndex(-1); setEditingZone(true); setActivePanel(null);
                document.getElementById("live-monitoring")?.scrollIntoView({ behavior: "smooth" });
              }}>{roadArea ? "Edit road area" : "Draw road area"}</button>
              {roadArea && <button type="button" className="camera-action" onClick={() => setRoadArea(null)}>Disable road area</button>}
            </section>}
            {activePanel === "device" && <>
              <section className="panel operator-panel">
                <h3>Camera selection</h3>
                <p>{camera.status === "live" ? "Camera connected." : camera.error || "Camera is offline."}</p>
                {camera.cameras.length > 0 && <select aria-label="Select camera" value={camera.cameraId} onChange={(event) => { camera.setCameraId(event.target.value); camera.start(event.target.value); }}>
                  {camera.cameras.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
                </select>}
                <button type="button" className="camera-action" disabled={camera.status === "starting"} onClick={() => {
                  if (camera.status === "live") { standbyWantedRef.current = false; stopStandbySound(); stopAlertSound(); setCameraFps(0); camera.stop(); }
                  else { standbyWantedRef.current = true; startStandbySound(standbyDelayRef.current); camera.start(camera.cameraId); }
                }}>{camera.status === "live" ? "Stop feed" : camera.status === "starting" ? "Connecting…" : "Start feed"}</button>
              </section>
              {deviceSetupPanels}
            </>}
            </div>
          </section>
        </div>}
      </div>
      <canvas ref={canvasRef} hidden />
    </main>
  );
}
