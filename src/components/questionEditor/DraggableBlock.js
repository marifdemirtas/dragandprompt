import React, { memo, useCallback } from "react";
import { Box, TextField, Typography, IconButton, Tooltip } from "@mui/material";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import QuizIcon from "@mui/icons-material/Quiz";
import DeleteIcon from "@mui/icons-material/Delete";
import { useDrag, useDrop } from "react-dnd";

const DraggableBlock = memo(({ block, index, moveBlock, onTextChange, onToggleDistractor, onDelete }) => {
  const [{ isDragging }, drag] = useDrag({
    type: "block",
    item: { index },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [, drop] = useDrop({
    accept: "block",
    hover(item) {
      if (item.index !== index) {
        moveBlock(item.index, index);
        item.index = index;
      }
    },
  });

  const handleTextChange = useCallback(
    (e) => {
      onTextChange(index, e.target.value);
    },
    [index, onTextChange]
  );

  const handleToggleDistractor = useCallback(() => {
    onToggleDistractor(index);
  }, [index, onToggleDistractor]);

  const handleDelete = useCallback(() => {
    onDelete(index);
  }, [index, onDelete]);

  return (
    <Box
      ref={(node) => drag(drop(node))}
      sx={{
        mb: 1,
        bgcolor: block.isDistractor ? "error.50" : "background.paper",
        borderRadius: 1,
        boxShadow: isDragging ? 4 : 1,
        p: 1,
        opacity: isDragging ? 0.5 : 1,
        "&:hover": {
          bgcolor: "action.hover",
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
        }}
      >
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            minWidth: "30px",
          }}
        >
          {index}:
        </Typography>
        <DragIndicatorIcon sx={{ color: "text.secondary", cursor: "move" }} />
        <TextField
          fullWidth
          size="small"
          value={typeof block === "object" ? block.text : block}
          onChange={handleTextChange}
        />
        <Tooltip title="Toggle Distractor">
          <IconButton
            size="small"
            color={block.isDistractor ? "error" : "default"}
            onClick={handleToggleDistractor}
          >
            <QuizIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete block">
          <IconButton size="small" color="error" onClick={handleDelete}>
            <DeleteIcon />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
});

export default DraggableBlock;
