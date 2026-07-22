import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  IconButton,
  Paper,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Tooltip,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import QuestionEditor from "./questionEditor/QuestionEditor";
import { QUESTION_TYPES, ALL_QUESTION_TYPES } from "./questionEditor/questionTypes";
import { DRAFT_MODE } from "../config";

const TestPageModal = ({ test, onSave, onClose, llmKey = "", onNotify }) => {
  const [editedTest, setEditedTest] = useState({ ...test });
  const [editingIndex, setEditingIndex] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const notify = onNotify || ((message) => alert(message));

  const handleSave = () => {
    onSave(editedTest);
    onClose();
  };

  const handleSubmitQuestion = (question) => {
    if (editingIndex !== null) {
      setEditedTest(prev => ({
        ...prev,
        questions: prev.questions.map((q, i) =>
          i === editingIndex
            ? { ...question, ...(q.question_id ? { question_id: q.question_id } : {}) }
            : q
        )
      }));
      setEditingIndex(null);
    } else {
      setEditedTest(prev => ({
        ...prev,
        questions: [...(prev.questions || []), question]
      }));
    }
  };

  const handleRemoveQuestion = (index) => {
    setEditedTest(prev => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== index)
    }));
    if (editingIndex === index) {
      setEditingIndex(null);
    }
  };

  const handleDuplicateQuestion = (index) => {
    setEditedTest(prev => {
      const questions = [...prev.questions];
      // Test-page questions are numbered by position on export, so a copy
      // must not carry the source's question_id.
      const { question_id, ...copy } = questions[index];
      questions.splice(index + 1, 0, copy);
      return { ...prev, questions };
    });
    if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex + 1);
    }
  };

  // Dropped question takes the target question's position.
  const handleReorderQuestion = (from, to) => {
    if (from === null || from === to) return;
    setEditedTest(prev => {
      const questions = [...prev.questions];
      const [moved] = questions.splice(from, 1);
      questions.splice(to, 0, moved);
      return { ...prev, questions };
    });
    if (editingIndex !== null) {
      const order = editedTest.questions.map((_, i) => i);
      const [movedIdx] = order.splice(from, 1);
      order.splice(to, 0, movedIdx);
      setEditingIndex(order.indexOf(editingIndex));
    }
  };

  const handleSuggestPreamble = async () => {
    if (!editedTest.preamble?.trim()) {
      notify("Please enter a brief description of the exercise first.");
      return;
    }
    if (!llmKey) {
      notify("Please set your LLM API key first.");
      return;
    }

    setIsGenerating(true);
    const [, targetUri] = llmKey.split('|');

    try {
      const prompt = `Given this brief description of a programming exercise:

"${editedTest.preamble}"

Generate a concise but engaging preamble (max 2 paragraphs) that introduces this exercise. You can include:
- A clear explanation of the problem/task
- The key concepts being tested
- Example scenarios if helpful
- Optional: one relevant image placeholder using format: image[alt text]
- Optional: one small table if it helps explain the concept, using this RST format:
  +------------+------------+-----------+
  | Header 1   | Header 2   | Header 3  |
  +============+============+===========+
  | cell 1     | cell 2     | cell 3    |
  +------------+------------+-----------+

Keep the text concise but informative. Do not use RST directives except for tables.
Do not include backticks or code blocks in the response.`;

      const response = await fetch(targetUri, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "qwen3.5",
          stream: false,
          think: false,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7
        })
      });

      if (!response.ok) throw new Error('API request failed');

      const data = await response.json();
      const suggestedPreamble = data.message.content.trim();

      setEditedTest(prev => ({
        ...prev,
        preamble: suggestedPreamble
      }));
    } catch (error) {
      console.error("Error generating preamble:", error);
      notify("Failed to generate preamble. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Typography variant="h6" component="div">
          {editedTest.plan_name}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Test page — changes apply when you save
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
            <TextField
              label="Preamble"
              fullWidth
              multiline
              rows={4}
              margin="normal"
              value={editedTest.preamble || ''}
              onChange={(e) =>
                setEditedTest(prev => ({ ...prev, preamble: e.target.value }))
              }
              helperText="Provide context and explanation for this test/exercise page"
            />
            {!DRAFT_MODE && (
              <Button
                variant="outlined"
                startIcon={isGenerating ? <CircularProgress size={20} /> : <AutoFixHighIcon />}
                onClick={handleSuggestPreamble}
                disabled={isGenerating}
                sx={{ mt: 2 }}
              >
                Suggest
              </Button>
            )}
          </Box>

          <Accordion
            defaultExpanded={Boolean(editedTest.reference)}
            variant="outlined"
            sx={{ mt: 1 }}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography>Optional: reference code (not shown to students)</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <TextField
                label="Reference Code"
                fullWidth
                multiline
                rows={4}
                value={editedTest.reference || ''}
                onChange={(e) =>
                  setEditedTest(prev => ({ ...prev, reference: e.target.value }))
                }
                helperText="Add reference code from other plans"
              />
            </AccordionDetails>
          </Accordion>
        </Box>

        <Typography variant="h6" gutterBottom>Questions</Typography>

        <Box sx={{ mb: 4 }}>
          {(editedTest.questions || []).length > 1 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Drag questions to reorder — the list order is the export order.
            </Typography>
          )}
          {(editedTest.questions || []).map((question, index) => (
            <Paper
              key={index}
              variant="outlined"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                setDragIndex(index);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onDragOver={(e) => {
                if (dragIndex === null) return;
                e.preventDefault();
                setDragOverIndex(index);
              }}
              onDragLeave={() => setDragOverIndex((prev) => (prev === index ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                handleReorderQuestion(dragIndex, index);
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              sx={{
                p: 2,
                mb: 2,
                position: 'relative',
                cursor: 'grab',
                opacity: dragIndex === index ? 0.5 : 1,
                borderColor: dragOverIndex === index && dragIndex !== index ? 'primary.main' : undefined,
                transition: 'border-color 0.15s, opacity 0.15s',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Tooltip title="Drag to reorder">
                  <DragIndicatorIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
                </Tooltip>
                {QUESTION_TYPES[question.type]?.icon}
                <Typography variant="subtitle1" sx={{ ml: 1 }}>
                  Question {index + 1}: {question.type}
                </Typography>
                <Box sx={{ position: 'absolute', right: 8, top: 8 }}>
                  <Tooltip title="Edit question">
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={() => setEditingIndex(index)}
                    >
                      <EditIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Duplicate question">
                    <IconButton
                      size="small"
                      onClick={() => handleDuplicateQuestion(index)}
                    >
                      <ContentCopyIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete question">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => handleRemoveQuestion(index)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
              <Typography variant="body2" color="text.secondary">
                {question.stem}
              </Typography>
              {question.type === "Active Code" && (
                <Box sx={{ mt: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Initial Code Length: {question.initialCode?.split('\n').length || 0} lines
                  </Typography>
                  {question.testCases && (
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 2 }}>
                      Test Cases: {question.testCases.split('\n').length}
                    </Typography>
                  )}
                </Box>
              )}
            </Paper>
          ))}
        </Box>

        <QuestionEditor
          key={editingIndex ?? "new"}
          allowedTypes={ALL_QUESTION_TYPES}
          contextDescription={editedTest.preamble}
          llmKey={llmKey}
          onNotify={onNotify}
          editingQuestion={editingIndex !== null ? editedTest.questions[editingIndex] : null}
          onSubmit={handleSubmitQuestion}
          onCancel={() => setEditingIndex(null)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" color="primary">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TestPageModal;
