import { useEffect, useRef, useState } from "react";
import useCameraStream from "../hooks/useCameraStream.js";
import AIRecognitionPanel from "./AIRecognitionPanel.jsx";
import CameraFeed from "./CameraFeed.jsx";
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
  const menuRef = useRef(null);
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
  const [menuOpen, setMenuOpen] = useState(false);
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
    if (!activePanel && !menuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setActivePanel(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activePanel, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    window.addEventListener("pointerdown", closeOnOutsideClick);
    return () => window.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [menuOpen]);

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
  }, [alertSchedule, manualMode]);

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
<<<<<<< HEAD
  }, [manualMode]);

  useEffect(() => {
    if (!alertSchedule) return undefined;
    let firedToday = false;
    let lastAttemptAt = 0;
    const [hour, minute] = alertSchedule.split(":").map(Number);
    let targetDate = new Date();
    targetDate.setHours(hour, minute, 0, 0);
    if (targetDate.getTime() < Date.now() - 2 * 60 * 1000) targetDate.setDate(targetDate.getDate() + 1);
    // Polling also recovers if the tab was briefly throttled around the target time.
    const checkScheduledAlert = () => {
      const now = new Date();
      if (now.toDateString() !== targetDate.toDateString()) {
        if (now > targetDate) {
          targetDate = new Date(now);
          targetDate.setHours(hour, minute, 0, 0);
          if (targetDate <= now) targetDate.setDate(targetDate.getDate() + 1);
        }
        return;
      }
      if (now < targetDate) return;
      const today = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}-${String(targetDate.getDate()).padStart(2, "0")}`;
      if (firedToday || now.getTime() - lastAttemptAt < 15000) return;
      try {
        if (window.localStorage.getItem(LAST_SCHEDULED_ALERT_STORAGE_KEY) === today) return;
      } catch { /* Keep an in-memory guard when browser storage is unavailable. */ }
      lastAttemptAt = now.getTime();
      void playAlertSoundRef.current().then((played) => {
        if (played) {
          firedToday = true;
          try { window.localStorage.setItem(LAST_SCHEDULED_ALERT_STORAGE_KEY, today); }
          catch { /* The in-memory guard still prevents repeats this session. */ }
          setScheduleAlertStatus(`Scheduled alert played at ${alertSchedule}.`);
        } else {
          setScheduleAlertStatus("Scheduled time reached, but the alert sound did not play. Check that sound is on.");
        }
      });
    };
    const timer = window.setInterval(checkScheduledAlert, 1000);
    checkScheduledAlert();
    return () => window.clearInterval(timer);
  }, [alertSchedule, soundEnabled]);
=======
  }, [effectiveManualMode]);
>>>>>>> 03f1abb (refactor: revise system startup based on set scheduled)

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
    let active = true;
    fetch(apiUrl("/api/summary"))
      .then((response) => {
        if (!response.ok) throw new Error("Detection service is unavailable");
        return response.json();
      })
      .then((data) => {
        if (active) setEvents(data.events || []);
      })
      .catch(() => {});
    return () => { active = false; };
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
            people: Number(data.count),
          }].slice(-30));
        }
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
  }, [camera.status, camera.videoRef, detectionZone, soundEnabled, effectiveManualMode]);

  const systemStatusPanel = <AIRecognitionPanel
    modelName={result?.model || "YOLO11m"}
    modelDescription={result?.device ? `Python person detection model · ${result.device} inference` : "Python person detection model · automatic device selection"}
    status={serviceState === "live" ? "LIVE" : serviceState === "error" ? "OFFLINE" : "CONNECTING"}
    statusMessage={serviceState === "live" ? "Detection feed active" : serviceState === "error" ? "Detection service unavailable" : "Connecting to Python service"}
    statusDetail={serviceMessage}
    detectionZone={result?.count ? "Person detected" : result ? "Clear" : "Waiting for feed"}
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
  const performanceDashboard = <PerformanceDashboard samples={performanceSamples} live={serviceState === "live"} />;
  const recentEventsPanel = <RecentDetectionsPanel events={events} unavailable={serviceState !== "live"} />;
  const deviceSetupPanels = <HardwareAlertNote />;
  const openPanel = (panel) => {
    setActivePanel(panel);
    setMenuOpen(false);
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
            <div className="tools-menu" ref={menuRef}>
              <button className={`tools-menu-trigger${menuOpen ? " is-open" : ""}`} type="button" aria-label={menuOpen ? "Close dashboard menu" : "Open dashboard menu"} aria-expanded={menuOpen} aria-controls="dashboard-tools-menu" title="Dashboard menu" onClick={() => setMenuOpen((open) => !open)}>
                <Icon name={menuOpen ? "close" : "menu"} size={19} />
              </button>
              {menuOpen && <nav className="tools-menu-dropdown" id="dashboard-tools-menu" aria-label="Dashboard sections">
                <button className="menu-option" type="button" onClick={() => openPanel("status")}>
                  <span className="menu-option-icon menu-option-status"><Icon name="pulse" size={18} /></span>
                  <span><strong>System status</strong><small>{serviceState === "live" ? "Detection is active" : "View service status"}</small></span>
                  <i className={`menu-status-dot${serviceState === "live" ? " is-live" : ""}`} />
                </button>
                <button className="menu-option" type="button" onClick={() => openPanel("events")}>
                  <span className="menu-option-icon menu-option-events"><Icon name="alert" size={18} /></span>
                  <span><strong>Event activity</strong><small>{events.length} recent events</small></span>
                  {events.length > 0 && <b className="menu-event-count">{events.length}</b>}
                </button>
                <button className="menu-option" type="button" onClick={() => openPanel("performance")}>
                  <span className="menu-option-icon menu-option-performance"><Icon name="trend" size={18} /></span>
                  <span><strong>System performance</strong><small>Live processing graphs</small></span>
                </button>
                <button className="menu-option" type="button" onClick={() => openPanel("alerts")}>
                  <span className="menu-option-icon menu-option-alert-settings"><Icon name="alert" size={18} /></span>
                  <span><strong>Alert settings</strong><small>Detection thresholds and timing</small></span>
                </button>
                <button className="menu-option" type="button" onClick={() => openPanel("device")}>
                  <span className="menu-option-icon menu-option-device"><Icon name="camera" size={18} /></span>
                  <span><strong>Device setup</strong><small>Camera and hardware status</small></span>
                </button>
              </nav>}
            </div>
          </div>
        </div>

        <section className="overview-grid" aria-label="Live camera monitoring dashboard">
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
              detections={result?.detections ?? []}
              frameWidth={result?.frame_width}
              frameHeight={result?.frame_height}
              cameraFps={cameraFps}
              detectionZone={detectionZone}
              editingZone={editingZone}
              editingZoneIndex={editingZoneIndex}
              onEditingZoneChange={setEditingZone}
              onEditDetectionZone={(index) => { setEditingZoneIndex(index); setEditingZone(true); }}
              onDetectionZoneChange={(zone, index) => setDetectionZone((zones) => {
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
          <section className="dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="dashboard-modal-title">
            <div className="modal-heading">
              <div><div className="section-kicker">DASHBOARD DETAILS</div><h2 id="dashboard-modal-title">{activePanel === "status" ? "System status" : activePanel === "events" ? "Event activity" : activePanel === "performance" ? "System performance" : activePanel === "alerts" ? "Alert settings" : "Device setup"}</h2></div>
              <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => setActivePanel(null)}>×</button>
            </div>
            <div className="modal-content">
            {activePanel === "status" && systemStatusPanel}
            {activePanel === "events" && recentEventsPanel}
            {activePanel === "performance" && performanceDashboard}
            {activePanel === "alerts" && <AlertSettingsPanel />}
            {activePanel === "device" && deviceSetupPanels}
            </div>
          </section>
        </div>}
      </div>
      <canvas ref={canvasRef} hidden />
    </main>
  );
}
