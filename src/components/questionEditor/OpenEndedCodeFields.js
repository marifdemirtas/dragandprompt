import React from "react";
import { Box, TextField, Typography } from "@mui/material";
import { Editor } from "@monaco-editor/react";
import OptionalSection from "./OptionalSection";

const editorOptions = {
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontSize: 14,
};

const OpenEndedCodeFields = ({ value, onChange, errorFor, markTouched }) => (
  <Box sx={{ p: 2 }}>
    <TextField
      label="Task Description"
      required
      fullWidth
      margin="normal"
      multiline
      rows={3}
      value={value.stem || ""}
      helperText={errorFor("stem") || "Describe the open-ended coding task the student should solve"}
      error={Boolean(errorFor("stem"))}
      onBlur={() => markTouched("stem")}
      onChange={(e) => onChange({ stem: e.target.value })}
    />
    <OptionalSection label="Starter Code (optional)" defaultOpen={Boolean(value.initialCode)}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        Starter Code:
      </Typography>
      <Editor
        height="200px"
        defaultLanguage="python"
        value={value.initialCode || ""}
        onChange={(code) => onChange({ initialCode: code })}
        options={editorOptions}
      />
    </OptionalSection>
    <OptionalSection label="Test Cases (optional)" defaultOpen={Boolean(value.testCases)}>
      <TextField
        label="Test Cases (one per line)"
        fullWidth
        multiline
        rows={3}
        value={value.testCases || ""}
        onChange={(e) => onChange({ testCases: e.target.value })}
        helperText="Format: call -> expected_output. Leave empty for a fully open-ended task: students can still run their code, and the submission is left for manual review."
      />
    </OptionalSection>
  </Box>
);

export default OpenEndedCodeFields;
