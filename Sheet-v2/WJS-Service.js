var Debug = Debug || (function () {
	'use strict';
	var
		log = function (msg) {
			console.log(msg);
		},
		logError = function (msg) {
			console.error(`ERROR! ${msg}`);
		}

	return {
		Log: log,
		LogError: logError
	};
}());

class eventinfo {
	constructor(sourceAttribute, newValue) {
		this.sourceAttribute = sourceAttribute;
		this.newValue = newValue;
	}
}

// How long WorkerAttributeHandler.run waits after raising the loading screen
// (showLoadingScreenOnRun) before it starts its reads, so the page draws the overlay
// before the work keeps it busy. Raise it if the overlay still shows late.
const LOADING_SCREEN_PAINT_DELAY = 250;

class LoadingScreenHandler {
	// The overlay (Loading, DisplayLoadingScreen in WuxGS-Base.js) shows as soon as the
	// work starts and hides as soon as it ends.
	// options (optional):
	//   delay            - ms to wait after raising the overlay before doing the work
	//                      (default 0).
	//   alreadyShown     - the overlay is already up (WorkerAttributeHandler's
	//                      showLoadingScreenOnRun), so it isn't raised again.
	//   hideWithLastWrite - write Loading=0 in the same setAttrs as the attribute
	//                      handler's own writes (one round trip fewer). A separate hide
	//                      still runs if the handler's run fails, so the overlay never
	//                      stays up.
	constructor(attributeHandler, options) {
		this.loadingScreenAttr = WuxDef.GetVariable("Loading");
		if (attributeHandler != undefined) {
			this.attributeHandler = attributeHandler;
		}
		this.delay = options?.delay ?? 0;
		this.hideWithLastWrite = options?.hideWithLastWrite == true;
		this.alreadyShown = options?.alreadyShown == true;
	}

	async run() {
		if (!this.alreadyShown) {
			await this.showLoadingScreen();
		}
		if (this.hideWithLastWrite) {
			// Added after the caller's own callbacks, so it runs last, right before
			// the handler's write.
			let loader = this;
			this.attributeHandler.addGetAttrCallback(function (attrHandler) {
				attrHandler.addUpdate(loader.loadingScreenAttr, "0");
			});
		}
		let succeeded = await this.attributeHandler.run();
		if (!this.hideWithLastWrite || succeeded === false) {
			await this.hideLoadingScreen();
		}
	}

	async showLoadingScreen(callback) {
		let update = {};
		update[this.loadingScreenAttr] = "1";
		await setAttrsAsync(update, {silent: true});
		if (this.delay > 0) {
			await this.sleep(this.delay);
		}
		if (callback != undefined) {
			callback();
		}
	}

	async hideLoadingScreen() {
		let update = {};
		update[this.loadingScreenAttr] = "0";
		await setAttrsAsync(update, {silent: true});
	}

	async sleep(ms) {
		return new Promise(resolve => setTimeout(resolve, ms));
	}
}

// How long a handler waits for its turn (WorkerTurns) before going ahead anyway, in case
// the one in front never finishes.
const WORKER_TURN_TIMEOUT = 30000;

// Lets handlers that must not overlap run one after the other, for each character
// (WorkerAttributeHandler.turnName).
var WorkerTurns = WorkerTurns || (function () {
	'use strict';
	const lastTurns = {};

	return {
		// Resolves when it's this caller's turn, with the function that ends the turn.
		Wait: async function (turnName) {
			let characterId = getActiveCharacterId();
			let key = `${characterId}|${turnName}`;
			let previousTurn = lastTurns[key];
			let endTurn;
			lastTurns[key] = new Promise(resolve => { endTurn = resolve; });
			if (previousTurn != undefined) {
				await Promise.race([previousTurn, new Promise(resolve => setTimeout(resolve, WORKER_TURN_TIMEOUT))]);
				// Another character's work may have run in the meantime.
				setActiveCharacterId(characterId);
			}
			return endTurn;
		}
	};
}());

class WorkerAttributeHandler extends AttributeHandler {

	constructor(props) {
		super(props);
		this.repeatingSections = {};
		this.repeatingSectionsUpdate = {};
		// When true, run() also drops unchanged values from the regular update, not
		// only from the repeating-row updates (see withoutUnchangedValues). Off by
		// default: a callback that writes an attribute through its own setAttrs would
		// otherwise have a later write-back of the value read here skipped. The item
		// catalogs (Worker-InspectPopup.js) turn it on.
		this.diffMainUpdate = false;
		// When true, run() raises the loading screen and waits LOADING_SCREEN_PAINT_DELAY
		// ms before its first read, so the overlay is up while this handler's own reads
		// and writes happen too, not only during work a finish callback starts afterwards. Set by
		// WuxWorkerActions.UpdateAllActionsFromMenu, whose own LoadingScreenHandler
		// takes it down when the technique rows are done. If this handler fails before
		// then, run() takes it down itself.
		this.showLoadingScreenOnRun = false;
		// When set, run() splits the repeating rows into writes of at most about this many
		// attributes, one after the other, with the regular update in the last. Building a whole
		// character's technique rows (thousands of attributes) in one call could crash
		// the API. Set by FormeTechniqueDatabaseBase (Worker-Actions.js).
		this.maxRowAttributesPerWrite = 0;
		// When set, run() waits for every earlier handler with the same turnName to finish
		// writing before it reads. Two updates of the technique rows at once would each
		// find the rows missing and each add them. Set by FormeTechniqueDatabaseBase
		// (Worker-Actions.js). A get callback of a handler with a turn must not wait for
		// another one with the same turnName; finish callbacks may, the turn is over by then.
		this.turnName = undefined;
	}
	
	addRepeatingSection(definitionId, variableId) {
		let repeater = new WorkerRepeatingSectionHandler(definitionId, variableId);
		this.repeatingSections[repeater.repeatingSection] = repeater;
	}
	getRepeatingSection(definitionId, variableId) {
		return this.repeatingSections[WuxDef.GetVariable(definitionId, variableId)];
	}
	addRepeatingSectionRowUpdate(definitionId, attr, value) {
		if (value == undefined) {
			Debug.LogError(`[AttributeHandler][addRepeatingSectionRowData] Tried to add undefined value for ${attr}. This is not allowed.`);
			return;
		}
		if (definitionId == undefined) {
			this.addUpdate(attr, value);
			return;
		}
		if (!this.repeatingSectionsUpdate.hasOwnProperty(definitionId)) {
			this.repeatingSectionsUpdate[definitionId] = {};
		}
		this.repeatingSectionsUpdate[definitionId][attr] = value;
	}

	async run() {
		let loadingScreenAttr = this.showLoadingScreenOnRun ? WuxDef.GetVariable("Loading") : undefined;
		let endTurn = undefined;
		// Roll20 forgets the active character when its callback returns, which is at this
		// function's first await (e.g. run called from a getSectionIDs callback, as the
		// Manual's is), and then refuses every read and write. So the character is kept
		// here and set again after each await.
		let characterId = getActiveCharacterId();
		let keepCharacter = () => {
			if (characterId) {
				setActiveCharacterId(characterId);
			}
		};
		try {
			let attributeHandler = this;
			if (loadingScreenAttr != undefined) {
				// The page draws the overlay only once it is free, and the reads and
				// writes below keep it busy, so after the write lands the worker waits
				// LOADING_SCREEN_PAINT_DELAY ms to give it a chance to draw first.
				await setAttrsAsync({[loadingScreenAttr]: "1"}, {silent: true});
				attributeHandler.loadingScreenShown = true;
				await new Promise(resolve => setTimeout(resolve, LOADING_SCREEN_PAINT_DELAY));
				keepCharacter();
			}
			if (attributeHandler.turnName != undefined) {
				endTurn = await WorkerTurns.Wait(attributeHandler.turnName);
				keepCharacter();
			}
			// Asked for all at once: the technique lists alone are 14 sections.
			let sections = Object.values(attributeHandler.repeatingSections);
			let sectionIds = await Promise.all(sections.map(section => getSectionIDsAsync(section.repeatingSection)));
			keepCharacter();
			sections.forEach(function (section, index) {
				section.ids = sectionIds[index];
				section.addAttributeMods(attributeHandler);
			});
			// Any Job/Style/Knowledge point update also rewrites the shared Training Points
			// display of all three (WuxTrainingPool), so every handler that reads anything
			// reads the few values that needs. updatePoints is called from too many
			// places to add them at each one.
			if (attributeHandler.mods.length > 0) {
				attributeHandler.addMod(WuxTrainingPool.GetMods());
				attributeHandler.addMod(WuxSpendingLimit.GetMods());
			}
			// getAttrsAsync/setAttrsAsync are independent, self-contained wrappers
			// (each does its own active-character-id save/restore around the
			// underlying Roll20 call) - skipping the fetch entirely when nothing was
			// requested (e.g. a cycle that only writes an attribute, like the Inspect
			// Popup's "reveal" step) is safe and avoids a pure-waste round trip.
			attributeHandler.current = attributeHandler.mods.length > 0
				? await getAttrsAsync(attributeHandler.mods)
				: {};
			keepCharacter();

			// A callback may return a promise (e.g. the technique row builder waiting
			// on SetTechniqueBoosters' own write, see Worker-Actions.js updateAllActions)
			// - it is awaited before the next callback and before this handler's own
			// writes, so whatever it adds to this handler is included in them.
			// Plain synchronous callbacks are not awaited, keeping their timing as before.
			let callbackCount = attributeHandler.getCallbacks.length;
			for (let i = 0; i < callbackCount; i++) {
				let result = attributeHandler.getCallbacks[i](attributeHandler);
				if (result != undefined && typeof result.then === "function") {
					await result;
					keepCharacter();
				}
			}
			// One setAttrs for the regular update and every repeating section's row
			// update together (each used to be its own round trip). A key in both keeps
			// the repeating value, as when they were written one after the other.
			let combinedUpdate = attributeHandler.diffMainUpdate
				? attributeHandler.withoutUnchangedValues(attributeHandler.update)
				: Object.assign({}, attributeHandler.update);
			let repeatingUpdates = attributeHandler.getRepeaterUpdate();
			let rowUpdate = {};
			for (let i = 0; i < repeatingUpdates.length; i++) {
				Object.assign(rowUpdate, attributeHandler.withoutUnchangedValues(repeatingUpdates[i]));
			}
			let rowWrites = attributeHandler.maxRowAttributesPerWrite > 0 ? attributeHandler.splitRowUpdate(rowUpdate) : [rowUpdate];
			for (let i = 0; i < rowWrites.length - 1; i++) {
				await setAttrsAsync(rowWrites[i], {silent: true});
				keepCharacter();
			}
			Object.assign(combinedUpdate, rowWrites[rowWrites.length - 1]);
			if (Object.keys(combinedUpdate).length > 0) {
				await setAttrsAsync(combinedUpdate, {silent: true});
				keepCharacter();
			}

			if (endTurn != undefined) {
				endTurn();
			}

			// Same as the get callbacks above: a finish callback that returns a promise
			// (e.g. UpdateAllFormeActions' deferred row update) is awaited before the next
			// one, so a later callback such as hiding the loading screen runs after it.
			let finishCallbackCount = attributeHandler.finishCallbacks.length;
			for (let i = 0; i < finishCallbackCount; i++) {
				let result = attributeHandler.finishCallbacks[i](attributeHandler);
				if (result != undefined && typeof result.then === "function") {
					await result;
					keepCharacter();
				}
			}
			return true;
		} catch(e) {
			// No active character in sandbox — skip silently
			Debug.LogError(`[WorkerAttributeHandler][run] Caught error: ${e.message}\n${e.stack}`);
			if (endTurn != undefined) {
				endTurn();
			}
			// LoadingScreenHandler (hideWithLastWrite) hides the overlay itself on false.
			if (loadingScreenAttr != undefined) {
				keepCharacter();
				try { await setAttrsAsync({[loadingScreenAttr]: "0"}, {silent: true}); } catch (e2) {}
			}
			return false;
		}
	}
	
