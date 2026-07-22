import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
} from "@mui/material";

// Generic single-field name prompt used for creating test pages and
// creating/renaming groups. `validate` returns an error message or null;
// `notice` is optional content shown above the field.
const NameDialog = ({
  open,
  title,
  label,
  submitLabel = "Create",
  initialValue = "",
  validate,
  notice = null,
  onSubmit,
  onClose,
}) => {
  const [name, setName] = useState(initialValue);

  useEffect(() => {
    if (open) setName(initialValue);
  }, [open, initialValue]);

  const trimmed = name.trim();
  const error = trimmed ? validate?.(trimmed) ?? null : null;

  const handleSubmit = () => {
    if (!trimmed || error) return;
    onSubmit(trimmed);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={notice ? "sm" : "xs"}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {notice}
        <TextField
          autoFocus
          margin="dense"
          label={label}
          fullWidth
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={Boolean(error)}
          helperText={error || " "}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={!trimmed || Boolean(error)}
        >
          {submitLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default NameDialog;
