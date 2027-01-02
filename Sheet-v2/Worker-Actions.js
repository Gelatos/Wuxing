var WuxWorkerActions = WuxWorkerActions || (function () {
    const getStyleSlotRepeaterIDs = function (repeaterSlotData, index, finishCallback) {
        if (index >= repeaterSlotData.length) {
            finishCallback(repeaterSlotData);
            return;
        }
        let slotData = repeaterSlotData[index];
        let styleRepeater = new WorkerRepeatingSectionHandler(slotData.name, slotData.index);
        styleRepeater.getIds(function (repeater) {
            repeaterSlotData[index].repeaterData = repeater;
            getStyleSlotRepeaterIDs(repeaterSlotData, index + 1, finishCallback);
        });
    }

    // Brings the technique lists up to date: rebuilds the rows that are out of date, removes
    // the ones the character no longer has, and adds missing ones with addTechniques.
    // Each row is read only for the few fields that say whether it is out of date (name,
    // version, visibility, stat signature - see FormeTechniqueDatabaseBase); every other
    // field is read just for the rows being rebuilt.
    // addTechniques(formeTech, attrHandler, characterAttrHandler) - which missing
    //                techniques to add: all of them, one job's, or the next one.
    const runRowUpdate = function (attributeHandler, addTechniques, forceRebuild) {
        let formeTech = new FormeTechniqueDatabase(attributeHandler);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            formeTech.setupPostGetAttr(attrHandler);
            formeTech.registerTechDictionary(attrHandler);

            // A separate, nested round-trip (mirrors Worker-InspectPopup.js's
            // getTargetData) just to read the live stat values every known
            // technique's own formulas reference - only known now that
            // registerTechDictionary has populated techDictionary. Only ever
            // read from (FormulaData.getCharacterString), never written to.
            let characterAttrHandler = new WorkerAttributeHandler();
            formeTech.addCharacterFormulaAttributes(characterAttrHandler);
            characterAttrHandler.addGetAttrCallback(function () {
                formeTech.syncBasicGroupChecks(attrHandler, characterAttrHandler);
                formeTech.syncStatTexts(attrHandler, characterAttrHandler);
                return formeTech.readOutOfDateRows(attrHandler, characterAttrHandler, forceRebuild).then(function () {
                    formeTech.updateDataAndVisibilityOfRepeaterTechniques(attrHandler, characterAttrHandler, forceRebuild);
                    formeTech.addMissingCustomTechniques(attrHandler, characterAttrHandler);
                    addTechniques(formeTech, attrHandler, characterAttrHandler);
                    formeTech.syncQiActions(attrHandler, characterAttrHandler);
                });
            });
            // Read the stats only once the booster write (which recalculates boosted
            // stats such as Dash) has landed, or the rows bake in the old values.
            return formeTech.afterBoostersApplied(() => characterAttrHandler.run());
        });
        attributeHandler.addFinishCallback(function (attrHandler) {
            formeTech.setSortOrder(attrHandler);
        });
    }

    const updateAllActions = function (attributeHandler, forceRebuild) {
        runRowUpdate(attributeHandler, function (formeTech, attrHandler, characterAttrHandler) {
            formeTech.addMissingTechniques(attrHandler, undefined, characterAttrHandler);
        }, forceRebuild);
    }

    // Builds the full tech dictionary (so boosters are registered for everything, same as updateAllActions),
    // but only pushes the newly-set job's own techniques into the repeater right away. Everything else stays
    // queued as "unset" for the incremental builder loop to pick up, instead of loading the whole kit at once.
    const updateJobActions = function (attributeHandler, jobName) {
        runRowUpdate(attributeHandler, function (formeTech, attrHandler, characterAttrHandler) {
            formeTech.addMissingJobTechniques(attrHandler, jobName, characterAttrHandler);
        });
    }

    const updateBuilderActions = function (attributeHandler) {
        let pageSetVariable = WuxDef.GetVariable("PageSet");
        let remainingVar = WuxDef.GetVariable("Technique", WuxDef._db);
        attributeHandler.addMod(pageSetVariable);
        attributeHandler.addMod(remainingVar);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            if (attrHandler.parseString(pageSetVariable) !== "Builder") {
                return;
            }
            let remaining = attrHandler.parseJSON(remainingVar);
            // Lists saved before the basic actions were printed into the sheet still name them.
            let techniques = (Array.isArray(remaining) ? remaining : []).map(name => WuxTechs.Get(name))
                .filter(technique => technique != undefined && technique.techSet !== "Basic");
            let attributeHandler2 = new WorkerAttributeHandler();
            if (techniques.length > 0) {
                let baseTech = new FormeTechniqueDatabaseBase(attributeHandler2);
                attributeHandler2.addGetAttrCallback(function (attrHandler2) {
                    techniques.forEach(technique => {
                        baseTech.techDictionary.add(technique.name, baseTech.createTechDictionaryTechnique(technique, 1));
                    });
                    baseTech.readCharacterLimits(attrHandler2);
                    baseTech.readPickSlots(attrHandler2);
                    // The saved list can be older than the rows.
                    baseTech.markTechniquesWithRows(attrHandler2);
                    let characterAttrHandler = new WorkerAttributeHandler();
                    baseTech.addCharacterFormulaAttributes(characterAttrHandler);
                    characterAttrHandler.addGetAttrCallback(function () {
                        baseTech.addMissingTechniques(attrHandler2, 1, characterAttrHandler);
                    });
                    return characterAttrHandler.run();
                });
            } else {
                runRowUpdate(attributeHandler2, function (formeTech, attrHandler2, characterAttrHandler) {
                    formeTech.addMissingTechniques(attrHandler2, 1, characterAttrHandler);
                });
            }
            attributeHandler2.run();
        });
    }

    const triggerBuilderActionUpdate = function () {
        let attributeHandler = new WorkerAttributeHandler();
        updateBuilderActions(attributeHandler);
        attributeHandler.run();
    }
    const updateVisibilityAllActions = function (attributeHandler) {
        let formeTech = new FormeTechniqueDatabase(attributeHandler);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            formeTech.setupPostGetAttr(attrHandler);
            formeTech.registerTechDictionary(attrHandler);
            formeTech.updateVisibilityOfRepeaterTechniques(attrHandler);
            formeTech.syncQiActions(attrHandler, attrHandler);
        });
    }
    
    'use strict';

    const
        updateAllActionsFromMenuSilent = function (attributeHandler, runFn, forceRebuild) {
            attributeHandler.addFinishCallback(function () {
                let attributeHandler2 = new WorkerAttributeHandler();
                updateAllActions(attributeHandler2, forceRebuild);
                // Returned so the caller's run() waits for the row update: a caller that
                // wraps its own handler in a LoadingScreenHandler then hides the overlay
                // after the rows are done, not part way through.
                if (runFn) {
                    return runFn(attributeHandler2);
                }
                return attributeHandler2.run();
            });
        },
        // The loading screen goes up as soon as the caller's handler starts running
        // (showLoadingScreenOnRun), not only once the caller's own reads and writes are
        // done - equipping an item used to sit for that whole first pass with no overlay.
        updateAllActionsFromMenu = function (attributeHandler, onComplete, forceRebuild) {
            let pageSetVariable = WuxDef.GetVariable("PageSet");
            attributeHandler.addMod(pageSetVariable);
            attributeHandler.showLoadingScreenOnRun = true;
            updateAllActionsFromMenuSilent(attributeHandler, function (attributeHandler2) {
                // When the caller's run already raised the loading screen
                // (showLoadingScreenOnRun - not if the handler was already running when
                // this was called), it isn't raised again. It comes down in the rows' own
                // last write rather than in one more call after it.
                let loader = new LoadingScreenHandler(attributeHandler2,
                    {alreadyShown: attributeHandler.loadingScreenShown === true, hideWithLastWrite: true});
                let result = loader.run();
                if (onComplete) {
                    result = result.then(onComplete);
                }
                return result;
            }, forceRebuild);
        },
        updateJobActionsFromMenu = function (attributeHandler, jobName, onComplete) {
            attributeHandler.addFinishCallback(function () {
                let attributeHandler2 = new WorkerAttributeHandler();
                updateJobActions(attributeHandler2, jobName);
                let loader = new LoadingScreenHandler(attributeHandler2);
                let result = loader.run();
                if (onComplete) {
                    result.then(onComplete);
                }
            });
        },
        // Runs the row update in its own handler once attributeHandler's writes have been
        // saved. Callers (finishing advancement, training or character creation)
        // usually recalculate stats in that same handler, and the rows have to read
        // the new values - reading them in the same pass would bake in, and record in each
        // row's stat signature, the values from before the change.
        updateAllFormeActions = function (attributeHandler, forceRebuild) {
            attributeHandler.addFinishCallback(function () {
                let rowAttributeHandler = new WorkerAttributeHandler();
                updateAllActions(rowAttributeHandler, forceRebuild);
                return rowAttributeHandler.run();
            });
        },
        refreshAllFormeActions = function () {
            Debug.Log(`Refreshing All Forme Actions`);
            let attributeHandler = new WorkerAttributeHandler();
            // The Update Techniques button rebuilds every row, not only those whose technique data
            // version or CR changed - display changes in code (like the Use button) carry no
            // data version bump, so the version gate would otherwise skip them.
            updateAllActionsFromMenu(attributeHandler, undefined, {value: true});
            attributeHandler.run();
        },
        
        updateVisibilityOfFormeActions = function (attributeHandler) {
            Debug.Log(`Update Visibility of Forme Actions`);
            attributeHandler.addGetAttrCallback(function () {
                let attributeHandler2 = new WorkerAttributeHandler();
                updateVisibilityAllActions(attributeHandler2);
                // Not also calling attributeHandler2.run() directly here - handing the
                // same instance to LoadingScreenHandler, which calls .run() on it
                // internally, was firing every callback registered on attributeHandler2
                // twice per equip/unequip.
                let loader = new LoadingScreenHandler(attributeHandler2);
                loader.run();
            });
        },
        // Every time the sheet is opened (versioning, WJS-Loader.js): two people with the same
        // character open can still each add a technique. Only reads a few fields per row, and
        // writes nothing when there are no duplicates.
        removeDuplicateTechniques = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let formeTech = new FormeTechniqueDatabaseBase(attributeHandler);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                formeTech.removeDuplicateRows(attrHandler);
            });
            return attributeHandler.run();
        },
        // The Hide Unusable Techniques setting was switched: only which rows show changes.
        refreshShownTechniques = function () {
            let attributeHandler = new WorkerAttributeHandler();
            updateVisibilityAllActions(attributeHandler);
            attributeHandler.run();
        },
        // Same nested-handler shape as updateVisibilityOfFormeActions, but drives the
        // full updateAllActions path instead of the visibility-only one - needed so a CR
        // change (updateCR, Worker-General.js) rebuilds the character-aware effect text,
        // not just row visibility.
        updateFormeActionsForCRChange = function (attributeHandler) {
            Debug.Log(`Update Forme Actions For CR Change`);
            // A finish callback, not a get callback: the rebuild has to read the stats
            // updateCR's own handler writes (Potency etc. from the new CR), so it may only
            // start once those writes have landed.
            attributeHandler.addFinishCallback(function () {
                let attributeHandler2 = new WorkerAttributeHandler();
                updateAllActions(attributeHandler2);
                let loader = new LoadingScreenHandler(attributeHandler2);
                loader.run();
            });
        },
        // The API set or cleared the character's Injured (EdgeState.setSheet), which changes Edge
        // and so the damage text on their technique rows.
        updateForEdge = function () {
            let attributeHandler = new WorkerAttributeHandler();
            updateAllActions(attributeHandler);
            attributeHandler.run();
        },
        loadFormeActions = function () {
            Debug.Log(`Load Forme Actions`);
            let attributeHandler = new WorkerAttributeHandler();
            updateAllActions(attributeHandler);
            let loader = new LoadingScreenHandler(attributeHandler);
            loader.run();
        },

        removeAllOldStyleData = function () {
            Debug.Log("Killing all old style repeaters");
            let maxAdvancedSlots = 3;
            let maxNormalSlots = 6;
            let repeaterNames = [
                {name: "RepeatingFormeTech"}, {name: "RepeatingTechBasic"}, {name: "RepeatingBasicActions"},
                {name: "RepeatingBasicRecovery"}, {name: "RepeatingBasicAttack"},
                {name: "RepeatingBasicSocial"}, {name: "RepeatingBasicSpirit"}]
                .concat(WuxTechSections.GetRepeaterIds().map(name => ({name: name})));
            for (let i = 1; i <= maxNormalSlots; i++) {
                if (i <= maxAdvancedSlots) {
                    repeaterNames.push({name: "RepeatingJobTech", id: i});
                    repeaterNames.push({name: "RepeatingAdvTech", id: i});
                }
                repeaterNames.push({name: "RepeatingAdvTech", id: i+3});
            }
            let attributeHandler = new WorkerAttributeHandler();
            for (let i = 0; i < repeaterNames.length; i++) {
                attributeHandler.addRepeatingSection(repeaterNames[i].name, repeaterNames[i].id);
            }
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                for (let i = 0; i < repeaterNames.length; i++) {
                    attrHandler.getRepeatingSection(repeaterNames[i].name, repeaterNames[i].id).removeAllIds();
                }
            });
            let loader = new LoadingScreenHandler(attributeHandler);
            loader.run();
        },

        // The Custom Techniques card (WuxCustomTechs; buildCustomTechniques, WuxGS-Base.js).
        // Its form is open while "_editing" is "new" or the id of the row being edited.
        openCustomTechniqueForm = function (attrHandler, rowId, spec) {
            let fields = WuxCustomTechs.ToFields(spec);
            Object.keys(fields).forEach(suffix => attrHandler.addUpdate(WuxCustomTechs.GetVariable(suffix), fields[suffix]));
            attrHandler.addUpdate(WuxCustomTechs.GetVariable("_error"), "0");
            attrHandler.addUpdate(WuxCustomTechs.GetVariable("_editing"), rowId);
        },
        newCustomTechnique = function (eventinfo) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            openCustomTechniqueForm(attributeHandler, "new");
            attributeHandler.run();
        },
        editCustomTechnique = function (eventinfo) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let repeater = new WorkerRepeatingSectionHandler("RepeatingCustomTech");
            let rowId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let dataField = repeater.getFieldName(rowId, WuxDef.GetVariable("Action_SetData"));
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(dataField);
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                openCustomTechniqueForm(attrHandler, rowId, WuxCustomTechs.Parse(attrHandler.parseString(dataField)));
            });
            attributeHandler.run();
        },
        closeCustomTechnique = function (eventinfo) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addUpdate(WuxCustomTechs.GetVariable("_editing"), "0");
            attributeHandler.run();
        },
        // The kinds of effect to choose from follow its category.
        changeCustomTechniqueGroup = function (eventinfo) {
            let kindVar = eventinfo.sourceAttribute.replace(/group$/, "kind");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(kindVar);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let kind = attrHandler.parseString(kindVar, "0");
                let newKind = WuxCustomTechs.GetKindInGroup(eventinfo.newValue, kind);
                if (newKind !== kind) {
                    attrHandler.addUpdate(kindVar, newKind);
                }
            });
            attributeHandler.run();
        },
        // Changes the open technique's row, closes the form and updates the Actions page's lists.
        // change(attrHandler, repeater, rowId, getSpec) - returns what is wrong, if anything, and
        // then the form stays open. rowId is undefined for a new technique.
        changeCustomTechnique = function (eventinfo, change) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let dataVar = WuxDef.GetVariable("Action_SetData");
            let editingVar = WuxCustomTechs.GetVariable("_editing");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([editingVar].concat(WuxCustomTechs.GetFieldSuffixes().map(WuxCustomTechs.GetVariable)));
            attributeHandler.addRepeatingSection("RepeatingCustomTech");
            let repeater = attributeHandler.getRepeatingSection("RepeatingCustomTech");
            repeater.addFieldNames([dataVar]);
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            let isChanged = false;
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let editing = attrHandler.parseString(editingVar, "0");
                // A second click, after the first closed the form.
                if (editing === "0") {
                    return;
                }
                let rowId = repeater.ids.find(id => id.toLowerCase() === editing.toLowerCase());
                let error = change(attrHandler, repeater, rowId,
                    id => WuxCustomTechs.Parse(attrHandler.parseString(repeater.getFieldName(id, dataVar))));
                attrHandler.addUpdate(WuxCustomTechs.GetVariable("_error"), error || "0");
                if (!error) {
                    isChanged = true;
                    attrHandler.addUpdate(editingVar, "0");
                }
            });
            attributeHandler.addFinishCallback(function () {
                if (isChanged) {
                    loadFormeActions();
                }
            });
            attributeHandler.run();
        },
        saveCustomTechnique = function (eventinfo) {
            changeCustomTechnique(eventinfo, function (attrHandler, repeater, rowId, getSpec) {
                let spec = WuxCustomTechs.FromFields(suffix => attrHandler.parseString(WuxCustomTechs.GetVariable(suffix)),
                    rowId != undefined ? getSpec(rowId) : undefined);
                let error = WuxCustomTechs.GetError(spec);
                let otherNames = repeater.ids.filter(id => id !== rowId).map(getSpec).filter(other => other != undefined).map(other => other.name);
                if (error === "" && WuxCustomTechs.GetFreeName(spec.name, otherNames) !== spec.name) {
                    error = `There is already a technique named ${spec.name}.`;
                }
                if (error === "") {
                    writeCustomTechnique(attrHandler, repeater, rowId != undefined ? rowId : repeater.generateRowId(), spec);
                }
                return error;
            });
        },
        deleteCustomTechnique = function (eventinfo) {
            changeCustomTechnique(eventinfo, function (attrHandler, repeater, rowId) {
                if (rowId != undefined) {
                    repeater.removeId(rowId);
                }
            });
        },
        // A row: the technique, and what the list shows of it.
        writeCustomTechnique = function (attrHandler, repeater, rowId, spec) {
            attrHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Action_SetData")), JSON.stringify(spec));
            writeCustomTechniqueLabel(attrHandler, repeater, rowId, spec.name, WuxCustomTechs.GetSummary(spec), WuxCustomTechs.GetNote(spec));
        },
        writeCustomTechniqueLabel = function (attrHandler, repeater, rowId, name, summary, note) {
            let write = (suffix, value) => attrHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Action_SetData", suffix)), value);
            write("_name", name);
            write("_summary", summary);
            write("_note", note);
        },
        // Rows from before the form held the spreadsheet's technique data and a whole technique
        // card. The data becomes the form's; the text as it was is kept in Action_SetData's max.
        convertCustomTechniques = function (attributeHandler) {
            let dataVar = WuxDef.GetVariable("Action_SetData");
            let oldDataVar = WuxDef.GetVariable("Action_SetData", WuxDef._max);
            let trueNameVar = new TechniqueDataAttributeHandler(attributeHandler, "Action").getVariable("TechTrueName");
            attributeHandler.addRepeatingSection("RepeatingCustomTech");
            let repeater = attributeHandler.getRepeatingSection("RepeatingCustomTech");
            repeater.addFieldNames([dataVar, oldDataVar]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let names = [];
                repeater.ids.forEach(function (id) {
                    let getField = variable => repeater.getFieldName(id, variable);
                    let text = attrHandler.parseString(getField(dataVar));
                    let spec = WuxCustomTechs.Parse(text);
                    if (text !== "" && attrHandler.parseString(getField(oldDataVar)) === "") {
                        attrHandler.addUpdate(getField(oldDataVar), text);
                    }
                    // The old card's name and roll, which the API could find before the new row's.
                    attrHandler.addUpdate(getField(trueNameVar), "0");
                    attrHandler.addUpdate(getField(WuxDef.GetVariable("Action_Use")), "0");
                    if (spec == undefined) {
                        writeCustomTechniqueLabel(attrHandler, repeater, id, "Unreadable technique", "Its stored data is empty or damaged.", "0");
                        return;
                    }
                    spec.name = WuxCustomTechs.GetFreeName(spec.name, names);
                    names.push(spec.name);
                    writeCustomTechnique(attrHandler, repeater, id, spec);
                });
            });
        },

        // The Show All Effects / Hide All Effects buttons: every technique card's own
        // Show/Hide Effects toggle at once, the basic actions' included.
        setAllTechniqueEffectsVisibility = function (isVisible) {
            let attributeHandler = new WorkerAttributeHandler();
            let formeTech = new FormeTechniqueDatabaseBase(attributeHandler);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                formeTech.setAllTechniqueEffectsVisibility(attrHandler, isVisible);
            });
            attributeHandler.run();
        },
        // The Show Basic Actions / Hide Basic Actions buttons: folds or unfolds the basic
        // actions of every section, the same state as clicking each section's own bar.
        setBasicTechniquesFolded = function (isFolded) {
            let attributeHandler = new WorkerAttributeHandler();
            WuxTechSections.GetBasicFoldVariables().forEach((variable) => {
                attributeHandler.addUpdate(variable, isFolded ? "on" : "0");
            });
            attributeHandler.run();
        },
        // The Next Step button on the character's turn: from their turn start actions to the
        // Combat or Social filter, whichever the API set for the conflict.
        openTurnFilter = function () {
            let turnVariable = WuxTechSections.GetTurnVariable();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(turnVariable);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let filterName = attrHandler.parseString(turnVariable, "0");
                if (filterName === "Combat" || filterName === "Social") {
                    attrHandler.addUpdate(WuxDef.GetVariable("Action_FormeTechniques", "FilterPreset"), filterName);
                }
            });
            attributeHandler.run();
        },
        // The Actions page's filter was changed: the Job filter always opens on the equipped
        // job, or on All without one.
        openJobFilter = function (eventinfo) {
            if (eventinfo.newValue !== "Job") {
                return;
            }
            let pickFilter = WuxTechSections.PickFilters.find(entry => entry.filterName === "Job");
            let getVariable = suffix => WuxTechSections.GetPickVariable(pickFilter, suffix);
            let jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([getVariable("_slots"), jobSlotVariable]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let jobName = attrHandler.parseString(jobSlotVariable);
                let slot = (attrHandler.parseJSON(getVariable("_slots")) || {})[jobName];
                attrHandler.addUpdate(getVariable(), slot || "0");
                attrHandler.addUpdate(getVariable("_title"), slot != undefined ? jobName : WuxTechSections.PickFilterAll);
                attrHandler.addUpdate(getVariable("_open"), "0");
            });
            attributeHandler.run();
        },
        // An option of the Styles or Job filter's dropdown: shows that style's or job's
        // techniques alone, or all of them with All.
        pickFilterOption = function (eventinfo, filterName) {
            let pickFilter = WuxTechSections.PickFilters.find(entry => entry.filterName === filterName);
            let getVariable = suffix => WuxTechSections.GetPickVariable(pickFilter, suffix);
            let index = parseInt((eventinfo.sourceAttribute || "").toLowerCase().replace(getVariable("_pick"), ""));
            if (isNaN(index)) {
                return;
            }
            let nameVariable = getVariable(`_name${index}`);
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([getVariable("_slots"), nameVariable]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let title = index === 0 ? "" : attrHandler.parseString(nameVariable);
                let key = filterName === "Styles" ? WuxStyleSets.GetKeyByTitle(title) : title;
                let slot = (attrHandler.parseJSON(getVariable("_slots")) || {})[key];
                attrHandler.addUpdate(getVariable(), slot || "0");
                attrHandler.addUpdate(getVariable("_title"), slot != undefined ? title : WuxTechSections.PickFilterAll);
                attrHandler.addUpdate(getVariable("_open"), "0");
            });
            attributeHandler.run();
        },
        // When the sheet is opened and when one of the dropdowns is: if they don't list exactly
        // what the character has learned, lists it and marks the technique rows again. An update
        // cut short (the sheet closed during an upgrade) leaves them empty, and its version
        // current. The slots are written after the rows, so when they are right the rows are.
        checkPickFilters = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let styleWorker = new WuxStyleWorkerBuild();
            let jobWorker = new WuxJobWorkerBuild();
            let slotVariables = WuxTechSections.PickFilters.map(pickFilter => WuxTechSections.GetPickVariable(pickFilter, "_slots"));
            attributeHandler.addMod([styleWorker.attrBuildDraft, jobWorker.attrBuildDraft].concat(slotVariables));
            attributeHandler.addFinishCallback(function (attrHandler) {
                styleWorker.setBuildStatsDraft(attrHandler);
                jobWorker.setBuildStatsDraft(attrHandler);
                let isCurrent = WuxTechSections.PickFilters.every((pickFilter, index) => {
                    let learned = getLearnedPicks(pickFilter, styleWorker, jobWorker);
                    let slots = attrHandler.parseJSON(slotVariables[index]) || {};
                    return Object.keys(slots).length === Math.min(learned.length, WuxTechSections.PickFilterCount)
                        && Object.keys(slots).every(key => learned.some(entry => entry.key === key));
                });
                if (isCurrent) {
                    return;
                }
                Debug.Log("The style and job dropdowns are out of date");
                let attributeHandler2 = new WorkerAttributeHandler();
                updateVisibilityOfFormeActions(attributeHandler2);
                return attributeHandler2.run();
            });
            return attributeHandler.run();
        },
        showAllTechniqueEffects = function () {
            Debug.Log("Showing All Technique Effects");
            setAllTechniqueEffectsVisibility(true);
        },
        hideAllTechniqueEffects = function () {
            Debug.Log("Hiding All Technique Effects");
            setAllTechniqueEffectsVisibility(false);
        }
    ;

    const onEnterActionsPage = function (eventinfo) {
        if (eventinfo.newValue !== "Styles") return;
        let attributeHandler = new WorkerAttributeHandler();
        let pageSetVariable = WuxDef.GetVariable("PageSet");
        attributeHandler.addMod(pageSetVariable);
        attributeHandler.addFinishCallback(function (attrHandler) {
            if (attrHandler.parseString(pageSetVariable) !== "Builder") return;
            let attributeHandler2 = new WorkerAttributeHandler();
            updateAllActionsFromMenuSilent(attributeHandler2);
            attributeHandler2.run();
        });
        attributeHandler.run();
    }

    // Reached from the "More Info" buttons that replaced every technique
    // repeater row's hover tooltips (Range/Traits/Core Effects/Check
    // Effects/Will Break/Action - Generator/WuxGS-FeatureDisplayBuilder.js).
    // The generator's listener (WuxGS-Backend.js's listenerOpenTechniqueMoreInfo)
    // passes repeaterId - confirmed every technique repeater
    // (the Actions page's sections, the technique catalog/Job Techniques popup's
    // TechPopupValues, RepeatingStyles, RepeatingPerks) builds its rows with
    // the same "Action" base definition (Worker-InspectPopup.js:469,1123,
    // Worker-Styles.js:754), so a single TechniqueDataAttributeHandler("Action")
    // works for all of them - only the repeater name differs. eventinfo.sourceAttribute
    // carries both which row was clicked and which section's button it was
    // (e.g. ..._techtraits_moreinfo vs ..._techcoreeffect_moreinfo), so one
    // shared listener per repeater dispatches every section's button on every
    // row to this single handler. The content is already sitting in that
    // row's own "_max" slot (written by setTechniqueInfo/TechniqueDisplayData
    // the last time the row was built) - this just forwards it to the Manual,
    // nothing recomputed here.
    const openTechniqueMoreInfo = function (eventinfo, repeaterId) {
        // Roll20 marks eventinfo.sourceType "sheetworker" (not "player") when a
        // change comes from another sheet worker's setAttrs() rather than a real
        // click - rewriting this same row's fields in bulk (a rebuild
        // goes through setTechniqueInfo, WJS-Service.js, via
        // addRepeatingSectionRowUpdate) fires change events across the row,
        // including this button's own trigger, even though setTechniqueInfo
        // never explicitly writes it. Only an actual click has sourceType
        // "player", so that's checked alongside the "on" transition below.
        if (eventinfo.sourceType !== "player" || eventinfo.newValue !== "on") {
            return;
        }
        let repeater = new WorkerRepeatingSectionHandler(repeaterId);
        let rowId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
        let attributeHandler = new WorkerAttributeHandler();
        let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attributeHandler, "Action");
        techniqueAttributeHandler.setRepeaterData(repeater, rowId);

        // labelAttribute/labelSuffix (when set) point at the button's own
        // live visible text - e.g. Action's button shows TechActionName's
        // base slot ("Swift - 1/Turn"), not the "Action" title. labelText
        // covers the one section whose button text is just a fixed string
        // (Traits). The three effect-type sections (Core/Check/Will Break)
        // deliberately have neither set, so the default below falls through
        // to their own attribute's base slot - the effect's actual resolved
        // text ("You gain 1 ranks in the Burst Status"), not the generic
        // button label ("Effects"/"Will Break Effects") or the check line
        // ("Body vs. Evasion") - see each section's printAttributeTooltip
        // call in TechniqueRepeaterDisplayBuilder for what name each button
        // actually renders, and WJS-Service.js for how the base slot (vs.
        // _max) holds the effect text itself vs. its tooltip breakdown.
        // extraLabelAttribute (Range only): the target style span
        // (printTargetType, TechniqueRepeaterDisplayBuilder) sits next to the
        // Range button but isn't part of it - combined here into one header,
        // "{range} - {targetStyle}" (e.g. "1 - One Target"), since on the
        // card itself the two already read as one unit.
        let sections = [
            {attribute: "TechActionName", title: "Action"},
            {attribute: "TechTargetType", title: "Range", labelAttribute: "TechRange", extraLabelAttribute: "TechTargetType"},
            {attribute: "TechTraits", title: "Traits"},
            {attribute: "TechCoreEffect", title: "Core Effects"},
            {attribute: "TechCheckEffect", title: "Skill Check Effects"},
            {attribute: "TechWillBreakEffect", title: "Will Break Effects"}
        ];
        let section = sections.find((s) => techniqueAttributeHandler.getVariable(s.attribute, WuxDef._moreinfo) == eventinfo.sourceAttribute);
        if (section == undefined) {
            return;
        }

        let nameVar = techniqueAttributeHandler.getVariable("TechName");
        let trueNameVar = techniqueAttributeHandler.getVariable("TechTrueName");
        let contentVar = techniqueAttributeHandler.getVariable(section.attribute, WuxDef._max);
        let labelVar = section.labelText == undefined
            ? techniqueAttributeHandler.getVariable(section.labelAttribute || section.attribute, section.labelSuffix)
            : undefined;
        let extraLabelVar = section.extraLabelAttribute != undefined
            ? techniqueAttributeHandler.getVariable(section.extraLabelAttribute)
            : undefined;
        attributeHandler.addMod([nameVar, trueNameVar, contentVar]);
        // Only the Actions page's sections show custom techniques.
        let customDataVar = WuxDef.GetVariable("Action_SetData");
        let customRepeater = undefined;
        if (WuxTechSections.GetRepeaterIds().some(id => eventinfo.sourceAttribute.startsWith(`${WuxDef.GetVariable(id)}_`))) {
            attributeHandler.addRepeatingSection("RepeatingCustomTech");
            customRepeater = attributeHandler.getRepeatingSection("RepeatingCustomTech");
            customRepeater.addFieldNames([customDataVar]);
        }
        if (labelVar != undefined) {
            attributeHandler.addMod(labelVar);
        }
        if (extraLabelVar != undefined) {
            attributeHandler.addMod(extraLabelVar);
        }
        attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
        attributeHandler.addFinishCallback(function (attrHandler) {
            let techniqueName = attrHandler.parseString(nameVar);
            let trueName = attrHandler.parseString(trueNameVar);
            let label = labelVar != undefined ? attrHandler.parseString(labelVar) : section.labelText;
            if (extraLabelVar != undefined) {
                label = `${label} - ${attrHandler.parseString(extraLabelVar)}`;
            }
            let isEffectSection = section.attribute == "TechCoreEffect" || section.attribute == "TechCheckEffect" || section.attribute == "TechWillBreakEffect";
            // For the three effect-type sections, the old bracket-crammed
            // breakdown (getXEffectTooltips) is dropped entirely in favor of
            // getEffectExplanationEntries' clean, separate entries below -
            // Action/Range/Traits don't have a structured equivalent yet, so
            // they keep showing their own "_max" slot text as-is.
            // A literal "" here doesn't reliably clear this field's earlier
            // value in Roll20 (same class of issue as the project's established
            // "never use \"\" as an empty sentinel" rule for hidden-field flags -
            // confirmed by a previous More Info click's leftover text staying
            // visible under a later click's title/subgroup that correctly
            // updated). A single space is a genuine value change, so it
            // actually overwrites the old text, and reads as blank.
            let description = isEffectSection ? " " : attrHandler.parseString(contentVar);
            let entries = [{
                title: label,
                subGroup: `${techniqueName} - ${section.title}`,
                description: description
            }];
            let technique = WuxTechs.Get(trueName);
            if (technique == undefined && customRepeater != undefined) {
                technique = WuxCustomTechs.GetTechniques(customRepeater.ids.map(id => attrHandler.parseString(customRepeater.getFieldName(id, customDataVar))))
                    .find(custom => custom.name === trueName);
            }
            WuxWorkerManual.OpenManualWithContent(entries.concat(getEffectExplanationEntries(technique, section.attribute)));
        });
        attributeHandler.run();
    };

    // The basic actions' More Info buttons. Their cards are printed by the generator, not
    // stored in a row, so the text comes from the technique itself.
    const openBasicTechniqueMoreInfo = function (eventinfo) {
        if (eventinfo.sourceType !== "player" || eventinfo.newValue !== "on") {
            return;
        }
        let sections = [
            {suffix: "_moreinfo_action", title: "Action", getLabel: d => d.actionName, getDescription: d => d.getActionsDescriptions("\n")},
            {suffix: "_moreinfo_range", title: "Range", getLabel: d => `${d.range} - ${d.targetType}`, getDescription: d => d.getTargetDescriptions("\n")},
            {suffix: "_moreinfo_traits", title: "Traits", getLabel: d => d.traits, getDescription: d => d.getTraitsDescriptions("\n")},
            {suffix: "_moreinfo_core", title: "Core Effects", attribute: "TechCoreEffect", getLabel: d => d.getCoreEffects("\n")},
            {suffix: "_moreinfo_check", title: "Skill Check Effects", attribute: "TechCheckEffect", getLabel: d => d.getCheckEffects("\n")},
            {suffix: "_moreinfo_willbreak", title: "Will Break Effects", attribute: "TechWillBreakEffect", getLabel: d => d.getWillBreakEffects("\n")}
        ];
        for (let technique of WuxTechSections.GetBasicTechniques()) {
            let section = sections.find(section =>
                WuxTechSections.GetBasicVariable(technique, section.suffix) === eventinfo.sourceAttribute);
            if (section == undefined) {
                continue;
            }
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addFinishCallback(function (attrHandler) {
                let displayData = new TechniqueDisplayData(technique);
                let entries = [{
                    title: section.getLabel(displayData),
                    subGroup: `${displayData.name} - ${section.title}`,
                    // A space, not "", when there's nothing to add: see openTechniqueMoreInfo.
                    description: (section.getDescription != undefined ? section.getDescription(displayData) : "") || " "
                }];
                WuxWorkerManual.OpenManualWithContent(section.attribute != undefined
                    ? entries.concat(getEffectExplanationEntries(technique, section.attribute))
                    : entries);
            });
            attributeHandler.run();
            return;
        }
    };

    // "On Enter Effects" header buttons (WuxGS-Backend.js's
    // listenerOpenTechniqueFixedMoreInfo) - the button points at one fixed,
    // technique-independent definition (Trait_OnEnter),
    // but still renders inside each technique's own repeating row, so the
    // generator now binds it per repeater/row like openTechniqueMoreInfo above
    // instead of as a bare global attribute. That means eventinfo.sourceAttribute
    // here is the full row-qualified name, not the bare one the fixed
    // definition's own getVariable(_moreinfo) computes - matched with endsWith
    // rather than equality. Resets its own trigger back to "0" after dispatch,
    // same reason openTechniqueMoreInfo does - so it can be clicked again
    // without an intervening uncheck, and doesn't sit "on" for some other
    // row-touch event to pick back up later.
    const openTechniqueFixedMoreInfo = function (eventinfo) {
        if (eventinfo.newValue !== "on") {
            return;
        }
        let defs = [WuxDef.Get("Trait_OnEnter")];
        let definition = defs.find((def) => eventinfo.sourceAttribute.endsWith(def.getVariable(WuxDef._moreinfo)));
        if (definition == undefined) {
            return;
        }
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
        attributeHandler.run();
        WuxWorkerManual.OpenManualWithDefinitions([definition.name]);
    };

    // For the three effect-type sections (Core/Check/Will Break), explains
    // every concept involved as its own clean {title, subGroup, description}
    // entry instead of one bracket-crammed string - both the definitions the
    // effect text itself is built from (Damage type, Status effects applied,
    // the skill-check/DC/Accurate/WillBreak definitions - TechniqueDisplayData.
    // getCoreEffectTooltipDefinitions/getCheckEffectTooltipDefinitions/
    // getWillBreakEffectTooltipDefinitions, WAPI-Database.js) and any
    // character stat the effect's own formula references (e.g. Potency,
    // Resting Qi). GuideMoreInfoValues (the Manual's "MoreInfo" page) already
    // supports printing several entries at once, the same mechanism
    // openManualWithDefinitions uses for showing one status's writeup.
    // Action/Range/Traits don't have a structured (non-bracket-string)
    // equivalent yet, so they're skipped (sectionAttribute won't match any
    // branch below).
    const getEffectExplanationEntries = function (technique, sectionAttribute) {
        if (technique == undefined) {
            return [];
        }

        let formulas = [];
        if (sectionAttribute == "TechCoreEffect" || sectionAttribute == "TechCheckEffect") {
            // "" = a core/free effect, "Core" = gated behind the technique's
            // skill check - same split TechniqueDisplayData.setEffects uses
            // (WAPI-Database.js) to sort effects into coreEffect vs. checkEffect.
            let wantedDefense = sectionAttribute == "TechCoreEffect" ? "" : "Core";
            technique.getEffects().iterate(function (effect) {
                if (effect.defense == wantedDefense) {
                    formulas.push(effect.formula);
                }
            });
        } else if (sectionAttribute == "TechWillBreakEffect" && technique.willBreakEffect != undefined) {
            formulas.push(technique.willBreakEffect.formula);
        }

        let displayData = new TechniqueDisplayData(technique);
        let conceptEntries = [];
        if (sectionAttribute == "TechCoreEffect") {
            conceptEntries = displayData.getCoreEffectTooltipDefinitions();
        } else if (sectionAttribute == "TechCheckEffect") {
            conceptEntries = displayData.getCheckEffectTooltipDefinitions();
        } else if (sectionAttribute == "TechWillBreakEffect" && technique.willBreakEffect != undefined) {
            conceptEntries = displayData.getWillBreakEffectTooltipDefinitions();
        }

        let definitions = new Dictionary();
        formulas.forEach(function (formula) {
            formula.workers.forEach(function (worker) {
                worker.definitionName.forEach(function (definitionName) {
                    if (definitionName == "" || definitions.has(definitionName)) {
                        return;
                    }
                    let definition = WuxDef.Get(definitionName);
                    if (definition != undefined && definition.descriptions.length > 0) {
                        definitions.add(definitionName, definition);
                    }
                });
            });
        });
        let statEntries = definitions.keys.map(function (key) {
            let definition = definitions.get(key);
            return {
                title: definition.getTitle(),
                subGroup: "Stat",
                description: definition.descriptions.filter(d => d !== "").join("\n\n")
            };
        });

        return conceptEntries.concat(statEntries);
    };

    return {
        UpdateAllActionsFromMenu: updateAllActionsFromMenu,
        UpdateAllActions: updateAllActions,
        UpdateAllFormeActions: updateAllFormeActions,
        UpdateJobActionsFromMenu: updateJobActionsFromMenu,
        RefreshAllFormeActions: refreshAllFormeActions,
        LoadFormeActions: loadFormeActions,
        UpdateForEdge: updateForEdge,
        UpdateVisibilityOfFormeActions: updateVisibilityOfFormeActions,
        RefreshShownTechniques: refreshShownTechniques,
        RemoveDuplicateTechniques: removeDuplicateTechniques,
        UpdateFormeActionsForCRChange: updateFormeActionsForCRChange,
        RemoveAllOldStyleData: removeAllOldStyleData,
        NewCustomTechnique: newCustomTechnique,
        EditCustomTechnique: editCustomTechnique,
        CloseCustomTechnique: closeCustomTechnique,
        ChangeCustomTechniqueGroup: changeCustomTechniqueGroup,
        SaveCustomTechnique: saveCustomTechnique,
        DeleteCustomTechnique: deleteCustomTechnique,
        ConvertCustomTechniques: convertCustomTechniques,
        SetBasicTechniquesFolded: setBasicTechniquesFolded,
        PickFilterOption: pickFilterOption,
        OpenJobFilter: openJobFilter,
        CheckPickFilters: checkPickFilters,
        OpenTurnFilter: openTurnFilter,
        ShowAllTechniqueEffects: showAllTechniqueEffects,
        HideAllTechniqueEffects: hideAllTechniqueEffects,
        TriggerBuilderActionUpdate: triggerBuilderActionUpdate,
        OnEnterActionsPage: onEnterActionsPage,
        OpenTechniqueMoreInfo: openTechniqueMoreInfo,
        OpenTechniqueFixedMoreInfo: openTechniqueFixedMoreInfo,
        OpenBasicTechniqueMoreInfo: openBasicTechniqueMoreInfo,
    };
}());