	// Drops every value that was read at the start of this run and is being written back
	// unchanged. A technique row rebuild rewrites ~43 fields per row while typically only
	// a few of them differ (e.g. the effect text and Use roll template after a CR change),
	// and each write is a sync to Roll20. Values that weren't read are always written.
	withoutUnchangedValues(update) {
		let changedValues = {};
		for (const key in update) {
			if (Object.prototype.hasOwnProperty.call(this.current, key)
				&& String(this.current[key]) === String(update[key])) {
				continue;
			}
			changedValues[key] = update[key];
		}
		return changedValues;
	}

	// Splits the rows' update into writes of about maxRowAttributesPerWrite
	// attributes, never splitting a row between two of them.
	splitRowUpdate(update) {
		let rows = {};
		for (const key in update) {
			// "repeating_section_rowid_attribute"
			let rowKey = key.split("_").slice(0, 3).join("_");
			if (rows[rowKey] == undefined) {
				rows[rowKey] = {};
			}
			rows[rowKey][key] = update[key];
		}
		let writes = [];
		let size = 0;
		Object.values(rows).forEach((row) => {
			let rowSize = Object.keys(row).length;
			if (writes.length == 0 || size + rowSize > this.maxRowAttributesPerWrite) {
				writes.push({});
				size = 0;
			}
			Object.assign(writes[writes.length - 1], row);
			size += rowSize;
		});
		return writes;
	}

	getRepeaterUpdate() {
		let output = [];
		for (const key in this.repeatingSectionsUpdate) {
			output.push(this.repeatingSectionsUpdate[key]);
		}
		return output;
	}
	
	async sleep(ms) {
		return new Promise(resolve => setTimeout(resolve, ms));
	}
}

class WorkerRepeatingSectionHandler extends RepeatingSectionHandler {

	generateRowId() {
		return generateRowID();
	}

	getIds(callback) {
		let repeater = this;
		try {
			getSectionIDs(this.repeatingSection, function (ids) {
				ids.forEach(function (id) {
					repeater.ids.push(id);
				});
				callback(repeater);
			});
		} catch(e) {
			// No active character in sandbox — skip silently
		}
	}

	removeId(id) {
		super.removeId(id);
		removeRepeatingRow(this.repeatingSection + "_" + id);
	}
}

// Training Points (TP): one pool a heroic character (Title_IsPlayer "1") shares between
// Job, Style (Technique) and Knowledge points. Each of those spends its own points
// first; whatever it spends past its own max comes out of Training. Nothing is
// converted by hand: how much each draws is worked out from its remaining points
// (job/tch/knw = max - spent, negative once it draws Training) every time any of
// them changes, so un-spending always gives Training back first.
// TP max = Level + BonusTraining (from PP) for a heroic character, 0 otherwise.
//
// Written for each of the three (e.g. job_shown, all read by the sheet):
//   _shown  - its own points left, never below 0 (the counter's first number)
//   _error  - "1" points left, "0" all spent, "2" drawing Training (covered),
//             "-1" over even with Training
//   _tpuse  - how many Training Points it draws
//   _tpnote - the line under its counter ("0" when there's nothing to say)
// and for Training: trn (left, never below 0), trn_max, trn_error ("1" some left, "0" all used,
// "-1" over).
var WuxTrainingPool = WuxTrainingPool || (function () {
	'use strict';

	const poolIds = ["Job", "Technique", "Knowledge"];
	const heroicValue = "1";

	var
		isPool = function (definitionName) {
			return poolIds.includes(definitionName);
		},

		getMods = function () {
			let mods = [WuxDef.GetVariable("Level"), WuxDef.GetVariable("BonusTraining"), WuxDef.GetVariable("Title_IsPlayer")];
			poolIds.forEach(function (poolId) {
				mods.push(WuxDef.GetVariable(poolId));
			});
			return mods;
		},

		isHeroic = function (attrHandler) {
			return attrHandler.parseString(WuxDef.GetVariable("Title_IsPlayer")) == heroicValue;
		},

		getMax = function (attrHandler) {
			if (!isHeroic(attrHandler)) {
				return 0;
			}
			return Math.max(0, attrHandler.parseInt(WuxDef.GetVariable("Level")) + attrHandler.parseInt(WuxDef.GetVariable("BonusTraining")));
		},

		// How many Training Points a pool draws: how far its remaining points are below 0.
		getPoolUse = function (attrHandler, poolId) {
			return Math.max(0, -attrHandler.parseInt(WuxDef.GetVariable(poolId)));
		},

		// Training Points used by every pool but the one named (to preview a change
		// to that one, e.g. the job view's selection).
		getUsedByOthers = function (attrHandler, poolId) {
			return poolIds.filter(id => id != poolId)
				.reduce((total, id) => total + getPoolUse(attrHandler, id), 0);
		},

		// A pool's counter state and note for `remaining` of its own points left
		// (negative when drawing Training) and `trainingLeft` Training Points left
		// after every pool's use (negative when over).
		getPoolState = function (remaining, trainingLeft, trainingMax) {
			let use = Math.max(0, -remaining);
			if (remaining > 0) {
				return {error: "1", note: "0"};
			}
			if (remaining == 0) {
				return {error: "0", note: trainingLeft > 0 ? "Next point uses Training" : "0"};
			}
			if (trainingLeft >= 0) {
				return {error: "2", note: trainingLeft > 0 ? `Using ${use} Training · next point uses Training`
						: `Using ${use} Training · none left`};
			}
			if (trainingMax <= 0) {
				return {error: "-1", note: `Over by ${use}`};
			}
			return {error: "-1", note: `Training short by ${Math.min(use, -trainingLeft)}`};
		},

		// Rewrites Training and the state of all three pools from their remaining points.
		refresh = function (attrHandler) {
			let trainingMax = getMax(attrHandler);
			let used = poolIds.reduce((total, id) => total + getPoolUse(attrHandler, id), 0);
			let trainingLeft = trainingMax - used;

			let trainingDef = WuxDef.Get("Training");
			attrHandler.addUpdate(trainingDef.getVariable(WuxDef._max), trainingMax);
			// Never below 0 on the chip: the counters' notes say how far short it is.
			attrHandler.addUpdate(trainingDef.getVariable(), Math.max(0, trainingLeft));
			attrHandler.addUpdate(trainingDef.getVariable(WuxDef._error), trainingLeft > 0 ? "1" : trainingLeft == 0 ? "0" : "-1");

			poolIds.forEach(function (poolId) {
				let definition = WuxDef.Get(poolId);
				let remaining = attrHandler.parseInt(definition.getVariable());
				let state = getPoolState(remaining, trainingLeft, trainingMax);
				attrHandler.addUpdate(definition.getVariable("_shown"), Math.max(0, remaining));
				attrHandler.addUpdate(definition.getVariable(WuxDef._error), state.error);
				attrHandler.addUpdate(definition.getVariable("_tpuse"), Math.max(0, -remaining));
				attrHandler.addUpdate(definition.getVariable("_tpnote"), state.note);
			});
		},

		// What confirming a selection would cost in Training: `remainingBefore` and
		// `remainingAfter` are the pool's own points left before and after it.
		// Returns the button note ("0" when it uses none) and its state ("2" covered,
		// "-1" short, "0" none).
		getSelectionCost = function (attrHandler, poolId, remainingBefore, remainingAfter) {
			let trainingMax = getMax(attrHandler);
			let useBefore = Math.max(0, -remainingBefore);
			let useAfter = Math.max(0, -remainingAfter);
			let cost = useAfter - useBefore;
			if (cost <= 0) {
				return {note: "0", state: "0"};
			}
			let trainingLeft = trainingMax - getUsedByOthers(attrHandler, poolId) - useAfter;
			if (trainingLeft < 0) {
				return {note: trainingMax > 0 ? `Not enough Training (short by ${Math.min(cost, -trainingLeft)})` : `Over by ${cost}`, state: "-1"};
			}
			return {note: `Uses ${cost} Training Point${cost > 1 ? "s" : ""}`, state: "2"};
		}

	return {
		IsPool: isPool,
		GetMods: getMods,
		IsHeroic: isHeroic,
		GetMax: getMax,
		GetUsedByOthers: getUsedByOthers,
		GetPoolState: getPoolState,
		GetSelectionCost: getSelectionCost,
		Refresh: refresh
	};
}());

