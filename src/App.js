import React, { useState, useEffect } from "react";
import UploadFile from "./components/UploadFile";
import PlanCards from "./components/PlanCards";
import EditPlanModal from "./components/EditPlanModal";
import AddPlanModal from "./components/AddPlanModal";
import RSTPreviewDialog from "./components/RSTPreviewDialog";
import GenerateExamplesModal from "./components/GenerateExamplesModal";
import AllPlansPage from "./components/AllPlansPage";
import { Button, Tabs, Tab, Box, Paper, IconButton, Typography, Menu, MenuItem, Tooltip } from "@mui/material";
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import UndoIcon from '@mui/icons-material/Undo';
import { Snackbar, Alert } from '@mui/material';
import UploadIcon from '@mui/icons-material/Upload';
import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import VpnKeyIcon from '@mui/icons-material/VpnKey';
import PreviewIcon from '@mui/icons-material/Preview';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import StorageIcon from '@mui/icons-material/Storage';
import EditIcon from '@mui/icons-material/Edit';
import LLMKeyModal from "./components/LLMKeyModal";
import { exportPL } from './utils/plConverter';
import { generateContextualExamples, generateContextualExample, generateGroupRST } from './utils/rstConverter';
import { displayGroupName } from './utils/groupName';
import TestPageModal from "./components/TestPageModal";
import NameDialog from "./components/NameDialog";
import DraftExportNotice from "./components/DraftExportNotice";
import ViewListIcon from '@mui/icons-material/ViewList';
import examplePlans from './data/plans-demo.json';
import { DRAFT_MODE } from './config';

const STORAGE_KEY = 'programming-plans-autosave';
const LLM_KEY_STORAGE = 'llm-api-key';
const CACHED_EXAMPLES_STORAGE = 'cached-examples';
const GROUP_TAGS_STORAGE = 'group-tags';

const renameGroupInPlans = (plans, oldName, newName) =>
  plans.map((plan) => {
    const inLegacy = plan.group === oldName;
    const inAssociations = plan.groupAssociations?.some((a) => a.group === oldName);
    if (!inLegacy && !inAssociations) return plan;
    return {
      ...plan,
      ...(inLegacy ? { group: newName } : {}),
      ...(inAssociations
        ? {
            groupAssociations: plan.groupAssociations.map((a) =>
              a.group === oldName ? { ...a, group: newName } : a
            ),
          }
        : {}),
    };
  });

