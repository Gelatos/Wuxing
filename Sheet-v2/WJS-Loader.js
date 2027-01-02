var wuxCurrentVersion = "2.2.0";

// Every change since 2.0.7 in one update (2.0.8 to 2.1.19 were only ever on the test server).
// One read and one write bring everything stored up to date, the technique rows are then built
// once, and the stats the techniques boost are worked out last. The version is written at the very
// end, so an update cut short runs again the next time the sheet opens: everything here has to
// give the same result the second time.
var upgrade_to_2_2_0 = function (currentVersion) {
	console.log(`Upgrading v${currentVersion} to v2.2.0`);
	let attributeHandler = new WorkerAttributeHandler();
	attributeHandler.showLoadingScreenOnRun = true;
	// The rows there were before the update adds any (removeDoubledRows).
	let oldRowIds = {};
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		Object.keys(getUpgradedRowNames()).forEach(section => oldRowIds[section] = attrHandler.getRepeatingSection(section).ids.slice());
	});

	// Gear: equipped items go back into the one equipment list, the belt's tiles are filled and
	// goods get their details.
	WuxWorkerGear.MergeEquippedIntoList(attributeHandler);
	WuxWorkerGear.RefreshBelt(attributeHandler);
	WuxWorkerGear.FillGoodsDetails(attributeHandler);
	// Custom techniques become the form's data.
	WuxWorkerActions.ConvertCustomTechniques(attributeHandler);
	// Styles are learned instead of single techniques.
	WuxWorkerStyles.MigrateToStyleSets(attributeHandler);
	upgradeJobs(attributeHandler);
	upgradePerks(attributeHandler);
	upgradeSheetState(attributeHandler);

	// After the perks, styles and gear, which all of these read.
	let manager = new WuxWorkerBuildManager(["Skill", "Job", "Technique", "Attribute", "Perk", "Knowledge"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);
	attributeHandler.addMod(WuxDef.GetVariable("CR", WuxDef._max));
	attributeHandler.addGetAttrCallback(attrHandler => manager.setAttributeHandlerPoints(attrHandler));
	WuxWorkerSkills.UpdateKeySkills(attributeHandler);
	upgradeStats(attributeHandler);

	// Each of these waits for the one before it.
	let succeeded = false;
	attributeHandler.addFinishCallback(async function () {
		let rowsHandler = new WorkerAttributeHandler();
		WuxWorkerActions.UpdateAllActions(rowsHandler, {value: true});
		succeeded = await rowsHandler.run();
	});
	attributeHandler.addFinishCallback(async function () {
		if (!succeeded) return;
		// Building the rows worked out what the techniques and gear boost, so the stats follow.
		let statsHandler = new WorkerAttributeHandler();
		statsHandler.diffMainUpdate = true;
		upgradeStats(statsHandler);
		removeDoubledRows(statsHandler, oldRowIds);
		statsHandler.addUpdate("version", "2.2.0");
		statsHandler.addUpdate(WuxDef.GetVariable("Loading"), "0");
		succeeded = await statsHandler.run();
	});
	attributeHandler.addFinishCallback(function () {
		if (succeeded) {
			versioning();
			return;
		}
		console.log("The upgrade to v2.2.0 stopped part way. It runs again when the sheet is next opened.");
		return new LoadingScreenHandler().hideLoadingScreen();
	});
	attributeHandler.run();
};

// The lists the update adds rows to, and the field that names a row.
var getUpgradedRowNames = function () {
	return {
		RepeatingEquipment: WuxDef.GetVariable("Gear", `-${WuxDef.GetVariable("ItemName")}`),
		RepeatingStyleSets: WuxDef.GetVariable("Forme_Name"),
		RepeatingPerks: WuxDef.GetVariable("Forme_Name")
	};
};