var WuxWorkerActionsService = WuxWorkerActionsService || (function () {
    const iteratePassiveStyleTechniques = function (techBoosters, callback) {
        iteratePassiveTechniques(techBoosters, function (entry) {
            // A custom technique is stored whole, a built-in one by name.
            callback(typeof entry === "object" ? WuxCustomTechs.Build(entry) : WuxTechs.Get(entry));
        });
    }
    const iteratePassiveGearTechniques = function (gearBoosters, callback) {
        iteratePassiveTechniques(gearBoosters, function (itemName) {
            let item = WuxItems.Get(itemName);
            callback(item.technique);
        });
    }
    const iteratePassiveTechniques = function (passiveTechniqueArray, callback) {
        if (!Array.isArray(passiveTechniqueArray)) {
            return;
        }

        passiveTechniqueArray.forEach(function (techniqueName) {
            callback(techniqueName);
        });
    }

    const addBoostStyleTechFormulaMods = function (attrHandler, techBoosters) {
        iteratePassiveStyleTechniques(techBoosters, function (technique) {
            addBoostTechniqueFormulaMods(attrHandler, technique);
        });
    }
    const addBoostGearTechFormulaMods = function (attrHandler, gearBoosters) {
        iteratePassiveGearTechniques(gearBoosters, function (technique) {
            addBoostTechniqueFormulaMods(attrHandler, technique);
        });
    }
    const addBoostTechniqueFormulaMods = function (attrHandler, technique) {
        if (technique == undefined) {
            return;
        }
        technique.effects.iterate(function (techEffect) {
            if (techEffect.type == "Boost") {
                attrHandler.addFormulaMods(techEffect);
            }
        });
    }

    const addBoostStyleTechModifiers = function (attrHandler, techBoosters) {
        iteratePassiveStyleTechniques(techBoosters, function (technique) {
            addBoostTechniqueModifiers(attrHandler, technique, WuxDef._tech);
        });
    }
    const addBoostGearTechModifiers = function (attrHandler, gearBoosters) {
        iteratePassiveGearTechniques(gearBoosters, function (technique) {
            addBoostTechniqueModifiers(attrHandler, technique, WuxDef._gear);
        });
    }
    const addBoostTechniqueModifiers = function (attrHandler, technique, variableSuffix) {
        if (technique == undefined) {
            return;
        }
        
        technique.effects.iterate(function (techEffect) {
            if (techEffect.type == "Boost") {
                let boostDef = WuxDef.Get(techEffect.effect);
                
                let value = techEffect.formula.getValue(attrHandler);
                let boostEffectDescriptors = attrHandler.parseJSON(boostDef.getVariable(variableSuffix, WuxDef._info));
                if (boostEffectDescriptors == "") {
                    boostEffectDescriptors = [];
                }

                switch (techEffect.subType) {
                    case "Set":
                        let newValue = value - boostDef.formula.getValue(attrHandler);
                        attrHandler.addUpdate(boostDef.getVariable(WuxDef._techset), newValue);
                        boostEffectDescriptors.push(`${technique.name} Override`);
                        boostEffectDescriptors.push(`${techEffect.formula.getString()} = ${newValue}`);
                        boostEffectDescriptors.push("");
                        break;
                    default:
                        attrHandler.addUpdate(boostDef.getVariable(variableSuffix),
                            attrHandler.parseInt(boostDef.getVariable(variableSuffix)) + value);
                        boostEffectDescriptors.push(`${technique.name}`);
                        let formula = techEffect.formula.getString();
                        boostEffectDescriptors.push(formula == value ? formula : `${formula} = ${value}`);
                        boostEffectDescriptors.push("");
                        break;
                }
                attrHandler.addUpdate(boostDef.getVariable(variableSuffix, WuxDef._info), JSON.stringify(boostEffectDescriptors));
            }
        });
    }

    'use strict';

    const
        tryAddTechniqueToBoosters = function (attrHandler, technique, boosterFieldName) {
            if (technique == undefined) {
                return false;
            }
            if (technique.action == "Passive" || technique.action == "Boost") {
                let passiveStyleTechniques = attrHandler.parseJSON(boosterFieldName);
                if (passiveStyleTechniques == "0" || passiveStyleTechniques == "") {
                    passiveStyleTechniques = [];
                }
                let entry = technique.customSpec != undefined ? technique.customSpec : technique.name;
                if (!passiveStyleTechniques.includes(entry)) {
                    passiveStyleTechniques.push(entry);
                    attrHandler.addUpdate(boosterFieldName, JSON.stringify(passiveStyleTechniques));
                }
                return true;
            }
            return false;
        },
        // Every stat techniques or gear can change: by a technique's Set or Boost effect, by gear,
        // and all of them once each.
        getModifierDefs = function () {
            let [techSet, tech, gear] = [WuxDef._techset, WuxDef._tech, WuxDef._gear]
                .map(techMod => WuxDef.Filter(new DatabaseFilterData("techMods", techMod)));
            let names = new Set();
            let all = techSet.concat(tech, gear).filter(def => !names.has(def.name) && names.add(def.name));
            return {techSet: techSet, tech: tech, gear: gear, all: all};
        },
        // What applyBoosters reads. Call before run().
        addBoosterMods = function (attributeHandler, modifierDefs, techBoosters, gearBoosters, perkBoosters) {
            modifierDefs.all.forEach(def => attributeHandler.addFormulaMods(def));
            addBoostStyleTechFormulaMods(attributeHandler, techBoosters);
            addBoostGearTechFormulaMods(attributeHandler, gearBoosters);
            addBoostStyleTechFormulaMods(attributeHandler, perkBoosters);
            EdgeState.addMods(attributeHandler);
        },
        // Works out every stat with these boosts instead of the ones it has. Used to equip a job
        // (setTechniqueBoosters) and to preview one (WuxWorkerJobs.OpenJobSwap).
        applyBoosters = function (attrHandler, modifierDefs, techBoosters, gearBoosters, perkBoosters) {
            [[modifierDefs.tech, WuxDef._tech], [modifierDefs.gear, WuxDef._gear], [modifierDefs.techSet, WuxDef._techset]].forEach(([defs, suffix]) => {
                defs.forEach(def => {
                    attrHandler.addUpdate(def.getVariable(suffix), 0);
                    attrHandler.addUpdate(def.getVariable(suffix, WuxDef._info), JSON.stringify([]));
                });
            });

            addBoostStyleTechModifiers(attrHandler, techBoosters);
            addBoostGearTechModifiers(attrHandler, gearBoosters);
            addBoostStyleTechModifiers(attrHandler, perkBoosters);

            modifierDefs.all.forEach(def => attrHandler.addUpdate(
                def.isResource ? def.getVariable(WuxDef._max) : def.getVariable(), def.formula.getValue(attrHandler)));
            EdgeState.updateStats(attrHandler);
        },
        // A copy to work things out on: it reads what attrHandler does, but what's written to it
        // stays in the copy and is never saved.
        copyForPreview = function (attrHandler) {
            let copy = Object.create(attrHandler);
            copy.update = Object.assign({}, attrHandler.update);
            return copy;
        },
        setTechniqueBoosters = function (attrHandler) {
            Debug.Log("Setting technique boosters");
            let techBoosters = attrHandler.parseJSON(WuxDef.GetVariable("BoostStyleTech"));
            let gearBoosters = attrHandler.parseJSON(WuxDef.GetVariable("BoostGearTech"));
            let perkBoosters = attrHandler.parseJSON(WuxDef.GetVariable("BoostPerkTech"));

            let braceVar = WuxDef.GetVariable("Def_Brace");
            let wardingVar = WuxDef.GetVariable("Def_Warding");
            let reflexVar = WuxDef.GetVariable("Def_Reflex");
            let evasionVar = WuxDef.GetVariable("Def_Evasion");
            let resolveVar = WuxDef.GetVariable("Def_Resolve");
            let insightVar = WuxDef.GetVariable("Def_Insight");
            let logicVar = WuxDef.GetVariable("Def_Logic");

            let healValueVar = WuxDef.GetVariable("Cmb_HV");
            let burnResVar = WuxDef.GetVariable("Cmb_BurnResist");
            let coldResVar = WuxDef.GetVariable("Cmb_ColdResist");
            let energyResVar = WuxDef.GetVariable("Cmb_EnergyResist");
            let forceResVar = WuxDef.GetVariable("Cmb_ForceResist");
            let piercingResVar = WuxDef.GetVariable("Cmb_PiercingResist");
            let psycheResVar = WuxDef.GetVariable("Cmb_PsycheResist");
            let mvVar = WuxDef.GetVariable("Cmb_Mv");
            let mvDashVar = WuxDef.GetVariable("Cmb_MvDash");
            let surgeDef = WuxDef.Get("Surge");
            let vitalityDef = WuxDef.Get("Cmb_Vitality");

            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([healValueVar,
                burnResVar, coldResVar, energyResVar, forceResVar, piercingResVar, psycheResVar,
                mvVar, mvDashVar, surgeDef.getVariable(), surgeDef.getVariable(WuxDef._max),
                vitalityDef.getVariable(), vitalityDef.getVariable(WuxDef._max)]);
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
            
            let modifierDefs = getModifierDefs();
            addBoosterMods(attributeHandler, modifierDefs, techBoosters, gearBoosters, perkBoosters);
            WuxWorkerGear.AddSlotStateMods(attributeHandler);

            // Only the stats whose values change are written. Everything this writes is read
            // first so it can be compared - about 190 attributes used to be rewritten on every
            // equip or style change, and each one written redraws its part of the sheet.
            attributeHandler.diffMainUpdate = true;
            let writtenVariables = [];
            modifierDefs.tech.forEach(def => writtenVariables.push(def.getVariable(WuxDef._tech), def.getVariable(WuxDef._tech, WuxDef._info)));
            modifierDefs.gear.forEach(def => writtenVariables.push(def.getVariable(WuxDef._gear), def.getVariable(WuxDef._gear, WuxDef._info)));
            modifierDefs.techSet.forEach(def => writtenVariables.push(def.getVariable(WuxDef._techset), def.getVariable(WuxDef._techset, WuxDef._info)));
            modifierDefs.all.forEach(def => writtenVariables.push(
                def.isResource ? def.getVariable(WuxDef._max) : def.getVariable()));
            attributeHandler.addMod(writtenVariables);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                applyBoosters(attrHandler, modifierDefs, techBoosters, gearBoosters, perkBoosters);

                // update combat details
                combatDetailsHandler.onUpdateDefenses(attrHandler,
                    attrHandler.parseInt(braceVar), attrHandler.parseInt(wardingVar),
                    attrHandler.parseInt(reflexVar), attrHandler.parseInt(evasionVar),
                    attrHandler.parseInt(resolveVar), attrHandler.parseInt(logicVar), 
                    attrHandler.parseInt(insightVar)
                );
                combatDetailsHandler.onUpdateHealValue(attrHandler, attrHandler.parseInt(healValueVar));
                combatDetailsHandler.onUpdateSurges(attrHandler, attrHandler.parseInt(surgeDef.getVariable()));
                combatDetailsHandler.onUpdateMaxSurges(attrHandler, attrHandler.parseInt(surgeDef.getVariable(WuxDef._max)));
                combatDetailsHandler.onUpdateVitality(attrHandler, attrHandler.parseInt(vitalityDef.getVariable()));
                combatDetailsHandler.onUpdateMaxVitality(attrHandler, attrHandler.parseInt(vitalityDef.getVariable(WuxDef._max)));
                combatDetailsHandler.onUpdateResistanceValues(attrHandler, attrHandler.parseInt(burnResVar),
                    attrHandler.parseInt(coldResVar), attrHandler.parseInt(energyResVar),
                    attrHandler.parseInt(forceResVar), attrHandler.parseInt(piercingResVar),
                    attrHandler.parseInt(psycheResVar));
                combatDetailsHandler.onUpdateMoveSpeedValue(attrHandler, attrHandler.parseInt(mvVar));
                combatDetailsHandler.onUpdateDashSpeedValue(attrHandler, attrHandler.parseInt(mvDashVar));

                // The slot maximums may have changed (an equipped pack), so the slot
                // meters' colour is set again against the new values.
                WuxWorkerGear.RefreshSlotStates(attrHandler);
            });
            // Returned so callers that read the boosted stats (the technique row builder,
            // via FormeTechniqueDatabase.afterBoostersApplied) can wait for this write.
            return attributeHandler.run();
        }

    return {
        TryAddTechniqueToBoosters: tryAddTechniqueToBoosters,
        SetTechniqueBoosters: setTechniqueBoosters,
        GetModifierDefs: getModifierDefs,
        AddBoosterMods: addBoosterMods,
        ApplyBoosters: applyBoosters,
        CopyForPreview: copyForPreview
    }
}());

