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
    
        equipJobFromEvent = function (eventinfo) {
            let jobName = eventinfo.newValue;
            // Closes the job dropdown (swapRow, WuxGS-Base.js).
            setAttrs({ [WuxDef.GetVariable("Title_ClassData", "dropjob")]: "0" }, { silent: true });
            let attributeHandler = new WorkerAttributeHandler();
            equipJob(attributeHandler, jobName);
            WuxWorkerActions.UpdateJobActionsFromMenu(attributeHandler, jobName, refreshStatEvaluations);
            attributeHandler.run();
        };

    return {
        UpdateBuildPoints: updateBuildPoints,
        RefreshStats: refreshStats,
        UpdateStats: updateStats,
        SeeTechniques: seeTechniques,
        ApplyJobSelection: applyJobSelection,
        EquipJobFromEvent: equipJobFromEvent
    };
}());