// Two players who open the same sheet at once both update it, and each adds the same rows. Keeps one
// of each: both choose the same one, and a row from before the update (oldRowIds) is never removed.
var removeDoubledRows = function (attributeHandler, oldRowIds) {
	Object.entries(getUpgradedRowNames()).forEach(([section, nameVar]) => {
		attributeHandler.addRepeatingSection(section);
		let repeater = attributeHandler.getRepeatingSection(section);
		repeater.addFieldNames([nameVar]);
		attributeHandler.addGetAttrCallback(function (attrHandler) {
			let getName = id => attrHandler.parseString(repeater.getFieldName(id, nameVar));
			let keptNames = new Set(oldRowIds[section].map(getName));
			repeater.ids.filter(id => !oldRowIds[section].includes(id)).sort().forEach(id => {
				let name = getName(id);
				if (name !== "" && keptNames.has(name)) {
					repeater.removeId(id);
				}
				keptNames.add(name);
			});
		});
	});
};

// Every stat and its rating. Refills HP, Will and Surge, whose maximums all changed.
var upgradeStats = function (attributeHandler) {
	WuxWorkerAttributes.UpdateStats(attributeHandler);
	WuxWorkerSkills.UpdateStats(attributeHandler);
	WuxWorkerKnowledges.UpdateStats(attributeHandler);
	WuxWorkerGeneral.UpdateStats(attributeHandler, new CombatDetailsHandler(attributeHandler));

	let group = name => WuxDef.Filter(new DatabaseFilterData("group", name));
	let defenses = group("Defense").concat(group("Sense")).filter(definition => definition.formula.hasFormula());
	attributeHandler.addMod(defenses.map(definition => definition.getVariable()));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let average = 8 + attrHandler.parseInt(WuxDef.GetVariable("CR"));
		defenses.forEach(definition => attrHandler.addUpdate(definition.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(
			Format.EvaluateAgainstAverage(attrHandler.parseInt(definition.getVariable()), average, true, 1, 3))));
	});
};

// Yaksa, Shade and Phantasm are gone: a character who learned one forgets it and gets its Job Point
// back. If it was equipped, another job they know takes its place.
var upgradeJobs = function (attributeHandler) {
	const removedJobs = ["Yaksa", "Shade", "Phantasm"];
	let worker = new WuxBasicWorkerBuild("Job");
	let jobSlotVar = WuxDef.GetVariable("Forme_JobSlot");
	let removedVars = removedJobs.map(name => `${WuxDef.GetVariable("Job")}-${name.toLowerCase()}`);
	attributeHandler.addMod([jobSlotVar, worker.attrBuildDraft, worker.attrBuildFinal].concat(removedVars));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		removedVars.filter(variable => !["", "0"].includes(attrHandler.parseString(variable))).forEach(variable => {
			attrHandler.addUpdate(variable, 0);
			attrHandler.addUpdate(`${variable}${WuxDef._learn}`, "0");
		});
		worker.setBuildStatsFinal(attrHandler);
		removedVars.forEach(variable => worker.removeBuildStat(variable));
		worker.saveBuildStatsToFinal(attrHandler);
		worker.setBuildStatsDraft(attrHandler);
		removedVars.forEach(variable => worker.removeBuildStat(variable));
		worker.revertBuildStatsDraft(attrHandler);

		if (removedJobs.includes(attrHandler.parseString(jobSlotVar))) {
			let nextJob = WuxDef.Filter(new DatabaseFilterData("group", "Job")).find(definition =>
				worker.buildStats.has(definition.getVariable()) && worker.buildStats.get(definition.getVariable()).value === "on");
			attrHandler.addUpdate(jobSlotVar, nextJob != undefined ? nextJob.getTitle() : "");
			if (nextJob != undefined) {
				attrHandler.addUpdate(nextJob.getVariable(WuxDef._learn), "on");
			}
		}
	});
};

