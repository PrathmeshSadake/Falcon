import { describe, expect, it } from "vitest";
import {
  companionGuides,
  reviewInstructions,
  selectCompanions,
  verifyInstructions,
} from "./skills";

describe("skills", () => {
  it("builds both prompts with every part filled in", () => {
    for (const text of [reviewInstructions(), verifyInstructions()]) {
      expect(text).not.toMatch(/\{\{|\}\}/);
      expect(text).toContain("=== REVIEW DATA ===");
    }
    expect(reviewInstructions()).toContain("**Injection**");
    expect(reviewInstructions()).toContain("Software Supply Chain Failures");
  });

  it("selects the guide that fits the code", () => {
    const files = [
      {
        path: "src/auth/session.ts",
        content: "session cookie login logout jwt password oauth csrf ".repeat(3),
      },
    ];
    expect(selectCompanions(files)[0]).toBe("WEB-PROTOCOL-AND-AUTH.md");
    expect(selectCompanions([{ path: "a.ts", content: "const a = 1" }])).toEqual([]);
    expect(companionGuides(["CLIENT-SIDE.md"])).toContain("# Client-Side");
  });
});
