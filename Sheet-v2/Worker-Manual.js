// Its own popup, independent of BasePopupAttributeHandler/Popup_PopupActive -
// the shared overlay Inspect/Filter popups use (WuxGS-Base.js's
// printBasePopupSheet). The Manual gets its own always-separate overlay
// (WuxGS-Base.js's printManualPopupOverlay), gated only by its own
// Popup_ManualActive flag, so opening/closing it never reads or writes
// Popup_PopupActive/Popup_InspectPopupActive/Popup_PopupName at all - it just
// layers on top of whatever's already open and, once closed, reveals it
// untouched. (An earlier version tried to remember-and-restore the popup
// underneath through the shared attributes; that kept re-triggering
// WuxGS-Backend.js's listenerClosePopup, which is bound to any change of
// Popup_PopupActive, causing the restore write to immediately close the
// popup it had just restored. Not sharing the attribute at all sidesteps
// that class of bug entirely.)
class ManualPopupAttributeHandler {
    constructor(attrHandler) {
        this.attrHandler = attrHandler;
    }

    show(category) {
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_ManualActive"), "on");
        if (category != undefined) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_ManualCategory"), category);
        }
    }

    hide() {
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_ManualActive"), "0");
    }
}

var WuxWorkerManual = WuxWorkerManual || (function () {
    'use strict';

    var
        // Must match ManualPopup's own moreInfoCategoryValue (Generator/
        // WuxGS-Base.js) verbatim - generator and worker are separate execution
        // contexts with no shared constant, only this comment pair.
        moreInfoCategoryValue = "MoreInfo",

        // First GuideCat entry (same order WuxGS-Base.js's ManualPopup lists them
        // in the header nav) - not hardcoded, since categories now come entirely
        // from the GuideCat definition group and can be added/reordered without
        // touching this file.
        getDefaultCategory = function () {
            let guideCategories = WuxDef.Filter(new DatabaseFilterData("group", "GuideCat"));
            return guideCategories.length > 0 ? guideCategories[0].name : "";
        },

        // Wipes the GuideMoreInfoValues repeating section back to empty and runs
        // callback once that's done (removeAllIds needs the section's current row
        // ids fetched first - getIds is async, Roll20's own getSectionIDs under
        // it). Every "open the Manual" path below runs this first, per the "this
        // page is cleared unless supplied with new information" rule -
        // OpenManualWithDefinitions is the only path that repopulates it
        // afterward.
        clearMoreInfo = function (callback) {
            let repeater = new WorkerRepeatingSectionHandler("GuideMoreInfoValues");
            repeater.getIds(function (repeater) {
                repeater.removeAllIds();
                if (callback != undefined) {
                    callback();
                }
            });
        },

        // The nav-row "?" button (Popup_ManualOpen) is a momentary trigger, not a
        // toggle - reset back to "0" below so it fires again on every click rather
        // than needing an off-click first. That reset re-triggers this same handler
        // (same attribute), so eventinfo.newValue is checked to ignore that second,
        // self-caused change instead of reopening/resetting in a loop.
        //
        // No new information is ever supplied here, so the More Info page always
        // gets cleared (clearMoreInfo) - and if Popup_ManualCategory was left
        // pointing at it (e.g. the popup was last closed while showing a status
        // effect's More Info page), that's treated the same as "no category set
        // yet" and falls back to the default, same as a brand-new character.
        openManual = function (eventinfo) {
            if (eventinfo != undefined && eventinfo.newValue !== "on") {
                return;
            }
            clearMoreInfo(function () {
                let categoryAttr = WuxDef.GetVariable("Popup_ManualCategory");
                let attributeHandler = new WorkerAttributeHandler();
                attributeHandler.addMod(categoryAttr);
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    let manualPopup = new ManualPopupAttributeHandler(attrHandler);
                    let currentCategory = attrHandler.parseString(categoryAttr);
                    let category = (currentCategory === "" || currentCategory === moreInfoCategoryValue)
                        ? getDefaultCategory() : undefined;
                    manualPopup.show(category);
                    attrHandler.addUpdate(WuxDef.GetVariable("Popup_ManualOpen"), "0");
                });
                attributeHandler.run();
            });
        },

        // Not wired to any button yet (contextual More Info -> Manual links are
        // follow-up work) - lets a future caller jump straight to a category by
        // name without duplicating the open logic above. Also clears the More
        // Info page first, same as openManual - no new information is supplied
        // here either.
        openManualToCategory = function (category) {
            clearMoreInfo(function () {
                let attributeHandler = new WorkerAttributeHandler();
                let manualPopup = new ManualPopupAttributeHandler(attributeHandler);
                manualPopup.show(category);
                attributeHandler.run();
            });
        },

        // One entry of the More Info page. The kind and the description are "0" when
        // there are none: Roll20 can keep showing a field's old text when it is set to "".
        writeEntry = function (attributeHandler, repeater, title, kind, description, rowType, amount) {
            let rowId = repeater.getNextId();
            let orNone = text => `${text == undefined ? "" : text}`.trim() === "" ? "0" : text;
            attributeHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Popup_GuideInfoTitle")), title);
            attributeHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Popup_GuideInfoSubGroup")), orNone(kind));
            attributeHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Popup_GuideInfoDesc")), orNone(description));
            attributeHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Popup_GuideInfoTitle", WuxDef._info)), rowType || "0");
            attributeHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Popup_GuideInfoTitle", WuxDef._max)), amount == undefined ? "0" : amount);
        },

        // A calculation, drawn as one card: a row for its heading, one per line and one
        // for the total (moreInfoEntry, WuxGS-Base.js). Each line is {label, note, amount},
        // or {section} for a heading between them.
        writeCalculation = function (attributeHandler, repeater, calculation) {
            writeEntry(attributeHandler, repeater, "Calculation", "", "", "head");
            calculation.lines.forEach(function (line) {
                if (line.section != undefined) {
                    writeEntry(attributeHandler, repeater, line.section, "", "", "section");
                    return;
                }
                writeEntry(attributeHandler, repeater, line.label, "", line.note, "line", line.amount);
            });
            writeEntry(attributeHandler, repeater, "Total", "", "", "total", calculation.total);
        },

        // What a definition is, above its title: "Athletics Skill", "Walthair Language",
        // "Condition". Groups and subgroups named only for the code get a reader's word
        // for them; a definition with nothing worth saying gets "".
        getKind = function (definition) {
            switch (definition.group) {
                case "Skill":
                case "Language":
                    return `${definition.subGroup} ${definition.group}`;
                case "Attribute":
                case "Harmony":
                case "Defense":
                case "Trait":
                    return definition.group;
                case "Sense": return "Defense";
                case "JobGroup": return "Job Role";
                case "AffinityType": return "Affinity";
                case "LoreCategory": return "Lore";
            }
            switch (definition.subGroup) {
                case "CoreResource": return "Resource";
                case "QiStat": return "Qi";
                case "MoveStat": return "Movement";
                case "CombatStat": return "Stat";
                case "Skill": return "Stat";
                case "Generator": return "Background";
            }
            return definition.subGroup;
        },

        // Opens the Manual straight to the reserved "More Info" page, showing
        // exactly the given definitions and nothing else - used by the Character
        // Overview status effect buttons (WuxGS-Backend.js's
        // listenerOpenManualForStatus), one definition name per call today, but
        // takes a list since the page itself (GuideMoreInfoValues, a repeating
        // section) supports printing several at once. Status-group definitions go
        // through StatusData.getDescriptions() rather than their raw descriptions,
        // same as ManualPopup.getDescriptions (Generator/WuxGS-Base.js) does for
        // the normal Status Effects category page, so the rider-effect sentences
        // ("This Status ends when it is triggered.") show up here too.
        openManualWithDefinitions = function (definitionNames) {
            let repeater = new WorkerRepeatingSectionHandler("GuideMoreInfoValues");
            repeater.getIds(function (repeater) {
                let attributeHandler = new WorkerAttributeHandler();
                definitionNames.forEach(function (name) {
                    let definition = WuxDef.Get(name);
                    if (definition == undefined) {
                        return;
                    }
                    let descriptions = definition.group === "Status"
                        ? new StatusData(definition).getDescriptions()
                        : definition.descriptions;
                    writeEntry(attributeHandler, repeater, definition.title, getKind(definition),
                        descriptions.filter(d => d !== "").join("\n\n"));
                });
                repeater.removeAllIdsAfterIteratorIndex();

                let manualPopup = new ManualPopupAttributeHandler(attributeHandler);
                manualPopup.show(moreInfoCategoryValue);
                attributeHandler.run();
            });
        },

        // Same page/mechanism as openManualWithDefinitions, but for content that
        // isn't a flat WuxDef definition lookup - technique tooltips (Range,
        // Traits, Core Effects, Check Effects, Will Break, Enhancement) are
        // already computed per rank/character by TechniqueDisplayData and
        // written into their own repeater/static attributes elsewhere, so the
        // caller hands over the already-built {title, subGroup, description}
        // entries directly instead of a definitionName for this function to
        // resolve itself. An entry can also be a calculation: {lines, total}
        // (writeCalculation).
        openManualWithContent = function (entries) {
            let repeater = new WorkerRepeatingSectionHandler("GuideMoreInfoValues");
            repeater.getIds(function (repeater) {
                let attributeHandler = new WorkerAttributeHandler();
                entries.forEach(function (entry) {
                    if (entry == undefined) {
                        return;
                    }
                    if (entry.lines != undefined) {
                        writeCalculation(attributeHandler, repeater, entry);
                        return;
                    }
                    writeEntry(attributeHandler, repeater, entry.title, entry.subGroup, entry.description);
                });
                repeater.removeAllIdsAfterIteratorIndex();

                let manualPopup = new ManualPopupAttributeHandler(attributeHandler);
                manualPopup.show(moreInfoCategoryValue);
                attributeHandler.run();
            });
        },

        // Bound directly to Popup_ManualActive's own change (WuxGS-Backend.js's
        // listenerCloseManual), fired by both the Exit button and the backdrop-click
        // (WuxGS-Base.js's printManualPopupOverlay) - unlike InspectPopup,
        // there's no shared Popup_PopupActive dispatch involved. That listener only
        // fires this on the "0" transition, but eventinfo is checked here too since
        // hide() itself also writes "0" - harmless once already "0", just avoids ever
        // relying on the caller to have gated correctly.
        close = function (eventinfo) {
            if (eventinfo != undefined && eventinfo.newValue !== "0") {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            new ManualPopupAttributeHandler(attributeHandler).hide();
            attributeHandler.run();
        }

    return {
        OpenManual: openManual,
        OpenManualToCategory: openManualToCategory,
        OpenManualWithDefinitions: openManualWithDefinitions,
        OpenManualWithContent: openManualWithContent,
        GetKind: getKind,
        Close: close
    };
}());