// The Perks page:
// - Perk Techniques were combined into fewer perks. A character keeps every combined perk they had
//   any part of, gains its other techniques, and pays its one cost instead of the old perks' costs.
// - Darkvision and Time Sensitivity moved into Awakening styles and Duskstep is gone: refunded.
// - Job Points can't be bought with Perk Points, Perk Points can't be turned into Advancement Points
//   and the Stat Boost perks are gone: all refunded.
// - Bonus Vitality and Bonus Potency are fields of the Epic Character sheet type. A non-player
//   character with either becomes Epic and keeps them, a heroic character loses them. Bonus Round
//   EN is gone.
// - Every Awakening grants its style for free.
var upgradePerks = function (attributeHandler) {
	const removedTechniques = ["Darkvision", "Time Sensitivity", "Duskstep"];
	// New name: old name. The perk that holds the new one takes the old one's place.
	const renamedTechniques = {"Engineer Expertise": "Build Expertise", "Disarming Expertise": "Tinker Expertise"};
	const combinedTechniques = ["Sea Legs", "Fast Climb", "Fast Swim", "Earthglide", "Windwalker", "Stonegrip", "Ice Skate",
		"Cooking Expertise", "Joyful Meal", "Steadfast Meal", "Permanent Creations", "Tinker Expertise", "Expel Spirit", "Spirit Sense",
		"Find Ether Signature", "Trace Ether Signature", "Extinguish Fire", "Quick-Dry", "Resilient Mind", "Cool Head",
		"Loosen Vines", "Clean Mud", "Demagnetize", "Build Expertise", "Light Sleeper", "Iron Stomach", "Steel Nerves", "Blind Sense"];
	const statBoosts = {increase_hp: "HP", increase_will: "WILL", increase_base_speed: "Cmb_Mv",
		increase_dash_speed: "Cmb_MvDash", increase_starting_en: "StartQi", bonus_equipment_slots: "EquipmentSlots"};
	const epicPerkVars = ["perk-bonus_vitality", "perk-bonus_potency", "perk-bonus_round_en"];

	let perkWorker = new WuxPerkWorkerBuild();
	let formeNameVar = WuxDef.GetVariable("Forme_Name");
	let isPlayerVar = WuxDef.GetVariable("Title_IsPlayer");
	let oldPotencyVar = WuxDef.GetVariable("Potency", WuxDef._perk);
	let maxVitalityVar = WuxDef.GetVariable("Cmb_Vitality", WuxDef._max);
	let oldPerkVariable = name => `${WuxDef.GetVariable("Perk")}-${Format.ToFieldName(name)}`;
	// These hold a rank, so they are set back to 0 as well as taken off the builds.
	let clearedVars = Object.keys(statBoosts).map(name => `perk-${name}`).concat(WuxDef.GetVariable("AdvancementJob"),
		WuxDef.GetVariable("AdvancementPerkTransfer"), epicPerkVars);

	let styleRepeater = WuxWorkerPerks.AddBranchPerkMods(attributeHandler);
	attributeHandler.addRepeatingSection("RepeatingPerks");
	let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
	repeater.addFieldNames([formeNameVar]);
	attributeHandler.addMod([perkWorker.attrBuildFinal, isPlayerVar, oldPotencyVar, maxVitalityVar].concat(epicPerkVars));

	attributeHandler.addGetAttrCallback(function (attrHandler) {
		// The sheet type first: it decides who has Perk Points.
		let isPlayer = attrHandler.parseInt(isPlayerVar);
		let oldPotency = attrHandler.parseInt(oldPotencyVar);
		if (isPlayer === 0 && epicPerkVars.some(variable => attrHandler.parseInt(variable) > 0)) {
			isPlayer = WuxEpicBonuses.EpicValue;
			attrHandler.addUpdate(isPlayerVar, isPlayer);
		}
		if (isPlayer === 1) {
			WuxWorkerPerks.ClearEpicBonuses(attrHandler);
		} else {
			// Potency is now Potency Dice plus Edge, and the bonus raises Edge.
			if (oldPotency !== 0) {
				attrHandler.addUpdate(WuxDef.GetVariable("Edge", WuxDef._perk), oldPotency);
			}
			// Only an Epic Character has 2 Vitality.
			if (isPlayer !== WuxEpicBonuses.EpicValue && attrHandler.parseInt(maxVitalityVar) === 2) {
				attrHandler.addUpdate(WuxDef.GetVariable("Cmb_Vitality", WuxDef._perk), 0);
			}
		}
		attrHandler.addUpdate(oldPotencyVar, 0);
		clearedVars.forEach(variable => attrHandler.addUpdate(variable, 0));
		Object.values(statBoosts).forEach(stat => attrHandler.addUpdate(WuxDef.GetVariable(stat, WuxDef._perk), 0));

		// The combined perks the character had any part of, by the perks' rows or the builds.
		let builds = [perkWorker.attrBuildFinal, perkWorker.attrBuildDraft].map(attr => attrHandler.parseJSON(attr));
		let rows = repeater.ids.map(id => ({id: id, name: attrHandler.parseString(repeater.getFieldName(id, formeNameVar))}));
		let hadPerk = name => name != undefined && (rows.some(row => row.name === name)
			|| builds.some(stats => stats && stats.keys && stats.keys.includes(oldPerkVariable(name))));
		let gained = WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")]).filter(perk => {
			let names = WuxWorkerPerks.GetPerkTechniqueNames(perk);
			// Lockpick Expertise came with Light Fingers then, so it does not count for Master Tinker.
			return names.length > 1 && names.some(name => name !== "Lockpick Expertise" && hadPerk(name) || hadPerk(renamedTechniques[name]));
		});
		let gainedNames = gained.flatMap(perk => WuxWorkerPerks.GetPerkTechniqueNames(perk));

		let isGone = row => removedTechniques.includes(row.name) || Object.values(renamedTechniques).includes(row.name)
			|| (row.name === "Lockpick Expertise" && !gainedNames.includes(row.name));
		rows.filter(isGone).forEach(row => repeater.removeId(row.id));
		rows = rows.filter(row => !isGone(row));
		gainedNames.forEach(techniqueName => {
			if (rows.some(row => row.name === techniqueName) || WuxTechs.Get(techniqueName) == undefined) return;
			let rowId = repeater.generateRowId();
			rows.push({id: rowId, name: techniqueName});
			attrHandler.addUpdate(repeater.getFieldName(rowId, formeNameVar), techniqueName);
			WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, rowId, techniqueName);
		});
		attrHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), rows.length > 0 ? "on" : "0");

		let rewriteBuild = function () {
			clearedVars.forEach(variable => perkWorker.removeBuildStat(variable));
			removedTechniques.concat(combinedTechniques).forEach(name => perkWorker.removeBuildStat(oldPerkVariable(name)));
			gained.forEach(perk => perkWorker.addBuildStat(attrHandler, WuxWorkerPerks.GetPerkVariable(perk), perk.cost));
		};
		perkWorker.setBuildStatsFinal(attrHandler);
		rewriteBuild();
		perkWorker.saveBuildStatsToFinal(attrHandler);
		perkWorker.setBuildStatsDraft(attrHandler);
		rewriteBuild();
		perkWorker.revertBuildStatsDraft(attrHandler);

		// Takes every Awakening the character has again: its free style and its cost.
		WuxWorkerPerks.ApplyBranchPerkChanges(attrHandler, new Map(), styleRepeater);
	});
};