// The Allow Overspending setting (Forme_AllowOverspending, off by default). While it is
// off, a choice that costs more points than the character has left is refused, and so is
// equipping past the equipment slots (toggleEquipRow, Worker-Gear.js). A choice that
// gives points back always goes through, even while the character is still over.
//   Check - a field on a page: puts it back and says why above the footer
//           (Forme_SpendingWarning, buildSpendingWarning in WuxGS-MainSheet.js)
//   RefusePopupSpend - a selection in a catalog popup: says why by its Add button
var WuxSpendingLimit = WuxSpendingLimit || (function () {
	'use strict';

	const settingVar = WuxDef.GetVariable("Forme_AllowOverspending");
	const warningVar = WuxDef.GetVariable("Forme_SpendingWarning");
	const pointNames = {
		Skill: "Skill Points", Job: "Job Points", Technique: "Style Points",
		Attribute: "Attribute Points", Perk: "Perk Points", Knowledge: "Knowledge Points"
	};
	const howToFix = "or turn on Allow Overspending in the sidebar.";

	var
		// Read by every handler (WorkerAttributeHandler.run), like Training's.
		getMods = function () {
			return [settingVar];
		},

		isAllowed = function (attrHandler) {
			return attrHandler.parseString(settingVar) === "on";
		},

		// Why a choice can't be taken: undefined when it can, else its cost and the points
		// left for it, Training Points included. remainingBefore/After: the pool's own
		// points left without and with the choice (negative once it draws Training).
		getShortfall = function (attrHandler, poolId, remainingBefore, remainingAfter) {
			if (remainingAfter >= remainingBefore || isAllowed(attrHandler)) {
				return undefined;
			}
			let training = WuxTrainingPool.IsPool(poolId)
				? Math.max(0, WuxTrainingPool.GetMax(attrHandler) - WuxTrainingPool.GetUsedByOthers(attrHandler, poolId)) : 0;
			if (remainingAfter + training >= 0) {
				return undefined;
			}
			return {name: pointNames[poolId], cost: remainingBefore - remainingAfter, left: Math.max(0, remainingBefore + training)};
		},

		// The points a build has left of its own max.
		getRemaining = function (attrHandler, worker) {
			if (worker.removeUnrankedExpertises != undefined) {
				worker.removeUnrankedExpertises();
			}
			return attrHandler.parseInt(worker.attrMax) - worker.getSpentPoints();
		},

		// getShortfall for setting one field of a build (its draft and max are read).
		getFieldShortfall = function (attrHandler, worker, fieldName, value) {
			worker.setBuildStatsDraft(attrHandler);
			if (worker.buildStats.keys == undefined) {
				// An empty draft ("{}") imports without its lists.
				worker.buildStats.keys = [];
				worker.buildStats.values = {};
			}
			let before = getRemaining(attrHandler, worker);
			// An event names a row's field in lower case, whatever case its id has.
			let storedName = worker.buildStats.keys.find(key => key.toLowerCase() === fieldName.toLowerCase());
			worker.addBuildStat(attrHandler, storedName != undefined ? storedName : fieldName, value);
			return getShortfall(attrHandler, worker.definition.name, before, getRemaining(attrHandler, worker));
		},

		warn = function (attrHandler, message) {
			attrHandler.addUpdate(warningVar, `${message}, ${howToFix}`);
		},
		warnShortfall = function (attrHandler, shortfall) {
			warn(attrHandler, `Not enough ${shortfall.name}: this costs ${shortfall.cost} and you have ${shortfall.left} left. Free some up first`);
		},
		clearWarningIn = function (attrHandler) {
			if (!["", "0"].includes(attrHandler.parseString(warningVar))) {
				attrHandler.addUpdate(warningVar, "0");
			}
		},
		clearWarning = function () {
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addMod(warningVar);
			attributeHandler.addGetAttrCallback(clearWarningIn);
			attributeHandler.run();
		},

		// The player changed a field that spends worker's points: calls onAllowed, or puts
		// the field back to what it was. value: what the build stores for it.
		check = function (eventinfo, worker, value, onAllowed) {
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft, warningVar]);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let shortfall = getFieldShortfall(attrHandler, worker, eventinfo.sourceAttribute, value);
				if (shortfall == undefined) {
					clearWarningIn(attrHandler);
					attributeHandler.addFinishCallback(() => { onAllowed(); });
					return;
				}
				Debug.Log(`Refused ${eventinfo.sourceAttribute}: ${JSON.stringify(shortfall)}`);
				let previous = eventinfo.previousValue;
				attrHandler.addUpdate(eventinfo.sourceAttribute, previous == undefined || previous === "" ? "0" : previous);
				warnShortfall(attrHandler, shortfall);
			});
			attributeHandler.run();
		},

		writePopupShortfall = function (attrHandler, shortfall) {
			attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpnote"),
				`Not enough ${shortfall.name} (costs ${shortfall.cost}, ${shortfall.left} left)`);
			attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpstate"), "-1");
		},
		// Whether a popup's new selection costs too much. The caller then leaves the
		// selection as it was.
		refusePopupSpend = function (attrHandler, poolId, remainingBefore, remainingAfter) {
			let shortfall = getShortfall(attrHandler, poolId, remainingBefore, remainingAfter);
			if (shortfall == undefined) {
				return false;
			}
			writePopupShortfall(attrHandler, shortfall);
			return true;
		},
		// Check for a field a popup sets by itself (its Take button on a skill).
		checkFromPopup = function (worker, fieldName, value, onAllowed) {
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft]);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let shortfall = getFieldShortfall(attrHandler, worker, fieldName, value);
				if (shortfall == undefined) {
					attributeHandler.addFinishCallback(() => { onAllowed(); });
					return;
				}
				writePopupShortfall(attrHandler, shortfall);
			});
			attributeHandler.run();
		};

	return {
		GetMods: getMods,
		IsAllowed: isAllowed,
		GetFieldShortfall: getFieldShortfall,
		Warn: warn,
		WarnShortfall: warnShortfall,
		ClearWarning: clearWarning,
		Check: check,
		RefusePopupSpend: refusePopupSpend,
		CheckFromPopup: checkFromPopup
	};
}());

class WuxWorkerBuildManager {
	constructor(definitionIds) {
		this.workers = [];
		if (Array.isArray(definitionIds)) {
			for (let i = 0; i < definitionIds.length; i++) {
				this.workers.push(WuxWorkerBuildManager.createWorker(definitionIds[i]));
			}
		} else {
			this.workers.push(WuxWorkerBuildManager.createWorker(definitionIds));
		}
	}

	// Several pools (Technique/Attribute/Perk/Advancement) have their own WuxWorkerBuild
	// subclass overriding updatePoints/getPointsTotal with pool-specific counting rules -
	// e.g. WuxStyleWorkerBuild ("Technique") charges 1 point per learned style and 1 per
	// technique rank above 1, and nothing for variants or Basic techniques (see
	// StyleWorkerBuildStats.getPointsTotal). Constructing the plain base class here instead (as this used to do
	// unconditionally) silently drops that filtering: WuxWorkerBuild's own getPointsTotal
	// sums every build-stat entry regardless of group, so it counted the base style AND
	// every one of its variants as separate points - inflating the spent-point total by
	// however many variants each already-learned style has, every time this manager's
	// setAttributeHandlerPoints ran (level up, spending Advancement points into another
	// pool, etc.), clobbering the correct value the pool's own dedicated worker had set.
	static createWorker(definitionId) {
		switch (definitionId) {
			case "Technique": return new WuxStyleWorkerBuild();
			case "Attribute": return new WuxAttributeWorkerBuild();
			case "Perk": return new WuxPerkWorkerBuild();
			case "Advancement": return new WuxAdvancementWorkerBuild();
			case "Knowledge": return new WuxKnowledgeWorkerBuild();
			default: return new WuxWorkerBuild(definitionId);
		}
	}

	iterate(callback) {
		this.workers.forEach((worker) => {
			callback(worker);
		});
	}

	setupAttributeHandlerForPointUpdate(attributeHandler) {
		let manager = this;
		manager.iterate(function (worker) {
			attributeHandler.addFormulaMods(worker.definition);
			attributeHandler.addMod(worker.attrBuildDraft);
		});
	}

	setAttributeHandlerPoints(attributeHandler) {
		this.iterate(function (worker) {
			worker.setBuildStatsDraft(attributeHandler);
			worker.setPointsMax(attributeHandler);
			worker.updatePoints(attributeHandler);
		});
	}

	commitChanges(attributeHandler) {
		this.iterate(function (worker) {
			worker.commitChanges(attributeHandler);
		});
	}

	resetChanges(attributeHandler) {
		this.iterate(function (worker) {
			worker.resetChanges(attributeHandler);
		});
	}
}

class WuxWorkerBuild {
	constructor(definitionId) {
		this.definition = WuxDef.Get(definitionId);
		this.buildStats = {};

		this.attrBuildDraft = this.definition.getVariable(WuxDef._build);
		this.attrBuildFinal = this.definition.getVariable(WuxDef._build, WuxDef._max);
		this.attrMax = this.definition.getVariable(WuxDef._max);
	}

	setBuildStatsDraft(attributeHandler) {
		this.setBuildStats(this.attrBuildDraft, attributeHandler);
	}

	setBuildStatsFinal(attributeHandler) {
		this.setBuildStats(this.attrBuildFinal, attributeHandler);
	}

	setBuildStats(buildStatVersion, attributeHandler) {
		this.buildStats = new WorkerBuildStats();
		this.buildStats.import(attributeHandler.parseJSON(buildStatVersion));
	}
	
	iterateBuildStats(callback) {
		this.buildStats.iterate(function (buildStat) {
			callback(buildStat);
		});
	}

	setPointsMax(attributeHandler) {
		let max = this.definition.formula.getValue(attributeHandler);
		attributeHandler.addUpdate(this.attrMax, max);
	}

	// The points this build spends from its own max (WuxKnowledgeWorkerBuild leaves out
	// what its Language Point covers).
	getSpentPoints() {
		return this.buildStats.getPointsTotal();
	}

	updatePoints(attributeHandler) {
		let buildPoints = this.getSpentPoints();
		let buildPointsMax = attributeHandler.parseInt(this.attrMax);

		attributeHandler.addUpdate(this.definition.getVariable(), buildPointsMax - buildPoints);
		if (WuxTrainingPool.IsPool(this.definition.name)) {
			// Job, Style and Knowledge spend Training Points past their own max.
			WuxTrainingPool.Refresh(attributeHandler);
			return;
		}
		attributeHandler.addUpdate(this.definition.getVariable(WuxDef._error), buildPoints == buildPointsMax ? "0" : buildPoints < buildPointsMax ? "1" : "-1");
	}

	addBuildStat(attributeHandler, updatingAttr, newValue) {
		let workerBuildStat = new WorkerBuildStat([updatingAttr, newValue]);
		this.buildStats.add(updatingAttr, workerBuildStat);
	}

	updateBuildStats(attributeHandler, updatingAttr, newValue) {
		this.addBuildStat(attributeHandler, updatingAttr, newValue);
		attributeHandler.addUpdate(this.attrBuildDraft, JSON.stringify(this.buildStats));
	}

	updateMaxBuildStats(attributeHandler, updatingAttr, newValue) {
		this.addBuildStat(attributeHandler, updatingAttr, newValue);
		attributeHandler.addUpdate(this.attrBuildFinal, JSON.stringify(this.buildStats));
	}

	getBuildVariables() {
		let splitVariable;
		let buildVariableNames = [];
		let buildVariables = [];
		for (let i = 0; i < this.definition.linkedGroups.length; i++) {
			if (this.definition.linkedGroups[i] != "") {
				splitVariable = this.definition.linkedGroups[i].split(":");
				if (splitVariable.length == 1) {
					buildVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", splitVariable[0]));
				} else {
					buildVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", splitVariable[0]), splitVariable[1]);
				}
				buildVariables = buildVariables.concat(buildVariableNames);
			}
		}
		return buildVariables;
	}

	cleanBuildStats() {
		this.buildStats.clean(this.getBuildVariables());
		this.buildStats.cleanValues();
	}
	
	clearBuildStats() {
		this.buildStats.clear();
	}
	
	removeBuildStat(key) {
		this.buildStats.remove(key);
	}

	setVariablesToBuildStats(attributeHandler) {
		this.iterateBuildStats(function (buildStat) {
			attributeHandler.addUpdate(buildStat.name, buildStat.value);
		});
	}

	saveBuildStatsToFinal(attributeHandler) {
		attributeHandler.addUpdate(this.attrBuildFinal, JSON.stringify(this.buildStats));
	}

	revertBuildStatsDraft(attributeHandler) {
		attributeHandler.addUpdate(this.attrBuildDraft, JSON.stringify(this.buildStats));
	}

