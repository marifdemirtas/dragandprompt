import React from "react";
import { Alert, Box, TextField } from "@mui/material";

// "Other" question type (draft mode only): a placeholder that reserves a slot
// in the exported outline. Nothing here is student-facing — the note is
// carried into the question's Instructor TODO box in the PL package.
const PlaceholderFields = ({ value, onChange }) => (
  <Box sx={{ p: 2 }}>
    <Alert severity="info" sx={{ mb: 2 }}>
      This reserves a spot in the outline. The exported PrairieLearn question is
      empty apart from an Instructor TODO box — the instructor writes the real
      question there.
    </Alert>
    <TextField
      label="Note for the instructor (optional)"
      fullWidth
      margin="normal"
      multiline
      rows={3}
      value={value.stem || ""}
      helperText="What should go here? e.g. “a Parsons problem on rebuilding the accumulator loop”"
      onChange={(e) => onChange({ stem: e.target.value })}
    />
  </Box>
);

export default PlaceholderFields;
