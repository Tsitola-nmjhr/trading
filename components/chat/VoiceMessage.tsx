"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { chatFileUrl, formatDuration, type ChatAttachment } from "@/lib/chat-attachments";

const BAR_COUNT = 32;

function barsFor(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: BAR_COUNT }, (_, index) => {
    hash = (hash * 1664525 + 1013904223 + index) >>> 0;
    return 0.25 + ((hash % 1000) / 1000) * 0.75;
  });
}

export function VoiceMessage({
  attachment,
  own,
  src,
}: {
  attachment?: ChatAttachment;
  own: boolean;
  src?: string;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [loadedDuration, setLoadedDuration] = useState(0);
  const source = src ?? (attachment ? chatFileUrl(attachment.path) : "");
  const bars = useMemo(() => barsFor(attachment?.path ?? source), [attachment?.path, source]);

  const duration =
    attachment?.duration && attachment.duration > 0
      ? attachment.duration
      : Number.isFinite(loadedDuration) && loadedDuration > 0
        ? loadedDuration
        : 0;
  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    function onTime() {
      if (audio) setCurrent(audio.currentTime);
    }
    function onLoaded() {
      if (!audio) return;
      if (audio.duration === Infinity) {
        // Certains navigateurs ne connaissent pas la durée d'un enregistrement WebM.
        audio.currentTime = 1e101;
        const fix = () => {
          audio.currentTime = 0;
          setLoadedDuration(audio.duration);
          audio.removeEventListener("timeupdate", fix);
        };
        audio.addEventListener("timeupdate", fix);
      } else {
        setLoadedDuration(audio.duration);
      }
    }
    function onEnded() {
      setPlaying(false);
      setCurrent(0);
    }
    function onPause() {
      setPlaying(false);
    }
    function onPlay() {
      setPlaying(true);
    }
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("durationchange", onLoaded);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("durationchange", onLoaded);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, []);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      document.querySelectorAll("audio").forEach((element) => {
        if (element !== audio) element.pause();
      });
      audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }

  function seek(event: React.MouseEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrent(audio.currentTime);
  }

  const shown = playing || current > 0 ? current : duration;

  return (
    <div className="flex min-w-[210px] items-center gap-2.5 py-0.5">
      <audio ref={audioRef} src={source} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Mettre en pause le message vocal" : "Écouter le message vocal"}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
          own ? "bg-white text-[#0866ff] hover:bg-blue-50" : "bg-[#0866ff] text-white hover:bg-[#0758d8]"
        }`}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
      </button>
      <div
        role="slider"
        aria-label="Position dans le message vocal"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        tabIndex={0}
        onClick={seek}
        onKeyDown={(event) => {
          const audio = audioRef.current;
          if (!audio) return;
          if (event.key === "ArrowRight") audio.currentTime = Math.min(duration, audio.currentTime + 2);
          if (event.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 2);
        }}
        className="flex h-8 flex-1 cursor-pointer items-center gap-[2px]"
      >
        {bars.map((height, index) => {
          const active = index / BAR_COUNT <= progress && progress > 0;
          return (
            <span
              key={index}
              className={`w-[3px] rounded-full ${
                active
                  ? own
                    ? "bg-white"
                    : "bg-[#0866ff]"
                  : own
                    ? "bg-white/45"
                    : "bg-[#0866ff]/30"
              }`}
              style={{ height: `${Math.round(height * 100)}%` }}
            />
          );
        })}
      </div>
      <span className={`w-9 shrink-0 text-right text-[11px] tabular-nums ${own ? "text-blue-50" : "text-[var(--muted)]"}`}>
        {formatDuration(shown)}
      </span>
    </div>
  );
}