// Pages that are gone, the Actions page's filter and old list, Harmony and the Convert buttons.
var upgradeSheetState = function (attributeHandler) {
	let pageVar = WuxDef.GetVariable("Page");
	let pageSetVar = WuxDef.GetVariable("PageSet");
	let harmonyVars = WuxHarmony.GetVariables();
	let conversions = ["XP", "PP"];
	attributeHandler.addMod([pageVar, pageSetVar].concat(harmonyVars, conversions.map(name => WuxDef.GetVariable(name))));
	// The techniques are in one list per action type now.
	attributeHandler.addRepeatingSection("RepeatingFormeTech");

	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let page = attrHandler.parseString(pageVar);
		let pageSet = attrHandler.parseString(pageSetVar);
		if (pageSet === "Training") {
			attrHandler.addUpdate(pageVar, "Character");
			attrHandler.addUpdate(pageSetVar, "Core");
			attrHandler.addUpdate(WuxDef.GetVariable("PageSet_Core", WuxDef._tab), "Overview");
		}
		else if (page === "Advancement") {
			attrHandler.addUpdate(pageVar, pageSet === "Builder" ? "Perks" : pageSet === "Advancement" ? "Jobs" : "Character");
		}
		else if (page === "Attributes" && pageSet === "Builder") {
			attrHandler.addUpdate(pageVar, "Origin");
		}

		attrHandler.getRepeatingSection("RepeatingFormeTech").removeAllIds();
		attrHandler.addUpdate(WuxDef.GetVariable("Action_FormeTechniques", "FilterPreset"), "All");
		// The API can only write attributes a sheet has stored.
		attrHandler.addUpdate(WuxDef.GetVariable("Stat_Empowered"), "");

		// Boons became Harmony, whose Dantian open in order.
		let level = WuxHarmony.GetLevel(harmonyVars.map(variable => attrHandler.parseString(variable)));
		harmonyVars.forEach((variable, index) => attrHandler.addUpdate(variable, index < level ? "on" : "0"));
		conversions.forEach(name => WuxConversionFlags.Write(attrHandler, name, attrHandler.parseInt(WuxDef.GetVariable(name))));
	});
};