	changeWorkerAttribute(attributeHandler, updatingAttr, newValue) {
		let worker = this;

		// Debug.Log(`Updating ${worker.definition.name} variable ${updatingAttr} to ${newValue}`);
		attributeHandler.addMod(worker.attrMax);
		attributeHandler.addMod(worker.attrBuildDraft);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, updatingAttr, newValue);
			worker.updatePoints(attrHandler);
		});
	}

	commitChanges(attributeHandler) {
		let worker = this;
		attributeHandler.addMod(worker.attrBuildDraft);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsDraft(attrHandler);
			worker.cleanBuildStats();
			worker.setBuildStatVariables(attrHandler);
			worker.saveBuildStatsToFinal(attrHandler);
		});
	}

	resetChanges(attributeHandler) {
		let worker = this;
		attributeHandler.addMod(worker.attrBuildFinal);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsFinal(attrHandler);
			worker.cleanBuildStats();
			worker.setBuildStatVariables(attrHandler);
			worker.revertBuildStatsDraft(attrHandler);
		});
	}

	setBuildStatVariables(attributeHandler) {
		this.buildStats.iterate(function (buildStat) {
			attributeHandler.addUpdate(buildStat.name, buildStat.value);
		});
	}
}

class WuxBasicWorkerBuild extends WuxWorkerBuild {
	
}

class WuxAdvancementWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Advancement");
	}

	// Advancement Points are gone: this worker only tracks Level and XP now. Extra
	// Job/Style/Knowledge points come from Training Points instead (WuxTrainingPool).
	updatePoints(attributeHandler) {
	}

	getBuildVariables() {
		return [WuxDef.GetVariable("Level"), WuxDef.GetVariable("XP")];
	}

	updateLevel(attributeHandler, fieldName, level) {
		let worker = this;
		level = parseInt(level);
		let crDefinition = WuxDef.Get("CR");
		attributeHandler.addUpdate(fieldName, level);
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(crDefinition.getVariable());
		attributeHandler.addMod(crDefinition.getVariable(WuxDef._max));
		let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);

		let manager = new WuxWorkerBuildManager(["Skill", "Job", "Technique", "Attribute", "Perk"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			let cr = worker.getCharacterRank(level);
			if (cr != attrHandler.parseInt(crDefinition.getVariable(WuxDef._max))) {
				if (attrHandler.parseInt(crDefinition.getVariable()) == attrHandler.parseInt(crDefinition.getVariable(WuxDef._max))) {
					attrHandler.addUpdate(crDefinition.getVariable(), cr);
					combatDetailsHandler.onUpdateCR(attrHandler, cr);
				}
				attrHandler.addUpdate(crDefinition.getVariable(WuxDef._max), cr);
			}

			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, fieldName, level);
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
		WuxWorkerGeneral.UpdatePerkMaxRanks(attributeHandler);
	}

	updateAdvancementPoints(attributeHandler) {
		let worker = this;
		attributeHandler.addMod(worker.attrMax);
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(WuxDef.GetVariable("Level"));
		attributeHandler.addMod(WuxDef.GetVariable("BonusTraining"));

		let manager = new WuxWorkerBuildManager(["Skill", "Job", "Technique", "Attribute", "Perk", "Knowledge"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			Debug.Log(`Updating ${worker.attrMax} to ${attributeHandler.parseInt(worker.attrMax)}`);

			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, worker.attrMax, attributeHandler.parseInt(worker.attrMax));
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
	}

	convertXp(attributeHandler) {
		let worker = this;
		let xpDefinition = WuxDef.Get("XP");
		let crDefinition = WuxDef.Get("CR");
		attributeHandler.addMod(xpDefinition.getVariable());
		attributeHandler.addMod(WuxDef.GetVariable("Level"));
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(worker.attrBuildFinal);
		attributeHandler.addMod(crDefinition.getVariable());
		attributeHandler.addMod(crDefinition.getVariable(WuxDef._max));

		let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
		let manager = new WuxWorkerBuildManager(["Skill", "Job", "Technique", "Attribute", "Perk"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			let level = attrHandler.parseInt(WuxDef.GetVariable("Level"));
			let xp = attrHandler.parseInt(xpDefinition.getVariable());
			let xpNeeded = xpDefinition.formula.getValue(attrHandler);

			worker.setBuildStatsDraft(attrHandler);

			while (xp >= xpNeeded) {
				level++;
				xp -= xpNeeded;
			}
			attrHandler.addUpdate(xpDefinition.getVariable(), xp);
			WuxConversionFlags.Write(attrHandler, "XP", xp);
			attrHandler.addUpdate(WuxDef.GetVariable("Level"), level);

			let cr = worker.getCharacterRank(level);
			if (cr != attrHandler.parseInt(crDefinition.getVariable(WuxDef._max))) {
				if (attrHandler.parseInt(crDefinition.getVariable()) == attrHandler.parseInt(crDefinition.getVariable(WuxDef._max))) {
					attrHandler.addUpdate(crDefinition.getVariable(), cr);
					combatDetailsHandler.onUpdateCR(attrHandler, cr);
				}
				attrHandler.addUpdate(crDefinition.getVariable(WuxDef._max), cr);
			}

			worker.updateBuildStats(attrHandler, xpDefinition.getVariable(), xp);
			worker.updateBuildStats(attrHandler, WuxDef.GetVariable("Level"), level);
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
		WuxWorkerGeneral.UpdatePerkMaxRanks(attributeHandler);
	}

	getCharacterRank(level) {
		let cr = 1;
		let incrementer = 4;
		let modIncrementer = 1;
		let checkingLevel = 4;
		while (level >= checkingLevel || cr >= 9) {
			cr++;
			incrementer += modIncrementer;
			checkingLevel += incrementer;
		}
		if (cr > 9) {
			cr = 9;
		}
		return cr;
	}

	changeWorkerAttribute(attributeHandler, updatingAttr, newValue) {
		let worker = this;

		attributeHandler.addMod(worker.attrMax);
		attributeHandler.addMod(worker.attrBuildDraft);

		let manager = new WuxWorkerBuildManager(["Skill", "Job", "Technique", "Attribute"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, updatingAttr, newValue);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
	}
}

class WuxTrainingWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Training");
	}

	// Training Points aren't spent here: Job, Style and Knowledge draw them once their
	// own points run out (WuxTrainingPool), so this only rewrites the shared totals.
	setPointsMax(attributeHandler) {
		attributeHandler.addUpdate(this.attrMax, WuxTrainingPool.GetMax(attributeHandler));
	}

	updatePoints(attributeHandler) {
		WuxTrainingPool.Refresh(attributeHandler);
	}

	getBuildVariables() {
		return [WuxDef.GetVariable("Training", WuxDef._max), WuxDef.GetVariable("PP")];
	}

	updateLevel(attributeHandler) {
		let worker = this;
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(WuxDef.GetVariable("BonusTraining"));
		
		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsDraft(attrHandler);
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
		});
	}

	convertPp(attributeHandler) {
		let worker = this;
		let ppDefinition = WuxDef.Get("PP");
		let bonusTrainingVariable = WuxDef.GetVariable("BonusTraining");
		attributeHandler.addMod(ppDefinition.getVariable());
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(worker.attrBuildFinal);
		attributeHandler.addMod(bonusTrainingVariable);

		let manager = new WuxWorkerBuildManager(["Technique"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsFinal(attrHandler);

			let trainingPoints = attrHandler.parseInt(bonusTrainingVariable);
			let pp = attrHandler.parseInt(ppDefinition.getVariable());
			let xpNeeded = ppDefinition.formula.getValue(attrHandler);

			worker.setBuildStatsDraft(attrHandler);

			while (pp >= xpNeeded) {
				trainingPoints++;
				pp -= xpNeeded;
			}
			attrHandler.addUpdate(ppDefinition.getVariable(), pp);
			WuxConversionFlags.Write(attrHandler, "PP", pp);
			attrHandler.addUpdate(bonusTrainingVariable, trainingPoints);

			worker.updateBuildStats(attrHandler, ppDefinition.getVariable(), pp);
			worker.updateBuildStats(attrHandler, bonusTrainingVariable, trainingPoints);
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
	}

	updateTrainingPoints(attributeHandler) {
		let worker = this;
		attributeHandler.addMod(worker.attrMax);
		attributeHandler.addMod(worker.attrBuildDraft);
		attributeHandler.addMod(WuxDef.GetVariable("BonusTraining"));
		attributeHandler.addMod(WuxDef.GetVariable("Level"));

		let manager = new WuxWorkerBuildManager(["Technique"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			Debug.Log(`Updating ${worker.attrMax} to ${attributeHandler.parseInt(worker.attrMax)}`);

			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, worker.attrMax, attributeHandler.parseInt(worker.attrMax));
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
	}

	changeWorkerAttribute(attributeHandler, updatingAttr, newValue) {
		let worker = this;

		attributeHandler.addMod(worker.attrMax);
		attributeHandler.addMod(worker.attrBuildDraft);

		let manager = new WuxWorkerBuildManager(["Technique"]);
		manager.setupAttributeHandlerForPointUpdate(attributeHandler);

		attributeHandler.addGetAttrCallback(function (attrHandler) {
			worker.setBuildStatsDraft(attrHandler);
			worker.updateBuildStats(attrHandler, updatingAttr, newValue);
			worker.updatePoints(attrHandler);
			manager.setAttributeHandlerPoints(attrHandler);
		});
	}
}

class WuxJobWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Job");
	}

	setBuildStatsDraft(attributeHandler) {
		super.setBuildStatsDraft(attributeHandler);
		this.initializeData();
	}

	setBuildStatsFinal(attrHandler) {
		super.setBuildStatsFinal(attrHandler);
		this.initializeData();
	}

	initializeData() {

	}

	getStyles() {
		let styleData = [];
		this.iterateBuildStats(function (jobVariableData) {
			let style = WuxStyles.GetByVariableName(jobVariableData.name);
			let rank = jobVariableData.value;
			if (rank == "on" && style != undefined) {
				styleData.push({style: style, rank: 1});
			}
		});
		return styleData;
	}
}

class StyleWorkerBuildStat extends WorkerBuildStat {
	importJson(json) {
		super.importJson(json);
		this.group = json.group;
	}

	importSheets(dataArray) {
		let i = 0;
		this.name = "" + dataArray[i];
		i++;
		this.value = "" + dataArray[i];
		i++;
		this.group = "" + dataArray[i];
		i++;
	}

	createEmpty() {
		super.createEmpty();
		this.group = "";
	}
}

class StyleWorkerBuildStats extends WorkerBuildStats {
	constructor() {
		super();
	}

