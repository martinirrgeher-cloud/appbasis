import { describe, expect, it } from "vitest";
import { createCountdownTimeline } from "../src/index";

describe("Countdown announcement interval enumeration", () => {
  it("matches the second-by-second definition for short phases and interval boundaries", () => {
    for (const duration of [0, 1, 2, 4, 5, 6, 7, 8, 10, 11, 20, 31, 60]) {
      for (const interval of [0, 1, 2, 3, 5, 6, 7, 10, 30, 60, 61]) {
        const first = duration <= 5 ? duration : duration - 1;
        const expected = Array.from({ length: first }, (_, index) => first - index)
          .filter((remaining) => remaining <= 5 || (interval > 0 && remaining % interval === 0));
        const cues = createCountdownTimeline({
          rounds: 2,
          workSeconds: Math.max(1, duration),
          restSeconds: duration,
          workAnnouncementIntervalSeconds: interval,
          restAnnouncementIntervalSeconds: interval,
        });
        expect(cues.flatMap((cue) => cue.type === "remaining" && cue.phase === "rest"
          ? [[cue.remainingSeconds, cue.atSecond]]
          : [])).toEqual(expected.map((remaining) => [
          remaining, 3 + Math.max(1, duration) + duration - remaining,
        ]));
        if (duration > 0) {
          expect(cues.flatMap((cue) => cue.type === "remaining" && cue.phase === "work" && cue.round === 1
            ? [[cue.remainingSeconds, cue.atSecond]]
            : [])).toEqual(expected.map((remaining) => [remaining, 3 + duration - remaining]));
        }
      }
    }
  });

  it("retains the exact final cues at the maximum permitted duration", () => {
    const cues = createCountdownTimeline({
      rounds: 1,
      workSeconds: 86397,
      restSeconds: 0,
    });
    expect(cues.flatMap((cue) => cue.type === "remaining"
      ? [[cue.remainingSeconds, cue.atSecond]]
      : [])).toEqual([[5, 86395], [4, 86396], [3, 86397], [2, 86398], [1, 86399]]);
    expect(cues.at(-1)).toEqual({
      type: "finished", atSecond: 86400, phase: "finished", round: 1, value: "Fertig",
    });
  });
});