function App() {
  const [plans, setPlans] = useState(() => {
    const savedPlans = localStorage.getItem(STORAGE_KEY);
    if (savedPlans) {
      return JSON.parse(savedPlans);
    } else {
      // If no saved plans exist, load the example plans
      const exampleData = examplePlans;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exampleData));
      return exampleData;
    }
  });
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedTest, setSelectedTest] = useState(null);
  const [groups, setGroups] = useState([]);
  const [activeGroup, setActiveGroup] = useState(0);
  const [draggedOver, setDraggedOver] = useState(null);
  const [history, setHistory] = useState([]);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState('info');
  const [llmKey, setLlmKey] = useState(() => {
    const savedKey = localStorage.getItem(LLM_KEY_STORAGE);
    if (savedKey) {
      return savedKey;
    } else {
      // Set a default key if none exists
      const defaultKey = ".|http://localhost:11434/api/chat"; // Replace with your actual default key
      localStorage.setItem(LLM_KEY_STORAGE, defaultKey);
      return defaultKey;
    }
  });
  const [llmModalOpen, setLlmModalOpen] = useState(false);
  const [cachedExamples, setCachedExamples] = useState(() => {
    const savedExamples = localStorage.getItem(CACHED_EXAMPLES_STORAGE);
    return savedExamples ? JSON.parse(savedExamples) : {};
  });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [previewGroup, setPreviewGroup] = useState(null);
  const [addPlanModalOpen, setAddPlanModalOpen] = useState(false);
  // { mode: 'add-test' | 'add-group' | 'rename-group' | 'export-pl', group? }
  const [nameDialog, setNameDialog] = useState(null);
  const [showAllPlansPage, setShowAllPlansPage] = useState(false);
  const [dataMenuAnchor, setDataMenuAnchor] = useState(null);
  const [editMenuAnchor, setEditMenuAnchor] = useState(null);

  const showSnackbar = (message, severity = 'info') => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  useEffect(() => {
    if (plans.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
      showSnackbar('Changes saved');
    }
  }, [plans]);

  useEffect(() => {
    if (llmKey) {
      localStorage.setItem(LLM_KEY_STORAGE, llmKey);
      showSnackbar('API Key saved');
    }
  }, [llmKey]);

  useEffect(() => {
    if (Object.keys(cachedExamples).length > 0) {
      localStorage.setItem(CACHED_EXAMPLES_STORAGE, JSON.stringify(cachedExamples));
    } else {
      localStorage.removeItem(CACHED_EXAMPLES_STORAGE);
    }
  }, [cachedExamples]);
  
  // One-time migration: group "tags" used to be display-name overrides stored
  // separately. Fold them into real group names (skipping collisions), then
  // drop the storage key.
  useEffect(() => {
    const savedTags = localStorage.getItem(GROUP_TAGS_STORAGE);
    if (!savedTags) return;
    localStorage.removeItem(GROUP_TAGS_STORAGE);
    let tags;
    try {
      tags = JSON.parse(savedTags);
    } catch {
      return;
    }
    const existing = new Set();
    plans.forEach((plan) => {
      if (plan.group) existing.add(plan.group);
      plan.groupAssociations?.forEach((a) => existing.add(a.group));
    });
    const renames = [];
    const taken = new Set();
    Object.entries(tags).forEach(([oldName, tag]) => {
      const newName = String(tag || "").trim();
      if (!newName || newName === oldName) return;
      if (existing.has(newName) || taken.has(newName)) return;
      taken.add(newName);
      renames.push([oldName, newName]);
    });
    if (renames.length > 0) {
      setPlans((prevPlans) =>
        renames.reduce(
          (acc, [oldName, newName]) => renameGroupInPlans(acc, oldName, newName),
          prevPlans
        )
      );
      setGroups((prev) =>
        prev.map((g) => renames.find(([oldName]) => oldName === g)?.[1] || g)
      );
      showSnackbar('Group tags were converted into example names');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupedPlans = plans.reduce((acc, plan) => {
    if (plan.groupAssociations && plan.groupAssociations.length > 0) {
      // For plans with group associations, use those to place in correct groups
      plan.groupAssociations.forEach(assoc => {
        const group = assoc.group || "Ungrouped";
        if (!acc[group]) acc[group] = [];
        // Create a deep copy of the plan and ensure id is preserved as a number
        const planForGroup = { 
          ...plan, 
          id: Number(plan.id), 
          order: assoc.order 
        };
        acc[group].push(planForGroup);
      });
    } else if (!plan.groupAssociations || plan.groupAssociations.length === 0) {
      // For plans with no group associations, use the legacy group property
      // Only if the group is not "Ungrouped" - this prevents deleted plans from showing up
      const group = plan.group || "Ungrouped";
      if (group !== "Ungrouped") {
        if (!acc[group]) acc[group] = [];
        acc[group].push({...plan, id: Number(plan.id)});
      }
    }
    return acc;
  }, {});

  const derivedGroups = Object.keys(groupedPlans);
  const allGroups = [...new Set([...groups, ...derivedGroups])];
  
  const handleFileUpload = (data) => {
    const dataWithId = data.map((plan, i) => {
      const newPlan = { ...plan, id: i };
      if (newPlan.group && !newPlan.groupAssociations) {
        newPlan.groupAssociations = [
          { group: newPlan.group, order: newPlan.order || 0 }
        ];
      }
      return newPlan;
    });
    setHistory([]);
    setPlans(dataWithId);
    const fileGroups = Array.from(
      new Set(dataWithId.flatMap(plan => 
        plan.groupAssociations 
          ? plan.groupAssociations.map(assoc => assoc.group) 
          : (plan.group ? [plan.group] : ["Ungrouped"])
      ))
    );
    setGroups(fileGroups);
  };

  const saveToHistory = (prevPlans) => {
    setHistory(prev => [...prev.slice(-9), prevPlans]);
  };

  const handleUpdatePlan = (id, updates) => {
    setPlans((prevPlans) => {
      saveToHistory(prevPlans);
      const newPlans = prevPlans.map((plan) => {
        if (plan.id === id) {
          const updatedPlan = { ...plan, ...updates };
          
          if (updates.group !== undefined && !updates.groupAssociations) {
            const existingAssociations = updatedPlan.groupAssociations || [];
            const groupExists = existingAssociations.some(assoc => assoc.group === updates.group);
            
            if (!groupExists) {
              updatedPlan.groupAssociations = [
                ...existingAssociations,
                { group: updates.group, order: updates.order || 0 }
              ];
            }
          }
          
          return updatedPlan;
        }
        return plan;
      });
      return newPlans;
    });

    if (updates.group !== undefined) {
      setGroups((prev) => {
        if (!prev.includes(updates.group)) return [...prev, updates.group];
        return prev;
      });
    }

    if (updates.groupAssociations) {
      const newGroups = updates.groupAssociations.map(assoc => assoc.group);
      setGroups(prev => {
        const uniqueNewGroups = newGroups.filter(group => !prev.includes(group));
        if (uniqueNewGroups.length > 0) {
          return [...prev, ...uniqueNewGroups];
        }
        return prev;
      });
    }
  };

  const handleExport = () => {
    const jsonBlob = new Blob([JSON.stringify(plans, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(jsonBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plans.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPL = () => {
    setNameDialog({ mode: 'export-pl' });
  };

  const handleEditPlan = (id) => {
    const planToEdit = plans.find((plan) => plan.id === id);
    if (planToEdit) {
      if (planToEdit.isTest) {
        setSelectedTest(planToEdit);
      } else {
        setSelectedPlan(planToEdit);
      }
    }
  };

  const handleSaveChanges = (updatedPlan) => {
    setPlans((prevPlans) =>
      prevPlans.map((plan) =>
        plan.id === updatedPlan.id ? updatedPlan : plan
      )
    );
  };

  const handleSaveTest = (updatedTest) => {
    setPlans((prevPlans) =>
      prevPlans.map((plan) =>
        plan.id === updatedTest.id ? updatedTest : plan
      )
    );
  };

  const handleTabChange = (event, newValue) => {
    if (newValue === "__all__") {
      setShowAllPlansPage(true);
      return;
    }
    setActiveGroup(newValue);
  };

  const handleCreateGroup = () => {
    setNameDialog({ mode: 'add-group' });
  };

  const handleAddGroup = (newGroup) => {
    setGroups((prev) => {
      if (!prev.includes(newGroup)) return [...prev, newGroup];
      return prev;
    });
  };

  const handleStartRenameGroup = (group) => {
    setNameDialog({ mode: 'rename-group', group });
  };

  const handleRenameGroup = (oldName, newName) => {
    if (newName === oldName) return;
    setPlans((prev) => renameGroupInPlans(prev, oldName, newName));
    setGroups((prev) => {
      if (!prev.includes(oldName)) return prev;
      return prev.map((g) => (g === oldName ? newName : g));
    });
    setCachedExamples((prev) => {
      if (!(oldName in prev)) return prev;
      const { [oldName]: moved, ...rest } = prev;
      return { ...rest, [newName]: moved };
    });
    showSnackbar(`Example renamed to "${newName}"`);
  };

  const handleCreateTestPage = (testName) => {
    const nextId = plans.reduce((maxId, plan) => {
      const numericId = Number(plan.id);
      return Number.isNaN(numericId) ? maxId : Math.max(maxId, numericId);
    }, -1) + 1;
    const newTest = {
      id: nextId,
      plan_name: testName,
      isTest: true,
      group: "Tests",
      goal: "Exercise Page",
      questions: [],
      code_template: {
        lines: [],
        changeable_areas: {},
        changeable_areas_annotations: {},
        changeable_areas_colors: {}
      }
    };
    setPlans(prev => [...prev, newTest]);
    if (!groups.includes("Tests")) {
      setGroups(prev => [...prev, "Tests"]);
    }
    // Drop the author straight into the new page's editor
    setSelectedTest(newTest);
  };

  // New plans belong to no integrated example: "Ungrouped" with no
  // associations keeps them off every group tab (they live on the All Plans
  // page until dragged onto one).
  const handleCreatePlan = (newPlan) => {
    const nextId = plans.reduce((maxId, plan) => {
      const numericId = Number(plan.id);
      return Number.isNaN(numericId) ? maxId : Math.max(maxId, numericId);
    }, -1) + 1;

    const planToAdd = {
      ...newPlan,
      id: nextId,
      isTest: false,
      group: "Ungrouped",
      order: 0,
      groupAssociations: [],
      code_template: newPlan.code_template || {
        lines: [],
        changeable_areas: {},
        changeable_areas_annotations: {},
        changeable_areas_colors: {},
      },
      plan_metadata: newPlan.plan_metadata || {
        description: "",
        usage: "",
        instruction: "",
      },
      questions: newPlan.questions || [],
    };

    setPlans((prev) => [...prev, planToAdd]);
    // Straight into the plan editor, where the changeable areas are marked up.
    // Behind it, show All Plans: an ungrouped plan has no card on a group tab,
    // so that is where it is waiting once the editor closes.
    setShowAllPlansPage(true);
    setSelectedPlan(planToAdd);
    showSnackbar('Plan created — drag its card onto an example tab to add it to one');
  };

  const handleDragOver = (event, group) => {
    event.preventDefault();
    setDraggedOver(group);
  };

  const handleDragLeave = () => {
    setDraggedOver(null);
  };

  const handleDropPlan = (event, group) => {
    event.preventDefault();
    setDraggedOver(null);
    const idStr = event.dataTransfer.getData("text/plain");
    const planId = parseInt(idStr, 10);
    if (!isNaN(planId)) {
      const planToUpdate = plans.find(p => p.id === planId);
      
      if (planToUpdate) {
        // Check if plan is already in this group
        const existingAssociation = planToUpdate.groupAssociations?.find(a => a.group === group);
        
        // If plan is already in this group, don't update it (avoid incrementing order)
        if (existingAssociation) {
          // Don't do anything, the plan is already in this group
          return;
        }
        
        // Find the highest order in the target group
        const maxOrder = plans.reduce((max, plan) => {
          const association = plan.groupAssociations?.find(a => a.group === group);
          return association && association.order > max ? association.order : max;
        }, -1);
        
        let updatedAssociations = [...(planToUpdate.groupAssociations || [])];
        
        // Add to this group with next order
        updatedAssociations.push({ group, order: maxOrder + 1 });
        
        handleUpdatePlan(planId, { 
          group, // Keep for backward compatibility
          groupAssociations: updatedAssociations 
        });
      }
    }
  };

  const handleDeleteGroup = (groupToDelete) => {
    if (!groupedPlans[groupToDelete] || groupedPlans[groupToDelete].length === 0) {
      setGroups(prev => prev.filter(group => group !== groupToDelete));
      if (activeGroup === allGroups.indexOf(groupToDelete)) {
        setActiveGroup(0);
      }
    }
  };

  const handleClonePlan = (originalPlan, targetGroup) => {
    const newPlan = {
      ...originalPlan,
      id: plans.length,
      group: targetGroup,
    };
    
    let groupAssociations = [...(originalPlan.groupAssociations || [])];
    const maxOrder = plans.reduce((max, plan) => {
      const association = plan.groupAssociations?.find(a => a.group === targetGroup);
      return association && association.order > max ? association.order : max;
    }, -1);
    
    const existingIndex = groupAssociations.findIndex(a => a.group === targetGroup);
    if (existingIndex >= 0) {
      groupAssociations[existingIndex].order = maxOrder + 1;
    } else {
      groupAssociations.push({ group: targetGroup, order: maxOrder + 1 });
    }
    
    newPlan.groupAssociations = groupAssociations;

    setPlans(prev => [...prev, newPlan]);
  };

  const handleMovePlan = (plan, fromGroup, targetGroup) => {
    if (fromGroup === targetGroup) return;
    const maxOrder = plans.reduce((max, p) => {
      const association = p.groupAssociations?.find(a => a.group === targetGroup);
      return association && association.order > max ? association.order : max;
    }, -1);

    const withoutSource = (plan.groupAssociations || []).filter(a => a.group !== fromGroup);
    const existingIndex = withoutSource.findIndex(a => a.group === targetGroup);
    const updatedAssociations =
      existingIndex >= 0
        ? withoutSource
        : [...withoutSource, { group: targetGroup, order: maxOrder + 1 }];

    handleUpdatePlan(plan.id, {
      group: targetGroup, // Keep for backward compatibility
      groupAssociations: updatedAssociations,
    });
    showSnackbar(`Moved "${plan.plan_name}" to ${displayGroupName(targetGroup)}`);
  };

  const handleDeletePlan = (id, fromGroup = null) => {
    console.log('Deleting plan', id, 'from group:', fromGroup);
    
    // Ensure id is a number
    const planId = Number(id);
    
    setPlans(prevPlans => {
      saveToHistory(prevPlans);
      
      // If fromGroup is provided, just remove the association from that group
      if (fromGroup) {
        console.log('Removing plan from group', fromGroup);
        const planToModify = prevPlans.find(plan => Number(plan.id) === planId);
        console.log('Original plan:', planToModify);
        
        const newPlans = prevPlans.map(plan => {
          if (Number(plan.id) === planId) {
            // Check if the plan has groupAssociations
            if (plan.groupAssociations) {
              // Filter out the specified group from groupAssociations
              const updatedAssociations = plan.groupAssociations.filter(
                assoc => assoc.group !== fromGroup
              );
              
              console.log('Updated associations:', updatedAssociations);
              
              // Also update the legacy group property
              // If this was the only group or the same as the legacy group, set to "Ungrouped"
              // Otherwise keep the legacy group as is
              let updatedGroup = plan.group;
              if (plan.group === fromGroup || updatedAssociations.length === 0) {
                updatedGroup = "Ungrouped";
              }
              
              return {
                ...plan,
                group: updatedGroup,
                groupAssociations: updatedAssociations
              };
            } 
            // Handle legacy plans with only 'group' property
            else if (plan.group === fromGroup) {
              console.log('Handling legacy plan with only group property');
              // Create a new empty groupAssociations array for this plan
              // This effectively removes it from the group without deleting it
              return {
                ...plan,
                group: "Ungrouped", // Set to ungrouped for backward compatibility
                groupAssociations: [] // Empty array means not associated with any group
              };
            }
          }
          return plan;
        });
        
        const modifiedPlan = newPlans.find(plan => Number(plan.id) === planId);
        console.log('Modified plan:', modifiedPlan);
        
        showSnackbar('Plan removed from example');
        return newPlans;
      } else {
        // Otherwise, delete the plan completely (from all plans)
        console.log('Deleting plan completely');
        const newPlans = prevPlans.filter(plan => Number(plan.id) !== planId);
        showSnackbar('Plan deleted');
        return newPlans;
      }
    });
  };

  const handleUndo = () => {
    if (history.length > 0) {
      const previousState = history[history.length - 1];
      setPlans(previousState);
      setHistory(prev => prev.slice(0, -1));
      showSnackbar('Action undone');
    }
  };

  const handleClearSavedData = () => {
    if (window.confirm('Are you sure you want to clear all saved data? This will also remove your saved API key and cached examples.')) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LLM_KEY_STORAGE);
      localStorage.removeItem(CACHED_EXAMPLES_STORAGE);
      localStorage.removeItem(GROUP_TAGS_STORAGE);
      setPlans([]);
      setHistory([]);
      setGroups([]);
      setActiveGroup(0);
      setLlmKey("");
      setCachedExamples({});
      showSnackbar('All saved data cleared');
    }
  };

  const availableGroups = allGroups;

  const openDataMenu = (event) => {
    setDataMenuAnchor(event.currentTarget);
  };
  
  const closeDataMenu = () => {
    setDataMenuAnchor(null);
  };
  
  const openEditMenu = (event) => {
    setEditMenuAnchor(event.currentTarget);
  };
  
  const closeEditMenu = () => {
    setEditMenuAnchor(null);
  };

  const handleLoadExamplePlans = () => {
    if (window.confirm('Loading example plans will replace your current plans. Continue?')) {
      handleFileUpload(examplePlans);
      showSnackbar('Example plans loaded');
    }
  };

  const groupNameTaken = (name) =>
    allGroups.some((g) => g !== nameDialog?.group && g === name)
      ? 'An example with this name already exists'
      : null;

  const nameDialogConfigs = {
    'add-test': {
      title: 'New Test Page',
      label: 'Test page name',
      submitLabel: 'Create',
      onSubmit: handleCreateTestPage,
    },
    'add-group': {
      title: 'New Integrated Example',
      label: 'Example name',
      submitLabel: 'Create',
      validate: groupNameTaken,
      onSubmit: handleAddGroup,
    },
    'rename-group': {
      title: `Rename ${displayGroupName(nameDialog?.group ?? '')}`,
      label: 'Example name',
      submitLabel: 'Rename',
      initialValue: nameDialog?.group ?? '',
      validate: groupNameTaken,
      onSubmit: (name) => handleRenameGroup(nameDialog.group, name),
    },
    'export-pl': {
      title: 'Export for PrairieLearn',
      label: 'Assessment name',
      submitLabel: 'Export',
      initialValue: 'assessment1',
      notice: DRAFT_MODE ? <DraftExportNotice plans={plans} /> : null,
      validate: (name) =>
        /^[a-zA-Z0-9_-]+$/.test(name)
          ? null
          : 'Use only letters, numbers, hyphens, and underscores',
      onSubmit: (name) => exportPL(plans, llmKey, cachedExamples, name),
    },
  };
  const nameDialogConfig = nameDialog ? nameDialogConfigs[nameDialog.mode] : null;

  return (
    <Box 
      sx={{ 
        maxWidth: '1800px',  // Increased max width
        margin: '0 auto',    
        padding: '20px',
        minHeight: '100vh',
        bgcolor: '#f5f5f5'   
      }}
    >
      <Paper 
        elevation={2}
        sx={{ 
          p: 3,
          mb: 3,
          borderRadius: 2
        }}
      >
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 2
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Typography variant="h5" component="h1">
              Purpose-First Tutorial Generator
            </Typography>
          </Box>
          <Box sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 1.5
          }}>
            {/* Data dropdown */}
            <Button
              variant="outlined"
              onClick={openDataMenu}
              endIcon={<ArrowDropDownIcon />}
              startIcon={<StorageIcon />}
            >
              Data
            </Button>
            {/* File upload component should be outside the menu for proper DOM positioning */}
            <UploadFile onFileUpload={handleFileUpload} />
            <Menu
              anchorEl={dataMenuAnchor}
              open={Boolean(dataMenuAnchor)}
              onClose={closeDataMenu}
            >
              <MenuItem onClick={() => {
                document.getElementById('file-upload').click();
                closeDataMenu();
              }}>
                <UploadIcon sx={{ mr: 1 }} />
                Upload plans.json
              </MenuItem>
              <MenuItem onClick={() => {
                handleLoadExamplePlans();
                closeDataMenu();
              }}>
                <UploadIcon sx={{ mr: 1 }} />
                Load Default Plans
              </MenuItem>
              <MenuItem onClick={() => {
                handleExport();
                closeDataMenu();
              }} disabled={!plans.length}>
                <DownloadIcon sx={{ mr: 1 }} />
                Export plans.json
              </MenuItem>
              <MenuItem onClick={() => {
                handleExportPL();
                closeDataMenu();
              }} disabled={!plans.length}>
                <DownloadIcon sx={{ mr: 1 }} />
                Export PrairieLearn
              </MenuItem>
            </Menu>
            
            {/* Edit dropdown */}
            <Button
              variant="outlined"
              onClick={openEditMenu}
              endIcon={<ArrowDropDownIcon />}
              startIcon={<EditIcon />}
            >
              Edit
            </Button>
            <Menu
              anchorEl={editMenuAnchor}
              open={Boolean(editMenuAnchor)}
              onClose={closeEditMenu}
            >
              <MenuItem onClick={() => {
                handleUndo();
                closeEditMenu();
              }} disabled={!history.length}>
                <UndoIcon sx={{ mr: 1 }} />
                Undo
              </MenuItem>
              <MenuItem onClick={() => {
                handleClearSavedData();
                closeEditMenu();
              }} disabled={!plans.length}>
                <DeleteIcon sx={{ mr: 1 }} />
                Clear Data
              </MenuItem>
              <MenuItem onClick={() => {
                setLlmModalOpen(true);
                closeEditMenu();
              }}>
                <VpnKeyIcon sx={{ mr: 1 }} />
                Set LLM Key
              </MenuItem>
            </Menu>
            <Button
              variant="outlined"
              startIcon={<PreviewIcon />}
              onClick={() => {
                if (!llmKey) {
                  showSnackbar('Please set LLM API key first');
                  return;
                }
                setGenerateModalOpen(true);
              }}
              disabled={!plans.length}
            >
              See Outline
            </Button>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => setNameDialog({ mode: 'add-test' })}
            >
              Add Test
            </Button>
            <Button
              variant="contained"
              disableElevation
              startIcon={<AddIcon />}
              onClick={() => setAddPlanModalOpen(true)}
            >
              Add Plan
            </Button>
          </Box>
        </Box>
      </Paper>

      {showAllPlansPage && (
        <AllPlansPage
          plans={plans}
          onUpdatePlan={handleUpdatePlan}
          availableGroups={allGroups}
          onEditPlan={handleEditPlan}
          onClose={() => setShowAllPlansPage(false)}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDropPlan={handleDropPlan}
          activeGroup={activeGroup}
          onTabChange={handleTabChange}
          draggedOver={draggedOver}
          onDeletePlan={handleDeletePlan}
          onRenameGroup={handleStartRenameGroup}
          onCreateGroup={handleCreateGroup}
          onAddPlan={() => setAddPlanModalOpen(true)}
        />
      )}

      {allGroups.length === 0 && !showAllPlansPage && (
        <Paper 
          elevation={2} 
          sx={{ 
            p: 5,
            borderRadius: 2,
            textAlign: 'center'
          }}
        >
          <Typography variant="h6" sx={{ mb: 3 }}>
            No examples available
          </Typography>
          <Typography variant="body1" sx={{ mb: 4 }}>
            Create an integrated example to organize your plans
          </Typography>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleCreateGroup}
            size="large"
          >
            Add Example
          </Button>
        </Paper>
      )}

      {allGroups.length > 0 && !showAllPlansPage && (
        <Paper 
          elevation={2} 
          sx={{ 
            p: 3,
            borderRadius: 2
          }}
        >
          <Box sx={{ 
            borderBottom: 1, 
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center'
          }}>
            <Tabs
              value={activeGroup}
              onChange={handleTabChange}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ mb: 2, flex: 1 }}
            >
              {allGroups.map((group, index) => (
                <Tab
                  key={group}
                  label={
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        // Rename/delete stay hidden until the tab is hovered
                        // or selected, so labels read cleanly.
                        '& .tab-hover-action': { opacity: 0, transition: 'opacity 0.15s' },
                        '&:hover .tab-hover-action': { opacity: 1 },
                        '.Mui-selected & .tab-hover-action': { opacity: 1 },
                      }}
                    >
                      {displayGroupName(group)}
                      <Box
                        component="span"
                        sx={{
                          px: 0.75,
                          borderRadius: '10px',
                          bgcolor: 'action.selected',
                          fontSize: '0.75rem',
                          lineHeight: 1.8,
                        }}
                      >
                        {groupedPlans[group]?.length || 0}
                      </Box>
                      <Tooltip title="Rename example">
                        <IconButton
                          className="tab-hover-action"
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartRenameGroup(group);
                          }}
                          sx={{ width: 20, height: 20 }}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {(!groupedPlans[group] || groupedPlans[group].length === 0) && (
                        <Tooltip title="Delete empty example">
                          <IconButton
                            className="tab-hover-action"
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGroup(group);
                            }}
                            sx={{
                              width: 20,
                              height: 20,
                              '& svg': { fontSize: 16 }
                            }}
                          >
                            <CloseIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  }
                  onDragOver={(e) => handleDragOver(e, group)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDropPlan(e, group)}
                  sx={{
                    backgroundColor: draggedOver === group ? 'rgba(0, 0, 0, 0.04)' : 'transparent',
                    transition: 'background-color 0.2s',
                  }}
                />
              ))}
              <Tab
                value="__all__"
                icon={<ViewListIcon />}
                iconPosition="start"
                label="All Plans"
                sx={{ minHeight: 48 }}
              />
            </Tabs>
            <Tooltip title="Add example">
              <IconButton
                color="primary"
                onClick={handleCreateGroup}
                sx={{ ml: 1, mb: 2 }}
              >
                <AddIcon />
              </IconButton>
            </Tooltip>
          </Box>
          
          {allGroups.map((group, index) => (
            <Paper
              key={group}
              onDragOver={(e) => handleDragOver(e, group)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDropPlan(e, group)}
              sx={{
                display: activeGroup === index ? "block" : "none",
                minHeight: "200px",
                padding: "10px",
                border: '2px dashed',
                borderColor: draggedOver === group ? 'primary.main' : 'grey.300',
                backgroundColor: draggedOver === group ? 'rgba(0, 0, 0, 0.04)' : 'transparent',
                transition: 'all 0.2s',
              }}
            >
              <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center' }}>
                  {displayGroupName(group)}
                </Typography>
                <Button
                  startIcon={<EditIcon />}
                  size="small"
                  onClick={() => handleStartRenameGroup(group)}
                >
                  Rename Example
                </Button>
              </Box>
              {groupedPlans[group]?.length > 0 ? (
                <>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                    Plan cards will be introduced in an integrated example in the order shown below. Drag cards to reorder, or drop a card on another example's tab to add it to that integrated example.
                  </Typography>
                  <PlanCards
                    plans={groupedPlans[group]}
                    onEditPlan={handleEditPlan}
                    onUpdatePlan={handleUpdatePlan}
                    onClonePlan={handleClonePlan}
                    onMovePlan={handleMovePlan}
                    onDeletePlan={handleDeletePlan}
                    availableGroups={availableGroups}
                    currentGroup={group}
                  />
                </>
              ) : (
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '160px',
                    color: 'text.secondary',
                    textAlign: 'center',
                    gap: 1,
                  }}
                >
                  <Typography variant="body1">
                    This example is empty — drag plan cards here.
                  </Typography>
                  <Typography variant="caption">
                    You can also drop a card from another example onto this example's tab above.
                  </Typography>
                </Box>
              )}
            </Paper>
          ))}
        </Paper>
      )}

      {selectedPlan && (
        <EditPlanModal
          plan={selectedPlan}
          onSave={handleSaveChanges}
          onClose={() => setSelectedPlan(null)}
          onNotify={showSnackbar}
        />
      )}

      <NameDialog
        open={Boolean(nameDialogConfig)}
        title={nameDialogConfig?.title ?? ''}
        label={nameDialogConfig?.label ?? ''}
        submitLabel={nameDialogConfig?.submitLabel}
        initialValue={nameDialogConfig?.initialValue ?? ''}
        validate={nameDialogConfig?.validate}
        notice={nameDialogConfig?.notice}
        onSubmit={nameDialogConfig?.onSubmit ?? (() => {})}
        onClose={() => setNameDialog(null)}
      />

      <AddPlanModal
        open={addPlanModalOpen}
        onClose={() => setAddPlanModalOpen(false)}
        onSave={handleCreatePlan}
      />

      {selectedTest && (
        <TestPageModal
          test={selectedTest}
          onSave={handleSaveTest}
          onClose={() => setSelectedTest(null)}
          llmKey={llmKey}
          onNotify={showSnackbar}
        />
      )}

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={2000}
        onClose={() => setSnackbarOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Alert
          onClose={() => setSnackbarOpen(false)}
          severity={snackbarSeverity}
          sx={{ width: '100%' }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>

      {llmModalOpen && (
        <LLMKeyModal
          open={llmModalOpen}
          onClose={() => setLlmModalOpen(false)}
          initialKey={llmKey}
          onSave={(key) => {
            setLlmKey(key);
            setLlmModalOpen(false);
          }}
        />
      )}

      <GenerateExamplesModal
        open={generateModalOpen}
        onClose={() => setGenerateModalOpen(false)}
        plans={plans}
        cachedExamples={cachedExamples}
        onGenerateExample={async (groupName, groupPlans, userContext) => {
          try {
            const context = await generateContextualExample(groupPlans, groupName, llmKey, userContext);
            if (context) {
              const rstContent = await generateGroupRST(groupName, groupPlans, context);
              setCachedExamples(prev => ({
                ...prev,
                [groupName]: { context, rstContent }
              }));
              showSnackbar(`Example for ${displayGroupName(groupName)} generated successfully`);
            }
          } catch (error) {
            console.error("Error generating example:", error);
            showSnackbar(`Error generating example for ${displayGroupName(groupName)}`, 'error');
          }
        }}
        onUpdateExample={async (groupName, groupPlans, newContext) => {
          try {
            const rstContent = await generateGroupRST(groupName, groupPlans, newContext);
            setCachedExamples(prev => ({
              ...prev,
              [groupName]: { context: newContext, rstContent }
            }));
            showSnackbar(`Outline for ${displayGroupName(groupName)} updated`);
          } catch (error) {
            console.error("Error updating example:", error);
            showSnackbar(`Error updating outline for ${displayGroupName(groupName)}`, 'error');
          }
        }}
        onClearExample={(groupName) => {
          setCachedExamples(prev => {
            const { [groupName]: removed, ...rest } = prev;
            return rest;
          });
          showSnackbar(`Cached outline for ${displayGroupName(groupName)} cleared`);
        }}
        onPreviewExample={(groupName) => {
          setPreviewGroup(groupName);
          setPreviewOpen(true);
        }}
      />

      <RSTPreviewDialog
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewGroup(null);
        }}
        examples={previewGroup ? { [previewGroup]: cachedExamples[previewGroup] } : cachedExamples}
      />
      
      {/* Colophon - App information footer */}
      <Paper 
        elevation={1}
        sx={{ 
          mt: 4,
          p: 2,
          borderRadius: 2,
          bgcolor: 'rgba(0, 0, 0, 0.02)',
          textAlign: 'center'
        }}
      >
        <Typography variant="body2" color="text.secondary">
          Purpose-First Tutorial Generator v0.9 - 2025-04-07
          <Box sx={{ width: '50%', margin: '0 auto' }}>
            This demo shows a prototype of our ongoing work on generating <a href="https://dl.acm.org/doi/abs/10.1145/3411764.3445571">purpose-first programming tutorials</a>. Instructors can use this tool to build source files for <a href="https://github.com/RunestoneInteractive/rs">Runestone e-books</a> using <a href="https://arxiv.org/abs/2502.10618">programming plans as building blocks</a>. Follow our work on <a href="https://trailslab.web.illinois.edu">TRAILS Lab</a>.
          </Box>
           
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          2025 • Built by <a href="https://marifdemirtas.github.io">Arif</a> from TRAILS Lab at UIUC
        </Typography>
      </Paper>
    </Box>
  );
}

export default App;