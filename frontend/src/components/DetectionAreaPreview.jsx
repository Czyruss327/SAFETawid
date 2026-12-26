import { useEffect, useRef } from "react";

const FULL_FRAME = { x: 0, y: 0, width: 1, height: 1 };

/** Show the same source pixels used by the area, without the dashboard overlay. */
export default function DetectionAreaPreview({ videoRef, cameraStatus, zone, index }) {
  const canvasRef = useRef(null);
  const crop = zone || FULL_FRAME;

  useEffect(() => {
    if (cameraStatus !== "live") return undefined;
    let frameId;
    let lastDraw = 0;
    const draw = (time) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (time - lastDraw >= 80 && video?.readyState >= 2 && video.videoWidth && video.videoHeight && canvas) {
        const left = Math.floor(crop.x * video.videoWidth);
        const top = Math.floor(crop.y * video.videoHeight);
        const right = Math.min(video.videoWidth, Math.ceil((crop.x + crop.width) * video.videoWidth));
        const bottom = Math.min(video.videoHeight, Math.ceil((crop.y + crop.height) * video.videoHeight));
        const width = right - left;
        const height = bottom - top;
        if (width > 0 && height > 0) {
          const scale = Math.min(1, 640 / width, 360 / height);
          const outputWidth = Math.max(1, Math.round(width * scale));
          const outputHeight = Math.max(1, Math.round(height * scale));
          if (canvas.width !== outputWidth) canvas.width = outputWidth;
          if (canvas.height !== outputHeight) canvas.height = outputHeight;
          canvas.getContext("2d")?.drawImage(video, left, top, width, height, 0, 0, outputWidth, outputHeight);
          lastDraw = time;
        }
      }
      frameId = window.requestAnimationFrame(draw);
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [videoRef, cameraStatus, crop.x, crop.y, crop.width, crop.height]);

  return (
    <figure className="area-preview">
      <figcaption>
        <strong>{zone ? `Area ${index + 1}` : "Full frame"}</strong>
        <span>{cameraStatus === "live" ? "Live preview" : "Camera offline"}</span>
      </figcaption>
      {cameraStatus === "live" ? (
        <canvas ref={canvasRef} aria-label={zone ? `Live crop of detection area ${index + 1}` : "Live full-frame preview"} role="img" />
      ) : <div className="area-preview-empty">Start the camera to see this preview.</div>}
    </figure>
  );
}
