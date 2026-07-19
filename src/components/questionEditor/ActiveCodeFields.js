import React from "react";
import { Box, TextField, Typography } from "@mui/material";
import { Editor } from "@monaco-editor/react";
import OptionalSection from "./OptionalSection";

const editorOptions = {
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontSize: 14,
};

const ActiveCodeFields = ({ value, onChange, errorFor, markTouched }) => (
  <Box sx={{ p: 2 }}>
    <TextField
      label="Question Instructions"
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
    <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
      Initial Code:
    </Typography>
    <Editor
      height="200px"
      defaultLanguage="python"
      value={value.initialCode || ""}
      onChange={(code) => onChange({ initialCode: code })}
      options={editorOptions}
    />
    <TextField
      label="Test Cases (one per line)"
      fullWidth
      margin="normal"
      multiline
      rows={3}
      value={value.testCases || ""}
      onChange={(e) => onChange({ testCases: e.target.value })}
      helperText="Enter test cases in format: input -> expected_output"
    />
    <OptionalSection label="Solution Code (optional)" defaultOpen={Boolean(value.solutionCode)}>
      <Editor
        height="200px"
        defaultLanguage="python"
        value={value.solutionCode || ""}
        onChange={(code) => onChange({ solutionCode: code })}
        options={editorOptions}
      />
    </OptionalSection>
  </Box>
);

export default ActiveCodeFields;
