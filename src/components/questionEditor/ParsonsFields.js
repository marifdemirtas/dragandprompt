import React, { useCallback } from "react";
import { Box, TextField, Typography, Button, FormHelperText } from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import DraggableBlock from "./DraggableBlock";
import { deriveCorrectOrder } from "../../utils/questionSchema";

// The correct order is always the top-to-bottom order of the non-distractor
// blocks, so every mutation recomputes correctOrder — there is no separate
// order field to keep in sync.
const ParsonsFields = ({ value, onChange, planContext, errorFor, markTouched, onNotify }) => {
  const blocks = value.blocks || [];

  const moveBlock = useCallback(
    (fromIndex, toIndex) =>
      onChange((prev) => {
        const newBlocks = [...(prev.blocks || [])];
        const [moved] = newBlocks.splice(fromIndex, 1);
        newBlocks.splice(toIndex, 0, moved);
        return { blocks: newBlocks, correctOrder: deriveCorrectOrder(newBlocks) };
      }),
    [onChange]
  );

  const handleTextChange = useCallback(
    (index, text) =>
      onChange((prev) => {
        const newBlocks = [...(prev.blocks || [])];
        newBlocks[index] = { ...newBlocks[index], text };
        return { blocks: newBlocks };
      }),
    [onChange]
  );

  const handleToggleDistractor = useCallback(
    (index) =>
      onChange((prev) => {
        const newBlocks = [...(prev.blocks || [])];
        newBlocks[index] = { ...newBlocks[index], isDistractor: !newBlocks[index].isDistractor };
        return { blocks: newBlocks, correctOrder: deriveCorrectOrder(newBlocks) };
      }),
    [onChange]
  );

  const handleDeleteBlock = useCallback(
    (index) =>
      onChange((prev) => {
        const newBlocks = (prev.blocks || []).filter((_, i) => i !== index);
        return { blocks: newBlocks, correctOrder: deriveCorrectOrder(newBlocks) };
      }),
    [onChange]
  );

  const handleAddBlock = () =>
    onChange((prev) => {
      const newBlocks = [...(prev.blocks || []), { text: "", isDistractor: false }];
      return { blocks: newBlocks, correctOrder: deriveCorrectOrder(newBlocks) };
    });

  const handlePopulateFromCode = () => {
    const codeLines = planContext?.code_template?.lines || [];
    const newBlocks = codeLines
      .map((line) => line.trimRight())
      .filter((line) => line.length > 0)
      .map((line) => ({ text: line, isDistractor: false }));

    if (newBlocks.length === 0) {
      onNotify("No code found in the plan");
      return;
    }
    onChange({ blocks: newBlocks, correctOrder: deriveCorrectOrder(newBlocks) });
  };

  return (
    <DndProvider backend={HTML5Backend}>
      <Box sx={{ p: 2 }}>
        <TextField
          label="Instructions"
          required
          fullWidth
          margin="normal"
          multiline
          rows={2}
          value={value.stem || ""}
          helperText={errorFor("stem") || "Describe how to arrange the code blocks"}
          error={Boolean(errorFor("stem"))}
          onBlur={() => markTouched("stem")}
          onChange={(e) => onChange({ stem: e.target.value })}
        />

        <Typography variant="subtitle2" sx={{ mt: 2 }}>
          Code Blocks:
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          Drag to arrange the solution order. Toggle a block red to make it a
          distractor — distractors are mixed in but not part of the solution.
        </Typography>

        {planContext?.code_template?.lines && (
          <Button variant="outlined" size="small" onClick={handlePopulateFromCode} sx={{ mb: 2 }}>
            Populate from Code
          </Button>
        )}

        <Box sx={{ mb: 2 }}>
          {blocks.map((block, index) => (
            <DraggableBlock
              key={index}
              block={block}
              index={index}
              moveBlock={moveBlock}
              onTextChange={handleTextChange}
              onToggleDistractor={handleToggleDistractor}
              onDelete={handleDeleteBlock}
            />
          ))}
        </Box>
        {errorFor("blocks") && <FormHelperText error>{errorFor("blocks")}</FormHelperText>}

        <Button startIcon={<AddCircleOutlineIcon />} onClick={handleAddBlock} sx={{ mt: 1 }}>
          Add Code Block
        </Button>
      </Box>
    </DndProvider>
  );
};

export default ParsonsFields;