// Bump whenever the code that builds a technique row's display changes (effect text,
// roll template, buttons) so every row rebuilds once to pick the change up. Stored as the
// first part of each row's stat signature (see getCharacterStatSignature).
const FormeTechniqueRowDisplayVersion = "16";

// The techniques of a learned style (its key) or job (its name), for the Styles and Job
// filters' dropdowns (WuxTechSections.PickFilters).
const getPickTechniques = function (pickFilter, key) {
    return pickFilter.filterName === "Styles" ? WuxStyleSets.GetAllTechniques(key)
        : WuxTechs.Filter(new DatabaseFilterData("style", key));
};
// What a filter's dropdown lists: {key, title} of each learned style or job.
const getLearnedPicks = function (pickFilter, styleWorker, jobWorker) {
    if (pickFilter.filterName === "Styles") {
        return [...new Set(styleWorker.getLearnedStyleKeys())].map(key => WuxStyleSets.Get(key))
            .filter(style => style != undefined).map(style => ({key: style.key, title: style.title}));
    }
    return [...new Set(jobWorker.getStyles().map(job => job.style.name))].map(name => ({key: name, title: name}));
};

// The Actions page's technique lists: one repeating section per action type
// (WuxTechSections, WAPI-Filter.js). techDictionary holds every technique the character
// has, one entry per technique:
//   technique, techniqueRank
//   sources    - what grants it: "Job", "Style", "Perk", "Gear". Stored on the row for the
//                stylesheet's source filters (TechniqueDataAttributeHandler.setVisibilityAttribute)
//   repeaterId - the section its row belongs in
//   unusableReasons - why the character can't use it now, one sentence each; empty when
//                they can. Shown on its card, which then has no Use button
//   isActive   - there are none
//   isSet      - its row has been found or added during this update
class FormeTechniqueDatabaseBase {
    // withoutRows: only which techniques the character has and can use, without reading the lists' rows.
    constructor(attributeHandler, withoutRows) {
        this.techDictionary = new Dictionary();
        this.userAffinities = undefined;
        this.hideUnusable = false;
        // The highest CR the character has reached (readCharacterLimits); undefined until it
        // is read.
        this.maxCr = undefined;
        // By filter name, the slots of the learned styles or jobs that teach each technique
        // (setPickSlots).
        this.pickSlots = {Styles: {}, Job: {}};
        attributeHandler.addMod(WuxTechSections.PickFilters.map(pickFilter => WuxTechSections.GetPickVariable(pickFilter, "_slots")));
        this.ancestryNames = WuxDef.Filter(new DatabaseFilterData("group", "AncestryType")).map(def => def.getTitle());
        attributeHandler.addMod([WuxDef.GetVariable("CR"), WuxDef.GetVariable("CR", WuxDef._max),
            WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry")]);
        // Row ids by technique name, for each section (setSortOrder).
        this.rowIds = {};

        attributeHandler.turnName = "TechniqueRows";
        this.repeaterIds = withoutRows ? [] : WuxTechSections.GetRepeaterIds();
        attributeHandler.maxRowAttributesPerWrite = 400;
        let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attributeHandler, "Action");
        this.repeaterIds.forEach((repeaterId) => {
            this.rowIds[repeaterId] = {};
            attributeHandler.addRepeatingSection(repeaterId);
            attributeHandler.getRepeatingSection(repeaterId).addFieldNames([
                techniqueAttributeHandler.getVariable("TechTrueName"),
                techniqueAttributeHandler.getVariable("TechName", WuxDef._max),
                techniqueAttributeHandler.getVariable("TechActionType", WuxDef._max),
                techniqueAttributeHandler.getVariable("TechRequirement"),
                // Stat-signature piggyback (getStatSignature/setStatSignature, WJS-Service.js) -
                // must be listed here or .run() never fetches it and the signature check in
                // updateRepeaterTechniqueDisplayInfo always sees a mismatch.
                techniqueAttributeHandler.getVariable("TechActionType")
            ]);
            // The section's stored order, so setSortOrder can skip re-ordering when nothing moved.
            attributeHandler.addMod(this.getSortOrderAttribute(repeaterId));
        });
    }
    // unusableReasons (optional): none when not given.
    // source (optional): what grants the technique; worked out from its set when not given.
    createTechDictionaryTechnique(technique, techniqueRank, unusableReasons, source) {
        let reasons = unusableReasons || [];
        return {
            technique: technique,
            techniqueRank: techniqueRank,
            sources: source != undefined ? [source] : [],
            repeaterId: WuxTechSections.GetRepeaterId(technique.action),
            isSet: false,
            unusableReasons: reasons,
            isActive: reasons.length === 0
        };
    }
    // The character's max CR, and their affinities and ancestry.
    // The current CR can be lowered for a while, so techniques are compared to the max. A
    // character that never had its max stored goes by the current one.
    readCharacterLimits(attrHandler) {
        let advancedAffinities = this.splitNames(attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")));
        this.userAffinities = [
            attrHandler.parseString(WuxDef.GetVariable("Affinity")),
            ...advancedAffinities,
            attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
        ];
        this.maxCr = Math.max(attrHandler.parseInt(WuxDef.GetVariable("CR")),
            attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max)));
    }
    splitNames(names) {
        return (names || "").split(";").map(s => s.trim()).filter(s => s !== "");
    }
    // Whether a technique is only for ancestries (its affinity is "Spirit", say) and the
    // character has none of them.
    isForOtherAncestry(technique) {
        let affinities = this.splitNames(technique.affinity);
        return affinities.length > 0 && affinities.every(affinity => this.ancestryNames.includes(affinity))
            && !affinities.some(affinity => (this.userAffinities || []).includes(affinity));
    }
    // Whether a technique can show at all: never above the character's max CR or for another
    // ancestry.
    isAvailable(technique) {
        return this.maxCr == undefined || (technique.tier <= this.maxCr && !this.isForOtherAncestry(technique));
    }
    // Whether the Hide Unusable Techniques setting hides it.
    isHiddenAsUnusable(unusableReasons) {
        return this.hideUnusable && unusableReasons.length > 0;
    }
    isShown(technique, unusableReasons) {
        return this.isAvailable(technique) && !this.isHiddenAsUnusable(unusableReasons);
    }
    // Whether a row shows, what grants its technique, and why it can't be used. The Job, Styles,
    // Perks and Gear filters ignore the Hide Unusable Techniques setting, so a row it hides is
    // only marked "Unusable", and the stylesheet hides it from the other filters.
    setRowAvailability(techniqueAttributeHandler, techniqueData) {
        let flags = this.getSources(techniqueData) + (this.isHiddenAsUnusable(techniqueData.unusableReasons) ? " Unusable" : "");
        techniqueAttributeHandler.setVisibilityAttribute(this.isAvailable(techniqueData.technique), flags);
        techniqueAttributeHandler.setUnusableReason(techniqueData.unusableReasons.join(" "));
    }
    getSources(techniqueData) {
        let sources = techniqueData.sources.length > 0 ? techniqueData.sources
            : [["Style", "Perk", "Gear"].includes(techniqueData.technique.techSet) ? techniqueData.technique.techSet : "Job"];
        // The slots of the styles and jobs too, for those filters' dropdowns.
        let getSlots = (source, filterName) => sources.includes(source)
            ? this.pickSlots[filterName][techniqueData.technique.name] || [] : [];
        return sources.concat(getSlots("Style", "Styles"), getSlots("Job", "Job")).join(" ");
    }
    // Which slots each technique is in. slots: the slot of each learned style or job, by key.
    setPickSlots(pickFilter, slots) {
        let techniqueSlots = {};
        Object.keys(slots).forEach(key => getPickTechniques(pickFilter, key).forEach(technique => {
            let names = techniqueSlots[technique.name] || (techniqueSlots[technique.name] = []);
            if (!names.includes(slots[key])) {
                names.push(slots[key]);
            }
        }));
        this.pickSlots[pickFilter.filterName] = techniqueSlots;
    }
    // The slots as last stored, for rows added without going through syncPickFilters.
    readPickSlots(attrHandler) {
        WuxTechSections.PickFilters.forEach(pickFilter =>
            this.setPickSlots(pickFilter, attrHandler.parseJSON(WuxTechSections.GetPickVariable(pickFilter, "_slots")) || {}));
    }
    getSortOrderAttribute(repeaterId) {
        return `_reporder_${WuxDef.GetVariable(repeaterId)}`;
    }
    // Sorts each section by Qi cost, then name. Rows that aren't showing are sorted too, so equipping or
    // unequipping something moves nothing. attrHandler has the sections' stored order: a
    // section already in order is left alone - Roll20 redraws the whole section on every
    // setSectionOrder call.
    setSortOrder(attrHandler) {
        this.repeaterIds.forEach((repeaterId) => {
            let rowIds = this.rowIds[repeaterId];
            let getQi = name => parseInt(this.techDictionary.get(name).technique.getQi()) || 0;
            let sortedIds = Object.keys(rowIds).sort((a, b) => getQi(a) - getQi(b) || a.localeCompare(b)).map(name => rowIds[name]);
            if (sortedIds.length < 2) {
                return;
            }
            let storedOrder = attrHandler.parseString(this.getSortOrderAttribute(repeaterId));
            if (storedOrder.toLowerCase() === sortedIds.join(",").toLowerCase()) {
                return;
            }
            setSectionOrder(WuxDef.GetVariable(repeaterId).substring("repeating_".length), sortedIds);
        });
    }
    // Collects every stat any currently-known technique's own effect formulas
    // reference (each effect plus its willBreakEffect, if any) and addMod's
    // them onto characterAttrHandler - must run after registerTechDictionary
    // populates techDictionary, since which techniques (and therefore which
    // stats) are involved isn't known any earlier. characterAttrHandler is a
    // separate WorkerAttributeHandler/round-trip from the one writing the
    // repeater's own fields (mirrors the nested-attributeHandler pattern
    // already used elsewhere, e.g. Worker-InspectPopup.js's getTargetData) -
    // it's only ever read from (FormulaData.getCharacterString), never
    // written to, so it doesn't need to share a fetch cycle with the writer.
    addCharacterFormulaAttributes(characterAttrHandler) {
        let attributes = new Set([WuxDef.GetVariable("CR")]);
        Object.values(this.techDictionary.values).forEach((techData) => {
            this.getCharacterFormulaAttributes(techData.technique).forEach((attribute) => attributes.add(attribute));
        });
        characterAttrHandler.addMod([...attributes]);
    }
    // Every character attribute one technique's row text reads: its effect and Will Break
    // formulas, its skill check, plus CR. Sorted, so the signature below has a fixed order.
    getCharacterFormulaAttributes(technique) {
        let attributes = new Set([WuxDef.GetVariable("CR"), WuxDef.GetVariable("PotencyDice")]);
        technique.getEffects().iterate((effect) => {
            effect.formula.getAttributes().forEach((attribute) => attributes.add(attribute));
        });
        if (technique.willBreakEffect != undefined) {
            technique.willBreakEffect.formula.getAttributes().forEach((attribute) => attributes.add(attribute));
        }
        this.getSkillCheckAttributes(technique).forEach((attribute) => attributes.add(attribute));
        return [...attributes].sort();
    }
    // What a row was built from: the display version and the technique's rank, plus
    // the current value of each attribute the technique reads, e.g. "11|1|4;12;3". A row whose stored
    // signature differs is out of date and is rebuilt.
    getCharacterStatSignature(techniqueData, characterAttrHandler) {
        let values = this.getCharacterFormulaAttributes(techniqueData.technique)
            .map((attribute) => characterAttrHandler.parseString(attribute));
        return `${FormeTechniqueRowDisplayVersion}|${techniqueData.techniqueRank}|${values.join(";")}`;
    }
    // Mirrors TechniqueDisplayData.printSkillCheck's parsing of technique.skill
    // (WAPI-Database.js) just far enough to know which live attribute(s) its
    // "Skill:value"/"Any Group:value" text will read - a "group" check needs
    // every skill in that subGroup pre-fetched, since printSkillCheck itself
    // takes the highest of them (same as an actual roll would, see
    // WAPI-Combat.js's getGroupSkillCheck).
    getSkillCheckAttributes(technique) {
        if (technique.skill == "") {
            return [];
        }
        let skillData = technique.skill.split(":");
        skillData[0] = skillData[0].trim();
        if (skillData.length > 1) {
            if (skillData[1] == "group") {
                return WuxDef.GetGroupVariables(new DatabaseFilterData("subGroup", skillData[0]));
            }
            else if (skillData[1] == "attr") {
                return [WuxDef.GetVariable(Format.GetDefinitionName("Attribute", skillData[0]))];
            }
        }
        return [WuxDef.GetVariable(Format.GetDefinitionName("Skill", skillData[0]))];
    }
    // The technique a row shows, if the character has it and the row is in the right
    // section for it; undefined if the row should go.
    getRowTechniqueData(techniqueName, repeater) {
        let techniqueData = this.techDictionary.has(techniqueName) ? this.techDictionary.get(techniqueName) : undefined;
        return techniqueData != undefined && techniqueData.repeaterId === repeater.definitionId ? techniqueData : undefined;
    }
    isRowOutOfDate(techniqueAttributeHandler, techniqueData, characterAttrHandler, forceRebuild) {
        // forceRebuild is a mutable holder ({value: bool}, not a plain boolean) -
        // WJS-Advancement.js's finishBuild passes it in before attributeHandler.run()
        // has executed, and only sets .value once its own callback (registered right
        // after the Skill/Attribute build-point commit) actually runs during that same
        // cycle. Reading .value here, rather than a snapshotted boolean, is what lets
        // that later-set value reach this gate correctly.
        return (forceRebuild != undefined && forceRebuild.value)
            || techniqueData.technique.version != techniqueAttributeHandler.getTechniqueVersion()
            || techniqueAttributeHandler.getStatSignature() != this.getCharacterStatSignature(techniqueData, characterAttrHandler);
    }
    // characterAttrHandler is passed through to setTechniqueInfo (WJS-Service.js) so the
    // rows' effect text can show live stat values instead of generic bracket text - see
    // addCharacterFormulaAttributes above and runRowUpdate for how it gets built.
    updateDataAndVisibilityOfRepeaterTechniques(attrHandler, characterAttrHandler, forceRebuild) {
        this.iterateRepeaterTechniques(attrHandler, (techniqueAttributeHandler, techniqueName, repeater, id) => {
            let techniqueData = this.getRowTechniqueData(techniqueName, repeater);
            if (techniqueData == undefined || techniqueData.isSet) {
                Debug.Log(`Removing the ${techniqueName} row: not in this kit, in another section, or a duplicate.`);
                repeater.removeId(id);
                return;
            }
            if (this.isRowOutOfDate(techniqueAttributeHandler, techniqueData, characterAttrHandler, forceRebuild)) {
                Debug.Log(`Updating ${techniqueName}: it has a new version, or its stats or display changed`);
                this.buildRow(techniqueAttributeHandler, techniqueData, characterAttrHandler);
            }
            this.setRowIsSet(techniqueAttributeHandler, techniqueData, id);
        });
    }
    // Reads every field of the rows that are out of date and will be rebuilt, into
    // attrHandler's read values, so their unchanged fields are skipped when written. One
    // extra round trip, and only when some row needs it.
    readOutOfDateRows(attrHandler, characterAttrHandler, forceRebuild) {
        let fieldNames = [];
        let displayFieldNames = undefined;
        this.iterateRepeaterTechniques(attrHandler, (techniqueAttributeHandler, techniqueName, repeater, id) => {
            let techniqueData = this.getRowTechniqueData(techniqueName, repeater);
            if (techniqueData == undefined
                || !this.isRowOutOfDate(techniqueAttributeHandler, techniqueData, characterAttrHandler, forceRebuild)) {
                return;
            }
            if (displayFieldNames == undefined) {
                displayFieldNames = techniqueAttributeHandler.getRowDisplayFieldNames();
            }
            displayFieldNames.forEach((fieldName) => fieldNames.push(repeater.getFieldName(id, fieldName)));
        });
        if (fieldNames.length == 0) {
            return Promise.resolve();
        }
        return getAttrsAsync(fieldNames).then(function (values) {
            Object.assign(attrHandler.current, values);
        });
    }
    updateVisibilityOfRepeaterTechniques(attrHandler) {
        this.iterateRepeaterTechniques(attrHandler, (techniqueAttributeHandler, techniqueName, repeater) => {
            let techniqueData = this.getRowTechniqueData(techniqueName, repeater);
            if (techniqueData != undefined) {
                this.setRowAvailability(techniqueAttributeHandler, techniqueData);
            }
        });
    }
    // Every row of every section. A copy of each section's ids is walked, so the callback
    // can remove the row it is given.
    iterateRepeaterTechniques(attrHandler, callback) {
        this.repeaterIds.forEach((repeaterId) => {
            let repeater = attrHandler.getRepeatingSection(repeaterId);
            let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
            techniqueAttributeHandler.setRepeaterData(repeater);
            repeater.ids.slice().forEach((id) => {
                techniqueAttributeHandler.setId(id);
                callback(techniqueAttributeHandler, techniqueAttributeHandler.getTechniqueName(), repeater, id);
            });
        });
    }
    // Every technique's own Show/Hide Effects toggle (TechShowEffects,
    // TechniqueRepeaterDisplayBuilderUsable.printShowEffectsToggle), and the basic
    // actions'. The value is inverted from what the name suggests - "0" means shown,
    // anything else hidden - so isVisible writes "0" here, not "1".
    setAllTechniqueEffectsVisibility(attrHandler, isVisible) {
        let value = isVisible ? "0" : "on";
        this.iterateRepeaterTechniques(attrHandler, function (techniqueAttributeHandler, techniqueName, repeater) {
            attrHandler.addRepeatingSectionRowUpdate(repeater.definitionId, techniqueAttributeHandler.getVariable("TechShowEffects"), value);
        });
        WuxTechSections.GetBasicTechniques().forEach((technique) => {
            attrHandler.addUpdate(WuxTechSections.GetBasicVariable(technique, "_techeffects"), value);
        });
    }
    buildRow(techniqueAttributeHandler, techniqueData, characterAttrHandler) {
        let technique = techniqueData.technique;
        let signature = this.getCharacterStatSignature(techniqueData, characterAttrHandler);
        techniqueAttributeHandler.setTechniqueInfo(technique, true, characterAttrHandler);
        techniqueAttributeHandler.setShortEffects(technique, characterAttrHandler);
        techniqueAttributeHandler.setStatSignature(signature);
    }
    setRowIsSet(techniqueAttributeHandler, techniqueData, id) {
        techniqueData.isSet = true;
        this.rowIds[techniqueData.repeaterId][techniqueData.technique.name] = id;
        this.setRowAvailability(techniqueAttributeHandler, techniqueData);
    }
    addRow(attrHandler, techniqueData, characterAttrHandler) {
        let repeater = attrHandler.getRepeatingSection(techniqueData.repeaterId);
        let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
        techniqueAttributeHandler.setRepeaterData(repeater);
        let id = repeater.generateRowId();
        techniqueAttributeHandler.setId(id);
        this.buildRow(techniqueAttributeHandler, techniqueData, characterAttrHandler);
        this.setRowIsSet(techniqueAttributeHandler, techniqueData, id);
    }
    addMissingTechniques(attrHandler, maxLoadCount, characterAttrHandler) {
        this.getUnsetTechniqueData().slice(0, maxLoadCount)
            .forEach((techniqueData) => this.addRow(attrHandler, techniqueData, characterAttrHandler));
        this.setRemainingTechniques(attrHandler);
    }
    // Immediately adds every unset technique belonging to a single job's kit (technique.style === jobName),
    // instead of waiting for the generic one-at-a-time builder queue to eventually reach them. Boosters are
    // already registered for these by the time this runs, since registerTechDictionary must be called first.
    addMissingJobTechniques(attrHandler, jobName, characterAttrHandler) {
        this.getUnsetTechniqueData().filter((techniqueData) => techniqueData.technique.style === jobName)
            .forEach((techniqueData) => this.addRow(attrHandler, techniqueData, characterAttrHandler));
        this.setRemainingTechniques(attrHandler);
    }
    // Keeps the first row of each technique in a section and removes the rest. A row without
    // a name is left for the next full update.
    removeDuplicateRows(attrHandler) {
        let foundNames = new Set();
        this.iterateRepeaterTechniques(attrHandler, (techniqueAttributeHandler, techniqueName, repeater, id) => {
            if (techniqueName === "" || techniqueName === "0") {
                return;
            }
            let key = `${repeater.definitionId}|${techniqueName}`;
            if (foundNames.has(key)) {
                Debug.Log(`Removing a duplicate ${techniqueName} row.`);
                repeater.removeId(id);
                return;
            }
            foundNames.add(key);
        });
    }
    // Counts the techniques that already have a row as set, leaving the rows alone.
    markTechniquesWithRows(attrHandler) {
        this.iterateRepeaterTechniques(attrHandler, (techniqueAttributeHandler, techniqueName, repeater) => {
            let techniqueData = this.getRowTechniqueData(techniqueName, repeater);
            if (techniqueData != undefined) {
                techniqueData.isSet = true;
            }
        });
    }
    getUnsetTechniqueData() {
        return Object.values(this.techDictionary.values).filter(v => !v.isSet);
    }
    // The techniques still without a row: how many (the Load Techs button) and which
    // (updateBuilderActions' queue).
    setRemainingTechniques(attrHandler) {
        let remainingNames = this.getUnsetTechniqueData().map(data => data.technique.name);
        attrHandler.addUpdate(WuxDef.GetVariable("Action_FormeLoadCount"), remainingNames.length);
        attrHandler.addUpdate(WuxDef.GetVariable("Technique", WuxDef._db), JSON.stringify(remainingNames));
    }
}

