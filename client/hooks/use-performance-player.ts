import { useCallback, useEffect, useState, type RefCallback } from "react";

export interface PerformancePlayerState {
  videoRef: RefCallback<HTMLVideoElement>;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasEnded: boolean;
  mediaError: string | null;
  seekTo: (seconds: number) => void;
  reviewAt: (seconds: number) => void;
  retry: () => void;
}

const playableTime = (value: number) => Number.isFinite(value) && value >= 0 ? value : 0;

export const usePerformancePlayer = (): PerformancePlayerState => {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  useEffect(() => {
    if (!video) return;
    const syncTime = () => setCurrentTime(playableTime(video.currentTime));
    const syncDuration = () => {
      setDuration(playableTime(video.duration));
      setMediaError(null);
    };
    const onPlay = () => {
      setIsPlaying(true);
      setHasEnded(false);
    };
    const onSeeked = () => {
      syncTime();
      if (!Number.isFinite(video.duration) || video.currentTime < video.duration) setHasEnded(false);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      syncTime();
      setIsPlaying(false);
      setHasEnded(true);
    };
    const onError = () => {
      setIsPlaying(false);
      setMediaError("The performance video could not be loaded.");
    };
    const listeners: Array<[keyof HTMLMediaElementEventMap, EventListener]> = [
      ["timeupdate", syncTime], ["seeked", onSeeked], ["loadedmetadata", syncDuration], ["durationchange", syncDuration],
      ["play", onPlay], ["pause", onPause], ["ended", onEnded], ["error", onError],
    ];
    syncTime();
    syncDuration();
    listeners.forEach(([event, listener]) => video.addEventListener(event, listener));
    return () => listeners.forEach(([event, listener]) => video.removeEventListener(event, listener));
  }, [video]);

  const seekTo = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    if (!video) return;
    const maximum = Number.isFinite(video.duration) && video.duration >= 0 ? video.duration : Number.POSITIVE_INFINITY;
    const target = Math.min(Math.max(seconds, 0), maximum);
    video.currentTime = target;
    setCurrentTime(target);
    if (target < maximum) setHasEnded(false);
  }, [video]);

  const reviewAt = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || !video) return;
    seekTo(seconds);
    void video.play().catch(() => undefined);
  }, [seekTo, video]);

  const retry = useCallback(() => {
    if (!video) return;
    setMediaError(null);
    setHasEnded(false);
    video.load();
  }, [video]);

  return { videoRef: setVideo, currentTime, duration, isPlaying, hasEnded, mediaError, seekTo, reviewAt, retry };
};
