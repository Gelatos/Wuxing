// Styles as the learned unit: each style is a TechAutoFilter definition (not a
// BaseGroup category) whose Description holds its technique rule, for example
// "group:Style_PreciseBlade". Learning a style grants every technique its rule
// matches: the base techniques plus any variants still tied to them (techSet =
// the base's name). The style catalog's own buttons (openStyleFilterTechniqueInspection,
// Worker-InspectPopup.js) parse the same rules with ParseRules.
var WuxStyleSets = WuxStyleSets || (function () {
    'use strict';

    let styleCache = undefined;
    let techniqueToStyle = undefined;

    const
        // "key:value1, value2; key2:value3": "," ORs values of one rule, ";" and
        // new lines AND rules together. Keys are WuxTechs filter properties.
        parseRules = function (description) {
            let filters = [];
            if (description == undefined || description === "") {
                return filters;
            }
            let rules = description.split("\n").flatMap(line => line.split(";"));
            for (let rule of rules) {
                rule = rule.trim();
                if (rule === "") continue;
                let colonIndex = rule.indexOf(":");
                if (colonIndex === -1) continue;
                let key = rule.substring(0, colonIndex).trim();
                let values = rule.substring(colonIndex + 1).split(",").map(v => v.trim()).filter(v => v !== "");
                if (values.length === 0) continue;
                filters.push(new DatabaseFilterData(key, values.length === 1 ? values[0] : values));
            }
            return filters;
        },

        // A style's base techniques: every matched technique, with a matched
        // variant counted as its base (same collapse as the catalog's
        // getFilteredBaseStyles, Worker-InspectPopup.js).
        findBaseTechniques = function (filters) {
            let allStyleNames = [...WuxTechs.GetSortedGroup("style", "Style"), "Style"];
            let matched = WuxTechs.Filter([...filters, new DatabaseFilterData("style", allStyleNames)]);
            let bases = [];
            let added = new Set();
            for (let technique of matched) {
                if (technique == undefined) continue;
                let base = technique.techSet == "Style" ? technique : WuxTechs.Get(technique.techSet);
                if (base == undefined || base.techSet != "Style" || added.has(base.name)) continue;
                added.add(base.name);
                bases.push(base);
            }
            return bases;
        },

        loadStyles = function () {
            if (styleCache != undefined) {
                return;
            }
            styleCache = new Map();
            techniqueToStyle = new Map();
            let definitions = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter")]);
            for (let definition of definitions) {
                if (definition.subGroup === "BaseGroup") continue;
                let filters = parseRules(definition.getDescription());
                if (filters.length === 0) continue;
                let bases = findBaseTechniques(filters);
                let baseNames = bases.map(technique => technique.name);
                let allNames = [];
                bases.forEach(function (base) {
                    allNames.push(base.name);
                    WuxTechs.Filter(new DatabaseFilterData("style", base.name)).forEach(function (variant) {
                        if (!allNames.includes(variant.name)) allNames.push(variant.name);
                    });
                });

                let style = {
                    key: definition.name,
                    title: definition.getTitle(),
                    category: definition.subGroup,
                    filters: filters,
                    baseNames: baseNames,
                    techniqueNames: allNames
                };
                styleCache.set(style.key, style);
                allNames.forEach(function (name) {
                    if (!techniqueToStyle.has(name)) techniqueToStyle.set(name, style.key);
                });
            }
        },

        getAll = function () {
            loadStyles();
            return [...styleCache.values()];
        },

        get = function (key) {
            loadStyles();
            return styleCache.get(key);
        },

        isStyleKey = function (name) {
            loadStyles();
            return styleCache.has(name);
        },

        // The style that grants a technique (or a variant of it), or undefined.
        getKeyForTechnique = function (techniqueName) {
            loadStyles();
            if (techniqueToStyle.has(techniqueName)) {
                return techniqueToStyle.get(techniqueName);
            }
            let technique = WuxTechs.Get(techniqueName);
            if (technique == undefined) {
                return undefined;
            }
            return techniqueToStyle.get(technique.getRootName());
        },

        // A name from the style catalog's selection: a style key, or a technique
        // name standing in for its style.
        resolveKey = function (name) {
            return isStyleKey(name) ? name : getKeyForTechnique(name);
        },

        getBaseTechniques = function (key) {
            let style = get(key);
            return style == undefined ? [] : style.baseNames.map(name => WuxTechs.Get(name)).filter(technique => technique != undefined);
        },

        getAllTechniques = function (key) {
            let style = get(key);
            return style == undefined ? [] : style.techniqueNames.map(name => WuxTechs.Get(name)).filter(technique => technique != undefined);
        },

        // The text a learned style's row and the catalog's Selected sidebar show
        // under its name: its category, then one base technique per line.
        describe = function (key) {
            let style = get(key);
            if (style == undefined) {
                return "";
            }
            let lines = [style.category];
            getBaseTechniques(key).forEach(function (technique) {
                let level = Format.GetLevelPrerequisites(technique.tier);
                let affinity = technique.affinity !== "" ? ` · ${technique.affinity.split(";").map(s => s.trim()).join("/")}` : "";
                lines.push(`${technique.name} (Level ${level > 0 ? level : 1}${affinity})`);
            });
            return lines.join("\n");
        }
        ;

    return {
        ParseRules: parseRules,
        GetAll: getAll,
        Get: get,
        IsStyleKey: isStyleKey,
        GetKeyForTechnique: getKeyForTechnique,
        ResolveKey: resolveKey,
        GetBaseTechniques: getBaseTechniques,
        GetAllTechniques: getAllTechniques,
        Describe: describe
    };
}());

