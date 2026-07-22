import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  Box,
  Typography,
} from "@mui/material";
import { Editor } from "@monaco-editor/react";

const EMPTY_TEMPLATE = {
  lines: [],
  changeable_areas: {},
  changeable_areas_annotations: {},
  changeable_areas_colors: {},
};

const EMPTY_METADATA = {
  description: "",
  usage: "",
  instruction: "",
};

// New plans are created outside every integrated example; they are added to
// one later by dragging the card onto an example tab (or from All Plans).
const AddPlanModal = ({ open, onClose, onSave }) => {
  const [planName, setPlanName] = useState("");
  const [goal, setGoal] = useState("");
  const [description, setDescription] = useState("");
  const [usage, setUsage] = useState("");
  const [instruction, setInstruction] = useState("");
  const [codeTemplate, setCodeTemplate] = useState("");

  useEffect(() => {
    if (!open) return;

    setPlanName("");
    setGoal("");
    setDescription("");
    setUsage("");
    setInstruction("");
    setCodeTemplate("");
  }, [open]);

  const handleSave = () => {
    const trimmedName = planName.trim();
    const trimmedGoal = goal.trim();

    if (!trimmedName || !trimmedGoal) {
      return;
    }

    onSave({
      plan_name: trimmedName,
      goal: trimmedGoal,
      isTest: false,
      plan_metadata: {
        ...EMPTY_METADATA,
        description: description.trim(),
        usage: usage.trim(),
        instruction: instruction.trim(),
      },
      code_template: codeTemplate.trim()
        ? {
            ...EMPTY_TEMPLATE,
            lines: codeTemplate.split("\n"),
          }
        : EMPTY_TEMPLATE,
      questions: [],
    });
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Add New Plan</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Create a new programming plan with a goal and an optional starter template.
          The plan starts out on its own — drag its card onto an example tab when you
          want it in an integrated example.
        </Typography>

        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={12}>
            <TextField
              label="Plan Name"
              fullWidth
              required
              value={planName}
              onChange={(event) => setPlanName(event.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Goal"
              fullWidth
              required
              multiline
              minRows={2}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Description"
              fullWidth
              multiline
              minRows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Usage"
              fullWidth
              multiline
              minRows={3}
              value={usage}
              onChange={(event) => setUsage(event.target.value)}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Instruction"
              fullWidth
              multiline
              minRows={3}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <Typography variant="subtitle2" gutterBottom>
              Starter Code Template
            </Typography>
            <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
              <Editor
                height="260px"
                defaultLanguage="python"
                value={codeTemplate}
                onChange={(code) => setCodeTemplate(code ?? "")}
                options={{
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  fontSize: 14,
                }}
              />
            </Box>
            <Typography variant="caption" color="text.secondary">
              Optional. You can mark the changeable areas after creating the plan —
              the plan editor opens next.
            </Typography>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={!planName.trim() || !goal.trim()}>
          Create Plan
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddPlanModal;