import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  TextField,
  Typography
} from "@mui/material";

// The key is stored as "API_KEY|TARGET_URI" in localStorage; this dialog
// splits it into two labeled fields so users don't have to know the format.
const LLMKeyModal = ({ open, onClose, onSave, initialKey = "" }) => {
  const [initialApiKey = "", initialTargetUri = ""] = initialKey.split("|");
  const [apiKey, setApiKey] = useState(initialApiKey);
  const [targetUri, setTargetUri] = useState(initialTargetUri);

  useEffect(() => {
    const [key = "", uri = ""] = initialKey.split("|");
    setApiKey(key);
    setTargetUri(uri);
  }, [initialKey]);

  const handleSave = () => {
    onSave(`${apiKey}|${targetUri}`);
  };

  const handleCancel = () => {
    const [key = "", uri = ""] = initialKey.split("|");
    setApiKey(key);
    setTargetUri(uri);
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleCancel}>
      <DialogTitle>
        LLM API Key
        <Typography variant="caption" color="text.secondary" component="div">
          Used for question and preamble suggestions
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 1.5 }}>
          Enter your LLM API key and the endpoint it should call.
        </DialogContentText>
        <TextField
          autoFocus
          margin="dense"
          label="API Key"
          type="password"
          fullWidth
          variant="outlined"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
        />
        <TextField
          margin="dense"
          label="Endpoint URI"
          fullWidth
          variant="outlined"
          placeholder="https://your-endpoint.openai.azure.com"
          value={targetUri}
          onChange={(e) => setTargetUri(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCancel}>Cancel</Button>
        <Button
          onClick={handleSave}
          variant="contained"
          color="primary"
          disabled={!apiKey || !targetUri}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LLMKeyModal;