class FormeTechniqueDatabase extends FormeTechniqueDatabaseBase {
    constructor(attributeHandler, withoutRows) {
        super(attributeHandler, withoutRows);
        this.userCr = 0;

        this.boosterFieldName = WuxDef.GetVariable("BoostStyleTech");
        attributeHandler.addMod(this.boosterFieldName);

        this.setFormeSlotsDefinitionData();
        this.addFormeSlotVariables(attributeHandler);
        this.jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
        attributeHandler.addMod(this.jobSlotVariable);

        this.equippedSlots = [];
        attributeHandler.addMod([WuxDef.GetVariable("BoostStyleTech"), WuxDef.GetVariable("BoostGearTech"), WuxDef.GetVariable("BoostPerkTech")]);
        attributeHandler.addMod([WuxDef.GetVariable("FullName")]);
        attributeHandler.addMod([WuxDef.GetVariable("Perk_Spirit Conduit")]);

        this.jobWorker = new WuxJobWorkerBuild();
        attributeHandler.addMod(this.jobWorker.attrBuildDraft);

        this.styleWorker = new WuxStyleWorkerBuild();
        attributeHandler.addMod(this.styleWorker.attrBuildDraft);

        this.perkWorker = new WuxPerkWorkerBuild();
        attributeHandler.addMod(this.perkWorker.attrBuildDraft);

        this.gearBuildVar = WuxDef.GetVariable("Equipment", WuxDef._build);
        this.gearBuildMaxVar = WuxDef.GetVariable("Equipment", WuxDef._build + WuxDef._max);
        attributeHandler.addMod(this.gearBuildVar);
        attributeHandler.addMod(this.gearBuildMaxVar);
        this.gearEquipBuild = [];
        this.gearEquipBuildMax = [];

        this.equippedItemTraitsVar = WuxDef.GetVariable("Gear_EquippedItemTraits", WuxDef._max);
        attributeHandler.addMod(this.equippedItemTraitsVar);
        this.equippedItemTraits = [];

        this.hideUnusableVar = WuxDef.GetVariable("Forme_HideUnusableTechniques");
        attributeHandler.addMod(this.hideUnusableVar);

        // The upgrade that converts them has already added it.
        if (attributeHandler.getRepeatingSection("RepeatingCustomTech") == undefined) {
            attributeHandler.addRepeatingSection("RepeatingCustomTech");
            attributeHandler.getRepeatingSection("RepeatingCustomTech").addFieldNames([WuxDef.GetVariable("Action_SetData")]);
        }

        attributeHandler.addMod(this.getBasicSyncVariables());
        attributeHandler.addMod(this.getQiSyncVariables());
        WuxTechSections.PickFilters.forEach((pickFilter) => {
            attributeHandler.addMod(["", "_title", "_slots"].map(suffix => WuxTechSections.GetPickVariable(pickFilter, suffix)));
            for (let i = 1; i <= WuxTechSections.PickFilterCount; i++) {
                attributeHandler.addMod(WuxTechSections.GetPickVariable(pickFilter, `_name${i}`));
            }
        });
    }
    setFormeSlotsDefinitionData() {
        this.formeDefinitions = [
            {
                mainDef: WuxDef.Get("Forme_StyleSlot"),
                max: parseInt(WuxDef.Get("Forme_StyleSlotCount").formula.getValue()),
                countDef: WuxDef.Get("StyleSlots")
            },
            {
                mainDef: WuxDef.Get("Gear_EquipmentSlot"),
                max: parseInt(WuxDef.Get("EquipmentSlots").formula.getValue()),
                countDef: WuxDef.Get("EquipmentSlots")
            }
        ];
    }
    addFormeSlotVariables(attrHandler) {
        this.formeDefinitions.forEach(function (slot) {
            attrHandler.addMod(slot.countDef.getVariable());
            for (let i = 1; i <= slot.max; i++) {
                attrHandler.addMod(slot.mainDef.getVariable(i));
            }
        });
    };
    
