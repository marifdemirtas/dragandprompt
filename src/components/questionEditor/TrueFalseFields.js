import React from "react";
import { Box, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import OptionalSection from "./OptionalSection";

const TrueFalseFields = ({ value, onChange, errorFor, markTouched }) => (
  <Box sx={{ p: 2 }}>
    <TextField
      label="Statement"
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
    <Box sx={{ mt: 2 }}>
      <ToggleButtonGroup
        value={value.label}
        exclusive
        onChange={(e, label) => {
          if (label !== null) onChange({ label });
        }}
      >
        <ToggleButton value="True">True</ToggleButton>
        <ToggleButton value="False">False</ToggleButton>
      </ToggleButtonGroup>
      <OptionalSection
        label="Feedback for wrong answer (optional)"
        defaultOpen={Boolean(value.feedback)}
      >
        <TextField
          label="Feedback for wrong answer"
          fullWidth
          value={value.feedback || ""}
          onChange={(e) => onChange({ feedback: e.target.value })}
          helperText="This feedback will be shown when student selects the wrong option"
        />
      </OptionalSection>
    </Box>
  </Box>
);

export default TrueFalseFields;
