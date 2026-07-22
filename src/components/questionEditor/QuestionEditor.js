import React, { useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  CircularProgress,
} from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import SaveIcon from "@mui/icons-material/Save";
import TipsAndUpdatesIcon from "@mui/icons-material/TipsAndUpdates";
import { QUESTION_TYPES } from "./questionTypes";
import useLlmSuggest from "./useLlmSuggest";
import { DRAFT_MODE } from "../../config";
import {
  getValidationErrors,
  getQuestionFieldSpec,
  normalizeParsons,
} from "../../utils/questionSchema";

const initialValue = (editingQuestion) => {
  if (!editingQuestion) return {};
  const { type, ...rest } = editingQuestion;
  return type === "Parsons Problem" ? normalizeParsons(rest) : rest;
};

// Shared add/edit panel for questions, used by both the plan editor and the
// test page editor. Owns the draft state; the parent only receives the
// finished question via onSubmit. Remount (via key) to switch the question
// being edited.
const QuestionEditor = ({
  allowedTypes,
  changeableAreas,
  planContext,
  contextDescription,
  llmKey,
  editingQuestion = null,
  onSubmit,
  onCancel,
  onNotify,
}) => {
  const isEditing = Boolean(editingQuestion);
  const [type, setType] = useState(editingQuestion?.type ?? null);
  const [value, setValue] = useState(() => initialValue(editingQuestion));
  const [touched, setTouched] = useState({});

  const notify = onNotify || ((message) => alert(message));
  const { suggest, isLoading } = useLlmSuggest({ llmKey, changeableAreas, onNotify });

  const errors = type ? getValidationErrors(type, value, { changeableAreas }) : [];
  const errorFor = (field) =>
    touched[field] ? errors.find((e) => e.field === field)?.message : undefined;
  const markTouched = (field) => setTouched((prev) => ({ ...prev, [field]: true }));

  const updateValue = (patchOrFn) =>
    setValue((prev) => ({
      ...prev,
      ...(typeof patchOrFn === "function" ? patchOrFn(prev) : patchOrFn),
    }));

  const handleTypeChange = (e, newType) => {
    setType(newType);
    setValue(newType ? QUESTION_TYPES[newType].defaults() : {});
    setTouched({});
  };

  const handleSubmit = () => {
    if (errors.length > 0) return;
    onSubmit({ ...value, type });
    if (!isEditing) {
      setType(null);
      setValue({});
      setTouched({});
    }
  };

  const buildPrompt = () => {
    if (planContext) {
      const changeableAreasExplanation = Object.entries(changeableAreas || {})
        .map(([key, val]) => `${key}: ${val}`)
        .join("\n");

      return `Generate a JSON output (and nothing else) to act as a possible programming exercise. Your context will be a programming plan, which is a common template in the target domain with certain fields

Question type: ${type}
${getQuestionFieldSpec(type)}

Plan name: ${planContext.plan_name || "Unnamed Plan"}
Plan goal: ${planContext.goal || "No goal specified"}
Code template for the plan:
${planContext.code_template?.lines?.join("\n") || "No code template"}
Parts in the template that can change are annotated with @ signs. These parts are:
${changeableAreasExplanation}

In your question, situate this plan in a particular context.`;
    }

    return `Given this programming exercise preamble:

"${contextDescription}"

Generate a ${type} question that tests the concepts described in the preamble.

${getQuestionFieldSpec(type)}

Respond with a JSON object containing exactly those fields, inside a \`\`\`json code block, and nothing else.`;
  };

  // Draft mode keeps the package hand-written: no LLM suggestions offered.
  const canSuggest =
    !DRAFT_MODE && (Boolean(planContext) || Boolean(contextDescription?.trim()));

  const handleSuggest = async () => {
    if (!canSuggest) {
      notify("Please enter a preamble first.");
      return;
    }
    const suggestion = await suggest({ type, prompt: buildPrompt() });
    if (suggestion) {
      setValue((prev) => ({ ...prev, ...suggestion }));
    }
  };

  const FieldsComponent = type ? QUESTION_TYPES[type].Fields : null;

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        {isEditing ? "Edit Question" : "Add New Question"}
      </Typography>
      <Box sx={{ mb: 2 }}>
        <ToggleButtonGroup
          value={type}
          exclusive
          onChange={handleTypeChange}
          sx={{ flexWrap: "wrap" }}
        >
          {allowedTypes.map((t) => (
            <ToggleButton value={t} key={t}>
              {QUESTION_TYPES[t].icon}
              <Box sx={{ ml: 1 }}>{t}</Box>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>

      {!type && (
        <Typography variant="body2" color="text.secondary">
          Pick a question type to start — you'll only see the fields that type needs.
        </Typography>
      )}

      {FieldsComponent && (
        <FieldsComponent
          value={value}
          onChange={updateValue}
          changeableAreas={changeableAreas}
          planContext={planContext}
          errorFor={errorFor}
          markTouched={markTouched}
          onNotify={notify}
        />
      )}

      {type && (
        <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end", gap: 2 }}>
          {!isEditing && canSuggest && (
            <Button
              variant="outlined"
              onClick={handleSuggest}
              disabled={isLoading}
              startIcon={isLoading ? <CircularProgress size={20} /> : <TipsAndUpdatesIcon />}
            >
              {isLoading ? "Generating..." : "Ask for Suggestion"}
            </Button>
          )}
          <Tooltip title={errors.length > 0 ? errors.map((e) => e.message).join(" • ") : ""}>
            <span>
              <Button
                variant="contained"
                color="primary"
                disabled={errors.length > 0}
                startIcon={isEditing ? <SaveIcon /> : <AddCircleOutlineIcon />}
                onClick={handleSubmit}
              >
                {isEditing ? "Save Changes" : "Add Question"}
              </Button>
            </span>
          </Tooltip>
          {isEditing && (
            <Button variant="outlined" color="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </Box>
      )}
    </Paper>
  );
};

export default QuestionEditor;