    setupPostGetAttr(attrHandler, cr) {
        this.jobWorker.setBuildStatsDraft(attrHandler);
        this.styleWorker.setBuildStatsDraft(attrHandler);
        this.perkWorker.setBuildStatsDraft(attrHandler);
        if (cr == undefined) {
            this.userCr = attrHandler.parseInt(WuxDef.GetVariable("CR"));
        } else {
            this.userCr = cr;
        }
        
        this.readCharacterLimits(attrHandler);
        this.hideUnusable = attrHandler.parseString(this.hideUnusableVar, "0") === "on";
        
        this.equippedSlots = [];
        this.equippedSlots.push(attrHandler.parseString(this.jobSlotVariable));
        for (let slot of this.formeDefinitions) {
            let count = attrHandler.parseInt(slot.countDef.getVariable());
            for (let i = 1; i <= count; i++) {
                this.equippedSlots.push(attrHandler.parseString(slot.mainDef.getVariable(i)));
            }
        }

        let gearBuildRaw = attrHandler.parseString(this.gearBuildVar);
        try { this.gearEquipBuild = JSON.parse(gearBuildRaw); } catch (e) {}
        if (!Array.isArray(this.gearEquipBuild)) this.gearEquipBuild = [];

        let gearBuildMaxRaw = attrHandler.parseString(this.gearBuildMaxVar);
        try { this.gearEquipBuildMax = JSON.parse(gearBuildMaxRaw); } catch (e) {}
        if (!Array.isArray(this.gearEquipBuildMax)) this.gearEquipBuildMax = [];

        let equippedItemTraitsRaw = attrHandler.parseString(this.equippedItemTraitsVar);
        try { this.equippedItemTraits = JSON.parse(equippedItemTraitsRaw); } catch (e) {}
        if (!Array.isArray(this.equippedItemTraits)) this.equippedItemTraits = [];
    }

