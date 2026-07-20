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

const AddPlanModal = ({ open, onClose, onSave, availableGroups = [], defaultGroup = "Ungrouped" }) => {
  const [planName, setPlanName] = useState("");
  const [goal, setGoal] = useState("");
  const [group, setGroup] = useState(defaultGroup);
  const [description, setDescription] = useState("");
  const [usage, setUsage] = useState("");
  const [instruction, setInstruction] = useState("");
  const [codeTemplate, setCodeTemplate] = useState("");

  useEffect(() => {
    if (!open) return;

    setPlanName("");
    setGoal("");
    setGroup(defaultGroup);
    setDescription("");
    setUsage("");
    setInstruction("");
    setCodeTemplate("");
  }, [open, defaultGroup]);

  const handleSave = () => {
    const trimmedName = planName.trim();
    const trimmedGoal = goal.trim();
    const trimmedGroup = group.trim() || "Ungrouped";

    if (!trimmedName || !trimmedGoal) {
      return;
    }

    onSave({
      plan_name: trimmedName,
      goal: trimmedGoal,
      group: trimmedGroup,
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
          Create a new programming plan and start with a goal, group, and optional starter template.
        </Typography>

        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={12} md={6}>
            <TextField
              label="Plan Name"
              fullWidth
              required
              value={planName}
              onChange={(event) => setPlanName(event.target.value)}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Example"
              fullWidth
              value={group}
              onChange={(event) => setGroup(event.target.value)}
              helperText={availableGroups.length ? `Existing examples: ${availableGroups.join(", ")}` : "Naming a new example here will create it automatically."}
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
            <TextField
              label="Starter Code Template"
              fullWidth
              multiline
              minRows={8}
              value={codeTemplate}
              onChange={(event) => setCodeTemplate(event.target.value)}
              placeholder="Enter one line per row"
            />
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