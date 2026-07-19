import {
  normalizeParsons,
  deriveCorrectOrder,
  getValidationErrors,
  parseQuestionResponse,
  extractJsonFromResponse,
} from "./questionSchema";

describe("normalizeParsons", () => {
  test("keeps an already-consistent question unchanged", () => {
    const question = {
      stem: "Arrange",
      blocks: [
        { text: "a", isDistractor: false },
        { text: "b", isDistractor: false },
        { text: "c", isDistractor: false },
      ],
      correctOrder: [0, 1, 2],
    };
    const result = normalizeParsons(question);
    expect(result.blocks).toEqual(question.blocks);
    expect(result.correctOrder).toEqual([0, 1, 2]);
    expect(result.stem).toBe("Arrange");
  });

  test("reorders blocks so the exported solution sequence is preserved", () => {
    const question = {
      blocks: [
        { text: "third", isDistractor: false },
        { text: "first", isDistractor: false },
        { text: "second", isDistractor: false },
      ],
      correctOrder: [1, 2, 0],
    };
    const result = normalizeParsons(question);
    // The exporters read blocks[correctOrder[i]]; the solution sequence
    // must be identical before and after normalization.
    expect(result.correctOrder.map((i) => result.blocks[i].text)).toEqual([
      "first",
      "second",
      "third",
    ]);
    expect(result.correctOrder).toEqual([0, 1, 2]);
  });

  test("correctOrder wins when it disagrees with isDistractor flags", () => {
    const question = {
      blocks: [
        { text: "a", isDistractor: true }, // flagged, but in correctOrder
        { text: "b", isDistractor: false },
        { text: "c", isDistractor: false }, // not flagged, but absent from correctOrder
      ],
      correctOrder: [0, 1],
    };
    const result = normalizeParsons(question);
    expect(result.blocks).toEqual([
      { text: "a", isDistractor: false },
      { text: "b", isDistractor: false },
      { text: "c", isDistractor: true },
    ]);
    expect(result.correctOrder).toEqual([0, 1]);
  });

  test("folds legacy string distractors into distractor blocks and drops the field", () => {
    const question = {
      blocks: [
        { text: "a", isDistractor: false },
        { text: "b", isDistractor: false },
      ],
      correctOrder: [0, 1],
      distractors: "x\n y \n",
    };
    const result = normalizeParsons(question);
    expect(result.blocks).toEqual([
      { text: "a", isDistractor: false },
      { text: "b", isDistractor: false },
      { text: "x", isDistractor: true },
      { text: "y", isDistractor: true },
    ]);
    expect(result.correctOrder).toEqual([0, 1]);
    expect(result).not.toHaveProperty("distractors");
  });

  test("derives order from flags when correctOrder is missing", () => {
    const question = {
      blocks: [
        { text: "a", isDistractor: false },
        { text: "d", isDistractor: true },
        { text: "b", isDistractor: false },
      ],
    };
    const result = normalizeParsons(question);
    expect(result.blocks).toEqual([
      { text: "a", isDistractor: false },
      { text: "b", isDistractor: false },
      { text: "d", isDistractor: true },
    ]);
    expect(result.correctOrder).toEqual([0, 1]);
  });

  test("ignores out-of-range and duplicate correctOrder indices", () => {
    const question = {
      blocks: [
        { text: "a", isDistractor: false },
        { text: "b", isDistractor: false },
      ],
      correctOrder: [0, 0, 5, 1],
    };
    const result = normalizeParsons(question);
    expect(result.correctOrder).toEqual([0, 1]);
    expect(result.blocks.map((b) => b.text)).toEqual(["a", "b"]);
  });

  test("accepts plain-string blocks", () => {
    const result = normalizeParsons({ blocks: ["a", "b"], correctOrder: [1, 0] });
    expect(result.blocks).toEqual([
      { text: "b", isDistractor: false },
      { text: "a", isDistractor: false },
    ]);
    expect(result.correctOrder).toEqual([0, 1]);
  });
});

describe("deriveCorrectOrder", () => {
  test("returns indices of non-distractor blocks in visual order", () => {
    expect(
      deriveCorrectOrder([
        { text: "a", isDistractor: false },
        { text: "d", isDistractor: true },
        { text: "b", isDistractor: false },
      ])
    ).toEqual([0, 2]);
  });

  test("handles empty and missing lists", () => {
    expect(deriveCorrectOrder([])).toEqual([]);
    expect(deriveCorrectOrder(undefined)).toEqual([]);
  });
});