    // Runs fn once the booster write started by registerTechDictionary has finished
    // (immediately if none was started), returning fn's own promise.
    afterBoostersApplied(fn) {
        return Promise.resolve(this.boostersApplied).then(fn);
    }
    registerTechDictionary(attrHandler) {
        attrHandler.addUpdate(this.boosterFieldName, "[]");
        this.syncBasicTechniques(attrHandler);
        this.syncPickFilters(attrHandler);
        this.collectTechniques(attrHandler);
        this.boostersApplied = WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
    }
    // Fills techDictionary, and lists the boosts of the ones in use (BoostStyleTech, BoostGearTech).
    collectTechniques(attrHandler) {
        this.learnedJobStyleNames = new Set(this.jobWorker.getStyles().map(s => s.style.name));
        this.iterateAllTechniquesFromLearnedStyles((technique, techniqueRank, source) => {
            let newEntry = this.tryAddTechniqueToTechDictionary(technique, techniqueRank, source);
            if (newEntry != undefined && newEntry.isActive) {
                WuxWorkerActionsService.TryAddTechniqueToBoosters(attrHandler, technique, this.boosterFieldName);
            }
        });
        this.addGearItemTechniques(attrHandler);
        this.addCustomTechniques(attrHandler);
    }
    // The boosts the character would have with this job equipped. Saves nothing.
    getBoostersWithJob(attrHandler, jobName) {
        let copy = WuxWorkerActionsService.CopyForPreview(attrHandler);
        this.techDictionary = new Dictionary();
        // The job is the first of the slots (setupPostGetAttr).
        this.equippedSlots[0] = jobName;
        copy.addUpdate(this.boosterFieldName, "[]");
        this.collectTechniques(copy);
        return {tech: copy.parseJSON(this.boosterFieldName), gear: copy.parseJSON(WuxDef.GetVariable("BoostGearTech"))};
    }

