import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePerformancePlayer, type PerformancePlayerState } from "./use-performance-player";

const setMediaValue = (video: HTMLVideoElement, key: "currentTime" | "duration", value: number) => {
  Object.defineProperty(video, key, { configurable: true, writable: true, value });
};

const mount = () => {
  let player: PerformancePlayerState;
  const Player = ({ identity }: { identity: string }) => {
    player = usePerformancePlayer();
    return <video key={identity} data-testid="performance-video" ref={player.videoRef} />;
  };
  const view = render(<Player identity="a" />);
  const video = () => view.container.querySelector("[data-testid='performance-video']") as HTMLVideoElement;
  return { get player() { return player; }, video, ...view, Player };
};

describe("usePerformancePlayer", () => {
  it("synchronizes time, metadata, and playback events", () => {
    const page = mount();
    const performanceVideo = page.video();
    act(() => { setMediaValue(performanceVideo, "currentTime", 4); performanceVideo.dispatchEvent(new Event("timeupdate")); });
    expect(page.player.currentTime).toBe(4);
    act(() => { setMediaValue(performanceVideo, "currentTime", 5); performanceVideo.dispatchEvent(new Event("seeked")); });
    expect(page.player.currentTime).toBe(5);
    act(() => { setMediaValue(performanceVideo, "duration", 12); performanceVideo.dispatchEvent(new Event("loadedmetadata")); performanceVideo.dispatchEvent(new Event("play")); });
    expect(page.player).toMatchObject({ duration: 12, isPlaying: true, hasEnded: false });
    act(() => { setMediaValue(performanceVideo, "duration", 14); performanceVideo.dispatchEvent(new Event("durationchange")); });
    expect(page.player.duration).toBe(14);
    act(() => performanceVideo.dispatchEvent(new Event("pause")));
    expect(page.player.isPlaying).toBe(false);
    act(() => { setMediaValue(performanceVideo, "currentTime", 12); performanceVideo.dispatchEvent(new Event("ended")); });
    expect(page.player).toMatchObject({ currentTime: 12, isPlaying: false, hasEnded: true });
  });

  it("reports a stable error and retries media loading", () => {
    const page = mount();
    const performanceVideo = page.video();
    const load = vi.fn();
    Object.defineProperty(performanceVideo, "load", { configurable: true, value: load });
    act(() => performanceVideo.dispatchEvent(new Event("error")));
    expect(page.player.mediaError).toBe("The performance video could not be loaded.");
    act(() => page.player.retry());
    expect(load).toHaveBeenCalledTimes(1);
    expect(page.player.mediaError).toBeNull();
  });

  it("clamps finite seeks and clears ended state when seeking before the end", () => {
    const page = mount();
    const performanceVideo = page.video();
    setMediaValue(performanceVideo, "duration", 10);
    act(() => { setMediaValue(performanceVideo, "currentTime", 10); performanceVideo.dispatchEvent(new Event("ended")); });
    act(() => page.player.seekTo(20));
    expect(performanceVideo.currentTime).toBe(10);
    expect(page.player.currentTime).toBe(10);
    act(() => page.player.seekTo(2));
    expect(performanceVideo.currentTime).toBe(2);
    expect(page.player.hasEnded).toBe(false);
    act(() => page.player.seekTo(-1));
    expect(performanceVideo.currentTime).toBe(0);
    act(() => page.player.seekTo(Number.NaN));
    expect(performanceVideo.currentTime).toBe(0);
  });

  it("clears ended state when the user seeks before the end", () => {
    const page = mount();
    const performanceVideo = page.video();
    setMediaValue(performanceVideo, "duration", 10);
    act(() => { setMediaValue(performanceVideo, "currentTime", 10); performanceVideo.dispatchEvent(new Event("ended")); });
    act(() => { setMediaValue(performanceVideo, "currentTime", 3); performanceVideo.dispatchEvent(new Event("seeked")); });
    expect(page.player).toMatchObject({ currentTime: 3, hasEnded: false });
  });

  it("moves listeners to a replacement video element and cleans them up", () => {
    const page = mount();
    const firstVideo = page.video();
    act(() => { setMediaValue(firstVideo, "currentTime", 4); firstVideo.dispatchEvent(new Event("timeupdate")); });
    const Player = page.Player;
    page.rerender(<Player identity="b" />);
    const secondVideo = page.video();
    act(() => { setMediaValue(firstVideo, "currentTime", 7); firstVideo.dispatchEvent(new Event("timeupdate")); });
    expect(page.player.currentTime).not.toBe(7);
    act(() => { setMediaValue(secondVideo, "currentTime", 8); secondVideo.dispatchEvent(new Event("timeupdate")); });
    expect(page.player.currentTime).toBe(8);
    page.unmount();
    act(() => { setMediaValue(secondVideo, "currentTime", 9); secondVideo.dispatchEvent(new Event("timeupdate")); });
    expect(page.player.currentTime).toBe(8);
  });
});
