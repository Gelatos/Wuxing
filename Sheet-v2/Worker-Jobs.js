var WuxWorkerJobs = WuxWorkerJobs || (function () {
    const equipJob = function (attributeHandler, jobName) {
        if (jobName == "0") {
            return;
        }
        let jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
        attributeHandler.addMod(jobSlotVariable);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let jobDef = WuxDef.Get(Format.GetDefinitionName("Job", jobName));
            let lastJobName = attrHandler.parseString(jobSlotVariable);
            if (lastJobName != "") {
                let lastJobDef = WuxDef.Get(Format.GetDefinitionName("Job", lastJobName));
                attributeHandler.addUpdate(lastJobDef.getVariable(WuxDef._learn), "0");
            }
            attributeHandler.addUpdate(jobDef.getVariable(WuxDef._learn), "on");
            attributeHandler.addUpdate(jobSlotVariable, jobName);
        });
    };
    
    'use strict';

    const refreshStatEvaluations = function () {
            // Called only once the job's technique boosters have actually finished
            // applying (they run in their own deferred attributeHandler), so this
            // reads post-booster values instead of racing them.
            let attributeHandler = new WorkerAttributeHandler();
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
            WuxWorkerGeneral.UpdateStats(attributeHandler, combatDetailsHandler, true);
            WuxWorkerSkills.UpdateStats(attributeHandler);
            attributeHandler.run().then(() => {
                WuxWorkerCharacterCreation.SetInnateDefense();
                WuxWorkerCharacterCreation.SetInnateSense();
            });
        },

        updateBuildPoints = function (eventinfo) {
            WuxSpendingLimit.Check(eventinfo, new WuxJobWorkerBuild(), eventinfo.newValue, () => applyBuildPoints(eventinfo));
        },

        applyBuildPoints = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let worker = new WuxJobWorkerBuild();
            worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            Debug.Log(`Setting ${eventinfo.sourceAttribute} to ${eventinfo.newValue}`);
            let style = WuxStyles.GetByVariableName(eventinfo.sourceAttribute);
            if (eventinfo.newValue == "on") {
                equipJob(attributeHandler, style.name);
                WuxWorkerActions.UpdateJobActionsFromMenu(attributeHandler, style.name, refreshStatEvaluations);
            } else {
                replaceUnlearnedJob(attributeHandler, style.name, eventinfo.sourceAttribute);
            }
            attributeHandler.run();
        },

        // Unlearning the equipped job equips the next job the character still has (in
        // the jobs' list order), so the job selection never points at a job they've
        // dropped. With no job left the slot empties and the selection hides.
        replaceUnlearnedJob = function (attributeHandler, jobName, jobVariable) {
            let jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
            let jobDefs = WuxDef.Filter([new DatabaseFilterData("group", "Job")]);
            let removedVariable = (jobVariable || "").toLowerCase();
            // Read here, not by UpdateJobActionsFromMenu: it's only called once the
            // next job is known, inside this pass, too late to add its own fetch.
            attributeHandler.addMod([jobSlotVariable, WuxDef.GetVariable("Action_FormeTechniques", WuxDef._filter)]
                .concat(jobDefs.map(definition => definition.getVariable())));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let equipped = attrHandler.parseString(jobSlotVariable);
                let actionsJobName = jobName;
                if (equipped === jobName || equipped === "" || equipped === "0") {
                    let removedDef = WuxDef.Get(Format.GetDefinitionName("Job", jobName));
                    if (removedDef != undefined) {
                        attrHandler.addUpdate(removedDef.getVariable(WuxDef._learn), "0");
                    }
                    let nextDef = jobDefs.find(definition => definition.getVariable() !== removedVariable
                        && !["", "0"].includes(attrHandler.parseString(definition.getVariable())));
                    if (nextDef != undefined) {
                        Debug.Log(`Unlearned equipped job ${jobName}, equipping ${nextDef.getTitle()}`);
                        attrHandler.addUpdate(nextDef.getVariable(WuxDef._learn), "on");
                        attrHandler.addUpdate(jobSlotVariable, nextDef.getTitle());
                        actionsJobName = nextDef.getTitle();
                    } else {
                        attrHandler.addUpdate(jobSlotVariable, "");
                    }
                }
                WuxWorkerActions.UpdateJobActionsFromMenu(attrHandler, actionsJobName, refreshStatEvaluations);
            });
        },

        refreshStats = function (attributeHandler) {
            let jobWorker = new WuxBasicWorkerBuild("Job");
            attributeHandler.addMod([jobWorker.attrBuildDraft, jobWorker.attrMax]);
            attributeHandler.addFormulaMods(jobWorker.definition);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                jobWorker.setBuildStatsDraft(attrHandler);

                jobWorker.cleanBuildStats();
                jobWorker.setPointsMax(attrHandler);
                jobWorker.updatePoints(attrHandler);
                jobWorker.setBuildStatVariables(attrHandler);
            });
        },

        updateStats = function (attributeHandler) {
            Debug.Log("Update Job Stats");
            let jobWorker = new WuxJobWorkerBuild();
            attributeHandler.addMod(jobWorker.attrBuildDraft);

            let maxJobSlots = parseInt(WuxDef.Get("Forme_JobSlotCount").formula.getValue());
            let jobSlotDef = WuxDef.Get("Forme_JobSlot");
            for (let i = 1; i <= maxJobSlots; i++) {
                attributeHandler.addMod(jobSlotDef.getVariable(i));
            }
            attributeHandler.addMod(jobSlotDef.getVariable());

            let styleRepeaterId = "RepeatingJobStyles";
            attributeHandler.addRepeatingSection(styleRepeaterId);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                attributeHandler.getRepeatingSection(styleRepeaterId).removeAllIds();
                jobWorker.setBuildStatsDraft(attrHandler);

                jobWorker.cleanBuildStats();
                jobWorker.setBuildStatVariables(attrHandler);
                jobWorker.saveBuildStatsToFinal(attrHandler);
                jobWorker.revertBuildStatsDraft(attrHandler);
            });
        },

        // The Jobs page's See Techniques (and the job view's job list): the catalog
        // popup's job view on that job (WuxWorkerInspectPopup.OpenJobView).
        seeTechniques = function (eventinfo) {
            let jobName = eventinfo.newValue;
            Debug.Log(`See Techniques for ${jobName}`);
            if (WuxDef.Get(Format.GetDefinitionName("Job", jobName)) == undefined) {
                return;
            }
            // Resetting the clicked field back to "0" is its own quick, separate
            // round trip, apart from the popup's own open.
            let resetAttributeHandler = new WorkerAttributeHandler();
            resetAttributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            resetAttributeHandler.run();
            WuxWorkerInspectPopup.OpenJobView(jobName);
        },

        // The job view's Learn button: learns each job in the selection and unlearns
        // each "-" one (Popup_InspectSelectedList), the way the Jobs page's own
        // checkboxes do (updateBuildPoints): the job's build entry and points, the
        // newest learned job equipped, and an equipped job that's unlearned replaced
        // by the next one the character keeps. Everything it reads is fetched here,
        // before the pass.
        applyJobSelection = function (attributeHandler) {
            let worker = new WuxJobWorkerBuild();
            let jobDefs = WuxDef.Filter([new DatabaseFilterData("group", "Job")]);
            let listVariable = WuxDef.GetVariable("Popup_InspectSelectedList");
            let jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
            attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft, listVariable, jobSlotVariable,
                WuxDef.GetVariable("Action_FormeTechniques", WuxDef._filter)]
                .concat(jobDefs.map(definition => definition.getVariable())));
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let entries = InspectCart.parseSelectedNames(attrHandler.parseString(listVariable));
                let isLearned = definition => attrHandler.parseString(definition.getVariable()) == "on";
                let byName = name => jobDefs.find(definition => definition.getTitle() === name);
                let learnDefs = entries.filter(entry => !entry.startsWith("-")).map(byName)
                    .filter(definition => definition != undefined && !isLearned(definition));
                let unlearnDefs = entries.filter(entry => entry.startsWith("-")).map(entry => byName(entry.slice(1)))
                    .filter(definition => definition != undefined && isLearned(definition));
                if (learnDefs.length === 0 && unlearnDefs.length === 0) {
                    return;
                }

                worker.setBuildStatsDraft(attrHandler);
                let changes = learnDefs.map(definition => ({ definition: definition, value: "on" }))
                    .concat(unlearnDefs.map(definition => ({ definition: definition, value: "0" })));
                changes.forEach(change => {
                    Debug.Log(`Setting ${change.definition.getTitle()} to ${change.value}`);
                    attrHandler.addUpdate(change.definition.getVariable(), change.value);
                    worker.updateBuildStats(attrHandler, change.definition.getVariable(), change.value);
                });
                worker.updatePoints(attrHandler);

                let kept = jobDefs.filter(definition => !unlearnDefs.includes(definition) && (isLearned(definition) || learnDefs.includes(definition)));
                let equipped = attrHandler.parseString(jobSlotVariable);
                let equippedDef = byName(equipped);
                let nextDef = learnDefs.length > 0 ? learnDefs[learnDefs.length - 1]
                    : kept.includes(equippedDef) ? equippedDef : kept[0];
                if (nextDef !== equippedDef) {
                    if (equippedDef != undefined) {
                        attrHandler.addUpdate(equippedDef.getVariable(WuxDef._learn), "0");
                    }
                    if (nextDef != undefined) {
                        attrHandler.addUpdate(nextDef.getVariable(WuxDef._learn), "on");
                    }
                    attrHandler.addUpdate(jobSlotVariable, nextDef != undefined ? nextDef.getTitle() : "");
                }
                let actionsJob = nextDef != undefined ? nextDef : unlearnDefs[0];
                WuxWorkerActions.UpdateJobActionsFromMenu(attrHandler, actionsJob.getTitle(), refreshStatEvaluations);
            });
        },
    
        equipJobByName = function (jobName) {
            let attributeHandler = new WorkerAttributeHandler();
            equipJob(attributeHandler, jobName);
            WuxWorkerActions.UpdateJobActionsFromMenu(attributeHandler, jobName, refreshStatEvaluations);
            return attributeHandler.run();
        },

        // The Change Job popup (Popup_JobSwap, printJobSwapOverlay in WuxGS-Base.js).
        swapVar = function (suffix) {
            return WuxDef.GetVariable("Popup_JobSwap", suffix);
        },

        // Works out the character's stats with each job they know, the way equipping it would,
        // then opens the popup on their current job. Nothing but the popup's own fields is
        // written. The results are kept in "_data", so picking a job in the popup only shows them.
        openJobSwap = async function () {
            let characterId = getActiveCharacterId();
            let jobSlotVariable = WuxDef.GetVariable("Forme_JobSlot");
            let jobDefs = WuxDef.Filter([new DatabaseFilterData("group", "Job")]);
            let learned = [];
            let boosters = {};
            let perkBoosters = [];
            let current = "";

            // Which boosts each job gives has to be known before the stats they use can be read.
            let techniqueHandler = new WorkerAttributeHandler();
            let formeTech = new FormeTechniqueDatabase(techniqueHandler, true);
            techniqueHandler.addMod(jobDefs.map(definition => definition.getVariable()));
            techniqueHandler.addGetAttrCallback(function (attrHandler) {
                current = attrHandler.parseString(jobSlotVariable);
                learned = jobDefs.filter(definition => !["", "0"].includes(attrHandler.parseString(definition.getVariable())))
                    .map(definition => definition.getTitle());
                if (!learned.includes(current)) {
                    current = "";
                }
                perkBoosters = attrHandler.parseJSON(WuxDef.GetVariable("BoostPerkTech"));
                formeTech.setupPostGetAttr(attrHandler);
                learned.forEach(jobName => boosters[jobName] = formeTech.getBoostersWithJob(attrHandler, jobName));
            });
            if (!await techniqueHandler.run()) {
                return;
            }
            setActiveCharacterId(characterId);

            let stats = WuxJobSwap.GetStats();
            let modifierDefs = WuxWorkerActionsService.GetModifierDefs();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(stats.map(WuxJobSwap.GetStatVariable));
            learned.forEach(jobName => WuxWorkerActionsService.AddBoosterMods(attributeHandler, modifierDefs,
                boosters[jobName].tech, boosters[jobName].gear, perkBoosters));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let readStats = handler => stats.map(name => handler.parseInt(WuxJobSwap.GetStatVariable(name)));
                let data = {current: current, now: readStats(attrHandler), jobs: {}};
                learned.forEach(jobName => {
                    let copy = WuxWorkerActionsService.CopyForPreview(attrHandler);
                    WuxWorkerActionsService.ApplyBoosters(copy, modifierDefs, boosters[jobName].tech, boosters[jobName].gear, perkBoosters);
                    data.jobs[jobName] = jobName === current ? data.now : readStats(copy);
                });
                attrHandler.addUpdate(swapVar("_data"), JSON.stringify(data));
                attrHandler.addUpdate(swapVar("_count"), `${Math.min(learned.length, 2)}`);
                writeJobSwap(attrHandler, data, current !== "" ? current : learned[0]);
                attrHandler.addUpdate(swapVar(), "on");
            });
            await attributeHandler.run();
        },
        // Shows one job in the popup: its stats against the ones the character has now.
        writeJobSwap = function (attrHandler, data, jobName) {
            let picked = jobName != undefined && data.jobs[jobName] != undefined ? data.jobs[jobName] : data.now;
            let jobDef = jobName != undefined ? WuxDef.Get(Format.GetDefinitionName("Job", jobName)) : undefined;
            attrHandler.addUpdate(swapVar("_pick"), jobName || "0");
            attrHandler.addUpdate(swapVar("_state"), jobName == undefined ? "0" : jobName === data.current ? "current" : "new");
            attrHandler.addUpdate(swapVar(WuxDef._info), jobDef != undefined && jobDef.descriptions.length > 0 ? jobDef.descriptions[0] : "0");
            let hasChange = false;
            WuxJobSwap.GetStats().forEach((name, index) => {
                let difference = picked[index] - data.now[index];
                let write = (part, value) => attrHandler.addUpdate(swapVar(WuxJobSwap.GetStatSuffix(name, part)), value);
                write("old", data.now[index]);
                write("new", picked[index]);
                write("diff", difference > 0 ? `+${difference}` : `${difference}`);
                write("dir", difference > 0 ? "up" : difference < 0 ? "down" : "0");
                hasChange = hasChange || difference !== 0;
            });
            attrHandler.addUpdate(swapVar("_same"), jobName != undefined && jobName !== data.current && !hasChange ? "1" : "0");
        },
        pickJobSwap = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(swapVar("_data"));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let data = attrHandler.parseJSON(swapVar("_data"));
                if (data.jobs != undefined && data.jobs[eventinfo.newValue] != undefined) {
                    writeJobSwap(attrHandler, data, eventinfo.newValue);
                }
            });
            attributeHandler.run();
        },
        // Closes the popup and equips the job picked in it.
        confirmJobSwap = function () {
            let jobName = "";
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([swapVar(), swapVar("_pick"), swapVar("_data")]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let data = attrHandler.parseJSON(swapVar("_data"));
                let picked = attrHandler.parseString(swapVar("_pick"));
                // A second click finds the popup already closed.
                if (attrHandler.parseString(swapVar()) === "on" && data.jobs != undefined
                    && data.jobs[picked] != undefined && picked !== data.current) {
                    jobName = picked;
                }
                attrHandler.addUpdate(swapVar(), "0");
            });
            attributeHandler.addFinishCallback(function () {
                if (jobName !== "") {
                    return equipJobByName(jobName);
                }
            });
            attributeHandler.run();
        };

    return {
        UpdateBuildPoints: updateBuildPoints,
        RefreshStats: refreshStats,
        UpdateStats: updateStats,
        SeeTechniques: seeTechniques,
        ApplyJobSelection: applyJobSelection,
        OpenJobSwap: openJobSwap,
        PickJobSwap: pickJobSwap,
        ConfirmJobSwap: confirmJobSwap
    };
}());

