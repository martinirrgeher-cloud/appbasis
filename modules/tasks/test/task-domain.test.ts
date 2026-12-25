import { describe, expect, it } from "vitest";
import { createTask, toggleTaskStatus } from "../src/domain/task";

describe("task domain values", () => {
  it("trims input and preserves content when toggled twice", () => {
    const task = createTask({ title: "  Warm-up  ", description: "  Easy pace  " }, "42");
    expect(task).toEqual({ id: "42", title: "Warm-up", description: "Easy pace", status: "open" });
    expect(toggleTaskStatus(toggleTaskStatus(task))).toEqual(task);
  });
});