    syncPickFilters(attrHandler) {
        WuxTechSections.PickFilters.forEach((pickFilter) => {
            this.syncPickFilter(attrHandler, pickFilter, getLearnedPicks(pickFilter, this.styleWorker, this.jobWorker));
        });
    }
    // Lists the learned styles or jobs in their filter's dropdown, by title. Each keeps its
    // slot while it stays learned, so learning or forgetting another leaves its rows alone.
    // learned: see getLearnedPicks.
    syncPickFilter(attrHandler, pickFilter, learned) {
        let getVariable = suffix => WuxTechSections.GetPickVariable(pickFilter, suffix);
        let write = (suffix, value, unset) => {
            if (attrHandler.parseString(getVariable(suffix), unset) !== value) {
                attrHandler.addUpdate(getVariable(suffix), value);
            }
        };
        let storedSlots = attrHandler.parseJSON(getVariable("_slots")) || {};
        let slots = {};
        learned.forEach(({key}) => {
            if (storedSlots[key] != undefined) {
                slots[key] = storedSlots[key];
            }
        });
        for (let {key} of learned.filter(entry => slots[entry.key] == undefined)) {
            let usedSlots = Object.values(slots);
            for (let i = 1; i <= WuxTechSections.PickFilterCount && slots[key] == undefined; i++) {
                if (!usedSlots.includes(`${pickFilter.slot}${i}`)) {
                    slots[key] = `${pickFilter.slot}${i}`;
                }
            }
        }

        this.setPickSlots(pickFilter, slots);
        let listed = learned.filter(({key}) => slots[key] != undefined).sort((a, b) => a.title.localeCompare(b.title));

        write("_slots", JSON.stringify(slots), "{}");
        for (let i = 1; i <= WuxTechSections.PickFilterCount; i++) {
            write(`_name${i}`, listed[i - 1] != undefined ? listed[i - 1].title : "0", "0");
        }
        // The chosen one was forgotten.
        let chosen = attrHandler.parseString(getVariable(), "0");
        let chosenTitle = attrHandler.parseString(getVariable("_title"));
        if (!listed.some(({key, title}) => slots[key] === chosen && title === chosenTitle)) {
            write(undefined, "0", "0");
            write("_title", WuxTechSections.PickFilterAll);
        }
    }