var WuxWorkerStyles = WuxWorkerStyles || (function () {

    class EquipStyleWorker {
        constructor() {
            this.attributeHandler = {};
            this.styleRepeater = {};
            this.selectedId = "";
            this.actionFieldName = "";
            this.subMenuOptionFieldName = "";
        }

        setEquipSetterValues(subMenuOptionFieldName, repeatingSectionName) {
            this.attributeHandler = new WorkerAttributeHandler();
            this.styleRepeater = new WorkerRepeatingSectionHandler(repeatingSectionName);
            this.subMenuOptionFieldName = subMenuOptionFieldName;
        }

        setSelectIdFromEventinfo (eventinfo) {
            this.selectedId = this.styleRepeater.getIdFromFieldName(eventinfo.sourceAttribute);
            this.actionFieldName = this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_Actions"));
        }
        setSelectIdFromName (attrHandler, styleRepeater, name) {
            let equipWorker = this;
            styleRepeater.iterate(function (id) {
                let styleName = styleRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name"));
                if (name == attrHandler.parseString(styleName)) {
                    equipWorker.selectedId = id;
                    return true;
                }
            });

            return equipWorker.selectedId != "";
        }
        setActionFieldName (actionFieldName) {
            this.actionFieldName = actionFieldName;
        }

        setupForEquip (countFieldNames, slotNames, maxSlots) {
            // get the selected style data
            this.styleFieldName = this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_Name"));
            this.attributeHandler.addMod(this.styleFieldName);
            this.tierFieldName = this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_Tier"));
            this.attributeHandler.addMod(this.tierFieldName);

            countFieldNames.forEach(fieldName => {
                let countField = WuxDef.GetVariable(fieldName);
                this.attributeHandler.addMod(countField);
            })
            let slotIndex = 0;
            slotNames.forEach(name => {
                let slotDef = WuxDef.Get(name);
                for (let i = 1; i <= maxSlots[slotIndex]; i++) {
                    let slotFieldName = slotDef.getVariable(i);
                    this.attributeHandler.addMod(slotFieldName);
                }
                slotIndex++;
            });
        }

        setupForEquipStyle (countFieldNames, slotNames, maxSlots) {
            this.setupForEquip(countFieldNames, slotNames, maxSlots);
            this.arteformFieldName = this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_IsAdvanced"));
            this.attributeHandler.addMod(this.arteformFieldName);
        }

        slotIsEmpty(slotContents) {
            return slotContents == "" || slotContents == "0";
        }

        closeMenu(attrHandler, equipSlot) {
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActive"), "0");
            attrHandler.addUpdate(this.subMenuOptionFieldName, "0");
            attrHandler.addUpdate(this.actionFieldName, "0");
            if (equipSlot != undefined) {
                attrHandler.addUpdate(equipSlot + WuxDef._submenu, "0");
            }
        }

        equipSlot(attrHandler, actionFieldName, slotIndex, emptySlotFieldName, styleName, tier) {
            attrHandler.addUpdate(this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_IsEquipped")), "on");
            if (styleName == undefined) {
                styleName = attrHandler.parseString(this.styleFieldName);
                attrHandler.addUpdate(emptySlotFieldName, styleName);
            }
            if (tier == undefined) {
                tier = attrHandler.parseString(this.tierFieldName);
            }
        }

        unequipSlot(attrHandler, actionFieldName, slotIndex, emptySlotFieldName) {
            attrHandler.addUpdate(this.styleRepeater.getFieldName(this.selectedId, WuxDef.GetVariable("Forme_IsEquipped")), "0");
            attrHandler.addUpdate(emptySlotFieldName, "0");
        }

        findMatchingEquippedSlot(attrHandler, repeater, slotContents) {
            let returnable = undefined;
            repeater.iterate(function (id) {
                let slotFieldName = repeater.getFieldName(id, WuxDef.GetVariable("Forme_Name"));
                if (slotContents == attrHandler.parseString(slotFieldName)) {
                    returnable = id;
                    return returnable;
                }
            });
            return returnable;
        }

        getEmptyEquipSlotFieldName(attrHandler, slotDef, countFieldName) {
            let maxCount = attrHandler.parseInt(countFieldName);
            for (let i = 1; i <= maxCount; i++) {
                let slotFieldName = slotDef.getVariable(i);
                let slotContents = attrHandler.parseString(slotFieldName);
                if (this.slotIsEmpty(slotContents)) {
                    return {slotFieldName: slotFieldName, index: i};
                }
            }
            return undefined;
        }

        getEquippedSlotFieldName(attrHandler, slotDef, styleName, maxCount) {
            for (let i = 1; i <= maxCount; i++) {
                let slotFieldName = slotDef.getVariable(i);
                let slotContents = attrHandler.parseString(slotFieldName);
                if (slotContents == styleName) {
                    return {slotFieldName: slotFieldName, index: i};
                }
            }
            return undefined;
        }

        getLastEquipSlotFieldName(attrHandler, slotDef, countFieldName) {
            let maxCount = attrHandler.parseInt(countFieldName);
            return {slotFieldName: slotDef.getVariable(maxCount), index: maxCount};
        }

        unequipStyleAtId(attrHandler, id) {
            attrHandler.addUpdate(this.styleRepeater.getFieldName(id, WuxDef.GetVariable("Forme_IsEquipped")), 0);
        }
    }

    const populateStyleInspectionTechniques = function (attrHandler, itemPopupRepeater, style, selectedTechnique, maxTier, affinities, showTierHeaders, restrictToAffinities) {
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectGroup"), `${style.name} Techniques`);

        let selectedElement = null;
        let styleTechniques = WuxTechs.Filter(new DatabaseFilterData("style", style.name));
        styleTechniques = WuxTechs.SortFilteredTechniquesByRequirement(styleTechniques);

        for (let tier = 1; tier <= maxTier; tier++) {

            let tierData = styleTechniques.get(tier);
            tierData.iterate(function (techsByAffinity, affinity) {
                if (techsByAffinity.length == 0) {
                    return;
                }
                
                if (restrictToAffinities) {
                    if (affinity.includes(";")) {
                        let affinityParts = affinity.split(";").map(s => s.trim());
                        if (affinity != "" && !affinityParts.some(part => affinities.includes(part))) {
                            return;
                        }
                    }
                    else if (affinity != "" && !affinities.includes(affinity)) {
                        return;
                    }
                }
                
                if (showTierHeaders) {
                    addStyleTierHeaderToInspectionPopup(attrHandler, itemPopupRepeater, affinity, style.name, Format.GetLevelPrerequisites(tier));
                }

                techsByAffinity.forEach(function (styleTechnique) {
                    let newRowId = itemPopupRepeater.getNextId();
                    attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectName")), styleTechnique.name);
                    attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectType")), "Tech");

                    if (selectedElement == null && (styleTechnique.name == selectedTechnique || selectedTechnique == "")) {
                        selectedElement = {
                            item: styleTechnique,
                            id: newRowId
                        }
                        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "on");
                    } else {
                        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), 0);
                    }
                });
            });
        }

        itemPopupRepeater.removeAllIdsAfterIteratorIndex();
        return selectedElement;
    };
    const addStyleTierHeaderToInspectionPopup = function (attrHandler, itemPopupRepeater, affinity, styleName, level) {
        let techHeader = "";
        let techDesc = "";
        if (level != 0) {
            techHeader += `Level ${level}`;
            techDesc += `These techniques are learnable upon reaching Level ${level}`;
        }
        if (affinity != "") {
            if (affinity.includes(";")) {
                let affinities = affinity.split(";");
                let affinityOutput = "";
                for (let i = 0; i < affinities.length; i++) {
                    if (i == affinities.length - 1) {
                        if (affinityOutput != "") {
                            affinityOutput += " or ";
                        }
                    }
                    else if (affinityOutput != "") {
                        affinityOutput += ", ";
                    }
                    affinityOutput += affinities[i].trim();
                }
                techHeader += (techHeader == "" ? "" : "; ") + `${affinityOutput} Affinity`;
                techDesc +=  (techDesc == "" ? "" : " ") + `and require ${affinityOutput} affinity`;
            }
            else {
                techHeader += (techHeader == "" ? "" : "; ") + `${affinity} Affinity`;
                techDesc +=  (techDesc == "" ? "" : " ") + `and require ${affinity} affinity`;
            }
        }

        let newRowId = itemPopupRepeater.getNextId();
        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectName")), techHeader);
        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectType")), "");
        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectDesc")), techDesc);
        attrHandler.addUpdate(itemPopupRepeater.getFieldName(newRowId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), 0);
    };

    const equipJobStyle = function (eventinfo) {
        let countFieldName = "JobSlots";
        let slotName = "Forme_JobSlot";
        let maxSlots = parseInt(WuxDef.Get("Forme_JobSlotCount").formula.getValue());
        let actionFieldName = "RepeatingJobTech";

        let equipStyleWorker = new EquipStyleWorker();
        equipStyleWorker.setEquipSetterValues(eventinfo.sourceAttribute, "RepeatingJobStyles");
        equipStyleWorker.setSelectIdFromEventinfo(eventinfo);
        equipStyleWorker.setupForEquip([countFieldName], [slotName], [maxSlots]);

        equipStyleWorker.styleRepeater.getIds(function (equipRepeater) {

            equipRepeater.iterate(function (id) {
                equipStyleWorker.attributeHandler.addMod(equipRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name")), 0);
            });
            let combatDetailsHandler = new CombatDetailsHandler(equipStyleWorker.attributeHandler);

            equipStyleWorker.attributeHandler.addGetAttrCallback(function (attrHandler) {
                let emptyEquipSlot = equipStyleWorker.getEmptyEquipSlotFieldName(attrHandler, WuxDef.Get(slotName), WuxDef.GetVariable(countFieldName));
                if (emptyEquipSlot == undefined) {
                    emptyEquipSlot = equipStyleWorker.getLastEquipSlotFieldName(attrHandler, WuxDef.Get(slotName), WuxDef.GetVariable(countFieldName));
                    let equippedId = equipStyleWorker.findMatchingEquippedSlot(attrHandler, equipRepeater, attrHandler.parseString(emptyEquipSlot.slotFieldName));
                    Debug.Log(`Found Equipped ID at ${equippedId} which has name ${attrHandler.parseString(emptyEquipSlot.slotFieldName)}`);
                    if (equippedId != undefined) {
                        equipStyleWorker.unequipStyleAtId(attrHandler, equippedId);
                    }
                }
                equipStyleWorker.equipSlot(attrHandler, actionFieldName, emptyEquipSlot.index, emptyEquipSlot.slotFieldName);
                Debug.Log(`Equipping Job Style ${attrHandler.parseString(equipStyleWorker.styleFieldName)}`);
                combatDetailsHandler.onUpdateJob(attrHandler, attrHandler.parseString(equipStyleWorker.styleFieldName));
                equipStyleWorker.closeMenu(attrHandler, emptyEquipSlot.slotFieldName);
            });
            WuxWorkerActions.UpdateVisibilityOfFormeActions(equipStyleWorker.attributeHandler);
            let loader = new LoadingScreenHandler(equipStyleWorker.attributeHandler);
            loader.run();
        });
    };
    const unequipJobStyle = function (eventinfo) {
        let countFieldName = "JobSlots";
        let slotName = "Forme_JobSlot";
        let maxSlots = parseInt(WuxDef.Get("Forme_JobSlotCount").formula.getValue());
        let actionFieldName = "RepeatingJobTech";

        let equipStyleWorker = new EquipStyleWorker();
        equipStyleWorker.setEquipSetterValues(eventinfo.sourceAttribute, "RepeatingJobStyles");
        equipStyleWorker.setSelectIdFromEventinfo(eventinfo);
        equipStyleWorker.setupForEquip([countFieldName], [slotName], [maxSlots]);

        equipStyleWorker.attributeHandler.addGetAttrCallback(function (attrHandler) {
            let styleName = attrHandler.parseString(equipStyleWorker.styleFieldName);
            let emptyEquipSlot = equipStyleWorker.getEquippedSlotFieldName(attrHandler, WuxDef.Get(slotName),
                styleName, maxSlots);
            if (emptyEquipSlot != undefined) {
                equipStyleWorker.unequipSlot(attrHandler, actionFieldName, emptyEquipSlot.index, emptyEquipSlot.slotFieldName);
                equipStyleWorker.closeMenu(attrHandler, emptyEquipSlot.slotFieldName);
            }
            else {
                Debug.Log(`No Job Slot found for ${styleName}`);
                equipStyleWorker.closeMenu(attrHandler);
                // attrHandler.addUpdate(equipStyleWorker.styleRepeater.getFieldName(equipStyleWorker.selectedId, WuxDef.GetVariable("Forme_IsEquipped")), "on");
            }
        });
        WuxWorkerActions.UpdateVisibilityOfFormeActions(equipStyleWorker.attributeHandler);
        let loader = new LoadingScreenHandler(equipStyleWorker.attributeHandler);
        loader.run();
    };

    const equipStyle = function (eventinfo) {
        let arteformCountFieldName = "AdvancedSlots";
        let advancedCountFieldName = "StyleSlots";
        let arteformSlotName = "Forme_AdvancedSlot";
        let advancedSlotName = "Forme_StyleSlot";
        let advancedMaxSlots = parseInt(WuxDef.Get("Forme_StyleSlotCount").formula.getValue());
        let actionFieldName = "RepeatingAdvTech";

        let equipStyleWorker = new EquipStyleWorker();
        equipStyleWorker.setEquipSetterValues(eventinfo.sourceAttribute, "RepeatingStyles");
        equipStyleWorker.setSelectIdFromEventinfo(eventinfo);
        equipStyleWorker.setupForEquipStyle([advancedCountFieldName], 
            [advancedSlotName], [advancedMaxSlots]);

        equipStyleWorker.styleRepeater.getIds(function (equipRepeater) {

            equipRepeater.iterate(function (id) {
                equipStyleWorker.attributeHandler.addMod(equipRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name")), 0);
            });

            equipStyleWorker.attributeHandler.addGetAttrCallback(function (attrHandler) {
                Debug.Log(`Equipping ${attrHandler.parseString(equipStyleWorker.styleFieldName)}`);
                let emptyEquipSlot = equipStyleWorker.getEmptyEquipSlotFieldName(
                    attrHandler, WuxDef.Get(arteformSlotName), WuxDef.GetVariable(arteformCountFieldName));
                if (emptyEquipSlot == undefined) {
                    if (attrHandler.parseString(equipStyleWorker.arteformFieldName) == "on") {
                        emptyEquipSlot = equipStyleWorker.getLastEquipSlotFieldName(
                            attrHandler, WuxDef.Get(arteformSlotName), WuxDef.GetVariable(arteformCountFieldName));
                        let equippedId = equipStyleWorker.findMatchingEquippedSlot(
                            attrHandler, equipRepeater, attrHandler.parseString(emptyEquipSlot.slotFieldName));
                        if (equippedId != undefined) {
                            equipStyleWorker.unequipStyleAtId(attrHandler, equippedId);
                        }
                        Debug.Log(`Equipping to Advanced Slot ${emptyEquipSlot.slotFieldName}`);
                    }
                    else {
                        emptyEquipSlot = equipStyleWorker.getEmptyEquipSlotFieldName(
                            attrHandler, WuxDef.Get(advancedSlotName), WuxDef.GetVariable(advancedCountFieldName));
                        if (emptyEquipSlot == undefined) {
                            emptyEquipSlot = equipStyleWorker.getLastEquipSlotFieldName(
                                attrHandler, WuxDef.Get(advancedSlotName), WuxDef.GetVariable(advancedCountFieldName));
                            let equippedId = equipStyleWorker.findMatchingEquippedSlot(
                                attrHandler, equipRepeater, attrHandler.parseString(emptyEquipSlot.slotFieldName));
                            if (equippedId != undefined) {
                                equipStyleWorker.unequipStyleAtId(attrHandler, equippedId);
                            }
                        }
                        Debug.Log(`Equipping to Style Slot ${emptyEquipSlot.slotFieldName} `);
                    }
                }
                else {
                    Debug.Log(`Equipping to Advanced Slot ${emptyEquipSlot.slotFieldName}`);
                }
                equipStyleWorker.equipSlot(attrHandler, actionFieldName, emptyEquipSlot.index, emptyEquipSlot.slotFieldName);
                equipStyleWorker.closeMenu(attrHandler, emptyEquipSlot.slotFieldName);
            });
            WuxWorkerActions.UpdateVisibilityOfFormeActions(equipStyleWorker.attributeHandler);
            let loader = new LoadingScreenHandler(equipStyleWorker.attributeHandler);
            loader.run();
        });
    };
    const unequipStyle = function (eventinfo) {
        let advancedCountFieldName = "StyleSlots";
        let advancedSlotName = "Forme_StyleSlot";
        let advancedMaxSlots = parseInt(WuxDef.Get("Forme_StyleSlotCount").formula.getValue());
        let actionFieldName = "RepeatingAdvTech";

        let equipStyleWorker = new EquipStyleWorker();
        equipStyleWorker.setEquipSetterValues(eventinfo.sourceAttribute, "RepeatingStyles");
        equipStyleWorker.setSelectIdFromEventinfo(eventinfo);
        equipStyleWorker.setupForEquipStyle([advancedCountFieldName], 
            [advancedSlotName], [advancedMaxSlots]);

        equipStyleWorker.attributeHandler.addGetAttrCallback(function (attrHandler) {
            
            let styleName = attrHandler.parseString(equipStyleWorker.styleFieldName);
            Debug.Log(`Unequip ${styleName}`);
            // let emptyEquipSlot = equipStyleWorker.getEquippedSlotFieldName(attrHandler, WuxDef.Get(arteformSlotName),
            //     styleName, arteformMaxSlots);
            // if (emptyEquipSlot != undefined) {
            //     Debug.Log(`Found Advanced Slot ${emptyEquipSlot.slotFieldName}`);
            //     equipStyleWorker.unequipSlot(attrHandler, actionFieldName, emptyEquipSlot.index, emptyEquipSlot.slotFieldName);
            //     equipStyleWorker.closeMenu(attrHandler, emptyEquipSlot.slotFieldName);
            // }
            // else {
                let emptyEquipSlot = equipStyleWorker.getEquippedSlotFieldName(attrHandler, WuxDef.Get(advancedSlotName),
                    styleName, advancedMaxSlots);
                if (emptyEquipSlot != undefined) {
                    Debug.Log(`Found Style Slot ${emptyEquipSlot.slotFieldName} `);
                    equipStyleWorker.unequipSlot(attrHandler, actionFieldName, emptyEquipSlot.index, emptyEquipSlot.slotFieldName);
                    equipStyleWorker.closeMenu(attrHandler, emptyEquipSlot.slotFieldName);
                }
                else {
                    // attrHandler.addUpdate(equipStyleWorker.styleRepeater.getFieldName(equipStyleWorker.selectedId, WuxDef.GetVariable("Forme_IsEquipped")), "on");
                    Debug.Log(`No Style Slot found for ${styleName}`);
                    equipStyleWorker.closeMenu(attrHandler);
                }
            // }
        });

        WuxWorkerActions.UpdateVisibilityOfFormeActions(equipStyleWorker.attributeHandler);
        let loader = new LoadingScreenHandler(equipStyleWorker.attributeHandler);
        loader.run();
    };
    const seeFormeTechniques = function (repeater, selectedId, actionFieldName, seeTechniqueFieldName) {
        Debug.Log("See Forme Techniques");
        
        let nameFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Name"));
        let tierFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Tier"));
        let crFieldName = WuxDef.GetVariable("CR");

        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod([nameFieldName, tierFieldName, crFieldName]);
        attributeHandler.addMod([WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry")]);

        WuxWorkerInspectPopup.OpenTechniqueInspection(attributeHandler, function (attrHandler, itemPopupRepeater) {
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActive"), "0");
            attrHandler.addUpdate(seeTechniqueFieldName, "0");
            attrHandler.addUpdate(actionFieldName, "0");
            let maxTier = attrHandler.parseInt(tierFieldName);
            let cr = attrHandler.parseInt(crFieldName);
            let advancedAffinityRaw = attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity"));
            let advancedAffinities = advancedAffinityRaw.split(";").map(s => s.trim()).filter(s => s !== "");
            let affinities = [
                attrHandler.parseString(WuxDef.GetVariable("Affinity")),
                ...advancedAffinities,
                attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
            ];

            let style = WuxStyles.Get(attrHandler.parseString(nameFieldName));
            return populateStyleInspectionTechniques(attrHandler, itemPopupRepeater,
                style, "", Math.min(maxTier, cr), affinities, false, true);
        });
        attributeHandler.run();
    }
    const seeSetFormeTechniques = function (eventinfo, repeaterName, styleFieldName) {
        Debug.Log("See Forme Techniques");

        let formeRepeatingWorker = new WorkerRepeatingSectionHandler(repeaterName);
        formeRepeatingWorker.getIds(function (formeRepeater) {
            let attributeHandler = new WorkerAttributeHandler();
            formeRepeater.iterate(function (id) {
                attributeHandler.addMod(formeRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name")), 0);
            });
            attributeHandler.addMod(styleFieldName);
            
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let styleName = attrHandler.parseString(styleFieldName);
                formeRepeater.iterate(function (id) {
                    let idName = attrHandler.parseString(formeRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name")));
                    if (styleName == idName) {
                        seeFormeTechniques(formeRepeater, id, styleFieldName + WuxDef._expand, eventinfo.sourceAttribute);
                    }
                });
            });
            attributeHandler.run();
        });
    }
    const unequipSetTechSet = function (eventinfo, slotIndex, equipSlotFieldName, actionFieldName, repeatingSectionName) {
        let equipStyleWorker = new EquipStyleWorker();
        equipStyleWorker.setEquipSetterValues(eventinfo.sourceAttribute, repeatingSectionName);
        equipStyleWorker.attributeHandler.addMod(equipSlotFieldName);

        equipStyleWorker.styleRepeater.getIds(function (advancedRepeater) {
            advancedRepeater.iterate(function (id) {
                equipStyleWorker.attributeHandler.addMod(advancedRepeater.getFieldName(id, WuxDef.GetVariable("Forme_Name")), 0);
            });
            equipStyleWorker.attributeHandler.addGetAttrCallback(function (attrHandler) {
                let equippedStyleName = attrHandler.parseString(equipSlotFieldName);
                equipStyleWorker.setSelectIdFromName(attrHandler, advancedRepeater, equippedStyleName);
                equipStyleWorker.setActionFieldName(equipSlotFieldName + WuxDef._expand)
                equipStyleWorker.unequipSlot(attrHandler, actionFieldName, slotIndex, equipSlotFieldName);
                equipStyleWorker.closeMenu(attrHandler, equipSlotFieldName);
            });
            WuxWorkerActions.UpdateVisibilityOfFormeActions(equipStyleWorker.attributeHandler);
            let loader = new LoadingScreenHandler(equipStyleWorker.attributeHandler);
            loader.run();
        });
    }
    'use strict';

    const
        updateBuildPoints = function (eventinfo) {
            Debug.Log("Update Technique Build Points");
            let attributeHandler = new WorkerAttributeHandler();
            let worker = new WuxStyleWorkerBuild();
            let technique = WuxTechs.GetByVariableName(eventinfo.sourceAttribute);
            worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue, technique.techSet);
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            attributeHandler.run();
        },
        
        refreshStats = function (attributeHandler) {
            Debug.Log("Refresh Style Stats");
            let styleWorker = new WuxStyleWorkerBuild();
            attributeHandler.addMod([styleWorker.attrBuildDraft, styleWorker.attrMax]);
            attributeHandler.addFormulaMods(styleWorker.definition);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                styleWorker.setBuildStatsDraft(attrHandler);

                styleWorker.cleanBuildStats();
                styleWorker.setPointsMax(attrHandler);
                styleWorker.updatePoints(attrHandler);
                styleWorker.revertBuildStatsDraft(attrHandler);
            });
        },

        updateStats = function (attributeHandler) {
            Debug.Log("Update Style Stats");
            let styleWorker = new WuxStyleWorkerBuild();
            attributeHandler.addMod(styleWorker.attrBuildDraft);

            let maxNormalStyles = parseInt(WuxDef.Get("Forme_StyleSlotCount").formula.getValue());
            let normalStylesDef = WuxDef.Get("Forme_StyleSlot");
            for (let i = 1; i <= maxNormalStyles; i++) {
                attributeHandler.addMod(normalStylesDef.getVariable(i));
            }

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                styleWorker.setBuildStatsDraft(attrHandler);
                styleWorker.cleanBuildStats();

                styleWorker.setBuildStatVariables(attrHandler);
                styleWorker.saveBuildStatsToFinal(attrHandler);
                styleWorker.revertBuildStatsDraft(attrHandler);
            });
        },

        toggleEquipJobStyle = function (eventinfo) {
            if (eventinfo.newValue == "on") {
                equipJobStyle(eventinfo);
            }
            else {
                unequipJobStyle(eventinfo);
            }
        },

        toggleEquipStyle = function (eventinfo) {
            if (eventinfo.newValue == "on") {
                equipStyle(eventinfo);
            }
            else {
                unequipStyle(eventinfo);
            }
        },

        seeTechniques = function (eventinfo) {
            Debug.Log(`See ${eventinfo.newValue} Techniques`);
            let technique = WuxTechs.Get(eventinfo.newValue);
            if (technique == undefined) {
                return;
            }

            let attributeHandler = new WorkerAttributeHandler();
            WuxWorkerInspectPopup.OpenTechniqueInspection(attributeHandler, function (attrHandler, itemPopupRepeater) {
                let style = WuxStyles.Get(technique.techSet);

                attrHandler.addUpdate(eventinfo.sourceAttribute, "0");
                attrHandler.addUpdate(WuxDef.GetVariable(WuxDef.GetName(style, WuxDef.Get("Style")), WuxDef._expand), "0");
                let advancedAffinityRaw = attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity"));
                let advancedAffinities = advancedAffinityRaw.split(";").map(s => s.trim()).filter(s => s !== "");
                let affinities = [
                    attrHandler.parseString(WuxDef.GetVariable("Affinity")),
                    ...advancedAffinities,
                    attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
                ];

                return populateStyleInspectionTechniques(attrHandler, itemPopupRepeater,
                    style, technique.name, 9, affinities, true, false);
            });
            attributeHandler.run();
        },

        seeJobTechniques = function (eventinfo) {
            let repeater = new WorkerRepeatingSectionHandler("RepeatingJobStyles");
            let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let actionFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Actions"));
            let seeTechniqueFieldName = eventinfo.sourceAttribute;
            seeFormeTechniques(repeater, selectedId, actionFieldName, seeTechniqueFieldName);
        },

        seeStyleTechniques = function (eventinfo) {
            let repeater = new WorkerRepeatingSectionHandler("RepeatingStyles");
            let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let actionFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Actions"));
            let seeTechniqueFieldName = eventinfo.sourceAttribute;
            seeFormeTechniques(repeater, selectedId, actionFieldName, seeTechniqueFieldName);
        },

        unequipSetJob = function (eventinfo, slotIndex, equipSlotFieldName) {
            unequipSetTechSet(eventinfo, slotIndex, equipSlotFieldName,
                "RepeatingJobTech", "RepeatingJobStyles");
        },

        unequipSetStyle = function (eventinfo, slotIndex, equipSlotFieldName) {
            unequipSetTechSet(eventinfo, slotIndex, equipSlotFieldName,
                "RepeatingAdvTech", "RepeatingStyles");
        },

        inspectSetJobStyle = function (eventinfo, slotIndex, equipSlotFieldName) {
            seeSetFormeTechniques(eventinfo, "RepeatingJobStyles", equipSlotFieldName);
        },

        inspectSetStyle = function (eventinfo, slotIndex, equipSlotFieldName) {
            seeSetFormeTechniques(eventinfo, "RepeatingStyles", equipSlotFieldName);
        },

        deleteListStyle = function (eventinfo) {
            let worker = new WuxStyleWorkerBuild();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyles");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyles");
            let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let nameFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Name"));
            attributeHandler.addMod([nameFieldName, worker.attrMax, worker.attrBuildDraft]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let styleName = attrHandler.parseString(nameFieldName);
                Debug.Log(`Deleting Style ${styleName}`);

                let variantStyles = WuxStyles.Filter(new DatabaseFilterData("style", styleName));

                worker.setBuildStatsDraft(attrHandler);
                worker.removeBuildStat(styleName);
                for (let variantStyle of variantStyles) {
                    worker.removeBuildStat(variantStyle.name);
                }
                worker.updatePoints(attrHandler);
                worker.revertBuildStatsDraft(attrHandler);
                repeater.removeId(selectedId);
                let anyRemaining = false;
                repeater.iterate(function (id) {
                    if (id !== selectedId) anyRemaining = true;
                });
                attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), anyRemaining ? "on" : "0");
            });
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
            attributeHandler.run();
        },

        // One-time repair: rebuilds the learned styles' build-stat entries from the
        // Learned Styles rows (RepeatingStyleSets), for characters where the two
        // have drifted apart. Ranks and other entries are left alone. Not wired
        // to a button: run from the browser console as
        // WuxWorkerStyles.RepairStyleBuildStatsFromRows().
        repairStyleBuildStatsFromRows = function () {
            let worker = new WuxStyleWorkerBuild();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyleSets");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyleSets");
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            repeater.addFieldNames([formeNameVar]);
            attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                worker.setBuildStatsDraft(attrHandler);
                Debug.Log(`[RepairStyleBuildStatsFromRows] rows found: ${repeater.ids.length}, draft keys before: ${JSON.stringify(worker.buildStats.keys)}`);
                worker.buildStats.keys.slice().forEach(function (key) {
                    if (worker.buildStats.get(key).group == StyleWorkerBuildStats.StyleSetGroup) worker.removeBuildStat(key);
                });
                repeater.ids.forEach(function (id) {
                    let styleKey = attrHandler.parseString(repeater.getFieldName(id, formeNameVar));
                    if (!WuxStyleSets.IsStyleKey(styleKey)) {
                        Debug.Log(`[RepairStyleBuildStatsFromRows] no style "${styleKey}" - skipping`);
                        return;
                    }
                    worker.addLearnedStyle(attrHandler, styleKey);
                });
                worker.revertBuildStatsDraft(attrHandler);
                Debug.Log(`[RepairStyleBuildStatsFromRows] draft keys after rebuild: ${JSON.stringify(worker.buildStats.keys)}`);
                worker.updatePoints(attrHandler);
            });
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
            attributeHandler.run();
        },

        deleteAllLearnedStyles = function () {
            let worker = new WuxStyleWorkerBuild();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyleSets");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyleSets");
            attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                worker.setBuildStatsDraft(attrHandler);
                Debug.Log(`[DeleteAllLearnedStyles] rows found: ${repeater.ids.length}, draft keys before: ${JSON.stringify(worker.buildStats.keys)}`);

                let keysToRemove = worker.buildStats.keys.filter(function (key) {
                    let technique = WuxTechs.Get(key);
                    return technique == undefined || technique.techSet != "Basic";
                });
                keysToRemove.forEach(function (key) {
                    Debug.Log(`Deleting Style ${key}`);
                    worker.removeBuildStat(key);
                });

                // Clear the Learned Styles rows too - copy first since removeId
                // splices the real repeater.ids array, and mutating it while
                // forEach is still walking it would skip every other row. The old
                // technique rows (RepeatingStyles) stay: they are the record of
                // what was learned before styles became the learned unit.
                repeater.ids.slice().forEach(function (id) {
                    repeater.removeId(id);
                });

                Debug.Log(`[DeleteAllLearnedStyles] draft keys after removal: ${JSON.stringify(worker.buildStats.keys)}`);
                worker.updatePoints(attrHandler);
                Debug.Log(`[DeleteAllLearnedStyles] points total after removal: ${worker.buildStats.getPointsTotal()}, max: ${attrHandler.parseInt(worker.attrMax)}`);
                worker.revertBuildStatsDraft(attrHandler);
                attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "0");
            });
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
            attributeHandler.run();
        },

        // Writes the full technique display (header/effects/variants) for one
        // RepeatingStyles row, using the same "Action"-prefixed fields and
        // TechniqueDataAttributeHandler.setTechniqueInfo the live Actions tab and
        // technique catalog already use - Roll20 auto-scopes these to whichever
        // repeater's fieldset they're rendered inside (printLearnedStyleFullDisplay,
        // WuxGS-Base.js), so no new fields were needed. excludeCurrent drops the
        // style's own variant button from its own row (same reasoning as the
        // catalog); userAffinities restricts variant buttons to what the character
        // can actually use, matching the live tab's own variant-button convention -
        // undefined (no filtering) when "Show Element-Restricted Techniques" is on.
        // TechShowEffects is deliberately left untouched here - it's a per-row user
        // toggle (WuxGS-Base.js), and the compiled HTML's own default ("0", hidden)
        // already covers a freshly-created or never-touched row correctly, so
        // writing it here would just risk stomping a state the player already set.
        populateStyleTechniqueDisplay = function (attrHandler, repeater, id, styleName, userAffinities) {
            let technique = WuxTechs.Get(styleName);
            if (technique == undefined) {
                return;
            }
            let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
            techniqueAttributeHandler.setRepeaterData(repeater, id);
            techniqueAttributeHandler.setTechniqueInfo(technique, false, {excludeCurrent: true, userAffinities: userAffinities});
        },

        // One-time backfill for styles learned before this display existed - not
        // wired to any button, run once from the browser console as
        // WuxWorkerStyles.RefreshStyleListDisplay() after adding the full-card
        // display. Styles learned after that point populate immediately via
        // performAddItem (Worker-InspectPopup.js), which calls
        // populateStyleTechniqueDisplay directly.
        refreshStyleListDisplay = function () {
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyles");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyles");
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            repeater.addFieldNames([formeNameVar]);
            attributeHandler.addMod([
                WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry"),
                WuxDef.GetVariable("Forme_ShowFromNonElement")
            ]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let showElementRestricted = attrHandler.parseString(WuxDef.GetVariable("Forme_ShowFromNonElement")) != "0";
                let advancedAffinities = attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")).split(";").map(s => s.trim()).filter(s => s !== "");
                let userAffinities = showElementRestricted ? undefined : [
                    attrHandler.parseString(WuxDef.GetVariable("Affinity")),
                    ...advancedAffinities,
                    attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
                ];
                repeater.ids.forEach(function (id) {
                    let styleName = attrHandler.parseString(repeater.getFieldName(id, formeNameVar));
                    populateStyleTechniqueDisplay(attrHandler, repeater, id, styleName, userAffinities);
                });
            });
            attributeHandler.run();
        },

        // One Learned Styles row (RepeatingStyleSets): the style's key in
        // Forme_Name, its title, and its techniques (WuxStyleSets.Describe) for the
        // row's opened view. id undefined makes a new row.
        writeStyleSetRow = function (attrHandler, repeater, id, styleKey) {
            let style = WuxStyleSets.Get(styleKey);
            if (style == undefined) {
                return;
            }
            let rowId = id != undefined ? id : repeater.generateRowId();
            attrHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Forme_Name")), styleKey);
            attrHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Forme_StyleTitle")), style.title);
            attrHandler.addUpdate(repeater.getFieldName(rowId, WuxDef.GetVariable("Forme_StyleTechniques")), WuxStyleSets.Describe(styleKey));
        },

        // A Learned Styles row's remove: forgets the whole style (its point back,
        // its techniques and their ranks gone).
        deleteListStyleSet = function (eventinfo) {
            let worker = new WuxStyleWorkerBuild();
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyleSets");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyleSets");
            let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let nameFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Name"));
            attributeHandler.addMod([nameFieldName, worker.attrMax, worker.attrBuildDraft]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let styleKey = attrHandler.parseString(nameFieldName);
                Debug.Log(`Deleting Style ${styleKey}`);
                worker.setBuildStatsDraft(attrHandler);
                worker.removeLearnedStyle(styleKey);
                worker.updatePoints(attrHandler);
                worker.revertBuildStatsDraft(attrHandler);
                repeater.removeId(selectedId);
                let anyRemaining = repeater.ids.some(id => id !== selectedId);
                attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), anyRemaining ? "on" : "0");
            });
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
            attributeHandler.run();
        },

        // Rewrites every Learned Styles row's title and technique list from the
        // current data (after styles change in the data files). Not wired to a
        // button: run from the browser console as WuxWorkerStyles.RefreshStyleSetRows().
        refreshStyleSetRows = function () {
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addRepeatingSection("RepeatingStyleSets");
            let repeater = attributeHandler.getRepeatingSection("RepeatingStyleSets");
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            repeater.addFieldNames([formeNameVar]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                repeater.ids.forEach(function (id) {
                    writeStyleSetRow(attrHandler, repeater, id, attrHandler.parseString(repeater.getFieldName(id, formeNameVar)));
                });
            });
            attributeHandler.run();
        },

        // Matches a name saved on an older sheet to a technique, allowing for
        // spacing fixes made to technique names since (for example "Vini ng Run
        // Bladecast" is now "Vining Run Bladecast").
        findLegacyTechnique = function (name, normalizedNames) {
            let technique = WuxTechs.Get(name);
            if (technique == undefined) technique = WuxTechs.Get(name.trim());
            if (technique == undefined) {
                let match = normalizedNames.get(name.replace(/\s+/g, "").toLowerCase());
                if (match != undefined) technique = WuxTechs.Get(match);
            }
            return technique;
        },

        // One-time update (upgrade_to_2_0_11, WJS-Loader.js): styles became the
        // learned unit. Reads the techniques the character had learned (the old
        // RepeatingStyles rows, plus learned entries in the build stats in case
        // the two drifted apart), learns every style that holds one of them, and
        // takes the old per-technique entries off the build (each cost 1 point;
        // a style costs 1). Technique ranks are kept. The record of the old
        // techniques stays: RepeatingStyles' rows are left untouched, their names
        // go in Forme_LegacyTechniques and the old build stats in Forme_LegacyBuild.
        // Does nothing once Forme_LegacyTechniques is set.
        migrateToStyleSets = function (attributeHandler) {
            let worker = new WuxStyleWorkerBuild();
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            let legacyTechniquesVar = WuxDef.GetVariable("Forme_LegacyTechniques");
            let legacyBuildVar = WuxDef.GetVariable("Forme_LegacyBuild");
            attributeHandler.addRepeatingSection("RepeatingStyles");
            attributeHandler.getRepeatingSection("RepeatingStyles").addFieldNames([formeNameVar]);
            attributeHandler.addRepeatingSection("RepeatingStyleSets");
            attributeHandler.getRepeatingSection("RepeatingStyleSets").addFieldNames([formeNameVar]);
            attributeHandler.addFormulaMods(worker.definition);
            attributeHandler.addMod([worker.attrBuildDraft, worker.attrBuildFinal, worker.attrMax, legacyTechniquesVar, legacyBuildVar]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let existing = attrHandler.parseString(legacyTechniquesVar);
                if (existing !== "" && existing !== "0") {
                    Debug.Log(`[MigrateToStyleSets] already done: ${existing}`);
                    return;
                }

                let normalizedNames = new Map();
                WuxTechs.GetKeys().forEach(key => normalizedNames.set(key.replace(/\s+/g, "").toLowerCase(), key));

                // The old learned techniques, in the order they were learned.
                let legacyNames = [];
                let addLegacyName = function (name) {
                    name = name.trim();
                    if (name !== "" && name !== "0" && !legacyNames.includes(name)) legacyNames.push(name);
                };
                let oldRepeater = attrHandler.getRepeatingSection("RepeatingStyles");
                oldRepeater.ids.forEach(id => addLegacyName(attrHandler.parseString(oldRepeater.getFieldName(id, formeNameVar))));
                [worker.attrBuildDraft, worker.attrBuildFinal].forEach(function (buildVar) {
                    let stats = new StyleWorkerBuildStats();
                    stats.import(attrHandler.parseJSON(buildVar));
                    stats.iterate(function (stat, key) {
                        // A learned technique was saved under its plain name, group
                        // "Style" (ranks use the variable name; variants their base's name).
                        if (stat.group == "Style" && WuxTechs.GetByVariableName(key) == undefined) addLegacyName(key);
                    });
                });

                let styleKeys = [];
                let unmatched = [];
                legacyNames.forEach(function (name) {
                    let technique = findLegacyTechnique(name, normalizedNames);
                    let styleKey = technique != undefined ? WuxStyleSets.GetKeyForTechnique(technique.name) : undefined;
                    if (styleKey == undefined) {
                        unmatched.push(name);
                        return;
                    }
                    if (!styleKeys.includes(styleKey)) styleKeys.push(styleKey);
                });
                Debug.Log(`[MigrateToStyleSets] techniques: ${JSON.stringify(legacyNames)} -> styles: ${JSON.stringify(styleKeys)}; no style: ${JSON.stringify(unmatched)}`);

                attrHandler.addUpdate(legacyTechniquesVar, legacyNames.length > 0 ? legacyNames.join("; ") : "None");
                attrHandler.addUpdate(legacyBuildVar, JSON.stringify({
                    draft: attrHandler.parseString(worker.attrBuildDraft),
                    final: attrHandler.parseString(worker.attrBuildFinal)
                }));

                // Both the draft and the committed build: the old per-technique
                // entries out (anything stored under a technique's plain name, or a
                // name no technique has any more), the styles in. Basic techniques
                // and ranks (stored under variable names) stay.
                [worker.attrBuildDraft, worker.attrBuildFinal].forEach(function (buildVar) {
                    let stats = new StyleWorkerBuildStats();
                    stats.import(attrHandler.parseJSON(buildVar));
                    stats.keys.slice().forEach(function (key) {
                        let stat = stats.get(key);
                        if (stat.group == StyleWorkerBuildStats.StyleSetGroup || stat.group == "Basic") return;
                        if (WuxTechs.GetByVariableName(key) != undefined) return;
                        stats.remove(key);
                    });
                    styleKeys.forEach(function (styleKey) {
                        stats.add(styleKey, new StyleWorkerBuildStat([styleKey, 1, StyleWorkerBuildStats.StyleSetGroup]));
                    });
                    attrHandler.addUpdate(buildVar, JSON.stringify(stats));
                });

                let styleSetRepeater = attrHandler.getRepeatingSection("RepeatingStyleSets");
                let learnedKeys = new Set(styleSetRepeater.ids.map(id => attrHandler.parseString(styleSetRepeater.getFieldName(id, formeNameVar))));
                styleKeys.forEach(function (styleKey) {
                    if (!learnedKeys.has(styleKey)) writeStyleSetRow(attrHandler, styleSetRepeater, undefined, styleKey);
                });
                attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), styleKeys.length > 0 || learnedKeys.size > 0 ? "on" : "0");

                worker.setBuildStatsDraft(attrHandler);
                worker.setPointsMax(attrHandler);
                worker.updatePoints(attrHandler);
            });
            WuxWorkerSkills.UpdateKeySkills(attributeHandler);
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
        }

    ;

    return {
        UpdateBuildPoints: updateBuildPoints,
        RefreshStats: refreshStats,
        UpdateStats: updateStats,
        ToggleEquipJobStyle: toggleEquipJobStyle,
        ToggleEquipStyle: toggleEquipStyle,
        UnequipSetJobStyle: unequipSetJob,
        UnequipSetStyle: unequipSetStyle,
        SeeTechniques: seeTechniques,
        SeeJobTechniques: seeJobTechniques,
        SeeStyleTechniques: seeStyleTechniques,
        InspectSetJobStyle: inspectSetJobStyle,
        InspectSetStyle: inspectSetStyle,
        DeleteListStyle: deleteListStyle,
        DeleteAllLearnedStyles: deleteAllLearnedStyles,
        RepairStyleBuildStatsFromRows: repairStyleBuildStatsFromRows,
        PopulateStyleTechniqueDisplay: populateStyleTechniqueDisplay,
        RefreshStyleListDisplay: refreshStyleListDisplay,
        WriteStyleSetRow: writeStyleSetRow,
        DeleteListStyleSet: deleteListStyleSet,
        RefreshStyleSetRows: refreshStyleSetRows,
        MigrateToStyleSets: migrateToStyleSets
    };
}());