// Filled in the technique filter presets, which the Actions page no longer uses.
var upgrade_to_2_0_7 = function (currentVersion) {
	loaderAttrubuteHandler(currentVersion, "2.0.7").run();
};

// Popup_ManualCategory is a brand-new attribute (Manual/Game Guide popup,
// GuideCat definition group) - existing characters were already at the
// current version before it existed, so versioning() below would otherwise
// treat them as fully up to date and never seed it, leaving it permanently
// unset. Same reasoning as Page_Sidebar's own seeding in upgrade_to_1_0_0:
// the raw HTML value= default on the popup's own hidden flags only reliably
// applies to brand-new characters, not ones migrating forward.
var upgrade_to_2_0_6 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.6");

	let guideCategories = WuxDef.Filter(new DatabaseFilterData("group", "GuideCat"));
	if (guideCategories.length > 0) {
		attributeHandler.addUpdate(WuxDef.GetVariable("Popup_ManualCategory"), guideCategories[0].name);
	}

	attributeHandler.run();
};

var upgrade_to_2_0_5 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.5");
	attributeHandler.run();

	// WuxWorkerGeneral.ExportBackgroundData();
};

var upgrade_to_2_0_4 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.4");

	const helpSectionKeys = ["Title_StartingData", "Soc_Influence"];

	const pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod(pageSetVar);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseString(pageSetVar) !== "Builder") {
			return;
		}
		for (const key of helpSectionKeys) {
			attrHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "on");
		}
	});

	attributeHandler.run();
};

var upgrade_to_2_0_3 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.3");

	const helpSectionKeys = [
		"Page_OverviewCharacter", "Title_StatSummary", "Title_Origin", "Title_Notebook",
		"Page_GearConsumables", "Page_GearEquipment", "Title_TechniqueChange", "Title_Techniques",
		"Page_Styles", "Title_Emotes", "Page_Origin", "Page_Advancement",
		"Page_Perks", "Title_PerkTechniques", "Title_JobsByDifficulty", "Page_Attributes",
		"Page_Skills", "Page_AffectedStats", "Page_Language", "Page_Lore", "Title_Background"
	];

	const pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod(pageSetVar);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseString(pageSetVar) !== "Builder") {
			return;
		}
		for (const key of helpSectionKeys) {
			attrHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "on");
		}
	});

	attributeHandler.run();
};

var upgrade_to_2_0_2 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.2");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_AutoEquipItems"), "on");
	
	const presetStatusDefs = WuxDef.Filter([new DatabaseFilterData("group", "Status")]).filter(function (def) {
		return def.presetStatus;
	});

	for (const def of presetStatusDefs) {
		attributeHandler.addUpdate(def.getVariable(), def.hasRanks ? 0 : "");
	}

	for (const variable of WuxHarmony.GetVariables()) {
		attributeHandler.addUpdate(variable, "0");
	}

	attributeHandler.run();
};

