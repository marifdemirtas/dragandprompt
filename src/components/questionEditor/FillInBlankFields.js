import React from "react";
import { Box, TextField, Typography, Chip, Alert, FormHelperText } from "@mui/material";

const FillInBlankFields = ({ value, onChange, changeableAreas, errorFor, markTouched }) => (
  <Box sx={{ p: 2 }}>
    <TextField
      label="Question Stem"
      required
      fullWidth
      margin="normal"
      multiline
      rows={2}
      value={value.stem || ""}
      helperText={errorFor("stem") || "Describe what needs to be filled in"}
      error={Boolean(errorFor("stem"))}
      onBlur={() => markTouched("stem")}
      onChange={(e) => onChange({ stem: e.target.value })}
    />
    {changeableAreas ? (
      Object.keys(changeableAreas).length === 0 ? (
        <Alert severity="info" sx={{ mt: 2 }}>
          Define changeable areas in the code template first — a Fill in the Blank
          question blanks out one of them.
        </Alert>
      ) : (
        <>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
            Select Changeable Area:
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {Object.keys(changeableAreas).map((area) => (
              <Chip
                key={area}
                label={area}
                clickable
                color={value.area === area ? "primary" : "default"}
                onClick={() => onChange({ area })}
              />
            ))}
          </Box>
          {errorFor("area") && <FormHelperText error>{errorFor("area")}</FormHelperText>}
        </>
      )
    ) : (
      <TextField
        label="Area (what should be filled)"
        required
        fullWidth
        margin="normal"
        value={value.area || ""}
        error={Boolean(errorFor("area"))}
        onBlur={() => markTouched("area")}
        onChange={(e) => onChange({ area: e.target.value })}
        helperText={
          errorFor("area") ||
          "Note: on test pages this type exports to PrairieLearn only; Runestone export requires a plan code template"
        }
      />
    )}
  </Box>
);

export default FillInBlankFields;