	// A learned style (group StyleSetGroup, keyed by its AutoFilter definition
	// name) costs 1 point and grants all of its techniques at rank 1. A technique
	// entry in group "Style" is a rank: each rank above 1 costs a point. Variants
	// (group: their base's name) and Basic techniques cost nothing. A style an
	// Awakening perk grants (value PerkValue) is free.
	getPointsTotal() {
		if (this.keys == undefined) {
			return 0;
		}
		let points = 0;
		for (let i = 0; i < this.keys.length; i++) {
			let val = this.values[this.keys[i]];
			if (val.group == StyleWorkerBuildStats.StyleSetGroup) {
				if (val.value != StyleWorkerBuildStats.PerkValue) points++;
				continue;
			}
			if (val.group != "Style") {
				continue;
			}
			let rank = val.value == "on" ? 1 : parseInt(val.value);
			points += isNaN(rank) ? 0 : Math.max(rank - 1, 0);
		}
		return points;
	}
}
StyleWorkerBuildStats.StyleSetGroup = "StyleSet";
// The value of a learned style's entry when an Awakening perk granted it (free).
StyleWorkerBuildStats.PerkValue = "perk";

class WuxStyleWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Technique");
		this.styledTechniqueData = {};
		this.basicTechniqueData = {};
	}
	
	setBuildStatsDraft(attributeHandler) {
		super.setBuildStatsDraft(attributeHandler);
		this.initializeData();
	}

	setBuildStatsFinal(attrHandler) {
		super.setBuildStatsFinal(attrHandler);
		this.initializeData();
	}

	initializeData() {
		let worker = this;
		this.styledTechniqueData = {};
		this.basicTechniqueData = {};
		this.learnedStyleKeys = [];

		// Learned styles first: every technique they grant starts at rank 1.
		this.iterateBuildStats(function (buildStat) {
			if (buildStat.group != StyleWorkerBuildStats.StyleSetGroup || !WuxStyleSets.IsStyleKey(buildStat.name)) {
				return;
			}
			worker.learnedStyleKeys.push(buildStat.name);
			WuxStyleSets.GetAllTechniques(buildStat.name).forEach(function (technique) {
				if (!worker.styledTechniqueData.hasOwnProperty(technique.name)) {
					worker.styledTechniqueData[technique.name] = {technique: technique, rank: 1};
				}
			});
		});

		this.iterateBuildStats(function (techniqueVariableData) {
			if (techniqueVariableData.group == StyleWorkerBuildStats.StyleSetGroup) {
				return;
			}
			// Entries in this build-stats blob are keyed inconsistently depending on how they
			// were written: rankTechnique() (Worker-Actions.js) stores by attribute variable
			// name, while learning a style (TechniqueInspectionPopup.performAddItem in
			// Worker-InspectPopup.js) stores by the technique's plain display name. Try both.
			let technique = WuxTechs.GetByVariableName(techniqueVariableData.name);
			if (technique == undefined) {
				technique = WuxTechs.Get(techniqueVariableData.name);
			}
			if (technique == undefined) {
				return;
			}
			let rank = parseInt(techniqueVariableData.value);
			if (isNaN(rank)) {
				rank = 1;
			}
			if (technique.techSet == "Basic") {
				worker.basicTechniqueData[technique.name] = {technique: technique, rank: rank};
				return;
			}
			// A style technique's entry only sets the rank of one a learned style
			// grants; on its own it no longer teaches the technique. Other entries
			// (job or perk technique ranks) work as before.
			if (techniqueVariableData.group == "Style" && !worker.styledTechniqueData.hasOwnProperty(technique.name)) {
				return;
			}
			if (rank > 0) {
				worker.styledTechniqueData[technique.name] = {technique: technique, rank: rank};
			}
		});
	}

	getLearnedStyleKeys() {
		return this.learnedStyleKeys != undefined ? this.learnedStyleKeys : [];
	}

	// fromPerk: an Awakening perk grants the style, so it costs no style point.
	addLearnedStyle(attributeHandler, styleKey, fromPerk) {
		this.updateBuildStats(attributeHandler, styleKey, {value: fromPerk ? StyleWorkerBuildStats.PerkValue : 1, group: StyleWorkerBuildStats.StyleSetGroup});
	}

	isPerkStyle(styleKey) {
		let entry = this.buildStats.values != undefined ? this.buildStats.values[styleKey] : undefined;
		return entry != undefined && entry.group == StyleWorkerBuildStats.StyleSetGroup && entry.value == StyleWorkerBuildStats.PerkValue;
	}

	// Takes a style off the build: its own entry and the ranks of its techniques
	// (stored under each technique's variable name, or its plain name).
	removeLearnedStyle(styleKey) {
		let worker = this;
		worker.removeBuildStat(styleKey);
		WuxStyleSets.GetAllTechniques(styleKey).forEach(function (technique) {
			worker.removeBuildStat(technique.name);
			worker.removeBuildStat(technique.createDefinition(WuxDef.Get("Technique")).getVariable());
		});
	}

	setBuildStats(buildStatVersion, attributeHandler) {
		this.buildStats = new StyleWorkerBuildStats();
		this.buildStats.import(attributeHandler.parseJSON(buildStatVersion));
	}

	addBuildStat(attributeHandler, updatingAttr, newValue) {
		let workerBuildStat = new StyleWorkerBuildStat([updatingAttr, newValue.value, newValue.group]);
		this.buildStats.add(updatingAttr, workerBuildStat);
	}

	changeWorkerAttribute(attributeHandler, updatingAttr, value, group) {
		let newValue = {value: value, group: group};
		super.changeWorkerAttribute(attributeHandler, updatingAttr, newValue);
	}

	getBuildVariables() {
		return WuxTechs.GetKeys().concat(WuxStyleSets.GetAll().map(style => style.key));
	}
	
	getTechniques() {
		let techniques = [];
		for (let key in this.styledTechniqueData) {
			techniques.push(this.styledTechniqueData[key].technique);
		}
		return techniques;
	}

	getAllStyleTechniqueData() {
		return this.styledTechniqueData;
	}

	getAllBasicTechniqueData() {
		return this.basicTechniqueData;
	}

	getTechniqueData(techniqueName) {
		// Rank is shared across variants and always stored under the base technique's
		// name - a true variant must always defer to its root's entry, checked before
		// any direct match. Otherwise a variant that ever got ranked independently
		// before rank-sharing existed would keep reading its own stale entry forever,
		// since a direct match would always win over falling back to the root.
		let technique = WuxTechs.Get(techniqueName);
		if (technique != undefined) {
			let rootName = technique.getRootName();
			if (rootName != techniqueName) {
				return this.getTechniqueData(rootName);
			}
		}
		if (this.styledTechniqueData.hasOwnProperty(techniqueName)) {
			return this.styledTechniqueData[techniqueName];
		}
		if (this.basicTechniqueData.hasOwnProperty(techniqueName)) {
			return this.basicTechniqueData[techniqueName];
		}
		return undefined;
	}

	getStyles() {
		let techniques = [];
		for (let key in this.styledTechniqueData) {
			let technique = this.styledTechniqueData[key].technique;
			if (technique.techSet == "Style") {
				techniques.push(this.styledTechniqueData[key].technique);
			}
		}
		return techniques;
	}
}

class WuxAttributeWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Attribute");
	}

	getSpentPoints() {
		return this.getPointsTotal();
	}

	updatePoints(attributeHandler, perkCost) {
		let buildPoints = this.getPointsTotal();
		let buildPointsMax = attributeHandler.parseInt(this.attrMax);

		attributeHandler.addUpdate(this.definition.getVariable(), buildPointsMax - buildPoints);
		attributeHandler.addUpdate(this.definition.getVariable(WuxDef._error), buildPoints == buildPointsMax ? "0" : buildPoints < buildPointsMax ? "1" : "-1");
	}

	getPointsTotal() {
		let points = 0;
		let hasSubtracted = false;
		if (this.buildStats.keys == undefined) {
			return points;
		}
		for (let i = 0; i < this.buildStats.keys.length; i++) {
			if (this.buildStats.values[this.buildStats.keys[i]].value == "on") {
				points++;
			} else {
				let value = parseInt(this.buildStats.values[this.buildStats.keys[i]].value);
				if (!isNaN(value)) {
					if (value >= 0) {
						points += value;
					} else if (!hasSubtracted) {
						hasSubtracted = true;
						points += value;
					}

				}
			}
		}
		return points;
	}
}

class WuxPerkWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Perk");
	}

	changeWorkerAttribute(attributeHandler, updatingAttr, rank, perkCost) {
		// Write the computed stat value (rank × increase) to the perk's variable
		attributeHandler.addUpdate(updatingAttr, rank);
		// Track rank × cost in build stats so perk point totals stay accurate
		super.changeWorkerAttribute(attributeHandler, updatingAttr, rank * perkCost);
	}

	getSpentPoints() {
		return this.getPointsTotal();
	}

	changeCostOnly(attributeHandler, updatingAttr, cost) {
		super.changeWorkerAttribute(attributeHandler, updatingAttr, cost);
	}

	// Only heroic characters gain Perk Points; anyone else has none to spend.
	// (WorkerAttributeHandler always reads Title_IsPlayer alongside other mods.)
	setPointsMax(attributeHandler) {
		if (!WuxTrainingPool.IsHeroic(attributeHandler)) {
			attributeHandler.addUpdate(this.attrMax, 0);
			return;
		}
		super.setPointsMax(attributeHandler);
	}

	updatePoints(attributeHandler) {
		let buildPoints = this.getPointsTotal();
		let buildPointsMax = attributeHandler.parseInt(this.attrMax);

		attributeHandler.addUpdate(this.definition.getVariable(), buildPointsMax - buildPoints);
		attributeHandler.addUpdate(this.definition.getVariable(WuxDef._error), buildPoints == buildPointsMax ? "0" : buildPoints < buildPointsMax ? "1" : "-1");
	}

	getPointsTotal() {
		let points = 0;
		if (this.buildStats.keys == undefined) {
			return points;
		}
		for (let i = 0; i < this.buildStats.keys.length; i++) {
			let val = this.buildStats.values[this.buildStats.keys[i]].value;
			points += isNaN(parseInt(val)) ? 0 : parseInt(val);
		}
		return points;
	}

	getBuildVariables() {
		let variables = [];
		WuxPerks.Iterate(function (perk) {
			variables.push(new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable());
		});
		return variables;
	}

	setBuildStatVariables(attributeHandler) {
		this.buildStats.iterate(function (buildStat) {
			let perk = WuxPerks.GetByVariableName(buildStat.name);
			if (perk && perk.group === "Branch Perks") {
				attributeHandler.addUpdate(buildStat.name, parseInt(buildStat.value) > 0 ? "on" : "0");
			} else {
				attributeHandler.addUpdate(buildStat.name, buildStat.value);
			}
		});
	}

	getBoostTechniques() {
		let techniques = [];
		this.iterateBuildStats(function (techniqueVariableData) {
			let technique = WuxTechs.GetByVariableName(techniqueVariableData.name);
			if (technique == undefined) {
				return;
			}
			if (technique.forms.includes("Permanent")) {
				return;
			}
			let rank = techniqueVariableData.value;
			if (rank != "0") {
				techniques.push(technique);
			}
		});
		return techniques;
	}

	getPermanentTechniques() {
		let techniques = [];
		this.iterateBuildStats(function (techniqueVariableData) {
			let technique = WuxTechs.GetByVariableName(techniqueVariableData.name);
			if (technique == undefined) {
				return;
			}
			if (!technique.forms.includes("Permanent")) {
				return;
			}
			let rank = techniqueVariableData.value;
			if (rank != "0") {
				techniques.push(technique);
			}
		});
		return techniques;
	}

	getPerkTechniques() {
		let techniques = [];
		this.iterateBuildStats(function (perkVariableData) {
			let perk = WuxPerks.GetByVariableName(perkVariableData.name);
			if (perk == undefined) return;
			if (perk.group !== "Perk Technique") return;
			if (perkVariableData.value == "0" || perkVariableData.value == 0) return;
			// Its Techniques (";" between them), or the one named like it
			// (WuxWorkerPerks.GetPerkTechniqueNames).
			let names = (perk.techniques || "").split(";").map(name => name.trim()).filter(name => name !== "");
			(names.length > 0 ? names : [perk.name]).forEach(name => {
				let technique = WuxTechs.Get(name);
				if (technique != undefined) techniques.push(technique);
			});
		});
		return techniques;
	}
}

class WuxSkillWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Skill");
	}

	cleanBuildStats() {
		this.removeUnrankedExpertises();
		super.cleanBuildStats();
	}

	updatePoints(attributeHandler) {
		this.removeUnrankedExpertises();
		super.updatePoints(attributeHandler);
	}

	removeUnrankedExpertises() {
		let i = 0;
		while (i < this.buildStats.keys.length) {
			let key = this.buildStats.keys[i];
			if (key == undefined) {
				return;
			}
			if (key.endsWith(WuxDef._expertise)) {
				// this might be a key we need to delete. Search for the base form of the key
				let baseSkillRank = key.split(WuxDef._expertise)[0] + WuxDef._rank;
				if (!this.buildStats.keys.includes(baseSkillRank) || this.buildStats.values[baseSkillRank].value == "0") {
					this.buildStats.keys.splice(i, 1);
					delete this.buildStats.values[key];
				}
				else {
					i++;
				}
			}
			else {
				i++;
			}
		}
	}
}

// Knowledge with its Language Point: every character has one point that only a language
// can use, spent before anything else. Every other language, and all lore, spends
// Knowledge points, then Training Points (WuxTrainingPool).
// Writes knw_lang (Language Points left), knw_langmax and knw_langerror ("1" left,
// "0" used) for the Language page's Language Pt counter.
class WuxKnowledgeWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Knowledge");
	}

	// Learned languages in the build: their rank entries ("on").
	getLearnedLanguageCount() {
		let languageVariables = new Set(WuxDef.Filter(new DatabaseFilterData("group", "Language"))
			.map(definition => definition.getVariable(WuxDef._rank).toLowerCase()));
		let count = 0;
		this.iterateBuildStats(function (buildStat) {
			if (buildStat.value == "on" && languageVariables.has(String(buildStat.name).toLowerCase())) {
				count++;
			}
		});
		return count;
	}

	getLanguagePointUse() {
		return Math.min(WuxKnowledgeWorkerBuild.LanguagePoints, this.getLearnedLanguageCount());
	}

	getSpentPoints() {
		return super.getSpentPoints() - this.getLanguagePointUse();
	}

	updatePoints(attributeHandler) {
		let used = this.getLanguagePointUse();
		attributeHandler.addUpdate(this.definition.getVariable("_lang"), WuxKnowledgeWorkerBuild.LanguagePoints - used);
		attributeHandler.addUpdate(this.definition.getVariable("_langmax"), WuxKnowledgeWorkerBuild.LanguagePoints);
		attributeHandler.addUpdate(this.definition.getVariable("_langerror"), used < WuxKnowledgeWorkerBuild.LanguagePoints ? "1" : "0");
		super.updatePoints(attributeHandler);
	}
}
WuxKnowledgeWorkerBuild.LanguagePoints = 1;

class WuxLoreWorkerBuild extends WuxWorkerBuild {
	constructor() {
		super("Lore");
	}
}

class DatabaseItemAttributeHandler {
	constructor(attrHandler, baseDefinitionName, baseSuffix) {
		this.attrHandler = attrHandler;
		this.baseDefinitionName = baseDefinitionName;
		this.baseDefinition = baseDefinitionName != undefined ? WuxDef.Get(baseDefinitionName) : undefined;
		this.baseSuffix = baseSuffix;
		this.repeater = undefined;
		this.id = "";
	}
	
	setRepeaterData(repeater, id) {
		this.repeater = repeater;
		this.id = id != undefined ? id : "";
	}
	
	setBaseSuffix(baseSuffix) {
		this.baseSuffix = baseSuffix;
	}
	
	setId (id) {
		this.id = id;
	}

	getVariable (key, suffix) {
		let output = WuxDef.GetVariable(key, suffix, this.baseSuffix);
		if (this.baseDefinition != undefined) {
			output = this.baseDefinition.getVariable(`-${output}`);
		}
		if (this.repeater != undefined) {
			output = this.repeater.getFieldName(this.id, output);
		}
		return output;
	};

	getVariableWithoutBase (key, suffix) {
		let output = WuxDef.GetVariable(key, suffix);
		if (this.repeater != undefined) {
			output = this.repeater.getFieldName(this.id, output);
		}
		return output;
	};
	
	clearDefinition (baseAttribute, index) {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable(baseAttribute, index), 0);
		for (let i = 0; i < 4; i++) {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable(baseAttribute, `${index}desc${i}`), 0);
		}
	};
	addDefinitions (definitionData, prefix, descriptionMaxIndex) {
		for (let i = 0; i < definitionData.length; i++) {
			let definition = definitionData[i];
			if (definition == undefined) {
				continue;
			}
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId, 
			`${prefix}${i}`, definition.getTitle());

			for (let j = 0; j < definition.descriptions.length; j++) {
				if (j <= descriptionMaxIndex) {
					this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId, 
			`${prefix}${i}desc${j}`, definition.descriptions[j]);
				} else {
					this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId, 
			`${prefix}${i}desc${descriptionMaxIndex}`, definition.descriptions[j]);
				}
			}
		}
	};
}

class TechniqueDataAttributeHandler extends DatabaseItemAttributeHandler {

