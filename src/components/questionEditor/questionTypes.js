import React from "react";
import QuizIcon from "@mui/icons-material/Quiz";
import CheckBoxIcon from "@mui/icons-material/CheckBox";
import ShortTextIcon from "@mui/icons-material/ShortText";
import ReorderIcon from "@mui/icons-material/Reorder";
import TouchAppIcon from "@mui/icons-material/TouchApp";
import CodeIcon from "@mui/icons-material/Code";
import TerminalIcon from "@mui/icons-material/Terminal";
import McqFields from "./McqFields";
import TrueFalseFields from "./TrueFalseFields";
import FillInBlankFields from "./FillInBlankFields";
import ParsonsFields from "./ParsonsFields";
import ClickableAreasFields from "./ClickableAreasFields";
import ActiveCodeFields from "./ActiveCodeFields";
import OpenEndedCodeFields from "./OpenEndedCodeFields";

// Single registry for all question types: icon, editor fields, and the
// starting value when the type is selected. `testPageOnly` types only appear
// in the test page editor.
export const QUESTION_TYPES = {
  "MCQ": {
    icon: <QuizIcon />,
    Fields: McqFields,
    defaults: () => ({ distractors: [""], feedback: [""] }),
  },
  "True/False": {
    icon: <CheckBoxIcon />,
    Fields: TrueFalseFields,
    defaults: () => ({ label: "True" }),
  },
  "Fill in the Blank": {
    icon: <ShortTextIcon />,
    Fields: FillInBlankFields,
    defaults: () => ({}),
  },
  "Parsons Problem": {
    icon: <ReorderIcon />,
    Fields: ParsonsFields,
    defaults: () => ({ blocks: [], correctOrder: [] }),
  },
  "Clickable Areas": {
    icon: <TouchAppIcon />,
    Fields: ClickableAreasFields,
    defaults: () => ({ areas: [] }),
  },
  "Active Code": {
    icon: <CodeIcon />,
    Fields: ActiveCodeFields,
    defaults: () => ({}),
    testPageOnly: true,
  },
  "Open-Ended Code": {
    icon: <TerminalIcon />,
    Fields: OpenEndedCodeFields,
    defaults: () => ({}),
    testPageOnly: true,
  },
};

export const ALL_QUESTION_TYPES = Object.keys(QUESTION_TYPES);

export const PLAN_QUESTION_TYPES = ALL_QUESTION_TYPES.filter(
  (type) => !QUESTION_TYPES[type].testPageOnly
);
