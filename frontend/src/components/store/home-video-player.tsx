"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./home-video.module.css";

// The home page video: shown as it is, with rounded corners and the
// browser's own controls (seek, sound, fullscreen, speed). It never starts by
// itself: the customer presses play, with sound. A vertical (or
// square) video sits whole in the middle with a blurred copy of itself on the
// sides instead of black bars.
export function HomeVideoPlayer({
  src,
  label,
  locale,
}: {
  src: string;
  label: string;
  locale: "ar" | "en";
}) {
  const main = useRef<HTMLVideoElement>(null);
  const backdrop = useRef<HTMLVideoElement>(null);
  const [narrow, setNarrow] = useState(false);
  // Before the first play the video shows clear, with one large play button
  // in the middle; the browser's controls (which shade a paused video) appear
  // once the customer starts it, and the button returns when it ends.
  const [started, setStarted] = useState(false);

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

  // Before play, show a still a couple of seconds in (the opening is an empty
  // background) instead of a blank box. The metadata may load before hydration,
  // so check now as well as on the event.
  useEffect(() => {
    const video = main.current;
    if (!video) return;
    const preview = () => {
      if (video.paused && video.currentTime === 0 && video.duration > 0) {
        video.currentTime = Math.min(2, video.duration / 4);
      }
    };
    if (video.readyState >= 1) preview();
    video.addEventListener("loadedmetadata", preview);
    return () => video.removeEventListener("loadedmetadata", preview);
  }, [src]);

  return (
    <div className={`${styles.frame} ${narrow ? styles.narrow : ""}`}>
      {narrow && (
        <video
          ref={backdrop}
          className={styles.backdrop}
          src={src}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}
      <video
        ref={main}
        className={styles.main}
        src={src}
        playsInline
        controls={started}
        preload="metadata"
        aria-label={label}
        onPlay={() => setStarted(true)}
        onEnded={() => setStarted(false)}
      />
      {!started && (
        <button
          type="button"
          className={styles.play}
          onClick={() => {
            setStarted(true);
            if (main.current) main.current.currentTime = 0;
            void main.current?.play().catch(() => setStarted(false));
          }}
          aria-label={locale === "ar" ? "تشغيل الفيديو" : "Play video"}
        >
          <span>
            <Play size={22} fill="currentColor" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}
