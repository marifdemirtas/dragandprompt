// Pure helpers shared by the question editors: LLM response parsing,
// question validation, and Parsons problem normalization.

export const extractJsonFromResponse = (responseText) => {
  const warnings = [];
  let jsonText = responseText.trim();

  // Check for ```json ... ``` format
  const jsonBlockMatch = responseText.match(/```json\n?([\s\S]*?)\n?```/);
  if (jsonBlockMatch) {
    jsonText = jsonBlockMatch[1].trim();
  } else {
    warnings.push("Response was not properly formatted with ```json``` code block");
  }

  return { jsonText, warnings };
};

export const getQuestionFieldSpec = (type) => {
  switch (type) {
    case "MCQ":
      return "Fields to generate:\n- stem: The question text\n- correct: The correct answer\n- distractors: Array of incorrect options\n- feedback: Array of feedback messages for each distractor";
    case "True/False":
      return "Fields to generate:\n- stem: The statement to evaluate\n- label: Either 'True' or 'False'\n- feedback: Optional feedback for wrong answer";
    case "Fill in the Blank":
      return "Fields to generate:\n- stem: Instructions for what to fill in\n- area: The specific area to be filled (must be one of the changeable areas)\n- correct: The correct answer";
    case "Parsons Problem":
      return "Fields to generate:\n- stem: Instructions for arranging the blocks\n- blocks: Array of code blocks (each with 'text' and optional 'isDistractor' boolean)\n- correctOrder: Array of indices showing correct arrangement";
    case "Clickable Areas":
      return "Fields to generate:\n- stem: Instructions for what to click\n- areas: Array of area names to be clicked (must be from changeable areas)";
    case "Active Code":
      return "Fields to generate:\n- stem: Instructions for the coding task\n- initialCode: Starter code shown to the student\n- solutionCode: The solution code\n- testCases: Test cases, one per line, in format: input -> expected_output";
    case "Open-Ended Code":
      return "Fields to generate:\n- stem: Description of the open-ended coding task\n- initialCode: Starter code shown to the student\n- testCases: Optional test cases (may be an empty string)";
    default:
      return "";
  }
};

// The exporters read `correctOrder` and ignore `isDistractor`, so correctOrder
// is the source of truth: blocks it references are the solution (in its order),
// every other block is a distractor. Rebuilds the question so the flags, the
// visual order, and correctOrder all agree, and folds in the legacy
// string-valued `distractors` field that old test pages stored but no exporter
// ever read.
export const normalizeParsons = (question) => {
  const rawBlocks = (question.blocks || []).map((b) =>
    typeof b === "object"
      ? { text: b.text || "", isDistractor: !!b.isDistractor }
      : { text: String(b), isDistractor: false }
  );

  let correct;
  let distractorBlocks;
  if (Array.isArray(question.correctOrder)) {
    const order = question.correctOrder.filter(
      (i, idx, arr) =>
        Number.isInteger(i) && i >= 0 && i < rawBlocks.length && arr.indexOf(i) === idx
    );
    correct = order.map((i) => ({ text: rawBlocks[i].text, isDistractor: false }));
    distractorBlocks = rawBlocks
      .filter((_, i) => !order.includes(i))
      .map((b) => ({ text: b.text, isDistractor: true }));
  } else {
    correct = rawBlocks
      .filter((b) => !b.isDistractor)
      .map((b) => ({ text: b.text, isDistractor: false }));
    distractorBlocks = rawBlocks
      .filter((b) => b.isDistractor)
      .map((b) => ({ text: b.text, isDistractor: true }));
  }

  if (typeof question.distractors === "string" && question.distractors.trim()) {
    question.distractors
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((text) => distractorBlocks.push({ text, isDistractor: true }));
  }

  const { distractors, ...rest } = question;
  const blocks = [...correct, ...distractorBlocks];
  return { ...rest, blocks, correctOrder: correct.map((_, i) => i) };
};

// Correct order for a normalized block list: the non-distractor blocks in
// their visual order.
export const deriveCorrectOrder = (blocks) =>
  (blocks || [])
    .map((b, i) => (b && !b.isDistractor ? i : null))
    .filter((i) => i !== null);

