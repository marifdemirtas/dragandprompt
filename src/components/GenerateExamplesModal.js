import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  TextField,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Paper,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  Tooltip,
} from '@mui/material';
import PreviewIcon from '@mui/icons-material/Preview';
import RefreshIcon from '@mui/icons-material/Refresh';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { displayGroupName } from '../utils/groupName';

// Same substitution generateGroupRST applies when it builds the exported
// activecode block: plan code in group order, @@area@@ placeholders replaced
// by the mapping. Unmapped placeholders are left visible so gaps stand out.
const buildIntegratedCode = (groupPlansList, mapping = {}) =>
  groupPlansList
    .filter((plan) => plan.code_template?.lines?.length)
    .map((plan) => {
      const lines = plan.code_template.lines.map((line) =>
        line.replace(/@@([^@]+)@@/g, (match, key) => mapping[key] || match)
      );
      return `# ${plan.goal}\n${lines.join('\n')}`;
    })
    .join('\n\n');

const GenerateExamplesModal = ({
  open,
  onClose,
  plans,
  onGenerateExample,
  onPreviewExample,
  onUpdateExample,
  onClearExample,
  cachedExamples
}) => {
  // Group plans the same way the rest of the app does: by groupAssociations,
  // falling back to the legacy `group` field. Tests and ungrouped plans are
  // excluded — integrated examples only make sense for grouped plans.
  const groupedPlans = plans.reduce((acc, plan) => {
    if (plan.isTest) return acc;
    const associations = plan.groupAssociations?.length
      ? plan.groupAssociations
      : plan.group
        ? [{ group: plan.group, order: plan.order || 0 }]
        : [];
    associations.forEach(({ group, order }) => {
      if (!group || group === 'Ungrouped' || group === 'Tests') return;
      if (!acc[group]) acc[group] = [];
      acc[group].push({ ...plan, order: Number(order) || 0 });
    });
    return acc;
  }, {});

  Object.keys(groupedPlans).forEach(groupName => {
    groupedPlans[groupName].sort((a, b) => a.order - b.order);
  });

  const [userContexts, setUserContexts] = useState({});
  const [expandedItems, setExpandedItems] = useState({});
  const [generating, setGenerating] = useState({});
  // Per-group edit drafts of the cached context; null/undefined = not editing
  const [drafts, setDrafts] = useState({});

  const handleContextChange = (groupName, value) => {
    setUserContexts(prev => ({ ...prev, [groupName]: value }));
  };

  const handleToggleExpand = (groupName) => {
    setExpandedItems(prev => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const handleGenerateExample = async (groupName) => {
    setGenerating(prev => ({ ...prev, [groupName]: true }));
    setDrafts(prev => ({ ...prev, [groupName]: null }));
    await onGenerateExample(groupName, groupedPlans[groupName], userContexts[groupName]);
    setGenerating(prev => ({ ...prev, [groupName]: false }));
  };

  const handleStartEditing = (groupName) => {
    const context = cachedExamples?.[groupName]?.context;
    if (!context) return;
    // Offer a field for every changeable area in the group's plans, not just
    // the ones the LLM chose to map — otherwise missed areas can't be filled.
    const mapping = {};
    groupedPlans[groupName].forEach((plan) => {
      Object.keys(plan.code_template?.changeable_areas || {}).forEach((key) => {
        mapping[key] = '';
      });
    });
    Object.assign(mapping, context.changeable_areas_mapping || {});
    setDrafts(prev => ({
      ...prev,
      [groupName]: {
        pre_explanation: context.pre_explanation || '',
        changeable_areas_mapping: mapping,
      },
    }));
  };

  const handleDraftChange = (groupName, patch) => {
    setDrafts(prev => ({
      ...prev,
      [groupName]: { ...prev[groupName], ...patch },
    }));
  };

  const handleApplyDraft = async (groupName) => {
    const draft = drafts[groupName];
    const cachedContext = cachedExamples?.[groupName]?.context || {};
    await onUpdateExample(groupName, groupedPlans[groupName], {
      ...cachedContext,
      pre_explanation: draft.pre_explanation,
      changeable_areas_mapping: draft.changeable_areas_mapping,
    });
    setDrafts(prev => ({ ...prev, [groupName]: null }));
  };

  const handleClear = (groupName) => {
    setDrafts(prev => ({ ...prev, [groupName]: null }));
    onClearExample(groupName);
  };

  const groupNames = Object.keys(groupedPlans);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: { minHeight: '60vh' }
      }}
    >
      <DialogTitle>
        Integrated Example Outlines
      </DialogTitle>
      <DialogContent dividers>
        {groupNames.length === 0 && (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No examples yet — add plans to an integrated example to generate its outline.
          </Typography>
        )}
        <List disablePadding>
          {groupNames.map((groupName) => {
            const groupPlansList = groupedPlans[groupName];
            const cached = cachedExamples?.[groupName];
            const draft = drafts[groupName];
            return (
              <Paper
                key={groupName}
                variant="outlined"
                sx={{ mb: 2, overflow: 'hidden' }}
              >
                <ListItem
                  onClick={() => handleToggleExpand(groupName)}
                  sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                  secondaryAction={
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      {cached && (
                        <Chip
                          icon={<CheckCircleIcon />}
                          label="Generated"
                          color="success"
                          variant="outlined"
                          size="small"
                        />
                      )}
                      <IconButton size="small">
                        {expandedItems[groupName] ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                      </IconButton>
                    </Box>
                  }
                >
                  <ListItemText
                    primary={displayGroupName(groupName)}
                    secondary={`${groupPlansList.length} plan${groupPlansList.length === 1 ? '' : 's'}`}
                  />
                </ListItem>

                <Collapse in={expandedItems[groupName]}>
                  <Divider />
                  <Box sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
                      {groupPlansList.map(plan => (
                        <Tooltip key={plan.plan_name} title={plan.goal || ''}>
                          <Chip label={plan.plan_name} size="small" variant="outlined" />
                        </Tooltip>
                      ))}
                    </Box>

                    <TextField
                      fullWidth
                      multiline
                      rows={2}
                      label="Guidance for generation (optional)"
                      placeholder="e.g. Use a school library database as the running example…"
                      value={userContexts[groupName] || ''}
                      onChange={(e) => handleContextChange(groupName, e.target.value)}
                    />

                    <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        variant={cached ? 'outlined' : 'contained'}
                        disableElevation
                        onClick={() => handleGenerateExample(groupName)}
                        disabled={generating[groupName]}
                        startIcon={generating[groupName] ? <CircularProgress size={20} /> : <RefreshIcon />}
                      >
                        {generating[groupName] ? 'Generating…' : cached ? 'Regenerate' : 'Generate'}
                      </Button>
                      {cached && (
                        <>
                          <Button
                            variant="outlined"
                            onClick={() => onPreviewExample(groupName)}
                            startIcon={<PreviewIcon />}
                          >
                            Preview RST
                          </Button>
                          <Button
                            variant="outlined"
                            onClick={() =>
                              draft
                                ? setDrafts(prev => ({ ...prev, [groupName]: null }))
                                : handleStartEditing(groupName)
                            }
                            startIcon={<EditIcon />}
                          >
                            {draft ? 'Discard changes' : 'Edit'}
                          </Button>
                          <Button
                            variant="outlined"
                            color="error"
                            onClick={() => handleClear(groupName)}
                            startIcon={<DeleteIcon />}
                          >
                            Clear
                          </Button>
                        </>
                      )}
                    </Box>

                    {cached && draft && (
                      <Box
                        sx={{
                          mt: 2,
                          p: 2,
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        <Typography variant="subtitle2">
                          Edit the generated outline
                        </Typography>
                        <TextField
                          fullWidth
                          multiline
                          minRows={4}
                          maxRows={12}
                          label="Story / problem context"
                          helperText=""
                          value={draft.pre_explanation}
                          onChange={(e) => handleDraftChange(groupName, { pre_explanation: e.target.value })}
                        />
                        {Object.keys(draft.changeable_areas_mapping).length > 0 && (
                          <>
                            <Typography variant="caption" color="text.secondary">
                              Set values for template changeable areas:
                            </Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                              {Object.entries(draft.changeable_areas_mapping).map(([area, value]) => (
                                <TextField
                                  key={area}
                                  label={area}
                                  value={value}
                                  onChange={(e) =>
                                    handleDraftChange(groupName, {
                                      changeable_areas_mapping: {
                                        ...draft.changeable_areas_mapping,
                                        [area]: e.target.value,
                                      },
                                    })
                                  }
                                />
                              ))}
                            </Box>
                          </>
                        )}
                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Code preview:
                          </Typography>
                          <Box
                            component="pre"
                            sx={{
                              m: 0,
                              mt: 0.5,
                              p: 1.5,
                              borderRadius: 1,
                              bgcolor: 'grey.900',
                              color: 'grey.100',
                              fontFamily: 'monospace',
                              fontSize: '0.8rem',
                              lineHeight: 1.6,
                              overflow: 'auto',
                              maxHeight: 260,
                            }}
                          >
                            {buildIntegratedCode(groupPlansList, draft.changeable_areas_mapping)}
                          </Box>
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          <Button
                            variant="contained"
                            disableElevation
                            onClick={() => handleApplyDraft(groupName)}
                          >
                            Save
                          </Button>
                        </Box>
                      </Box>
                    )}
                  </Box>
                </Collapse>
              </Paper>
            );
          })}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default GenerateExamplesModal;
