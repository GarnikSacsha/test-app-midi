import type { RefCallback } from "react";

export function PerformancePlayer({ src, videoRef }: { src: string; videoRef: RefCallback<HTMLVideoElement> }) {
  return <video aria-label="Performance video" className="performance-video" controls preload="metadata" ref={videoRef} src={src} />;
}