describe("getValidationErrors", () => {
  test("requires stem for every type", () => {
    for (const type of ["MCQ", "True/False", "Fill in the Blank", "Parsons Problem", "Clickable Areas", "Active Code", "Open-Ended Code"]) {
      const errors = getValidationErrors(type, {});
      expect(errors.some((e) => e.field === "stem")).toBe(true);
    }
  });

  test("MCQ requires correct answer and at least one distractor", () => {
    const errors = getValidationErrors("MCQ", { stem: "q", distractors: ["", "  "] });
    expect(errors.map((e) => e.field).sort()).toEqual(["correct", "distractors"]);

    expect(
      getValidationErrors("MCQ", { stem: "q", correct: "a", distractors: ["b"] })
    ).toEqual([]);
  });

  test("True/False requires a True or False label", () => {
    expect(getValidationErrors("True/False", { stem: "s" }).map((e) => e.field)).toEqual(["label"]);
    expect(getValidationErrors("True/False", { stem: "s", label: "True" })).toEqual([]);
  });

  test("Fill in the Blank requires an area", () => {
    expect(getValidationErrors("Fill in the Blank", { stem: "s" }).map((e) => e.field)).toEqual(["area"]);
    expect(getValidationErrors("Fill in the Blank", { stem: "s", area: "x" })).toEqual([]);
  });

  test("Parsons requires at least one non-distractor block with text", () => {
    const onlyDistractors = {
      stem: "s",
      blocks: [{ text: "d", isDistractor: true }, { text: "", isDistractor: false }],
    };
    expect(getValidationErrors("Parsons Problem", onlyDistractors).map((e) => e.field)).toEqual(["blocks"]);

    expect(
      getValidationErrors("Parsons Problem", {
        stem: "s",
        blocks: [{ text: "a", isDistractor: false }],
      })
    ).toEqual([]);
  });

  test("Clickable Areas requires at least one area", () => {
    expect(getValidationErrors("Clickable Areas", { stem: "s", areas: [] }).map((e) => e.field)).toEqual(["areas"]);
    expect(getValidationErrors("Clickable Areas", { stem: "s", areas: ["a"] })).toEqual([]);
  });
});

describe("extractJsonFromResponse", () => {
  test("extracts from a ```json code block", () => {
    const { jsonText, warnings } = extractJsonFromResponse('```json\n{"a": 1}\n```');
    expect(jsonText).toBe('{"a": 1}');
    expect(warnings).toEqual([]);
  });

  test("falls back to the raw text with a warning", () => {
    const { jsonText, warnings } = extractJsonFromResponse('{"a": 1}');
    expect(jsonText).toBe('{"a": 1}');
    expect(warnings.length).toBe(1);
  });
});

describe("parseQuestionResponse", () => {
  test("normalizes a Parsons response so flags and order agree", () => {
    const response = JSON.stringify({
      stem: "arrange",
      blocks: [{ text: "b" }, { text: "a" }, { text: "d", isDistractor: true }],
      correctOrder: [1, 0],
    });
    const { result } = parseQuestionResponse("Parsons Problem", response);
    expect(result.blocks).toEqual([
      { text: "a", isDistractor: false },
      { text: "b", isDistractor: false },
      { text: "d", isDistractor: true },
    ]);
    expect(result.correctOrder).toEqual([0, 1]);
  });

  test("validates areas against changeableAreas when provided", () => {
    const areas = { alpha: ["1"], beta: ["2"] };
    const { result, warnings } = parseQuestionResponse(
      "Fill in the Blank",
      JSON.stringify({ stem: "s", area: "bogus" }),
      areas
    );
    expect(result.area).toBe("alpha");
    expect(warnings.some((w) => w.includes("Invalid area"))).toBe(true);
  });

  test("keeps free-text areas when no changeableAreas given (test pages)", () => {
    const { result } = parseQuestionResponse(
      "Fill in the Blank",
      JSON.stringify({ stem: "s", area: "anything" })
    );
    expect(result.area).toBe("anything");
  });

  test("falls back to stem-only on unparseable responses", () => {
    const { result, warnings } = parseQuestionResponse("MCQ", "not json at all");
    expect(result).toEqual({ stem: "not json at all" });
    expect(warnings.length).toBeGreaterThan(0);
  });
});
