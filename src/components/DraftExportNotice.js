import React from "react";
import { Alert, AlertTitle, Box } from "@mui/material";

// Draft-mode reminder shown in the PrairieLearn export dialog: what the
// instructor will still have to finish in the exported package.
const DraftExportNotice = ({ plans = [] }) => {
  const questions = plans.flatMap((plan) => plan.questions || []);
  const placeholders = questions.filter((q) => q.type === "Other").length;
  const plansMissingMetadata = plans.filter((plan) => {
    if (plan.isTest) return false;
    const meta = plan.plan_metadata || {};
    return !meta.description && !meta.usage && !meta.instruction;
  }).length;
  const testsMissingPreamble = plans.filter(
    (plan) => plan.isTest && !(plan.preamble || "").trim()
  ).length;

  const items = [
    `${questions.length} question page${questions.length === 1 ? "" : "s"} will carry a review box to check and delete`,
  ];
  if (placeholders) {
    items.push(
      placeholders === 1
        ? '1 placeholder question ("Other") exports empty and still needs to be written'
        : `${placeholders} placeholder questions ("Other") export empty and still need to be written`
    );
  }
  if (plansMissingMetadata) {
    items.push(
      `${plansMissingMetadata} plan${plansMissingMetadata === 1 ? " has" : "s have"} no description, usage, or customization notes`
    );
  }
  if (testsMissingPreamble) {
    items.push(
      `${testsMissingPreamble} test page${testsMissingPreamble === 1 ? " has" : "s have"} no preamble`
    );
  }

  return (
    <Alert severity="warning" sx={{ mb: 1 }}>
      <AlertTitle>This is a draft package</AlertTitle>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </Box>
      <Box sx={{ mt: 1 }}>
        The exported Instructor Guide page collects the full list. Do not release
        the package to students until every orange Instructor TODO box is gone.
      </Box>
    </Alert>
  );
};

export default DraftExportNotice;
