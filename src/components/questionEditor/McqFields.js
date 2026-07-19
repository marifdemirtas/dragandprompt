import React from "react";
import { Box, TextField, Typography, IconButton, Button } from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import DeleteIcon from "@mui/icons-material/Delete";
import OptionalSection from "./OptionalSection";

const McqFields = ({ value, onChange, errorFor, markTouched }) => {
  const distractors = value.distractors || [""];
  const feedback = value.feedback || [];
  const hasFeedback = feedback.some((f) => f && f.trim());

  return (
    <Box sx={{ p: 2 }}>
      <TextField
        label="Question Stem"
        required
        fullWidth
        margin="normal"
        multiline
        rows={2}
        value={value.stem || ""}
        error={Boolean(errorFor("stem"))}
        helperText={errorFor("stem")}
        onBlur={() => markTouched("stem")}
        onChange={(e) => onChange({ stem: e.target.value })}
      />
      <TextField
        label="Correct Answer"
        required
        fullWidth
        margin="normal"
        value={value.correct || ""}
        error={Boolean(errorFor("correct"))}
        helperText={errorFor("correct")}
        onBlur={() => markTouched("correct")}
        onChange={(e) => onChange({ correct: e.target.value })}
      />
      <Box sx={{ mt: 2 }}>
        <Typography variant="subtitle2">Distractors:</Typography>
        <Typography variant="caption" color="text.secondary">
          Incorrect options shown alongside the correct answer
        </Typography>
        {distractors.map((distractor, idx) => (
          <Box key={idx} sx={{ display: "flex", gap: 1, mt: 1 }}>
            <TextField
              label={`Distractor ${idx + 1}`}
              size="small"
              fullWidth
              required={idx === 0}
              value={distractor}
              error={idx === 0 && Boolean(errorFor("distractors"))}
              helperText={idx === 0 ? errorFor("distractors") : undefined}
              onBlur={() => markTouched("distractors")}
              onChange={(e) => {
                const newDistractors = [...distractors];
                newDistractors[idx] = e.target.value;
                onChange({ distractors: newDistractors });
              }}
            />
            <IconButton
              size="small"
              color="error"
              onClick={() => {
                const newDistractors = [...distractors];
                const newFeedback = [...feedback];
                newDistractors.splice(idx, 1);
                newFeedback.splice(idx, 1);
                onChange({ distractors: newDistractors, feedback: newFeedback });
              }}
            >
              <DeleteIcon />
            </IconButton>
          </Box>
        ))}
        <Button
          startIcon={<AddCircleOutlineIcon />}
          onClick={() =>
            onChange({
              distractors: [...distractors, ""],
              feedback: [...feedback, ""],
            })
          }
          sx={{ mt: 1 }}
        >
          Add Distractor
        </Button>
      </Box>
      <OptionalSection label="Feedback for wrong answers (optional)" defaultOpen={hasFeedback}>
        {distractors.map((distractor, idx) => (
          <TextField
            key={idx}
            label={`Feedback for ${distractor.trim() ? `"${distractor}"` : `Distractor ${idx + 1}`}`}
            size="small"
            fullWidth
            sx={{ mt: 1 }}
            value={feedback[idx] || ""}
            onChange={(e) => {
              const newFeedback = [...feedback];
              newFeedback[idx] = e.target.value;
              onChange({ feedback: newFeedback });
            }}
          />
        ))}
      </OptionalSection>
    </Box>
  );
};

export default McqFields;
