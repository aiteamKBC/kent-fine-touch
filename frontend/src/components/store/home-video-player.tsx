"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./home-video.module.css";

// The home page video: shown as it is, with rounded corners and the
// browser's own controls (seek, sound, fullscreen, speed). A vertical (or
// square) video sits whole in the middle with a blurred copy of itself on the
// sides instead of black bars.
export function HomeVideoPlayer({
  src,
  label,
}: {
  src: string;
  label: string;
}) {
  const main = useRef<HTMLVideoElement>(null);
  const backdrop = useRef<HTMLVideoElement>(null);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const video = main.current;
    if (!video) return;
    const measure = () => {
      if (video.videoWidth && video.videoHeight)
        setNarrow(video.videoWidth / video.videoHeight < 1.6);
    };
    measure();
    video.addEventListener("loadedmetadata", measure);
    return () => video.removeEventListener("loadedmetadata", measure);
  }, []);

  // Keeps the blurred copy in step with the main video.
  useEffect(() => {
    const video = main.current;
    const copy = backdrop.current;
    if (!narrow || !video || !copy) return;
    const sync = () => {
      if (Math.abs(copy.currentTime - video.currentTime) > 0.3)
        copy.currentTime = video.currentTime;
      if (video.paused) copy.pause();
      else void copy.play().catch(() => {});
    };
    sync();
    const events = ["play", "pause", "seeked", "timeupdate"] as const;
    events.forEach((e) => video.addEventListener(e, sync));
    return () => events.forEach((e) => video.removeEventListener(e, sync));
  }, [narrow]);

  return (
    <div className={`${styles.frame} ${narrow ? styles.narrow : ""}`}>
      {narrow && (
        <video
          ref={backdrop}
          className={styles.backdrop}
          src={src}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}
      <video
        ref={main}
        className={styles.main}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        controls
        preload="metadata"
        aria-label={label}
      />
    </div>
  );
}
