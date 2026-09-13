import { describe, expect, it } from "vitest";
import {
  canTransition, isOverdue, observationSchema, taskSchema, taskUpdateSchema, transitionSchema,
} from "../src/domain/tasks";

const baseTask = {
  id: crypto.randomUUID(), farmId: crypto.randomUUID(), zoneId: null, penId: null,
  title: "Check water lines", instructions: "", taskType: "water_check", priority: "normal",
  dueAt: null, assignedToUserId: null,
};

describe("task status transitions", () => {
  it("allows the documented forward transitions", () => {
    expect(canTransition("open", "assigned")).toBe(true);
    expect(canTransition("assigned", "in_progress")).toBe(true);
    expect(canTransition("in_progress", "completed")).toBe(true);
    expect(canTransition("in_progress", "blocked")).toBe(true);
    expect(canTransition("blocked", "in_progress")).toBe(true);
  });
  it("rejects nonsense transitions out of terminal states", () => {
    expect(canTransition("completed", "in_progress")).toBe(false);
    expect(canTransition("cancelled", "completed")).toBe(false);
    expect(canTransition("completed", "cancelled")).toBe(false);
  });
  it("rejects skipping straight from open/blocked to completed", () => {
    expect(canTransition("open", "completed")).toBe(false);
    expect(canTransition("blocked", "completed")).toBe(false);
  });
  it("allows cancellation from any non-terminal state", () => {
    for (const s of ["open", "assigned", "in_progress", "blocked"] as const) expect(canTransition(s, "cancelled")).toBe(true);
  });
});

describe("overdue derivation", () => {
  it("is overdue only when due in the past and not terminal", () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const future = new Date(Date.now() + 100000).toISOString();
    expect(isOverdue({ due_at: past, status: "open" })).toBe(true);
    expect(isOverdue({ due_at: future, status: "open" })).toBe(false);
    expect(isOverdue({ due_at: null, status: "open" })).toBe(false);
    expect(isOverdue({ due_at: past, status: "completed" })).toBe(false);
    expect(isOverdue({ due_at: past, status: "cancelled" })).toBe(false);
    expect(isOverdue({ due_at: past, status: "in_progress" })).toBe(true);
  });
});

describe("task schema validation", () => {
  it("accepts a well-formed task", () => { expect(() => taskSchema.parse(baseTask)).not.toThrow(); });
  it("rejects a pen without a zone", () => {
    expect(() => taskSchema.parse({ ...baseTask, penId: crypto.randomUUID(), zoneId: null })).toThrow();
  });
  it("rejects an empty title", () => { expect(() => taskSchema.parse({ ...baseTask, title: "" })).toThrow(); });
  it("rejects unknown fields (strict schema)", () => {
    expect(() => taskSchema.parse({ ...baseTask, extra: "nope" })).toThrow();
  });
  it("update schema omits scope fields", () => {
    const v = taskUpdateSchema.parse({ id: baseTask.id, title: "Updated", instructions: "", taskType: "feeding", priority: "high", dueAt: null });
    expect(v.title).toBe("Updated");
  });
});

describe("transition schema", () => {
  it("requires a note when blocking or cancelling", () => {
    expect(() => transitionSchema.parse({ id: baseTask.id, status: "blocked", note: "" })).toThrow();
    expect(() => transitionSchema.parse({ id: baseTask.id, status: "cancelled", note: "" })).toThrow();
    expect(() => transitionSchema.parse({ id: baseTask.id, status: "blocked", note: "Fan is dead" })).not.toThrow();
  });
  it("does not require a note to start or complete", () => {
    expect(() => transitionSchema.parse({ id: baseTask.id, status: "in_progress", note: "" })).not.toThrow();
    expect(() => transitionSchema.parse({ id: baseTask.id, status: "completed", note: "" })).not.toThrow();
  });
});

describe("observation schema", () => {
  const base = {
    id: crypto.randomUUID(), farmId: crypto.randomUUID(), zoneId: null, penId: null, taskId: null,
    category: "general", severity: null, note: "Fan 3 not spinning", observedAt: new Date().toISOString(),
  };
  it("accepts a well-formed observation", () => { expect(() => observationSchema.parse(base)).not.toThrow(); });
  it("rejects an empty note", () => { expect(() => observationSchema.parse({ ...base, note: "" })).toThrow(); });
  it("rejects a future observed time", () => {
    expect(() => observationSchema.parse({ ...base, observedAt: new Date(Date.now() + 100000).toISOString() })).toThrow();
  });
  it("rejects a pen without a zone", () => {
    expect(() => observationSchema.parse({ ...base, penId: crypto.randomUUID(), zoneId: null })).toThrow();
  });
});