	// characterAttributeHandler (optional): only the FormeTechniques repeater
	// (Worker-Actions.js) passes this - when supplied, effect formula text
	// shows the computed value (e.g. "8", see FormulaData.getCharacterDisplayString)
	// instead of the generic "[Potency]" bracket text every
	// other technique display (catalog, learned styles, perks, custom
	// techniques) keeps showing, since they never pass it. Threaded straight
	// into TechniqueDisplayData (WAPI-Database.js), whose setEffects builds
	// both the card's own effect text AND the roll template embedded in the
	// "Use" button below from the exact same displayData instance, so both
	// pick up the character-aware text from this one change.
	setTechniqueInfo (technique, setUse, variantOptions, characterAttributeHandler) {
		this.clearTechniqueInfo();
		let displayData = new TechniqueDisplayData(technique, undefined, characterAttributeHandler);

		this.setTechniqueHeaderInfo(technique, displayData);
		this.setTechniqueVariants(technique, variantOptions);
		this.setTechniqueEffectsInfo(technique, displayData);

		if (setUse) {
			// The Use roll template reads stats when it is rolled ("[[@{potency}+2]]") rather
			// than carrying the values baked into the row text above, so what gets posted is
			// current even before the row itself is rebuilt. Object.create keeps every value
			// and method of characterAttributeHandler, only marking it for references - see
			// FormulaData.getCharacterDisplayString.
			let useDisplayData = displayData;
			if (characterAttributeHandler != undefined) {
				let referenceAttributeHandler = Object.create(characterAttributeHandler);
				referenceAttributeHandler.useAttributeReferences = true;
				// A fresh copy of the technique: building displayData above replaced the
				// enhanced effects' own dice and formula with the per-rank increase, so a
				// second reading of the same copy would post that increase as the damage.
				let useTechnique = WuxTechs.Get(technique.name);
				useTechnique.setRank(technique.rank);
				useDisplayData = new TechniqueDisplayData(useTechnique, undefined, referenceAttributeHandler);
			}
			this.setTechniqueUseRollTemplate(technique, useDisplayData);
		}
	}
	// Entry point for the technique catalog (Worker-InspectPopup.js's
	// TechniqueInspectPopupAttributeHandler.setInventoryItemData and
	// swapCatalogTechniqueVariant) - layers the select section on top of the same
	// technique info every other context uses, without touching setTechniqueInfo
	// itself so the live Actions tab is unaffected. variantOptions is passed
	// straight through to setTechniqueInfo's own variant list rebuild - used by
	// swapCatalogTechniqueVariant with {excludeCurrent: true} so the variant just
	// swapped to drops out of its own button row. canSelect is whether the select
	// button should be shown for this row at all (see setTechniqueRequirement).
	setTechniqueCatalogInfo(technique, variantOptions, canSelect) {
		this.setTechniqueInfo(technique, false, variantOptions);
		this.setTechniqueRequirement(canSelect);
	}
	// In the catalog (the Actions page's rows use it for setUnusableReason),
	// TechRequirement is a field of its own (not part of the shared
	// clearTechniqueInfo reset, since that would touch the live Actions tab too) -
	// always written fresh here, so no separate clear step is needed. Its base
	// slot carries a row-scoped "can select" flag (not requirement text - that's
	// no longer shown per-card, see printCatalogRequirementSection, WuxGS-Base.js)
	// because Popup_InspectShowAdd can't be read directly from inside a repeating
	// section's HTML (Roll20 silently rescopes any field name referenced inside a
	// <fieldset class="repeating_x"> to a per-row attribute, even ones meant to be
	// global), so the caller (which CAN read it normally, outside any HTML
	// binding) computes and passes it in instead. The max slot remains the select
	// button's click target, same base+max pairing convention used by every other
	// paired Tech* field.
	setTechniqueRequirement(canSelect) {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRequirement"), canSelect ? "1" : "0");
		// Select button click target - reset so a reused/regenerated row doesn't
		// carry over a stale selection from a previous technique.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRequirement", WuxDef._max), "0");
	}
	// Up to 6 variant slots (5 elements + Neutral) are packed two-per-attribute using
	// base+max, so only the single "TechVariant" definition is needed: pair 0 is the
	// plain attribute, pairs 1/2 use "1"/"2" as an extra suffix ahead of _max. Pair 3
	// (base only, no max) is a shared click trigger - each button submits its own slot
	// index (0-5) there, since a checkbox click would otherwise overwrite a display slot.
	getVariantFieldName(slotIndex) {
		let pairIndex = Math.floor(slotIndex / 2);
		let pairSuffix = pairIndex == 0 ? "" : `${pairIndex}`;
		return slotIndex % 2 == 1
			? this.getVariable("TechVariant", `${pairSuffix}${WuxDef._max}`)
			: this.getVariable("TechVariant", pairSuffix);
	}
	getVariantSelectFieldName() {
		return this.getVariable("TechVariant", "3");
	}
	// variantOptions (only passed by the FormeTechniques repeater's own callers - see
	// Worker-Actions.js - so other contexts like the Inspect Popup keep showing every
	// variant unfiltered):
	//   excludeCurrent        - drop the technique currently on display from its own button row.
	//   userAffinities        - drop variants the character can't use for lacking the affinity.
	//   precomputedCandidates - the technique's sibling variants, if the caller already
	//                           fetched them (WuxTechs.Filter(style=technique.name)) a
	//                           moment ago and doesn't want this method re-fetching an
	//                           identical result (see TechniqueInspectionPopup.open's
	//                           variantsByName, Worker-InspectPopup.js). Only used when
	//                           technique is already its own root - WuxTechs.Get/Filter
	//                           never cache, so every call reconstructs fresh objects.
	setTechniqueVariants(technique, variantOptions) {
		// Fixed per-element slot index rather than packing candidates sequentially from
		// 0: with only 2 members in a family, "the other one" would always land in slot
		// 0 regardless of which is currently active, so toggling back and forth submits
		// the same index twice in a row - Roll20 only fires change on an actual value
		// transition, so the second click would silently do nothing. A stable index per
		// element means switching either direction always changes the click field's value.
		let elementSlotIndex = {"Neutral": 0, "Wood": 1, "Fire": 2, "Earth": 3, "Metal": 4, "Water": 5};
		// Each slot holds "ElementName:TechniqueName" - the display builder's CSS reads
		// the ElementName prefix to pick the button's icon, and clicking a button reads
		// the TechniqueName half to switch which variant is being displayed. The slots
		// always represent the base technique plus every one of its sibling variants,
		// regardless of which of them is the one currently on display. excludeCurrent
		// is deliberately NOT applied here (see below, after slots are built) -
		// filtering the candidate pool before computing slots let Stage2/Stage3's
		// dynamic "first free slot" placement land on a different index depending on
		// which technique was excluded, so the same technique pair could end up
		// sharing an index from one viewing direction but not the other. Roll20 only
		// fires a change event when a button's submitted index actually differs from
		// the field's current value, so a coincidental index match made that
		// direction's click silently do nothing.
		let rootName = technique.getRootName();
		// technique is already the object WuxTechs.Get(rootName) would reconstruct
		// whenever it's already its own root (the common case for base styles) -
		// WuxTechs.Get/Filter never cache, so reusing the instance already in hand
		// avoids rebuilding an identical TechniqueData for no reason.
		let root = rootName === technique.name ? technique : WuxTechs.Get(rootName);
		let candidates = (variantOptions?.precomputedCandidates != undefined && rootName === technique.name)
			? [root].concat(variantOptions.precomputedCandidates)
			: [root].concat(WuxTechs.Filter(new DatabaseFilterData("style", rootName)));
		if (variantOptions?.userAffinities != undefined) {
			candidates = candidates.filter(tech => tech.hasRequiredAffinity(variantOptions.userAffinities));
		}
		let slots = [0, 0, 0, 0, 0, 0];
		// A variant with no affinity, or with more than one element, doesn't get
		// a single element's icon - only one candidate can occupy the actual
		// Neutral slot (the root always claims it, see below), and a multi-element
		// variant would otherwise show up under every one of its elements' slots
		// at once instead of once. Either case is queued here and placed into a
		// leftover slot afterward as Stage2, then Stage3 (WCSS-Specialized.css
		// renders these as a progressively darker Neutral icon with a "II"/"III"
		// badge) rather than setting an element icon per affinity part.
		let universalCandidates = [];
		candidates.forEach(tech => {
			// The root's own affinity states what's required to USE it, not which
			// slot it occupies as a variant - some root techniques list every
			// element to mean "usable with any of them" (not 5 separate variant
			// forms), which would otherwise fill every element slot with the root
			// itself. The root always represents the neutral/base slot in the
			// switcher regardless of its own affinity requirement.
			if (tech.name == rootName) {
				slots[elementSlotIndex["Neutral"]] = `Neutral:${tech.name}`;
				return;
			}
			let affinityParts = tech.getAffinityParts();
			let isUniversal = affinityParts.length !== 1 || affinityParts[0] === "Neutral";
			if (isUniversal) {
				universalCandidates.push(tech);
				return;
			}
			affinityParts.forEach(part => {
				slots[elementSlotIndex[part]] = `${part}:${tech.name}`;
			});
		});
		let stageNames = ["Stage2", "Stage3"];
		let stageIndex = 0;
		for (let i = 0; i < slots.length && stageIndex < universalCandidates.length && stageIndex < stageNames.length; i++) {
			if (slots[i] === 0) {
				slots[i] = `${stageNames[stageIndex]}:${universalCandidates[stageIndex].name}`;
				stageIndex++;
			}
		}

		// Now that every OTHER slot's position is settled, drop the technique
		// already on display from its own slot (see the comment above candidates)
		// without disturbing where anything else landed.
		if (variantOptions?.excludeCurrent) {
			let currentIndex = slots.findIndex(slot => slot !== 0 && slot.substring(slot.indexOf(":") + 1) == technique.name);
			if (currentIndex !== -1) {
				slots[currentIndex] = 0;
			}
		}

		for (let i = 0; i < 6; i++) {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariantFieldName(i), slots[i]);
		}
	}
	setTechniqueHeaderInfo(technique, displayData) {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTrueName"), technique.name);
		// Previously-unused definition - WuxTechs.Get(name) always returns a fresh
		// TechniqueData at rank 0 (WJS-TechDef.js's base data), never the
		// character's actual current rank, since rank is purely a runtime
		// technique.setRank() applied on top. Anything that needs the technique's
		// real rank from a fresh lookup (Worker-Actions.js's
		// getEffectExplanationEntries, re-deriving effect formulas to explain
		// referenced stats like Potency) has to read it back from here and apply
		// it via setRank() itself - without it, rank-gated enhancement formula
		// terms (TechniqueEffect.getEffects()'s enhancing-effect merge) never
		// get applied, silently dropping any stat that only enters the formula
		// through that merge.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRank"), technique.rank);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName"), displayData.name);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechAffinity"), technique.getSingleElement());
		// Version is piggybacked onto TechName's max slot instead of its own attribute,
		// to cut down the variable count per repeater row (same trick as TechEnCost/Will above).
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName", WuxDef._max), technique.version);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechActionName"), displayData.actionName);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechActionName", WuxDef._max), displayData.getActionsDescriptions("\n"));
		// The card's action chip (the type alone - TechDisplayType, since TechActionType
		// holds the row's visibility flag and stat signature) and limit chip; the range
		// note is piggybacked onto TechLimit's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechDisplayType"), displayData.actionLabel);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechLimit"), displayData.limits == "" ? 0 : displayData.limits);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechLimit", WuxDef._max), displayData.rangeNote == "" ? 0 : displayData.rangeNote);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechEnCost"), displayData.enCost);
		// Will cost is piggybacked onto TechEnCost's max slot (Roll20 allocates a max value
		// for every attribute regardless of whether it's used) instead of its own attribute,
		// to cut down the variable count per repeater row.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechEnCost", WuxDef._max), displayData.willCost);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTargetType"), displayData.targetType);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTargetType", WuxDef._max), displayData.getTargetDescriptions("\n"));
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRange"), displayData.range);
		if (displayData.trigger != "") {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRange", WuxDef._max), displayData.trigger);
		}
		if (displayData.traits != "") {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechTraits"), displayData.traits);
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechTraits", WuxDef._max), displayData.getTraitsDescriptions("\n"));
		}
	}
	setTechniqueEffectsInfo(technique, displayData) {
		if (displayData.flavorText != "") {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechFlavorText"), displayData.flavorText);
		}
		if (displayData.coreEffect != "") {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechCoreEffect"), displayData.getCoreEffects("\n"));
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechCoreEffect", WuxDef._max), displayData.getCoreEffectTooltips("\n"));
		}
		if (displayData.isOnEnter) {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechOnEnter"), "1");
		}
		if (displayData.checkEffect != "") {
			// Check title text is piggybacked onto TechCoreDefense's max slot -
			// the flag input (TechniqueRepeaterDisplayBuilder.printCheckEffects,
			// WuxGS-FeatureDisplayBuilder.js) binds to this same slot for styling
			// instead of TechCoreDefense's base slot needing its own write.
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechCoreDefense", WuxDef._max), displayData.checkType);
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechCheckEffect"), displayData.getCheckEffects("\n"));
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechCheckEffect", WuxDef._max), displayData.getCheckEffectTooltips("\n"));
		}
		if (displayData.endEffectDesc != "") {
			// End effect text is piggybacked onto TechFlavorText's max slot.
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechFlavorText", WuxDef._max), displayData.endEffectDesc);
		}
		if (displayData.willBreakEffect != "") {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechWillBreakEffect"), displayData.getWillBreakEffects("\n"));
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechWillBreakEffect", WuxDef._max), displayData.getWillBreakEffectTooltips("\n"));
		}
		if (displayData.enhanceEffect != "") {
			// Enhance effect text is piggybacked onto TechOnEnter's max slot.
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable("TechOnEnter", WuxDef._max), displayData.getEnhanceEffects("\n"));
			this.setTechniqueRankButtons(technique);
		}
	}
	setTechniqueRankButtons(technique) {
		let cr = this.attrHandler.parseInt(WuxDef.GetVariable("CR"), 1);
		// Enabled flags are piggybacked onto the rank buttons' own max slots.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRankUp", WuxDef._max), (technique.rank < technique.getMaxRank(cr) ? "1" : "0"));
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRankDown", WuxDef._max), (technique.rank > 1 ? "1" : "0"));
	}
	setTechniqueUseRollTemplate(technique, displayData) {
		displayData.displayname = `@{${WuxDef.GetVariable("DisplayName")}}`;
		displayData.technique.displayname = displayData.displayname;

		if (this.attrHandler.parseString(WuxDef.GetVariable("FullName")) == "GenericOverride") {
			displayData.sheetname = `@{target|Pick a token|token_id}`;
			Debug.Log(`Setting ${displayData.name} sheetname to the generic override`);
		}
		else {
			displayData.sheetname = `@{${WuxDef.GetVariable("SheetName")}}`;
		}

		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId, 
			this.getVariableWithoutBase("Action_Use"), displayData.getRollTemplate(true));
	}
	// The fields (without a repeating row prefix) a full rebuild of a row writes:
	// everything clearTechniqueInfo resets plus the Use roll template. Reading these
	// before a rebuild lets WorkerAttributeHandler.run skip the unchanged ones.
	getRowDisplayFieldNames() {
		let names = new Set();
		let capture = { addRepeatingSectionRowUpdate(definitionId, attribute) { names.add(attribute); } };
		let fieldNameHandler = new TechniqueDataAttributeHandler(capture, this.baseDefinitionName, this.baseSuffix);
		fieldNameHandler.clearTechniqueInfo();
		names.add(fieldNameHandler.getVariableWithoutBase("Action_Use"));
		return [...names];
	}
	clearTechniqueInfo () {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTrueName"), 0);
		// Display-type header flag is piggybacked onto TechTrueName's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTrueName", WuxDef._max), "0");
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRank"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechAffinity"), "0");
		// Version is piggybacked onto TechName's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName", WuxDef._max), "");
		for (let i = 0; i < 6; i++) {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariantFieldName(i), 0);
		}
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechActionName"), "");
		// Action tooltip is piggybacked onto TechActionName's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechActionName", WuxDef._max), "");
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechDisplayType"), "");
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechLimit"), 0);
		// Range note is piggybacked onto TechLimit's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechLimit", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechEnCost"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechEnCost", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTargetType"), 0);
		// Target description is piggybacked onto TechTargetType's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTargetType", WuxDef._max), "");
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRange"), 0);
		// Trigger text is piggybacked onto TechRange's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRange", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTraits"), 0);
		// Traits description is piggybacked onto TechTraits's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTraits", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechFlavorText"), 0);
		// End effect text is piggybacked onto TechFlavorText's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechFlavorText", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechCoreEffect"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechCoreEffect", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechOnEnter"), 0);
		// Enhance effect text is piggybacked onto TechOnEnter's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechOnEnter", WuxDef._max), 0);
		// Check title text is piggybacked onto TechCoreDefense's max slot.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechCoreDefense", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechCheckEffect"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechCheckEffect", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechWillBreakEffect"), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechWillBreakEffect", WuxDef._max), 0);
		// Rank up/down enabled flags are piggybacked onto the rank buttons' own max slots.
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRankUp", WuxDef._max), 0);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRankDown", WuxDef._max), 0);
		// Explicitly reset every More Info button's own trigger (Worker-Actions.js's
		// openTechniqueMoreInfo reads these same six) on every row rebuild - Roll20
		// can fire a repeating row's OTHER change listeners when the row is
		// rewritten, even for attributes this rebuild never otherwise touches, so a
		// trigger left holding a stale "on" from an earlier click (or never
		// explicitly written at all) can get re-reported and pop the Manual back
		// open on an unrelated rank change or variant swap. Writing "0" here every
		// time means that re-fire (if it happens) reports newValue "0", which fails
		// openTechniqueMoreInfo's own "on" check instead of passing it.
		["TechActionName", "TechTargetType", "TechTraits", "TechCoreEffect", "TechCheckEffect", "TechWillBreakEffect"].forEach((attribute) => {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				this.getVariable(attribute, WuxDef._moreinfo), "0");
		});
	}
	setHeaderInfo(headerKey, headerText) {
		this.clearTechniqueInfo();
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTrueName"), headerKey);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechTrueName", WuxDef._max), "1");
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName"), headerText);
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechName", WuxDef._max), "1.0");
	}
	
	calcAndSetVisibility(affinities, maxTier, cr) {
		let tier = this.attrHandler.parseInt(this.getVariable("TechTier"));
		if (cr == undefined) {
			cr = this.attrHandler.parseInt(WuxDef.GetVariable("CR"));
		}
		
		if (tier > cr || tier > maxTier) {
			this.setVisibilityAttribute(false);
			return false;
		}

		let affinity = this.attrHandler.parseString(this.getVariable("TechAffinity"));
		if (affinity.includes(";")) {
			let affinityParts = affinity.split(";").map(s => s.trim());
			if (affinity != "" && !affinityParts.some(part => affinities.includes(part))) {
				
				this.setVisibilityAttribute(false);
				return false;
			}
		}
		else if (affinity != "" && !affinities.includes(affinity)) {
			this.setVisibilityAttribute(false);
			return false;
		}
		this.setVisibilityAttribute(true);
		return true;
	}
	// source (optional, the Actions page's rows): what grants the technique - "Job",
	// "Style", "Perk", "Gear", or several separated by spaces - stored in place of "1"
	// so the source filters can pick rows by it in the stylesheet alone.
	setVisibilityAttribute (isVisible, source) {
		// IsVisible is piggybacked onto TechActionType's max slot.
		let fieldName = this.getVariable("TechActionType", WuxDef._max);
		let visibilityValue = isVisible ? (source || "1") : "0";
		if (this.repeater == undefined) {
			this.attrHandler.addUpdate(fieldName, visibilityValue);
		}
		else {
			this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
				fieldName, visibilityValue);
		}
	}
	// The Actions page's rows: why the character can't use the technique now, "" when they
	// can. Shown as a warning on the card, which then has no Use button. In TechRequirement's
	// base slot (the catalog's own rows keep their "can select" flag there instead).
	setUnusableReason(reason) {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechRequirement"), reason || "0");
	}
	getTechniqueName() {
		return this.attrHandler.parseString(this.getVariable("TechTrueName"));
	}
	getTechniqueVersion() {
		let version = this.attrHandler.parseString(this.getVariable("TechName", WuxDef._max), "undefined");
		if (version == "undefined") {
			return undefined;
		}
		return version;
	}
	// Piggybacked onto TechActionType's own base slot - unused now that the
	// action-type badge's styling flag reads TechActionName directly instead
	// (printActionType, WuxGS-FeatureDisplayBuilder.js; TechActionType's max
	// slot is still the row's own IsVisible flag, untouched by this).
	// Remembers what a FormeTechniques row's character-aware text was last built
	// from (display version plus the stat values it shows - see Worker-Actions.js
	// getCharacterStatSignature), so updateRepeaterTechniqueDisplayInfo can rebuild
	// the row when any of those change, not just the technique's own data version.
	// Rows built before this held the CR alone here, which never matches, so they
	// rebuild once.
	getStatSignature() {
		let signature = this.attrHandler.parseString(this.getVariable("TechActionType"), "undefined");
		if (signature == "undefined") {
			return undefined;
		}
		return signature;
	}
	setStatSignature(signature) {
		this.attrHandler.addRepeatingSectionRowUpdate(this.repeater?.definitionId,
			this.getVariable("TechActionType"), signature);
	}
}

