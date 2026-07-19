import React, { useState } from "react";
import { Box, TextField, Typography, Chip, Alert, FormHelperText } from "@mui/material";

const ClickableAreasFields = ({ value, onChange, changeableAreas, errorFor, markTouched }) => {
  const selectedAreas = value.areas || [];
  // Raw text for the free-text fallback, so typing a comma isn't swallowed by
  // the parse-and-rejoin round trip.
  const [rawAreas, setRawAreas] = useState(selectedAreas.join(", "));

  return (
    <Box sx={{ p: 2 }}>
      <TextField
        label="Instructions"
        required
        fullWidth
        margin="normal"
        multiline
        rows={2}
        value={value.stem || ""}
        helperText={errorFor("stem") || "Describe what areas should be clicked"}
        error={Boolean(errorFor("stem"))}
        onBlur={() => markTouched("stem")}
        onChange={(e) => onChange({ stem: e.target.value })}
      />
      {changeableAreas ? (
        Object.keys(changeableAreas).length === 0 ? (
          <Alert severity="info" sx={{ mt: 2 }}>
            Define changeable areas in the code template first — a Clickable Areas
            question asks students to click them.
          </Alert>
        ) : (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
              Select Changeable Areas:
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {Object.keys(changeableAreas).map((area) => (
                <Chip
                  key={area}
                  label={area}
                  clickable
                  color={selectedAreas.includes(area) ? "primary" : "default"}
                  onClick={() => {
                    const areas = selectedAreas.includes(area)
                      ? selectedAreas.filter((a) => a !== area)
                      : [...selectedAreas, area];
                    onChange({ areas });
                  }}
                />
              ))}
            </Box>
            {errorFor("areas") && <FormHelperText error>{errorFor("areas")}</FormHelperText>}
          </>
        )
      ) : (
        <TextField
          label="Areas to Click (comma-separated)"
          required
          fullWidth
          margin="normal"
          value={rawAreas}
          error={Boolean(errorFor("areas"))}
          onBlur={() => markTouched("areas")}
          onChange={(e) => {
            setRawAreas(e.target.value);
            const areas = e.target.value
              .split(",")
              .map((a) => a.trim())
              .filter((a) => a);
            onChange({ areas });
          }}
          helperText={
            errorFor("areas") ||
            "Note: on test pages this type exports to PrairieLearn only; Runestone export requires a plan code template"
          }
        />
      )}
    </Box>
  );
};

export default ClickableAreasFields;
