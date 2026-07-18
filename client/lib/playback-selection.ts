import type { AnalysisEvent, Session } from "../../shared/session-schema";

export interface PlaybackState {
  activeMeasure: number | null;
  activeEvent: AnalysisEvent | null;
  nextEvent: AnalysisEvent | null;
}

const severityRank: Record<AnalysisEvent["severity"], number> = { high: 3, medium: 2, low: 1 };

const normalizedTime = (time: number) => Number.isFinite(time) && time > 0 ? time : 0;
const compareIds = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;

export const selectPlaybackState = (session: Session, currentTime: number): PlaybackState => {
  const time = normalizedTime(currentTime);
  const finalMeasureIndex = session.measures.length - 1;
  const activeMeasure = session.measures.find((measure, index) =>
    time >= measure.startTime && (time < measure.endTime || (index === finalMeasureIndex && time === measure.endTime)),
  )?.number ?? null;

  const activeEvents = session.events.filter((event) => time >= Math.max(0, event.videoTime - 0.25) && time <= event.windowEnd);
  const activeEvent = activeEvents.sort((left, right) =>
    severityRank[right.severity] - severityRank[left.severity]
    || left.videoTime - right.videoTime
    || compareIds(left.id, right.id),
  )[0] ?? null;

  const nextEvent = session.events
    .filter((event) => Math.max(0, event.videoTime - 0.25) > time)
    .sort((left, right) => left.videoTime - right.videoTime || compareIds(left.id, right.id))[0] ?? null;

  return { activeMeasure, activeEvent, nextEvent };
};