var upgrade_to_2_0_0 = function (currentVersion) {
	// Runs separately — clears old popup repeating section outside the main handler
	let inspectPopupOldItemsRepeater = new WorkerRepeatingSectionHandler("ItemPopupValues");
	inspectPopupOldItemsRepeater.getIds(function (itemPopupRepeater) {
		itemPopupRepeater.removeAllIds();
	});

	let styleWorker = new WuxStyleWorkerBuild();
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.0");

	// Fixed-value updates — none of these depend on read attributes
	attributeHandler.addUpdate(WuxDef.GetVariable("Soc_Impatience"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Soc_Impatience", WuxDef._max), 16);
	attributeHandler.addUpdate(WuxDef.GetVariable("AdvancementJob"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("AdvancementSkill"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible", WuxDef._gear), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_ConsumableIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_ConsumableIsVisible", WuxDef._gear), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Jin"), 1000);
	attributeHandler.addUpdate(WuxDef.GetVariable("Loading"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Origin");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Builder");

	attributeHandler.addUpdate(WuxDef.GetVariable("Forme_JobSlot"), "");

	// Variables needed inside the callback — computed once here
	const affinityAspectVar = WuxDef.GetVariable("AffinityAspect");
	const affinityVar = WuxDef.GetVariable("Affinity");
	const knowledgeVar = WuxDef.GetVariable("TrainingKnowledge");
	const loreTierVar = WuxDef.GetVariable("Lore_Tier");
	const loreSubTypeVar = WuxDef.GetVariable("Lore_SubType");
	const loreNameVar = WuxDef.GetVariable("Lore_Name");
	const loreRepeaterIds = [
		"RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
		"RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
	];
	const loreCategoryDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "LoreCategory"));

	// Attributes to read
	attributeHandler.addMod(affinityVar);
	attributeHandler.addFormulaMods(styleWorker.definition);
	attributeHandler.addMod(styleWorker.attrBuildDraft);
	attributeHandler.addMod(styleWorker.attrMax);

	// Repeating sections (IDs fetched during run before the callback fires)
	attributeHandler.addRepeatingSection("RepeatingEquipment");
	attributeHandler.addRepeatingSection("RepeatingConsumables");
	attributeHandler.addRepeatingSection("RepeatingStyles");
	for (const loreRepeaterId of loreRepeaterIds) {
		attributeHandler.addRepeatingSection(loreRepeaterId);
		attributeHandler.getRepeatingSection(loreRepeaterId).addFieldNames([loreTierVar, loreSubTypeVar, loreNameVar]);
	}
	for (const loreCategoryDefinition of loreCategoryDefinitions) {
		attributeHandler.addMod(loreCategoryDefinition.getVariable(WuxDef._rank));
	}

	WuxWorkerGeneral.UpdatePerkMaxRanks(attributeHandler);

	let advancementWorker = new WuxAdvancementWorkerBuild();
	advancementWorker.updateAdvancementPoints(attributeHandler);

	let manager = new WuxWorkerBuildManager(["Skill", "Job", "Knowledge", "Attribute", "Perk", "Style"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);

	attributeHandler.addGetAttrCallback(function (attrHandler) {
		// Set affinity aspect from the current affinity value
		attrHandler.addUpdate(affinityAspectVar, attrHandler.parseString(affinityVar));

		// Clear old equipment and consumable rows
		attrHandler.getRepeatingSection("RepeatingEquipment").removeAllIds();
		attrHandler.getRepeatingSection("RepeatingConsumables").removeAllIds();

		// Migrate lore data to the new build stats format
		let loreWorker = new WuxLoreWorkerBuild();
		loreWorker.buildStats = new WorkerBuildStats();

		for (const loreCategoryDefinition of loreCategoryDefinitions) {
			let rawRank = attrHandler.parseString(loreCategoryDefinition.getVariable(WuxDef._rank));
			if (rawRank === "on" || parseInt(rawRank) > 0) {
				let key = `General ${loreCategoryDefinition.title}`;
				loreWorker.buildStats.add(key, new WorkerBuildStat([key, "on"]));
			}
		}
		for (const loreRepeaterId of loreRepeaterIds) {
			let repeater = attrHandler.getRepeatingSection(loreRepeaterId);
			repeater.iterate(function (id) {
				let tier = attrHandler.parseInt(repeater.getFieldName(id, loreTierVar));
				if (tier > 0) {
					let subType = attrHandler.parseString(repeater.getFieldName(id, loreSubTypeVar));
					let loreName = subType === "1"
						? attrHandler.parseString(repeater.getFieldName(id, loreNameVar))
						: subType;
					if (loreName !== "" && loreName !== "0") {
						loreWorker.buildStats.add(loreName, new WorkerBuildStat([loreName, tier.toString()]));
					}
				}
			});
		}
		attrHandler.addUpdate(loreWorker.attrBuildDraft, JSON.stringify(loreWorker.buildStats));

		// Reset style worker build stats (clears stale technique data)
		attrHandler.getRepeatingSection("RepeatingStyles").removeAllIds();
		attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "0");
		styleWorker.setBuildStatsDraft(attrHandler);
		styleWorker.clearBuildStats();
		styleWorker.setPointsMax(attrHandler);
		styleWorker.updatePoints(attrHandler);
		styleWorker.revertBuildStatsDraft(attrHandler);

		// Rebuild all build point stats from current sheet state; Job and Perk are fully reset
		manager.iterate(function (worker) {
			if (worker.definition.name === "Job" || worker.definition.name === "Perk") {
				worker.buildStats = new WorkerBuildStats();
				for (const variable of worker.getBuildVariables()) {
					attrHandler.addUpdate(variable, "0");
				}
			} else {
				worker.setBuildStatsDraft(attrHandler);
			}

			attrHandler.addUpdate(worker.attrBuildDraft, JSON.stringify(worker.buildStats));
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
		});

		// Re-run the advancement worker with TrainingKnowledge explicitly in the build stats,
		// since the old draft may not have included it.
		let advWorkerFix = new WuxAdvancementWorkerBuild();
		advWorkerFix.setBuildStatsDraft(attrHandler);
		let knowledgeCount = attrHandler.parseInt(knowledgeVar);
		advWorkerFix.buildStats.add(knowledgeVar, new WorkerBuildStat([knowledgeVar, knowledgeCount.toString()]));
		attrHandler.addUpdate(advWorkerFix.attrBuildDraft, JSON.stringify(advWorkerFix.buildStats));
		advWorkerFix.setPointsMax(attrHandler);
		advWorkerFix.updatePoints(attrHandler);
	});

	WuxWorkerJobs.RefreshStats(attributeHandler);
	WuxWorkerSkills.RefreshStats(attributeHandler);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});

	attributeHandler.run();
};

var upgrade_to_1_0_0 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "1.0.0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Loading"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Origin");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Builder");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Core", WuxDef._tab), "Overview");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Advancement", WuxDef._tab), "Advancement");
	attributeHandler.addUpdate(WuxDef.GetVariable("Qi"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Qi", WuxDef._max), 9);
	attributeHandler.addUpdate(WuxDef.GetVariable("MvCharge"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Page_Sidebar"), "on");

	let statBonusFilter = WuxDef.Filter([new DatabaseFilterData("group", "StatBonus")]);
	for (let i = 0; i < statBonusFilter.length; i++) {
		attributeHandler.addFormulaMods(statBonusFilter[i]);
	}

	let advancementWorker = new WuxAdvancementWorkerBuild();
	advancementWorker.setBuildStatsDraft(attributeHandler);
	attributeHandler.addUpdate(WuxDef.GetVariable("XP"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Vitality", WuxDef._max), 1);
	advancementWorker.updateLevel(attributeHandler, WuxDef.GetVariable("Level"), 1);

	let trainingWorker = new WuxTrainingWorkerBuild();
	trainingWorker.setBuildStatsDraft(attributeHandler);
	attributeHandler.addUpdate(WuxDef.GetVariable("PP"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Training"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Training", WuxDef._max), 0);
	trainingWorker.updateTrainingPoints(attributeHandler);

	let manager = new WuxWorkerBuildManager(["Skill", "Job", "Knowledge", "Attribute", "Perk"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);

	attributeHandler.addGetAttrCallback(function (attrHandler) {

		// update all slots
		let jobDef = WuxDef.Get("JobSlots");
		attrHandler.addUpdate(jobDef.getVariable(), jobDef.formula.getValue(attrHandler));
		let arteformDef = WuxDef.Get("AdvancedSlots");
		attrHandler.addUpdate(arteformDef.getVariable(), arteformDef.formula.getValue(attrHandler));
		let advancedDef = WuxDef.Get("StyleSlots");
		attrHandler.addUpdate(advancedDef.getVariable(), advancedDef.formula.getValue(attrHandler));
		let weaponDef = WuxDef.Get("WeaponSlots");
		attrHandler.addUpdate(weaponDef.getVariable(), weaponDef.formula.getValue(attrHandler));
		let equipmentDef = WuxDef.Get("EquipmentSlots");
		attrHandler.addUpdate(equipmentDef.getVariable(), equipmentDef.formula.getValue(attrHandler));

		manager.iterate(function(worker) {
			worker.setBuildStatsDraft(attrHandler);
			attrHandler.addUpdate(worker.attrBuildDraft, JSON.stringify(worker.buildStats));
			worker.setPointsMax(attributeHandler);
			worker.updatePoints(attributeHandler);
		});

		for (let i = 0; i < statBonusFilter.length; i++) {
			attrHandler.addUpdate(statBonusFilter[i].getVariable(), statBonusFilter[i].formula.getValue(attrHandler));
		}
	});

	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});

	attributeHandler.run();
};

var loaderAttrubuteHandler = function (currentVersion, newVersion) {
	console.log(`Upgrading v${currentVersion} to v${newVersion}`);
	let attributeHandler = new WorkerAttributeHandler();
	attributeHandler.addUpdate("version", newVersion);
	if (currentVersion != newVersion) {
		attributeHandler.addFinishCallback(versioning);
	}
	return attributeHandler;
}

var versioning = function () {
	getAttrs(["version"], function (v) {
		console.log("Checking version " + v["version"]);

		// 2.0.8 to 2.1.19 were only ever on the test server. 2.1.19 already has everything.
		let testVersion = /^2\.([01])\.(\d+)$/.exec(v["version"]);
		if (testVersion != null && (testVersion[1] === "1" || parseInt(testVersion[2]) > 7)) {
			if (v["version"] === "2.1.19") {
				loaderAttrubuteHandler(v["version"], "2.2.0").run();
			} else {
				upgrade_to_2_2_0(v["version"]);
			}
			return;
		}

		switch(v["version"]) {
			case wuxCurrentVersion:
				console.log(`Wuxing Sheet modified from 5th Edition OGL by Roll20 v${wuxCurrentVersion}`);
				WuxWorkerActions.RemoveDuplicateTechniques().then(WuxWorkerActions.CheckPickFilters);
				break;
			case "2.0.7":
				upgrade_to_2_2_0(v["version"]);
				break;
			case "2.0.6":
				upgrade_to_2_0_7(v["version"]);
				break;
			case "2.0.5":
				upgrade_to_2_0_6(v["version"]);
				break;
			case "2.0.4":
				upgrade_to_2_0_5(v["version"]);
				break;
			case "2.0.3":
				upgrade_to_2_0_4(v["version"]);
				break;
			case "2.0.2":
				upgrade_to_2_0_3(v["version"]);
				break;
			case "2.0.1":
			case "2.0.0":
				upgrade_to_2_0_2(v["version"]);
				break;
			case "1.0.11":
			case "1.0.10":
			case "1.0.9":
			case "1.0.8":
			case "1.0.7":
			case "1.0.6":
			case "1.0.5":
			case "1.0.4":
			case "1.0.3":
			case "1.0.2":
			case "1.0.1":
			case "1.0.0":
				upgrade_to_2_0_0(v["version"]);
				break;
			default:
				upgrade_to_1_0_0(v["version"]);
		}
	});
}

var on_sheet_opened = function() {

	versioning();
};