export const getValidationErrors = (type, question = {}, { changeableAreas } = {}) => {
  const errors = [];

  // "Other" is a placeholder: it deliberately has no content yet, so nothing
  // about it can be required.
  if (type === "Other") return errors;

  const stemLabel = {
    "True/False": "Statement",
    "Parsons Problem": "Instructions",
    "Clickable Areas": "Instructions",
    "Open-Ended Code": "Task description",
  }[type] || "Question stem";

  if (!question.stem || !question.stem.trim()) {
    errors.push({ field: "stem", message: `${stemLabel} is required` });
  }

  switch (type) {
    case "MCQ": {
      if (!question.correct || !question.correct.trim()) {
        errors.push({ field: "correct", message: "Correct answer is required" });
      }
      const distractors = (question.distractors || []).filter((d) => d && d.trim());
      if (distractors.length === 0) {
        errors.push({ field: "distractors", message: "At least one distractor is required" });
      }
      break;
    }
    case "True/False":
      if (question.label !== "True" && question.label !== "False") {
        errors.push({ field: "label", message: "Select True or False" });
      }
      break;
    case "Fill in the Blank":
      if (!question.area || !String(question.area).trim()) {
        errors.push({
          field: "area",
          message: changeableAreas
            ? "Select a changeable area"
            : "Enter the area to be filled",
        });
      }
      break;
    case "Parsons Problem": {
      const solutionBlocks = (question.blocks || []).filter(
        (b) => b && !b.isDistractor && (b.text || "").trim()
      );
      if (solutionBlocks.length === 0) {
        errors.push({
          field: "blocks",
          message: "Add at least one non-distractor code block",
        });
      }
      break;
    }
    case "Clickable Areas":
      if (!Array.isArray(question.areas) || question.areas.length === 0) {
        errors.push({
          field: "areas",
          message: changeableAreas
            ? "Select at least one changeable area"
            : "Enter at least one area",
        });
      }
      break;
    default:
      break;
  }

  return errors;
};

export const parseQuestionResponse = (type, responseText, changeableAreas) => {
  const warnings = [];
  try {
    const { jsonText, warnings: extractWarnings } = extractJsonFromResponse(responseText);
    warnings.push(...extractWarnings);

    const parsed = JSON.parse(jsonText);

    let result;
    switch (type) {
      case "MCQ":
        if (!parsed.stem) warnings.push("Missing stem field");
        if (!parsed.correct) warnings.push("Missing correct answer");
        if (!Array.isArray(parsed.distractors)) warnings.push("Distractors should be an array");

        result = {
          stem: parsed.stem || "",
          correct: parsed.correct || "",
          distractors: Array.isArray(parsed.distractors) ? parsed.distractors : [],
          feedback: Array.isArray(parsed.feedback)
            ? parsed.feedback.slice(0, parsed.distractors?.length || 0)
            : Array(parsed.distractors?.length || 0).fill(""),
        };
        break;

      case "True/False":
        if (!parsed.stem) warnings.push("Missing stem field");
        if (!["True", "False"].includes(parsed.label)) warnings.push("Invalid label value");

        result = {
          stem: parsed.stem || "",
          label: ["True", "False"].includes(parsed.label) ? parsed.label : "True",
          feedback: parsed.feedback || "",
        };
        break;

      case "Fill in the Blank": {
        if (!parsed.stem) warnings.push("Missing stem field");
        if (!parsed.area) warnings.push("Missing area field");

        let area = parsed.area || "";
        if (changeableAreas) {
          if (!changeableAreas[parsed.area]) warnings.push(`Invalid area: ${parsed.area}`);
          area = changeableAreas[parsed.area] ? parsed.area : Object.keys(changeableAreas)[0];
        }

        result = {
          stem: parsed.stem || "",
          area,
          correct: parsed.correct || "",
        };
        break;
      }

      case "Parsons Problem": {
        if (!parsed.stem) warnings.push("Missing stem field");
        if (!Array.isArray(parsed.blocks)) warnings.push("Blocks should be an array");

        const blocks = Array.isArray(parsed.blocks)
          ? parsed.blocks.map((block) => {
              if (typeof block === "string") {
                return { text: block, isDistractor: false };
              }
              return {
                text: block.text || "",
                isDistractor: !!block.isDistractor,
              };
            })
          : [];

        result = normalizeParsons({
          stem: parsed.stem || "",
          blocks,
          correctOrder: Array.isArray(parsed.correctOrder)
            ? parsed.correctOrder.filter((i) => i >= 0 && i < blocks.length)
            : blocks.map((_, i) => i),
        });
        break;
      }

      case "Clickable Areas": {
        if (!parsed.stem) warnings.push("Missing stem field");
        if (!Array.isArray(parsed.areas)) warnings.push("Areas should be an array");

        let areas = Array.isArray(parsed.areas) ? parsed.areas : [];
        if (changeableAreas) {
          areas = areas.filter((area) => {
            const isValid = changeableAreas[area];
            if (!isValid) warnings.push(`Invalid area: ${area}`);
            return isValid;
          });
          if (areas.length === 0) areas = [Object.keys(changeableAreas)[0]];
        }

        result = {
          stem: parsed.stem || "",
          areas,
        };
        break;
      }

      case "Active Code":
        result = {
          stem: parsed.stem || "",
          initialCode: parsed.initialCode || "",
          solutionCode: parsed.solutionCode || "",
          testCases: parsed.testCases || "",
        };
        break;

      case "Open-Ended Code":
        result = {
          stem: parsed.stem || "",
          initialCode: parsed.initialCode || "",
          testCases: parsed.testCases || "",
        };
        break;

      default:
        result = parsed;
    }

    return { result, warnings };
  } catch (error) {
    warnings.push(`Failed to parse LLM response as JSON: ${error.message}`);
    return {
      result: { stem: responseText },
      warnings,
    };
  }
};
