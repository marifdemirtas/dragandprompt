import React, { useState } from "react";
import { Box, Button, Collapse } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";

// Collapsible container for optional/advanced fields so they stay out of the
// way until the author asks for them.
const OptionalSection = ({ label, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Box sx={{ mt: 1 }}>
      <Button
        size="small"
        color="inherit"
        startIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        onClick={() => setOpen((o) => !o)}
        sx={{ color: "text.secondary", textTransform: "none" }}
      >
        {label}
      </Button>
      <Collapse in={open}>
        <Box sx={{ mt: 1 }}>{children}</Box>
      </Collapse>
    </Box>
  );
};

export default OptionalSection;