    // The basic actions' cards are printed into the sheet (buildBasicTechnique,
    // WuxGS-Base.js); these are the few attributes they show or hide themselves by: the
    // ones that need an affinity, whether
    // they show and why the character can't use them.
    getBasicSyncVariables() {
        let variables = [WuxTechSections.GetSheetNameVariable()]
            .concat(WuxTechSections.GetBasicGroupChecks().map(WuxTechSections.GetGroupCheckVariable))
            .concat(WuxTechSections.GetStatTexts().map(text => WuxTechSections.GetBasicVariable(text.technique, text.suffix)));
        WuxTechSections.GetBasicTechniques().forEach((technique) => {
            if (WuxTechSections.IsRestricted(technique)) {
                variables.push(WuxTechSections.GetBasicVariable(technique, "_techshown"),
                    WuxTechSections.GetBasicVariable(technique, "_techunusable"));
            }
        });
        return variables;
    }
    updateIfChanged(attrHandler, variable, value) {
        if (String(attrHandler.current[variable]) !== String(value)) {
            attrHandler.addUpdate(variable, value);
        }
    }
    syncBasicTechniques(attrHandler) {
        WuxTechSections.GetBasicTechniques().forEach((technique) => {
            if (WuxTechSections.IsRestricted(technique)) {
                let reasons = this.getUnusableReasons(technique);
                this.updateIfChanged(attrHandler, WuxTechSections.GetBasicVariable(technique, "_techshown"), this.isShown(technique, reasons) ? "1" : "0");
                this.updateIfChanged(attrHandler, WuxTechSections.GetBasicVariable(technique, "_techunusable"), reasons.join(" ") || "0");
            }
        });
        // As in TechniqueDataAttributeHandler.setTechniqueUseRollTemplate.
        let isGeneric = attrHandler.parseString(WuxDef.GetVariable("FullName")) == "GenericOverride";
        this.updateIfChanged(attrHandler, WuxTechSections.GetSheetNameVariable(),
            isGeneric ? "@{target|Pick a token|token_id}" : `@{${WuxDef.GetVariable("SheetName")}}`);
    }
    // The list of free Swift and Aside techniques that give Qi, and the stats their text reads.
    getQiSyncVariables() {
        let variables = new Set([WuxDef.GetVariable("FullName"), WuxTechSections.GetQiVariable("_swift"), WuxTechSections.GetQiVariable("_aside")]);
        for (let i = 1; i <= WuxTechSections.QiActionCount; i++) {
            ["_name", "_type", "_need", "_effect", "_use", "_used"].forEach(suffix => variables.add(WuxTechSections.GetQiVariable(`${suffix}${i}`)));
        }
        ["Swift", "Aside"].forEach(action => WuxTechs.Filter(new DatabaseFilterData("action", action))
            .filter(WuxTechSections.IsQiAction)
            .forEach(technique => this.getCharacterFormulaAttributes(technique).forEach(attribute => variables.add(attribute))));
        return [...variables];
    }
    // Lists the ones the character can use now. Whether each is used up stays with it when
    // others come or go. characterAttrHandler: the stats their effects show.
    syncQiActions(attrHandler, characterAttrHandler) {
        let getVariable = WuxTechSections.GetQiVariable;
        let write = (suffix, value) => {
            if (attrHandler.parseString(getVariable(suffix), "0") !== value) {
                attrHandler.addUpdate(getVariable(suffix), value);
            }
        };
        let usedNames = [];
        for (let i = 1; i <= WuxTechSections.QiActionCount; i++) {
            if (attrHandler.parseString(getVariable(`_used${i}`), "0") === "1") {
                usedNames.push(attrHandler.parseString(getVariable(`_name${i}`), "0"));
            }
        }
        let techniques = Object.values(this.techDictionary.values)
            .filter(data => WuxTechSections.IsQiAction(data.technique) && data.unusableReasons.length === 0 && this.isShown(data.technique, []))
            .map(data => data.technique)
            .sort((a, b) => a.name.localeCompare(b.name))
            .slice(0, WuxTechSections.QiActionCount);
        write("_swift", techniques.some(technique => technique.action === "Swift") ? "1" : "0");
        write("_aside", techniques.some(technique => technique.action === "Aside") ? "1" : "0");
        for (let i = 1; i <= WuxTechSections.QiActionCount; i++) {
            let technique = techniques[i - 1];
            write(`_name${i}`, technique != undefined ? technique.name : "0");
            write(`_type${i}`, technique != undefined ? technique.action : "0");
            write(`_need${i}`, technique != undefined && technique.requirement != "" ? technique.requirement.trim() : "0");
            write(`_effect${i}`, technique != undefined ? this.getQiActionEffect(technique, characterAttrHandler) : "0");
            write(`_use${i}`, technique != undefined ? this.getQiActionUseRoll(attrHandler, technique, characterAttrHandler) : "0");
            write(`_used${i}`, technique != undefined && usedNames.includes(technique.name) ? "1" : "0");
        }
    }
    // Who it reaches and what it does besides giving Qi, a line each; "0" if nothing.
    getQiActionEffect(technique, characterAttrHandler) {
        let displayData = new TechniqueDisplayData(technique, undefined, characterAttrHandler);
        let lines = [];
        if (technique.target != "" && technique.target != "Self") {
            lines.push(`${displayData.targetType}, range ${displayData.range}`);
        }
        if (displayData.coreEffect != "") {
            let qi = WuxDef.GetTitle("Qi");
            lines = lines.concat(displayData.getCoreEffects("\n").split("\n").filter(line => !new RegExp(`^You gain \\d+ ${qi}\\.?$`).test(line.trim())));
        }
        if (displayData.checkEffect != "") {
            lines.push(`${displayData.checkType}: ${displayData.getCheckEffects(". ")}`);
        }
        return lines.filter(line => line.trim() !== "").join("\n") || "0";
    }
    // As on its card (setTechniqueInfo, WJS-Service.js): stats are read as it is rolled.
    getQiActionUseRoll(attrHandler, technique, characterAttrHandler) {
        let referenceAttributeHandler = Object.create(characterAttrHandler);
        referenceAttributeHandler.useAttributeReferences = true;
        return new TechniqueDataAttributeHandler(attrHandler, "Action")
            .getUseRollTemplate(new TechniqueDisplayData(WuxCustomTechs.Copy(technique), undefined, referenceAttributeHandler));
    }
    addCharacterFormulaAttributes(characterAttrHandler) {
        super.addCharacterFormulaAttributes(characterAttrHandler);
        WuxTechSections.GetBasicGroupChecks().forEach((groupName) => {
            characterAttrHandler.addMod(this.getGroupSkillVariables(groupName));
        });
        WuxTechSections.GetStatTexts().forEach((text) => {
            characterAttrHandler.addMod(this.getCharacterFormulaAttributes(text.technique));
        });
    }
    getGroupSkillVariables(groupName) {
        return WuxDef.GetGroupVariables(new DatabaseFilterData("subGroup", groupName));
    }
    // The highest skill of each group a basic action checks ("Any Persuade").
    syncBasicGroupChecks(attrHandler, characterAttrHandler) {
        WuxTechSections.GetBasicGroupChecks().forEach((groupName) => {
            let highest = Math.max(0, ...this.getGroupSkillVariables(groupName).map(variable => characterAttrHandler.parseInt(variable)));
            this.updateIfChanged(attrHandler, WuxTechSections.GetGroupCheckVariable(groupName), highest);
        });
    }
    // The lines and card texts of basic actions and consumables that have the character's numbers
    // in them.
    syncStatTexts(attrHandler, characterAttrHandler) {
        WuxTechSections.GetStatTexts().forEach((text) => {
            this.updateIfChanged(attrHandler, WuxTechSections.GetBasicVariable(text.technique, text.suffix),
                WuxTechSections.GetStatText(text.technique, text.suffix, characterAttrHandler));
        });
    }
    // callback(technique, rank, source)
    iterateAllTechniquesFromLearnedStyles(callback) {
        let allStyleTechniques = this.styleWorker.getAllStyleTechniqueData();
        for (const key in allStyleTechniques) {
            let techniqueData = allStyleTechniques[key];
            // Also holds the ranks of job and perk techniques, which get their source
            // from the lists below.
            callback(techniqueData.technique, techniqueData.rank, techniqueData.technique.techSet === "Style" ? "Style" : undefined);
        }
        let allJobsArray = this.jobWorker.getStyles();
        allJobsArray.forEach((styleData) => {
            let filteredTechs = WuxTechs.Filter(new DatabaseFilterData("style", styleData.style.name));
            filteredTechs.forEach(tech => callback(tech, 1, "Job"));
        });
        let allPerkTechniques = this.perkWorker.getPerkTechniques();
        allPerkTechniques.forEach((technique) => {
            callback(technique, 1, "Perk");
        });
    }
    // Returns the entry only when it is new.
    tryAddTechniqueToTechDictionary(technique, techniqueRank, source) {
        if (this.techDictionary.has(technique.name)) {
            this.addSource(technique.name, source);
            return undefined;
        }
        let newEntry = this.createTechDictionaryTechnique(technique, techniqueRank, this.getUnusableReasons(technique), source);
        this.techDictionary.add(technique.name, newEntry);
        return newEntry;
    }
    addSource(techniqueName, source) {
        let sources = this.techDictionary.get(techniqueName).sources;
        if (source != undefined && !sources.includes(source)) {
            sources.push(source);
        }
    }
    checkTechniqueIsEquipped(technique, styleName) {
        if (styleName.includes(";")) {
            let styleParts = styleName.split(";").map(s => s.trim());
            if (!styleParts.some(part => this.equippedSlots.includes(part))) {
                return false;
            }
        }
        else if (styleName != "" && !this.equippedSlots.includes(styleName)) {
            return false;
        }
        return true;
    }
    // Why the character can't use a technique now, one sentence for each reason; empty when
    // they can. Only what the sheet knows for certain: a technique's own written
    // conditions ("You must not have the Injured Status") and its costs aren't checked.
    getUnusableReasons(technique) {
        let reasons = [];
        if (technique.tier > this.userCr) {
            reasons.push(`Requires CR ${technique.tier}.`);
        }

        let affinities = this.splitNames(technique.affinity);
        if (affinities.length > 0 && !affinities.some(affinity => this.userAffinities.includes(affinity))) {
            let isAncestry = affinities.every(affinity => this.ancestryNames.includes(affinity));
            reasons.push(`Requires ${this.joinNames(affinities, "or")} ${isAncestry ? "Ancestry" : "Affinity"}.`);
        }

        if (this.learnedJobStyleNames) {
            let techSetParts = technique.techSet.split(";").map(s => s.trim());
            let jobNames = techSetParts.filter(part => this.learnedJobStyleNames.has(part));
            if (jobNames.length > 0 && !this.checkTechniqueIsEquipped(technique, technique.techSet)) {
                reasons.push(`Set ${this.joinNames(jobNames, "or")} as your current Job.`);
            }
        }

        return reasons.concat(this.getItemTraitReasons(technique));
    }
    getItemTraitReasons(technique) {
        let missingTraits = this.splitNames(technique.itemTraits)
            // A trait with no definition can't be on any gear.
            .map(traitKey => WuxDef.Get(traitKey).getTitle() || traitKey.replace("Trait_", ""))
            .filter(title => !this.equippedItemTraits.includes(title));
        return missingTraits.length === 0 ? []
            : [`Equip gear with the trait${missingTraits.length > 1 ? "s" : ""} ${this.joinNames(missingTraits, "and")}.`];
    }
    // "Wood", "Wood or Fire", "Wood, Fire or Earth"
    joinNames(names, conjunction) {
        return names.length < 2 ? names.join("")
            : `${names.slice(0, -1).join(", ")} ${conjunction} ${names[names.length - 1]}`;
    }
    // The techniques the player made (WuxCustomTechs).
    addCustomTechniques(attrHandler) {
        let repeater = attrHandler.getRepeatingSection("RepeatingCustomTech");
        let dataVar = WuxDef.GetVariable("Action_SetData");
        WuxCustomTechs.GetTechniques(repeater.ids.map(id => attrHandler.parseString(repeater.getFieldName(id, dataVar)))).forEach(technique => {
            let entry = this.createTechDictionaryTechnique(technique, 1, this.getUnusableReasons(technique), WuxCustomTechs.Source);
            this.techDictionary.add(technique.name, entry);
            if (entry.isActive) {
                WuxWorkerActionsService.TryAddTechniqueToBoosters(attrHandler, technique, this.boosterFieldName);
            }
        });
    }
    // Always added at once: the queue the Load Techs button works through only knows built-in ones.
    addMissingCustomTechniques(attrHandler, characterAttrHandler) {
        this.getUnsetTechniqueData().filter(techniqueData => techniqueData.technique.isCustom)
            .forEach(techniqueData => this.addRow(attrHandler, techniqueData, characterAttrHandler));
    }
    addGearItemTechniques(attrHandler) {
        // Each technique the character's gear grants, with the items granting it - several
        // can share one.
        let gearEquipSet = new Set(this.gearEquipBuild);
        let gearTechniques = new Map();
        new Set(this.gearEquipBuildMax).forEach(itemName => {
            let item = WuxItems.Get(itemName);
            if (item == undefined) return;
            let techniques = item.hasTechnique && item.technique != undefined ? [item.technique] : [];
            techniques.concat(item.getCommonTechniques ? item.getCommonTechniques() : []).forEach(technique => {
                let gearTechnique = WuxTechs.Get(technique.name);
                if (gearTechnique == undefined) return;
                if (!gearTechniques.has(gearTechnique.name)) {
                    gearTechniques.set(gearTechnique.name, {technique: gearTechnique, itemNames: []});
                }
                gearTechniques.get(gearTechnique.name).itemNames.push(itemName);
            });
        });
        gearTechniques.forEach(({technique, itemNames}) => {
            // One of the items equipped is enough.
            let isEquipped = itemNames.some(itemName => gearEquipSet.has(itemName));
            if (this.techDictionary.has(technique.name)) {
                if (isEquipped) {
                    this.addSource(technique.name, "Gear");
                }
                return;
            }
            let reasons = isEquipped ? this.getItemTraitReasons(technique) : [`Equip ${this.joinNames(itemNames, "or")}.`];
            this.techDictionary.add(technique.name, this.createTechDictionaryTechnique(technique, 1, reasons, "Gear"));
        });

        // Add one booster entry per equipped copy so passive boosts stack with duplicate equipment.
        let newGearBoosters = [];
        this.gearEquipBuild.forEach(itemName => {
            let item = WuxItems.Get(itemName);
            if (item == undefined || !item.hasTechnique || item.technique == undefined) return;
            if (item.technique.action == "Passive" || item.technique.action == "Boost") {
                newGearBoosters.push(itemName);
            }
        });
        attrHandler.addUpdate(WuxDef.GetVariable("BoostGearTech"), JSON.stringify(newGearBoosters));
    }
}
