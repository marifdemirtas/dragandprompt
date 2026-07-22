import React, { useState, useEffect } from "react";
import {
  Typography,
  IconButton,
  Grid,
  Box,
  Chip,
  Divider,
  Card,
  CardContent,
  Tooltip,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import QuestionEditor from "./questionEditor/QuestionEditor";
import { QUESTION_TYPES, PLAN_QUESTION_TYPES } from "./questionEditor/questionTypes";

// Next unused id for a type, e.g. "MCQ_3" when MCQ_1/MCQ_2 exist. Existing ids
// stay stable across reorders, so scan suffixes rather than counting position.
export const nextQuestionId = (type, questionsList) => {
  const prefix = `${type}_`;
  let max = questionsList.filter((q) => q.type === type).length;
  questionsList.forEach((q) => {
    if (typeof q.question_id === "string" && q.question_id.startsWith(prefix)) {
      const n = Number(q.question_id.slice(prefix.length));
      if (!Number.isNaN(n)) max = Math.max(max, n);
    }
  });
  return `${type}_${max + 1}`;
};

const PlanQuestions = ({ planJson, questions = [], onUpdateQuestions, changeableAreas, llmKey, onNotify }) => {
  const [editingIndex, setEditingIndex] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const getQuestionNumber = (type, index, questionsList = questions) => {
    const typeQuestions = questionsList
      .slice(0, index + 1)
      .filter(q => q.type === type);
    const number = typeQuestions.length;
    return `${type}_${number}`;
  };

  const handleSubmitQuestion = (question) => {
    if (editingIndex !== null) {
      const updatedQuestions = [...questions];
      updatedQuestions[editingIndex] = {
        ...question,
        question_id: questions[editingIndex].question_id,
      };
      onUpdateQuestions(updatedQuestions);
      setEditingIndex(null);
    } else {
      const newQuestionNumber = getQuestionNumber(
        question.type,
        questions.length,
        [...questions, { type: question.type }]
      );

      onUpdateQuestions([
        ...questions,
        {
          ...question,
          question_id: newQuestionNumber,
        }
      ]);
    }
  };

  const handleRemoveQuestion = (index) => {
    const updatedQuestions = questions.filter((_, i) => i !== index);
    onUpdateQuestions(updatedQuestions);
    if (editingIndex === index) {
      setEditingIndex(null);
    }
  };

  const handleDuplicateQuestion = (index) => {
    const source = questions[index];
    const copy = {
      ...source,
      question_id: nextQuestionId(source.type, questions),
    };
    const updatedQuestions = [...questions];
    updatedQuestions.splice(index + 1, 0, copy);
    onUpdateQuestions(updatedQuestions);
    if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex + 1);
    }
  };

  // Dropped card takes the target card's position.
  const handleReorderQuestion = (from, to) => {
    if (from === null || from === to) return;
    const updatedQuestions = [...questions];
    const [moved] = updatedQuestions.splice(from, 1);
    updatedQuestions.splice(to, 0, moved);
    onUpdateQuestions(updatedQuestions);
    if (editingIndex !== null) {
      const order = questions.map((_, i) => i);
      const [movedIdx] = order.splice(from, 1);
      order.splice(to, 0, movedIdx);
      setEditingIndex(order.indexOf(editingIndex));
    }
  };

  useEffect(() => {
    const needsUpdate = questions.some(q => !q.question_id);
    if (needsUpdate) {
      const updatedQuestions = questions.map((question, index) => ({
        ...question,
        question_id: question.question_id || getQuestionNumber(question.type, index)
      }));
      onUpdateQuestions(updatedQuestions);
    }
  }, []);

  // Add ResizeObserver error handler
  useEffect(() => {
    const resizeHandler = (entries) => {
      window.requestAnimationFrame(() => {
        if (!Array.isArray(entries)) return;
        for (let entry of entries) {
          if (!entry.target || !entry.contentRect) continue;
        }
      });
    };

    // Create ResizeObserver instance
    const resizeObserver = new ResizeObserver(resizeHandler);

    // Handle ResizeObserver errors
    window.addEventListener('error', (e) => {
      if (e.message === 'ResizeObserver loop completed with undelivered notifications.') {
        e.stopPropagation();
        e.preventDefault();
      }
    });

    return () => {
      resizeObserver.disconnect();
      // Clean up error listener
      window.removeEventListener('error', resizeHandler);
    };
  }, []);

  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ mb: 4 }}>
        {questions.length > 1 && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Drag cards to reorder — the card order is the export order.
          </Typography>
        )}
        <Grid container spacing={2}>
          {questions.map((question, index) => (
            <Grid item xs={12} md={6} key={index}>
              <Card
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
                  cursor: 'grab',
                  opacity: dragIndex === index ? 0.5 : 1,
                  borderColor: dragOverIndex === index && dragIndex !== index ? 'primary.main' : undefined,
                  transition: 'border-color 0.15s, opacity 0.15s',
                }}
              >
                <CardContent sx={{ pb: 1 }}>
                  <Box sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    mb: 1
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Tooltip title="Drag to reorder">
                        <DragIndicatorIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                      </Tooltip>
                      {QUESTION_TYPES[question.type]?.icon}
                      <Typography variant="subtitle1" component="div">
                        {question.question_id || getQuestionNumber(question.type, index)}
                      </Typography>
                    </Box>
                    <Box>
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
                  <Divider sx={{ my: 1 }} />
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      mb: 1,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {question.type === "Other" && !question.stem
                      ? "Placeholder — the instructor writes this question in PrairieLearn"
                      : question.stem}
                  </Typography>
                  {question.type === "Other" && (
                    <Typography variant="caption" color="warning.main">
                      Exports as an empty question with an Instructor TODO box
                    </Typography>
                  )}
                  {question.type === "MCQ" && (
                    <Box sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1,
                      fontSize: '0.75rem'
                    }}>
                      <Typography
                        variant="caption"
                        color="success.main"
                        sx={{ display: 'flex', alignItems: 'center' }}
                      >
                        ✓ {question.correct}
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        {question.distractors?.map((distractor, idx) => (
                          <Typography
                            key={idx}
                            variant="caption"
                            color="error.main"
                            sx={{ display: 'flex', alignItems: 'center' }}
                          >
                            ✗ {distractor}
                            {question.feedback?.[idx] && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ ml: 1 }}
                              >
                                (Feedback: {question.feedback[idx]})
                              </Typography>
                            )}
                          </Typography>
                        ))}
                      </Box>
                    </Box>
                  )}
                  {question.type === "Fill in the Blank" && (
                    <Typography variant="caption" color="primary">
                      Area: {question.area}
                    </Typography>
                  )}
                  {question.type === "Clickable Areas" && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {question.areas?.map((area, i) => (
                        <Chip
                          key={i}
                          label={area}
                          size="small"
                          variant="outlined"
                          sx={{ height: 20, fontSize: '0.75rem' }}
                        />
                      ))}
                    </Box>
                  )}
                  {question.type === "True/False" && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      <Typography
                        variant="caption"
                        color={question.label === "True" ? "success.main" : "error.main"}
                      >
                        Answer: {question.label}
                      </Typography>
                      {question.feedback && (
                        <Typography variant="caption" color="text.secondary">
                          Wrong answer feedback: {question.feedback}
                        </Typography>
                      )}
                    </Box>
                  )}
                  {question.type === "Parsons Problem" && (
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        Blocks: {question.blocks?.length || 0}
                        {question.blocks?.some(b => b.isDistractor) &&
                          ` (${question.blocks.filter(b => b.isDistractor).length} distractors)`}
                      </Typography>
                      <Box sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 0.5,
                        mt: 0.5
                      }}>
                        {question.blocks?.slice(0, 2).map((block, i) => (
                          <Chip
                            key={i}
                            label={`${i}: ${typeof block === 'object' ? block.text : block}`.substring(0, 20) +
                              (`${typeof block === 'object' ? block.text : block}`.length > 20 ? '...' : '')}
                            size="small"
                            variant="outlined"
                            color={block.isDistractor ? "error" : "default"}
                            sx={{ height: 20, fontSize: '0.75rem' }}
                          />
                        ))}
                        {(question.blocks?.length || 0) > 2 && (
                          <Chip
                            label={`+${(question.blocks?.length || 0) - 2} more`}
                            size="small"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.75rem' }}
                          />
                        )}
                      </Box>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>

      <QuestionEditor
        key={editingIndex ?? "new"}
        allowedTypes={PLAN_QUESTION_TYPES}
        changeableAreas={changeableAreas}
        planContext={planJson}
        llmKey={llmKey}
        onNotify={onNotify}
        editingQuestion={editingIndex !== null ? questions[editingIndex] : null}
        onSubmit={handleSubmitQuestion}
        onCancel={() => setEditingIndex(null)}
      />
    </Box>
  );
};

export default PlanQuestions;
