var WuxWorkerActions = WuxWorkerActions || (function () {
    // Same affinity fields/computation FormeTechniqueDatabase.setupPostGetAttr uses -
    // needed here too since rankTechnique/swapTechniqueVariant populate the
    // FormeTechniques repeater's variant buttons but don't otherwise build a full
    // FormeTechniqueDatabase instance.
    const getUserAffinityFields = function () {
        return [WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry")];
    };
    const getUserAffinities = function (attrHandler, affinityFields) {
        let advancedAffinities = attrHandler.parseString(affinityFields[1]).split(";").map(s => s.trim()).filter(s => s !== "");
        return [attrHandler.parseString(affinityFields[0]), ...advancedAffinities, attrHandler.parseString(affinityFields[2])];
    };
    const rankTechnique = function (attributeHandler, repeatingSectionName, sourceFieldName, rankChange) {
        let styleWorker = new WuxStyleWorkerBuild();
        attributeHandler.addMod([styleWorker.attrBuildDraft, styleWorker.attrMax]);

        let techniquesRepeater = new WorkerRepeatingSectionHandler(repeatingSectionName);
        let selectedId = techniquesRepeater.getIdFromFieldName(sourceFieldName);
        let techniqueNameField = techniquesRepeater.getFieldName(
            selectedId, WuxDef.GetUntypedVariable("Action", "TechTrueName"));
        let crField = WuxDef.GetVariable("CR");
        let fullNameField = WuxDef.GetVariable("FullName");
        let affinityFields = getUserAffinityFields();

        attributeHandler.addMod([techniqueNameField, crField, fullNameField].concat(affinityFields));

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            styleWorker.setBuildStatsDraft(attrHandler);
            let techniqueName = attrHandler.parseString(techniqueNameField);
            Debug.Log(`Ranking ${rankChange > 0 ? "Up" : "Down"} ${techniqueName}`);
            // Rank is shared across variants, so it's always stored under the root
            // technique's own name/variable - the displayed technique (which may be a
            // variant) only matters for the rank cap and for what stays on screen.
            let displayTechnique = WuxTechs.Get(techniqueName);
            let rootTechnique = WuxTechs.Get(displayTechnique.getRootName());
            let updatingAttr = rootTechnique.createDefinition(WuxDef.Get("Technique")).getVariable();
            let newRank;
            let techniqueData = styleWorker.getTechniqueData(techniqueName);
            if (techniqueData != undefined) {
                newRank = techniqueData.rank + rankChange;
            }
            else {
                newRank = 1 + rankChange;
                styleWorker.changeWorkerAttribute(attributeHandler, updatingAttr, newRank, rootTechnique.techSet);
            }

            if (rankChange > 0) {
                let maxRank = displayTechnique.getMaxRank(attrHandler.parseInt(crField));
                newRank = Math.min(newRank, maxRank);
            }
            else {
                newRank = Math.max(newRank, 1);
            }
            if (rankChange > 0) {
                let shortfall = WuxSpendingLimit.GetFieldShortfall(attrHandler, new WuxStyleWorkerBuild(), updatingAttr,
                    {value: newRank, group: rootTechnique.techSet});
                if (shortfall != undefined) {
                    WuxSpendingLimit.WarnShortfall(attrHandler, shortfall);
                    return;
                }
            }
            Debug.Log(`${techniqueName} (shared with ${rootTechnique.name}) set to rank ${newRank}`);
            styleWorker.updateBuildStats(attrHandler, updatingAttr, {value: newRank, group: rootTechnique.techSet});
            styleWorker.updatePoints(attrHandler);

            let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
            techniqueAttributeHandler.setRepeaterData(techniquesRepeater);
            techniqueAttributeHandler.setId(selectedId);
            displayTechnique.setRank(newRank);
            let userAffinities = getUserAffinities(attrHandler, affinityFields);
            techniqueAttributeHandler.setTechniqueInfo(displayTechnique, true, {excludeCurrent: true, userAffinities: userAffinities});
        });
        attributeHandler.run();
    }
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
                return formeTech.readOutOfDateRows(attrHandler, characterAttrHandler, forceRebuild).then(function () {
                    formeTech.updateDataAndVisibilityOfRepeaterTechniques(attrHandler, characterAttrHandler, forceRebuild);
                    addTechniques(formeTech, attrHandler, characterAttrHandler);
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
        loadFormeActions = function () {
            Debug.Log(`Load Forme Actions`);
            let attributeHandler = new WorkerAttributeHandler();
            updateAllActions(attributeHandler);
            let loader = new LoadingScreenHandler(attributeHandler);
            loader.run();
        },

        // The basic actions' rank buttons (BasicTechniqueDisplayBuilder,
        // WuxGS-FeatureDisplayBuilder.js). Their cards are printed once per rank, so only
        // the stored rank changes here.
        rankBasicTechnique = function (eventinfo, rankChange) {
            let suffix = rankChange > 0 ? "_techrankup" : "_techrankdown";
            let technique = WuxTechSections.GetBasicTechniques().find(technique =>
                WuxTechSections.GetBasicVariable(technique, suffix) === eventinfo.sourceAttribute);
            if (technique == undefined) {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            let styleWorker = new WuxStyleWorkerBuild();
            let crField = WuxDef.GetVariable("CR");
            attributeHandler.addMod([styleWorker.attrBuildDraft, styleWorker.attrMax, crField]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                styleWorker.setBuildStatsDraft(attrHandler);
                let maxRank = technique.getMaxRank(attrHandler.parseInt(crField, 1));
                let techniqueData = styleWorker.getTechniqueData(technique.name);
                let currentRank = techniqueData != undefined ? techniqueData.rank : 1;
                let newRank = Math.max(1, Math.min(currentRank + rankChange, maxRank));
                Debug.Log(`${technique.name} set to rank ${newRank}`);
                styleWorker.updateBuildStats(attrHandler, WuxTechSections.GetBasicVariable(technique),
                    {value: newRank, group: technique.techSet});
                styleWorker.updatePoints(attrHandler);
                attrHandler.addUpdate(WuxTechSections.GetBasicVariable(technique, "_techrank"), newRank);
                attrHandler.addUpdate(WuxTechSections.GetBasicVariable(technique, "_techcanrankup"), newRank < maxRank ? "1" : "0");
            });
            attributeHandler.run();
        },
        rankUpBasicTechnique = function (eventinfo) {
            rankBasicTechnique(eventinfo, 1);
        },
        rankDownBasicTechnique = function (eventinfo) {
            rankBasicTechnique(eventinfo, -1);
        },

        rankUpTechnique = function (eventinfo, repeatingSection) {
            let attributeHandler = new WorkerAttributeHandler();
            rankTechnique(attributeHandler, repeatingSection, eventinfo.sourceAttribute, 1);
        },
        rankDownTechnique = function (eventinfo, repeatingSection) {
            let attributeHandler = new WorkerAttributeHandler();
            rankTechnique(attributeHandler, repeatingSection, eventinfo.sourceAttribute, -1);
        },
        swapTechniqueVariant = function (attributeHandler, repeatingSectionName, sourceFieldName) {
            let styleWorker = new WuxStyleWorkerBuild();
            attributeHandler.addMod([styleWorker.attrBuildDraft, styleWorker.attrMax]);

            let techniquesRepeater = new WorkerRepeatingSectionHandler(repeatingSectionName);
            let selectedId = techniquesRepeater.getIdFromFieldName(sourceFieldName);

            let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attributeHandler, "Action");
            techniqueAttributeHandler.setRepeaterData(techniquesRepeater, selectedId);

            let selectField = techniqueAttributeHandler.getVariantSelectFieldName();
            let slotFields = [];
            for (let i = 0; i < 6; i++) {
                slotFields.push(techniqueAttributeHandler.getVariantFieldName(i));
            }
            let affinityFields = getUserAffinityFields();
            // setTechniqueRankButtons (run via setTechniqueInfo below) needs CR fetched
            // ahead of time too, or it silently falls back to a default of 1 and makes
            // both rank buttons compute as disabled regardless of the real max rank.
            attributeHandler.addMod([selectField, WuxDef.GetVariable("CR")].concat(slotFields).concat(affinityFields));

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                styleWorker.setBuildStatsDraft(attrHandler);
                // Submitted as i+1 (1-6), not the raw 0-5 slot index - see printVariants,
                // WuxGS-FeatureDisplayBuilder.js, for why.
                let slotIndex = attrHandler.parseInt(selectField) - 1;
                if (isNaN(slotIndex) || slotIndex < 0 || slotIndex >= slotFields.length) {
                    return;
                }
                let slotValue = attrHandler.parseString(slotFields[slotIndex]);
                let separatorIndex = slotValue.indexOf(":");
                if (separatorIndex == -1) {
                    return;
                }
                let technique = WuxTechs.Get(slotValue.substring(separatorIndex + 1));
                if (technique == undefined) {
                    return;
                }
                // Rank is shared across variants (see rankTechnique) - carry it over
                // rather than letting the newly displayed variant reset to its default.
                let techniqueData = styleWorker.getTechniqueData(technique.name);
                if (techniqueData != undefined) {
                    technique.setRank(techniqueData.rank);
                }
                let userAffinities = getUserAffinities(attrHandler, affinityFields);
                techniqueAttributeHandler.setTechniqueInfo(technique, true, {excludeCurrent: true, userAffinities: userAffinities});
            });
            attributeHandler.run();
        },
        swapTechniqueVariantEvent = function (eventinfo, repeatingSection) {
            let attributeHandler = new WorkerAttributeHandler();
            swapTechniqueVariant(attributeHandler, repeatingSection, eventinfo.sourceAttribute);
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

        setCustomTechnique = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let actionRepeater = new WorkerRepeatingSectionHandler("RepeatingCustomTech");

            let techniqueAttributeHandler =
                new TechniqueDataAttributeHandler(attributeHandler, "Action");
            techniqueAttributeHandler.setRepeaterData(actionRepeater);

            let selectedId = actionRepeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let technique = new TechniqueData(eventinfo.newValue);
            techniqueAttributeHandler.setId(selectedId);
            techniqueAttributeHandler.setTechniqueInfo(technique, true);
            techniqueAttributeHandler.setVisibilityAttribute(true);
            attributeHandler.run();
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
        // click - rewriting this same row's fields in bulk (rank change/variant
        // swap both go through setTechniqueInfo, WJS-Service.js, via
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
        let rankVar = techniqueAttributeHandler.getVariable("TechRank");
        let contentVar = techniqueAttributeHandler.getVariable(section.attribute, WuxDef._max);
        let labelVar = section.labelText == undefined
            ? techniqueAttributeHandler.getVariable(section.labelAttribute || section.attribute, section.labelSuffix)
            : undefined;
        let extraLabelVar = section.extraLabelAttribute != undefined
            ? techniqueAttributeHandler.getVariable(section.extraLabelAttribute)
            : undefined;
        attributeHandler.addMod([nameVar, trueNameVar, rankVar, contentVar]);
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
            let rank = attrHandler.parseInt(rankVar, 0);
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
            WuxWorkerManual.OpenManualWithContent(entries.concat(getEffectExplanationEntries(trueName, section.attribute, rank)));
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
            let rankVar = WuxTechSections.GetBasicVariable(technique, "_techrank");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(rankVar);
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addFinishCallback(function (attrHandler) {
                let rank = attrHandler.parseInt(rankVar, 1);
                technique.setRank(rank);
                let displayData = new TechniqueDisplayData(technique);
                let entries = [{
                    title: section.getLabel(displayData),
                    subGroup: `${displayData.name} - ${section.title}`,
                    // A space, not "", when there's nothing to add: see openTechniqueMoreInfo.
                    description: (section.getDescription != undefined ? section.getDescription(displayData) : "") || " "
                }];
                WuxWorkerManual.OpenManualWithContent(section.attribute != undefined
                    ? entries.concat(getEffectExplanationEntries(technique.name, section.attribute, rank))
                    : entries);
            });
            attributeHandler.run();
            return;
        }
    };

    // "On Enter Effects"/Enhancement header buttons (WuxGS-Backend.js's
    // listenerOpenTechniqueFixedMoreInfo) - the button points at one fixed,
    // technique-independent definition (Trait_OnEnter/Title_TechEnhancement),
    // but still renders inside each technique's own repeating row, so the
    // generator now binds it per repeater/row like openTechniqueMoreInfo above
    // instead of as a bare global attribute. That means eventinfo.sourceAttribute
    // here is the full row-qualified name (e.g. "...-XXXX_ttl-techenhancement_
    // moreinfo"), not the bare "ttl-techenhancement_moreinfo" the two fixed
    // definitions' own getVariable(_moreinfo) computes - matched with endsWith
    // rather than equality. Resets its own trigger back to "0" after dispatch,
    // same reason openTechniqueMoreInfo does - so it can be clicked again
    // without an intervening uncheck, and doesn't sit "on" for some other
    // row-touch event to pick back up later.
    const openTechniqueFixedMoreInfo = function (eventinfo) {
        if (eventinfo.newValue !== "on") {
            return;
        }
        let defs = [WuxDef.Get("Trait_OnEnter"), WuxDef.Get("Title_TechEnhancement")];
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
    // character stat the effect's own formula references (e.g. Jing,
    // Potency). GuideMoreInfoValues (the Manual's "MoreInfo" page) already
    // supports printing several entries at once, the same mechanism
    // openManualWithDefinitions uses for showing one status's writeup.
    // Action/Range/Traits don't have a structured (non-bracket-string)
    // equivalent yet, so they're skipped (sectionAttribute won't match any
    // branch below).
    // rank: WuxTechs.Get always returns a fresh technique at rank 0 (the base
    // data, WJS-TechDef.js) - rank is applied at runtime via setRank, never
    // baked into the lookup itself. Without re-applying the row's actual
    // current rank here, TechniqueEffect.getEffects()'s rank>1 enhancement
    // merge (WAPI-Database.js) never runs, so any stat (e.g. Potency) that
    // only enters an effect's formula through that merge - rather than being
    // in the base formula from rank 1 - silently never shows up here, even
    // though the card's own display text (built from a rank-correct technique
    // instance) shows it fine.
    const getEffectExplanationEntries = function (techniqueName, sectionAttribute, rank) {
        let technique = WuxTechs.Get(techniqueName);
        if (technique == undefined) {
            return [];
        }
        technique.setRank(rank);

        // Formula references are grabbed BEFORE constructing TechniqueDisplayData
        // below, not after - TechniqueDisplayData.setEffects (WAPI-Database.js)
        // builds enhanceEffect last, and TechniqueEffectDisplayEnhancmenteData.
        // importEffectData reassigns effect.formula in place (to the
        // enhancement's own, often-empty formula) for every effect that's both
        // check/core-gated AND enhancing (e.g. a Damage effect with
        // enhancing:"1") - a real, shared effect object mutation, not a copy.
        // Reading effect.formula fresh AFTER that constructor runs (the
        // original order here) meant this always saw the already-overwritten,
        // typically workers:[] formula instead of the real one, silently
        // dropping any stat (e.g. Potency) the base formula referenced. Once
        // captured into this array, the reference is unaffected by that later
        // reassignment on the effect object itself.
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
        UpdateAllFormeActions: updateAllFormeActions,
        UpdateJobActionsFromMenu: updateJobActionsFromMenu,
        RefreshAllFormeActions: refreshAllFormeActions,
        LoadFormeActions: loadFormeActions,
        UpdateVisibilityOfFormeActions: updateVisibilityOfFormeActions,
        RefreshShownTechniques: refreshShownTechniques,
        RemoveDuplicateTechniques: removeDuplicateTechniques,
        UpdateFormeActionsForCRChange: updateFormeActionsForCRChange,
        RankUpTechnique: rankUpTechnique,
        RankDownTechnique: rankDownTechnique,
        SwapTechniqueVariant: swapTechniqueVariantEvent,
        RemoveAllOldStyleData: removeAllOldStyleData,
        SetCustomTechnique: setCustomTechnique,
        RankUpBasicTechnique: rankUpBasicTechnique,
        RankDownBasicTechnique: rankDownBasicTechnique,
        SetBasicTechniquesFolded: setBasicTechniquesFolded,
        PickFilterOption: pickFilterOption,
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
        iteratePassiveTechniques(techBoosters, function (techniqueName) {
            let technique = WuxTechs.Get(techniqueName);
            callback(technique);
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
                if (!passiveStyleTechniques.includes(technique.name)) {
                    passiveStyleTechniques.push(technique.name);
                    attrHandler.addUpdate(boosterFieldName, JSON.stringify(passiveStyleTechniques));
                }
                return true;
            }
            return false;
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
            
            // grab all formulas that get modified based on techniques
            let allModifierDefs = [];
            let allModifierDefNames = new Set();
            let techniqueSetModifierDefs = WuxDef.Filter(new DatabaseFilterData("techMods", WuxDef._techset));
            for (let item of techniqueSetModifierDefs) {
                if (!allModifierDefNames.has(item.name)) {
                    allModifierDefNames.add(item.name);
                    allModifierDefs.push(item);
                }
            }
            let techniqueModifierDefs = WuxDef.Filter(new DatabaseFilterData("techMods", WuxDef._tech));
            for (let item of techniqueModifierDefs) {
                if (!allModifierDefNames.has(item.name)) {
                    allModifierDefNames.add(item.name);
                    allModifierDefs.push(item);
                }
            }
            let gearModifierDefs = WuxDef.Filter(new DatabaseFilterData("techMods", WuxDef._gear));
            for (let item of gearModifierDefs) {
                if (!allModifierDefNames.has(item.name)) {
                    allModifierDefNames.add(item.name);
                    allModifierDefs.push(item);
                }
            }

            // add the formula mods
            for (let item of allModifierDefs) {
                attributeHandler.addFormulaMods(item);
            }

            addBoostStyleTechFormulaMods(attributeHandler, techBoosters);
            addBoostGearTechFormulaMods(attributeHandler, gearBoosters);
            addBoostStyleTechFormulaMods(attributeHandler, perkBoosters);
            WuxWorkerGear.AddSlotStateMods(attributeHandler);

            // Only the stats whose values change are written. Everything this writes is read
            // first so it can be compared - about 190 attributes used to be rewritten on every
            // equip or style change, and each one written redraws its part of the sheet.
            attributeHandler.diffMainUpdate = true;
            let writtenVariables = [];
            techniqueModifierDefs.forEach(def => writtenVariables.push(def.getVariable(WuxDef._tech), def.getVariable(WuxDef._tech, WuxDef._info)));
            gearModifierDefs.forEach(def => writtenVariables.push(def.getVariable(WuxDef._gear), def.getVariable(WuxDef._gear, WuxDef._info)));
            techniqueSetModifierDefs.forEach(def => writtenVariables.push(def.getVariable(WuxDef._techset), def.getVariable(WuxDef._techset, WuxDef._info)));
            allModifierDefs.forEach(def => writtenVariables.push(
                def.isResource ? def.getVariable(WuxDef._max) : def.getVariable(), def.getVariable(WuxDef._info)));
            attributeHandler.addMod(writtenVariables);

            attributeHandler.addGetAttrCallback(function (attrHandler) {

                // reset all statistics that have modifiers
                for (let i = 0; i < techniqueModifierDefs.length; i++) {
                    attrHandler.addUpdate(techniqueModifierDefs[i].getVariable(WuxDef._tech), 0);
                    attrHandler.addUpdate(techniqueModifierDefs[i].getVariable(WuxDef._tech, WuxDef._info), JSON.stringify([]));
                }
                for (let i = 0; i < gearModifierDefs.length; i++) {
                    attrHandler.addUpdate(gearModifierDefs[i].getVariable(WuxDef._gear), 0);
                    attrHandler.addUpdate(gearModifierDefs[i].getVariable(WuxDef._gear, WuxDef._info), JSON.stringify([]));
                }
                for (let i = 0; i < techniqueSetModifierDefs.length; i++) {
                    attrHandler.addUpdate(techniqueSetModifierDefs[i].getVariable(WuxDef._techset), 0);
                    attrHandler.addUpdate(techniqueSetModifierDefs[i].getVariable(WuxDef._techset, WuxDef._info), JSON.stringify([]));
                }
                
                // set the breakdown
                let attributeBreakdown = {};
                for (let definition of allModifierDefs) {
                    let formula = definition.formula.getBaseString();
                    let totalValue = definition.formula.getValue(attrHandler);
                    let baseValue = totalValue
                        - attrHandler.parseInt(definition.getVariable(WuxDef._perk))
                        - attrHandler.parseInt(definition.getVariable(WuxDef._tech))
                        - attrHandler.parseInt(definition.getVariable(WuxDef._gear))
                        - attrHandler.parseInt(definition.getVariable(WuxDef._techset));
                    attributeBreakdown[definition.name] = ["-- Base Calculation --", formula == baseValue ? formula : `${formula} = ${baseValue}`, ""];
                }

                addBoostStyleTechModifiers(attrHandler, techBoosters);
                addBoostGearTechModifiers(attrHandler, gearBoosters);
                addBoostStyleTechModifiers(attrHandler, perkBoosters);

                // recalculate all statistics that have modifiers
                for (let definition of allModifierDefs) {
                    let value = definition.formula.getValue(attrHandler);
                    if (definition.isResource) {
                        attrHandler.addUpdate(definition.getVariable(WuxDef._max), value);
                    } else {
                        attrHandler.addUpdate(definition.getVariable(), value);
                    }
                    let variableInfo = attrHandler.parseJSON(definition.getVariable(WuxDef._techset, WuxDef._info));
                    if (Array.isArray(variableInfo) && variableInfo.length > 0) {
                        attributeBreakdown[definition.name] = attributeBreakdown[definition.name].concat(variableInfo);
                    }
                    variableInfo = attrHandler.parseJSON(definition.getVariable(WuxDef._perk));
                    if (variableInfo != 0) {
                        attributeBreakdown[definition.name].push("-- Perk Bonuses --");
                        attributeBreakdown[definition.name] = attributeBreakdown[definition.name].concat([`${variableInfo}`, ""]);
                    }
                    variableInfo = attrHandler.parseJSON(definition.getVariable(WuxDef._tech, WuxDef._info));
                    if (Array.isArray(variableInfo) && variableInfo.length > 0) {
                        attributeBreakdown[definition.name].push("-- Technique Bonuses --");
                        attributeBreakdown[definition.name] = attributeBreakdown[definition.name].concat(variableInfo);
                    }
                    variableInfo = attrHandler.parseJSON(definition.getVariable(WuxDef._gear, WuxDef._info));
                    if (Array.isArray(variableInfo) && variableInfo.length > 0) {
                        attributeBreakdown[definition.name].push("-- Gear Bonuses --");
                        attributeBreakdown[definition.name] = attributeBreakdown[definition.name].concat(variableInfo);
                    }
                    attrHandler.addUpdate(definition.getVariable(WuxDef._info), attributeBreakdown[definition.name].join("\n"));
                }
                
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
        SetTechniqueBoosters: setTechniqueBoosters
    }
}());

// Bump whenever the code that builds a technique row's display changes (effect text,
// roll template, buttons) so every row rebuilds once to pick the change up. Stored as the
// first part of each row's stat signature (see getCharacterStatSignature).
const FormeTechniqueRowDisplayVersion = "10";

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
// has, one entry per base technique (its variants share its row):
//   technique, techniqueRank
//   sources    - what grants it: "Job", "Style", "Perk", "Gear". Stored on the row for the
//                stylesheet's source filters (TechniqueDataAttributeHandler.setVisibilityAttribute)
//   repeaterId - the section its row belongs in
//   unusableReasons - why the character can't use it now, one sentence each; empty when
//                they can. Shown on its card, which then has no Use button
//   isActive   - there are none
//   isSet      - its row has been found or added during this update
class FormeTechniqueDatabaseBase {
    constructor(attributeHandler) {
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

        this.repeaterIds = WuxTechSections.GetRepeaterIds();
        attributeHandler.maxRowAttributesPerWrite = 400;
        attributeHandler.turnName = "TechniqueRows";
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
    // Whether a technique shows: never above the character's max CR or for another
    // ancestry, and with the Hide Unusable Techniques setting on, only the ones the
    // character can use.
    isShown(technique, unusableReasons) {
        if (this.maxCr != undefined && (technique.tier > this.maxCr || this.isForOtherAncestry(technique))) {
            return false;
        }
        return !this.hideUnusable || unusableReasons.length === 0;
    }
    // Whether a row shows, what grants its technique, and why it can't be used.
    setRowAvailability(techniqueAttributeHandler, techniqueData) {
        techniqueAttributeHandler.setVisibilityAttribute(this.isShown(techniqueData.technique, techniqueData.unusableReasons), this.getSources(techniqueData));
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
            let rootName = technique.getRootName();
            let names = techniqueSlots[rootName] || (techniqueSlots[rootName] = []);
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
    // Sorts each section by name. Rows that aren't showing are sorted too, so equipping or
    // unequipping something moves nothing. attrHandler has the sections' stored order: a
    // section already in order is left alone - Roll20 redraws the whole section on every
    // setSectionOrder call.
    setSortOrder(attrHandler) {
        this.repeaterIds.forEach((repeaterId) => {
            let rowIds = this.rowIds[repeaterId];
            let sortedIds = Object.keys(rowIds).sort((a, b) => a.localeCompare(b)).map(name => rowIds[name]);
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
        let attributes = new Set([WuxDef.GetVariable("CR")]);
        technique.getEffects().iterate((effect) => {
            effect.formula.getAttributes().forEach((attribute) => attributes.add(attribute));
        });
        if (technique.willBreakEffect != undefined) {
            technique.willBreakEffect.formula.getAttributes().forEach((attribute) => attributes.add(attribute));
        }
        this.getSkillCheckAttributes(technique).forEach((attribute) => attributes.add(attribute));
        return [...attributes].sort();
    }
    // What a row was built from: the display version, the technique's rank and the
    // character's affinities (which variants it offers), plus the current value of each
    // attribute the technique reads, e.g. "10|1|Fire;;Human|4;12;3". A row whose stored
    // signature differs is out of date and is rebuilt.
    getCharacterStatSignature(techniqueData, characterAttrHandler) {
        let values = this.getCharacterFormulaAttributes(techniqueData.technique)
            .map((attribute) => characterAttrHandler.parseString(attribute));
        return `${FormeTechniqueRowDisplayVersion}|${techniqueData.techniqueRank}|${(this.userAffinities || []).join(";")}|${values.join(";")}`;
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
        // Before the rank is set: reading a ranked technique's effects merges its
        // enhancement into them (TechniqueData.getEffects).
        let signature = this.getCharacterStatSignature(techniqueData, characterAttrHandler);
        technique.setRank(techniqueData.techniqueRank);
        techniqueAttributeHandler.setTechniqueInfo(technique, true,
            {excludeCurrent: true, userAffinities: this.userAffinities}, characterAttrHandler);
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
            // The variants of a technique share one row, whichever of them it shows.
            let technique = WuxTechs.Get(techniqueName);
            let key = `${repeater.definitionId}|${technique != undefined ? technique.getRootName() : techniqueName}`;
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
    constructor(attributeHandler) {
        super(attributeHandler);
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

        attributeHandler.addMod(this.getBasicSyncVariables());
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
        this.learnedJobStyleNames = new Set(this.jobWorker.getStyles().map(s => s.style.name));
        this.iterateAllTechniquesFromLearnedStyles((technique, techniqueRank, source) => {
            let newEntry = this.tryAddTechniqueToTechDictionary(technique, techniqueRank, source);
            if (newEntry != undefined && newEntry.isActive) {
                WuxWorkerActionsService.TryAddTechniqueToBoosters(attrHandler, technique, this.boosterFieldName);
            }
        });
        this.addGearItemTechniques(attrHandler);
        this.boostersApplied = WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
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
    // rank of the ones that can be ranked, and for the ones that need an affinity, whether
    // they show and why the character can't use them.
    getBasicSyncVariables() {
        let variables = [WuxTechSections.GetSheetNameVariable()]
            .concat(WuxTechSections.GetBasicGroupChecks().map(WuxTechSections.GetGroupCheckVariable));
        WuxTechSections.GetBasicTechniques().forEach((technique) => {
            if (WuxTechSections.IsRankable(technique)) {
                variables.push(WuxTechSections.GetBasicVariable(technique, "_techrank"),
                    WuxTechSections.GetBasicVariable(technique, "_techcanrankup"));
            }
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
        let rankData = this.styleWorker.getAllBasicTechniqueData();
        WuxTechSections.GetBasicTechniques().forEach((technique) => {
            if (WuxTechSections.IsRankable(technique)) {
                let maxRank = Math.max(1, technique.getMaxRank(this.userCr));
                let rank = rankData[technique.name] != undefined ? rankData[technique.name].rank : 1;
                rank = Math.max(1, Math.min(rank, maxRank));
                this.updateIfChanged(attrHandler, WuxTechSections.GetBasicVariable(technique, "_techrank"), rank);
                this.updateIfChanged(attrHandler, WuxTechSections.GetBasicVariable(technique, "_techcanrankup"), rank < maxRank ? "1" : "0");
            }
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
    addCharacterFormulaAttributes(characterAttrHandler) {
        super.addCharacterFormulaAttributes(characterAttrHandler);
        WuxTechSections.GetBasicGroupChecks().forEach((groupName) => {
            characterAttrHandler.addMod(this.getGroupSkillVariables(groupName));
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
    // callback(technique, rank, source)
    iterateAllTechniquesFromLearnedStyles(callback) {
        let allStyleTechniques = this.styleWorker.getAllStyleTechniqueData();
        for (const key in allStyleTechniques) {
            let techniqueData = allStyleTechniques[key];
            // Also holds the ranks of job and perk techniques, which get their source
            // from the lists below.
            let rootTechnique = WuxTechs.Get(techniqueData.technique.getRootName());
            callback(techniqueData.technique, techniqueData.rank, rootTechnique.techSet === "Style" ? "Style" : undefined);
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
    // A base technique and its variants (see getRootName()) are now shown as a single
    // row with buttons to switch between them, so only the root ever needs its own
    // dictionary entry - redirect here rather than at every caller.
    // Returns the entry only when it is new.
    tryAddTechniqueToTechDictionary(technique, techniqueRank, source) {
        let rootTechnique = WuxTechs.Get(technique.getRootName());
        if (this.techDictionary.has(rootTechnique.name)) {
            this.addSource(rootTechnique.name, source);
            return undefined;
        }
        let newEntry = this.createTechDictionaryTechnique(rootTechnique, techniqueRank, this.getUnusableReasons(rootTechnique), source);
        this.techDictionary.add(rootTechnique.name, newEntry);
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
    addGearItemTechniques(attrHandler) {
        // Each technique the character's gear grants, with the items granting it - several
        // can share one. A variant collapses to its base's own entry, as in
        // tryAddTechniqueToTechDictionary.
        let gearEquipSet = new Set(this.gearEquipBuild);
        let gearTechniques = new Map();
        new Set(this.gearEquipBuildMax).forEach(itemName => {
            let item = WuxItems.Get(itemName);
            if (item == undefined) return;
            let techniques = item.hasTechnique && item.technique != undefined ? [item.technique] : [];
            techniques.concat(item.getCommonTechniques ? item.getCommonTechniques() : []).forEach(technique => {
                let rootTechnique = WuxTechs.Get(technique.getRootName());
                if (rootTechnique == undefined) return;
                if (!gearTechniques.has(rootTechnique.name)) {
                    gearTechniques.set(rootTechnique.name, {technique: rootTechnique, itemNames: []});
                }
                gearTechniques.get(rootTechnique.name).itemNames.push(itemName);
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