class ItemDataAttributeHandler extends DatabaseItemAttributeHandler {

	setItemInfo (item) {
		this.clearItemInfo();
		this.setSharedItemInfo(item);

		// set the technique info
		let techData = new TechniqueDataAttributeHandler(this.attrHandler, this.baseDefinitionName, this.baseSuffix);
		techData.setRepeaterData(this.repeater, this.id);
		if (item.itemType == "UsableItem" && item.hasTechnique) {
			techData.setTechniqueInfo(item.technique);
		} else {
			techData.clearTechniqueInfo();
		}
	}
	// Same item-field population as setItemInfo, but skips its internal
	// technique write entirely - for callers (ItemInspectPopupAttributeHandler.
	// setInventoryItemData, Worker-InspectPopup.js) that populate the technique
	// block themselves via their own TechniqueDataAttributeHandler call right
	// after, with excludeCurrent/userAffinities options setItemInfo's internal
	// call never passes. Without this, every technique-bearing item paid for
	// the full technique computation (header/effects writes plus a
	// WuxTechs.Filter() variant lookup) TWICE per row - once here, unfiltered
	// and immediately discarded, then again correctly by the caller.
	setItemInfoWithoutTechnique (item) {
		this.clearItemInfo();
		this.setSharedItemInfo(item);
	}
	// Goods have no technique, so no technique fields are written. (This used to
	// clear 40 un-prefixed, sheet-wide Tech* attributes that nothing displays.)
	setGoodsInfo (item) {
		this.clearItemInfo();
		this.setSharedItemInfo(item);
		this.attrHandler.addUpdate(this.getVariable("ItemPerFive"), "on");
	}
	setSharedItemInfo (item) {
		let displayData = new ItemDisplayData(item);

		this.attrHandler.addUpdate(this.getVariable("ItemName"), displayData.name);
		// Group alone for the card's chip; category (Type cell) piggybacked onto its max slot.
		this.attrHandler.addUpdate(this.getVariable("ItemGroup"), displayData.groupName);
		this.attrHandler.addUpdate(this.getVariable("ItemGroup", WuxDef._max), displayData.category != "" && displayData.category != undefined ? displayData.category : 0);
		this.attrHandler.addUpdate(this.getVariable("ItemBulk"), displayData.bulk);
		this.attrHandler.addUpdate(this.getVariable("ItemBaseValue"), displayData.baseValue);

		if (displayData.description != "") {
			this.attrHandler.addUpdate(this.getVariable("ItemDescription"), displayData.description);
		}
		if (displayData.traits != "") {
			this.attrHandler.addUpdate(this.getVariable("ItemTrait"), displayData.traits);
			// Tooltip text is piggybacked onto ItemTrait's max slot instead of a separate attribute.
			this.attrHandler.addUpdate(this.getVariable("ItemTrait", WuxDef._max), displayData.getTraitsDescriptions("\n"));
		}
		if (displayData.craftData.length > 0) {
			this.attrHandler.addUpdate(this.getVariable("ItemCraft"), displayData.getCraftingDescriptions("\n"));
			// Tooltip text is piggybacked onto ItemCraft's max slot instead of a separate attribute.
			this.attrHandler.addUpdate(this.getVariable("ItemCraft", WuxDef._max), displayData.getCraftingTooltip("\n"));
		}
	}
	clearItemInfo () {
		this.attrHandler.addUpdate(this.getVariable("ItemName"), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemGroup"), "");
		this.attrHandler.addUpdate(this.getVariable("ItemGroup", WuxDef._max), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemBulk"), "");
		this.attrHandler.addUpdate(this.getVariable("ItemBaseValue"), "");
		this.attrHandler.addUpdate(this.getVariable("ItemDescription"), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemTrait"), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemTrait", WuxDef._max), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemCraft"), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemCraft", WuxDef._max), 0);
		this.attrHandler.addUpdate(this.getVariable("ItemPerFive"), "0");
		// Explicitly reset both More Info buttons' own triggers (Worker-Gear.js's
		// openItemMoreInfo reads these same two) on every row rebuild - same
		// defensive fix as clearTechniqueInfo's equivalent reset, learned the
		// hard way on the technique version of this feature: Roll20 can fire a
		// repeating row's other change listeners when the row is rewritten, so
		// a trigger left holding a stale "on" (or never written at all) can get
		// re-reported and pop the Manual back open on an unrelated row rebuild
		// (e.g. adjusting an item's quantity). Writing "0" here every time means
		// that re-fire, if it happens, reports newValue "0", which fails
		// openItemMoreInfo's own "on" check instead of passing it.
		this.attrHandler.addUpdate(this.getVariable("ItemTrait", WuxDef._moreinfo), "0");
		this.attrHandler.addUpdate(this.getVariable("ItemCraft", WuxDef._moreinfo), "0");
	}
}

class BasePopupAttributeHandler {
	constructor(attrHandler) {
		this.attrHandler = attrHandler;
	}

	show(popupTitleDefinitionName) {
		let popupName = WuxDef.GetTitle(popupTitleDefinitionName);
		this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupActive"), "on");
		this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupName"), popupName);
	}
	
	hide() {
		this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupActive"), "0");
		this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupName"), "0");
	}
}