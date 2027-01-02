var WuxAdventureManager = WuxAdventureManager || (function () {
    'use strict';

    // ─── Loot Tables ────────────────────────────────────────────────────────────

    // Weights: rarity 1 = 8, 2 = 4, 3 = 2, 4 = 1 (each half the previous).
    // Returns { allRarities, rarity2Plus } where each is { slots: [rarity], byRarity: {...} }.
    const buildLootTables = function (items) {
        const byRarity = { 1: [], 2: [], 3: [], 4: [] };
        items.forEach(function (item) {
            const r = item.rarity;
            if (r >= 1 && r <= 4) byRarity[r].push(item);
        });

        const weights = { 1: 8, 2: 4, 3: 2, 4: 1 };

        const buildSlots = function (rarities) {
            let slots = [];
            rarities.forEach(function (r) {
                if (byRarity[r].length === 0) return;
                for (let w = 0; w < weights[r]; w++) {
                    slots.push(r);
                }
            });
            return slots;
        };

        return {
            allRarities: { slots: buildSlots([1, 2, 3, 4]), byRarity: byRarity },
            rarity2Plus: { slots: buildSlots([2, 3, 4]),    byRarity: byRarity }
        };
    };

    // ─── Item Density ───────────────────────────────────────────────────────────

    // Ordered richest-to-poorest. "Normal" preserves the original (pre-density)
    // Gather Material/Fishing behavior, so it stays at 0/0 unless the baseline itself
    // is being retuned.
    const itemDensityStages = ["Plentiful", "Normal", "Scarce", "Barren"];

    // dcModifier shifts every roll threshold (positive = harder to hit).
    // capModifier shifts the maximum item count a single roll can grant (negative = lower ceiling).
    // disabledRollCount removes that many of the hardest (rarity 2+) gather loot table rolls
    // entirely, counting from the last roll backward. Gather only.
    // Placeholder values — tune freely.
    const itemDensityConfig = {
        Plentiful: { gather: { dcModifier: -2, capModifier: 2,  disabledRollCount: 0 }, fishing: { dcModifier: -2, capModifier: 1  } },
        Normal:    { gather: { dcModifier: 0,  capModifier: 0,  disabledRollCount: 1 }, fishing: { dcModifier: 0,  capModifier: 0  } },
        Scarce:    { gather: { dcModifier: 2,  capModifier: -1, disabledRollCount: 2 }, fishing: { dcModifier: 1,  capModifier: -1 } },
        Barren:    { gather: { dcModifier: 3,  capModifier: -2, disabledRollCount: 3 }, fishing: { dcModifier: 3,  capModifier: -1 } }
    };

    const getItemDensityConfig = function () {
        const density = (state.WuxAdventureState || {}).itemDensity;
        return itemDensityConfig[density] || itemDensityConfig.Normal;
    };

    const applyDensityThreshold = function (threshold, densityDomain) {
        return threshold + densityDomain.dcModifier;
    };

    const applyDensityCap = function (cap, densityDomain) {
        return Math.max(1, cap + densityDomain.capModifier);
    };

    // Additional flat amount modifier applied on top of density, keyed by item rarity
    // (1 = common ... 4 = rare). Rarer finds yield less; common finds yield more.
    // Placeholder values — tune freely.
    const rarityAmountModifier = {
        1: 0,
        2: -2,
        3: -3,
        4: -4
    };

    // Applies the rarity amount modifier to an already-computed count, floored at 1
    // (an item that was actually found should always yield at least 1).
    const applyRarityAmount = function (count, rarity) {
        const modifier = rarityAmountModifier[rarity] || 0;
        return Math.max(1, count + modifier);
    };

    // Applies the rarity amount modifier once per item, after every loot table roll has
    // already been summed into a single total per item. itemCounts: { itemName: rawTotal }.
    const applyRarityToItemCounts = function (itemCounts) {
        const adjusted = {};
        Object.keys(itemCounts).forEach(function (itemName) {
            const item = WuxGoods.Get(itemName);
            adjusted[itemName] = applyRarityAmount(itemCounts[itemName], item ? item.rarity : 1);
        });
        return adjusted;
    };

    const pickFromTable = function (table) {
        if (table.slots.length === 0) return null;
        const rarity = table.slots[Math.floor(Math.random() * table.slots.length)];
        const group = table.byRarity[rarity];
        if (!group || group.length === 0) return null;
        return group[Math.floor(Math.random() * group.length)];
    };

    // Returns [{item, count}] for each roll unlocked by the dice result (random items).
    // Roll 1 (≥7):  base 2, max 6
    // Roll 2 (≥8):  base 2, max 5
    // Roll 3 (≥10): base 1, max 5
    // Roll 4 (≥12): base 1, max 3
    // Roll 5 (≥15, rarity 2+): base 1, max 3
    // Roll 6 (≥18, rarity 2+): base 1, max 3
    const addRoll = function (rolls, result, table, threshold, base, cap) {
        if (result < threshold) return;
        const item = pickFromTable(table);
        if (item == null) return;
        rolls.push({ item: item, count: Math.min(base + (result - threshold), cap) });
    };

    const resolveLoot = function (result, tables, densityDomain) {
        let rolls = [];
        addRoll(rolls, result, tables.allRarities, applyDensityThreshold(7, densityDomain), 2, applyDensityCap(6, densityDomain));
        rolls = rolls.concat(resolveExtraLoot(result, tables, densityDomain));
        return rolls;
    };

    // Returns the count of the specific chosen item from roll 1.
    // Threshold = 7 + ceil(rarity * 1.5), base 2, cap 4 (max 6 total). Returns 0 if below threshold.
    const resolveSpecificItemCount = function (result, item, densityDomain) {
        const threshold = applyDensityThreshold(6 + Math.ceil((item.rarity || 1) * (item.rarity || 1) * 0.77), densityDomain);
        if (result < threshold) return 0;
        return Math.min(2 + (result - threshold), applyDensityCap(6, densityDomain));
    };

    // Returns [{item, count}] for rolls 2-6 only (random items from the table).
    const resolveExtraLoot = function (result, tables, densityDomain) {
        const rolls = [];
        const disabledRollCount = densityDomain.disabledRollCount || 0;
        addRoll(rolls, result, tables.allRarities, applyDensityThreshold(8, densityDomain),  1, applyDensityCap(5, densityDomain));
        addRoll(rolls, result, tables.allRarities, applyDensityThreshold(11, densityDomain), 1, applyDensityCap(5, densityDomain));
        addRoll(rolls, result, tables.allRarities, applyDensityThreshold(13, densityDomain), 1, applyDensityCap(3, densityDomain));
        // Roll 5 (16+) and roll 6 (19+) are the hardest, rarest rolls — density can disable
        // them entirely, counting backward from the last roll.
        if (disabledRollCount < 3) {
            addRoll(rolls, result, tables.rarity2Plus, applyDensityThreshold(16, densityDomain), 1, applyDensityCap(3, densityDomain));
        }
        if (disabledRollCount < 2) {
            addRoll(rolls, result, tables.rarity2Plus, applyDensityThreshold(19, densityDomain), 1, applyDensityCap(3, densityDomain));
        }
        if (disabledRollCount < 1) {
            addRoll(rolls, result, tables.rarity2Plus, applyDensityThreshold(19, densityDomain), 1, applyDensityCap(3, densityDomain));
        }
        return rolls;
    };

    // ─── Location Lookup ────────────────────────────────────────────────────────

    // Returns { locationDef, items } or null if the location/filter is invalid.
    const getLocationData = function (locationTitle) {
        const locationTypes = WuxDef.Filter(new DatabaseFilterData("group", "LocationType"));
        let locationDef = null;
        for (let i = 0; i < locationTypes.length; i++) {
            if (locationTypes[i].title.toLowerCase() === locationTitle.trim().toLowerCase()) {
                locationDef = locationTypes[i];
                break;
            }
        }
        if (locationDef == null) return null;

        const desc = locationDef.getDescription("");
        let filterValues = [];
        const match = desc.match(/location:([^|;]+)/);
        if (match) {
            filterValues = match[1].split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; });
        }
        if (filterValues.length === 0) return null;

        const items = WuxGoods.Filter([new DatabaseFilterData("location", filterValues)]).filter(item => !item.isNotForaged);
        return { locationDef: locationDef, items: items };
    };

    // ─── Repeating Section Goods ─────────────────────────────────────────────────

    const getGearField = function (attributeKey) {
        return WuxDef.Get("Gear").getVariable("-" + WuxDef.GetVariable(attributeKey));
    };

    // Finds an existing character attribute or creates it, then sets its current value.
    const setCharacterAttribute = function (charId, attrName, value) {
        const attr = findObjs({ _characterid: charId, _type: "attribute", name: attrName })[0];
        if (attr) {
            attr.set("current", value);
        } else {
            createObj("attribute", { _characterid: charId, name: attrName, current: value });
        }
    };

    // What an owned item's card shows besides its name and count, as the sheet's own catalogs
    // write it (ItemDataAttributeHandler.setSharedItemInfo, WJS-Service.js).
    const createItemDetails = function (charId, rowPrefix, item) {
        const displayData = new ItemDisplayData(item);
        const create = function (attributeKey, current, max) {
            const data = { _characterid: charId, name: `${rowPrefix}${getGearField(attributeKey)}`, current: current };
            if (max !== undefined) data.max = max;
            createObj("attribute", data);
        };
        create("ItemGroup", displayData.groupName || "", displayData.category || 0);
        create("ItemBulk", displayData.bulk ?? "");
        create("ItemBaseValue", displayData.baseValue || "");
        if (displayData.description) create("ItemDescription", displayData.description);
        if (displayData.traits) create("ItemTrait", displayData.traits, displayData.getTraitsDescriptions("\n"));
        if (displayData.location) create("ItemLocation", displayData.location);
    };

    const addItemsToSection = function (charId, itemCounts, sectionName, mainGroup) {
        const repeater      = new SandboxRepeatingSectionHandler(sectionName, charId);
        const nameField     = getGearField("ItemName");
        const countField    = getGearField("ItemCount");
        const visibleField  = getGearField("ItemIsVisible");
        const groupField    = getGearField("ItemMainGroup");
        const subGroupField = getGearField("ItemSubGroup");
        const prefix        = `${repeater.repeatingSection}_`;
        const nameSuffix    = `_${nameField}`;

        // Find existing rows and map itemName → rowId.
        const existingRowIds = {};
        findObjs({ _characterid: charId, _type: "attribute" })
            .forEach(function (a) {
                const n = a.get("name");
                if (n.startsWith(prefix) && n.endsWith(nameSuffix)) {
                    const rowId = n.slice(prefix.length, n.length - nameSuffix.length);
                    existingRowIds[a.get("current")] = rowId;
                }
            });

        Object.keys(itemCounts).forEach(function (itemName) {
            const count = itemCounts[itemName];
            const item  = WuxGoods.Get(itemName);

            if (existingRowIds[itemName] !== undefined) {
                const rowId       = existingRowIds[itemName];
                const countAttrName = `${prefix}${rowId}_${countField}`;
                const countAttr   = findObjs({ _characterid: charId, _type: "attribute", name: countAttrName })[0];
                if (countAttr) {
                    const current = parseInt(countAttr.get("current")) || 0;
                    countAttr.set("current", current + count);
                }
            } else {
                const rowId       = repeater.generateRowId();
                const itemCategory= item != undefined ? (item.category || "") : "";
                createObj("attribute", { _characterid: charId, name: `${prefix}${rowId}_${nameField}`,        current: itemName });
                createObj("attribute", { _characterid: charId, name: `${prefix}${rowId}_${countField}`,       current: count });
                createObj("attribute", { _characterid: charId, name: `${prefix}${rowId}_${visibleField}`,     current: "on" });
                createObj("attribute", { _characterid: charId, name: `${prefix}${rowId}_${groupField}`,       current: mainGroup });
                createObj("attribute", { _characterid: charId, name: `${prefix}${rowId}_${subGroupField}`,    current: itemCategory });
                if (item != undefined) createItemDetails(charId, `${prefix}${rowId}_`, item);
            }
        });

        // Flip the section's none-check so the sheet stops showing "empty".
        const noneCheckDef = sectionName === "RepeatingFoods" ? "Gear_FoodIsVisible" : "Gear_GearIsVisible";
        const noneCheckVar = WuxDef.GetVariable(noneCheckDef);
        const noneAttr = findObjs({ _characterid: charId, _type: "attribute", name: noneCheckVar })[0];
        if (noneAttr) {
            noneAttr.set("current", "on");
        } else {
            createObj("attribute", { _characterid: charId, name: noneCheckVar, current: "on" });
        }
    };

    // The Inventory list of each of the sheet's catalogs (WuxCrafting.GetGearList): its section, the
    // flag that shows it, and the build that remembers every item it ever held, if it has one.
    const getInventoryList = function (catalog) {
        return {
            Item: { section: "RepeatingEquipment", visible: "Gear_EquipmentIsVisible", build: "Equipment" },
            Consumables: { section: "RepeatingConsumables", visible: "Gear_ConsumableIsVisible", build: "Gear_ConsumableSlot" },
            Gear: { section: "RepeatingGear", visible: "Gear_GearIsVisible" },
            Foods: { section: "RepeatingFoods", visible: "Gear_FoodIsVisible" }
        }[catalog];
    };

    // An inventory row: what it holds beyond the one equipped, and get and set for its
    // attributes. undefined when the character has no row of that name in the section.
    // Names are compared without case: Roll20 gives the sheet the row id of a clicked button in
    // lowercase, so an attribute first written by a click (Equip) has it that way.
    const findInventoryRow = function (charId, section, itemName) {
        const prefix     = `${new SandboxRepeatingSectionHandler(section, charId).repeatingSection}_`.toLowerCase();
        const nameSuffix = `_${getGearField("ItemName")}`.toLowerCase();
        const nameOf     = attribute => attribute.get("name").toLowerCase();
        const attributes = findObjs({ _characterid: charId, _type: "attribute" });
        const ownedName  = attributes.find(attribute =>
            nameOf(attribute).startsWith(prefix) && nameOf(attribute).endsWith(nameSuffix) && attribute.get("current") === itemName);
        if (ownedName == undefined) return undefined;

        const rowPrefix     = ownedName.get("name").slice(0, -nameSuffix.length + 1);
        const rowAttributes = attributes.filter(attribute => nameOf(attribute).startsWith(rowPrefix.toLowerCase()));
        const find = field => rowAttributes.find(attribute => nameOf(attribute) === `${rowPrefix}${field}`.toLowerCase());
        const get  = (field, slot) => find(field) != undefined ? `${find(field).get(slot || "current") ?? ""}` : "";
        // Never written means the one it came with.
        const countText  = get(getGearField("ItemCount"));
        const count      = countText === "" ? 1 : parseInt(countText) || 0;
        const isEquipped = get(WuxDef.GetVariable("Gear_ItemIsEquipped")) === "on";
        return {
            attributes: rowAttributes,
            find: find,
            get: get,
            set: function (field, value) {
                if (find(field) != undefined) find(field).set("current", value);
                else setCharacterAttribute(charId, `${rowPrefix}${field}`, value);
            },
            count: count,
            isEquipped: isEquipped,
            spare: Math.max(0, count - (isEquipped ? 1 : 0)),
            onBelt: parseInt(get(WuxDef.GetVariable("Gear_ItemOnBelt"))) || 0
        };
    };

    const addToInventoryRow = function (row, count) {
        row.set(getGearField("ItemCount"), row.count + count);
        row.set(getGearField("ItemIsVisible"), "on");
    };

    // A list's build remembers every item it ever held. change: gets its array and returns the new one.
    const changeInventoryBuild = function (charId, list, change) {
        if (list.build == undefined) return;
        const buildVar = WuxDef.GetVariable(list.build, WuxDef._build + WuxDef._max);
        const build = new SandboxAttributeHandler(charId).parseJSON(buildVar, undefined, false);
        setCharacterAttribute(charId, buildVar, JSON.stringify(change(Array.isArray(build) ? build : [])));
    };

    // Moves count of one of the giver's rows to the other character's same list: to the row they
    // have, or to a new one with the same card. The giver's row goes with its last one, unless
    // some are on the belt.
    const moveInventoryItem = function (fromId, toId, list, itemName, count) {
        const row    = findInventoryRow(fromId, list.section, itemName);
        const toRow  = findInventoryRow(toId, list.section, itemName);

        if (toRow != undefined) {
            addToInventoryRow(toRow, count);
        } else {
            const repeater  = new SandboxRepeatingSectionHandler(list.section, toId);
            const rowPrefix = `${repeater.repeatingSection}_${repeater.generateRowId()}_`;
            ["ItemName", "ItemMainGroup", "ItemSubGroup", "ItemGroup", "ItemBulk", "ItemBaseValue", "ItemDescription", "ItemTrait", "ItemLocation"].forEach(function (key) {
                const field    = getGearField(key);
                const original = row.find(field);
                if (original == undefined) return;
                createObj("attribute", { _characterid: toId, name: `${rowPrefix}${field}`, current: original.get("current"), max: original.get("max") ?? "" });
            });
            createObj("attribute", { _characterid: toId, name: `${rowPrefix}${getGearField("ItemCount")}`, current: count });
            createObj("attribute", { _characterid: toId, name: `${rowPrefix}${getGearField("ItemIsVisible")}`, current: "on" });
            if (list.section === "RepeatingEquipment") {
                createObj("attribute", { _characterid: toId, name: `${rowPrefix}${WuxDef.GetVariable("Gear_ItemIsEquipped")}`, current: "0" });
            }
            changeInventoryBuild(toId, list, build => build.concat(itemName));
        }
        setCharacterAttribute(toId, WuxDef.GetVariable(list.visible), "on");
        takeInventoryItem(fromId, list, row, itemName, count);
    };

    // Takes count from a row (findInventoryRow), which goes away with its last one unless more are
    // on the belt.
    const takeInventoryItem = function (fromId, list, row, itemName, count) {
        if (row.count - count > 0 || row.onBelt > 0) {
            row.set(getGearField("ItemCount"), row.count - count);
            return;
        }
        row.attributes.forEach(attribute => attribute.remove());
        changeInventoryBuild(fromId, list, function (build) {
            const index = build.indexOf(itemName);
            return index === -1 ? build : build.filter((name, i) => i !== index);
        });
        const sectionPrefix = `${new SandboxRepeatingSectionHandler(list.section, fromId).repeatingSection}_`.toLowerCase();
        const visibleSuffix = `_${getGearField("ItemIsVisible")}`.toLowerCase();
        const isAnyLeft = findObjs({ _characterid: fromId, _type: "attribute" }).some(attribute =>
            attribute.get("name").toLowerCase().startsWith(sectionPrefix) && attribute.get("name").toLowerCase().endsWith(visibleSuffix) && attribute.get("current") === "on");
        setCharacterAttribute(fromId, WuxDef.GetVariable(list.visible), isAnyLeft ? "on" : "0");
    };

    // Adds count of a crafted item to the list the sheet keeps it in, as the sheet's Add Items
    // does with Auto Equip off: to the row it already has, or to a new one.
    const addCraftedItem = function (charId, item, count) {
        const list       = getInventoryList(WuxCrafting.GetGearList(item.name).catalog);
        const row        = findInventoryRow(charId, list.section, item.name);

        if (row != undefined) {
            addToInventoryRow(row, count);
        } else {
            const repeater  = new SandboxRepeatingSectionHandler(list.section, charId);
            const rowPrefix = `${repeater.repeatingSection}_${repeater.generateRowId()}_`;
            const create = function (attributeKey, current, max) {
                const data = { _characterid: charId, name: `${rowPrefix}${getGearField(attributeKey)}`, current: current };
                if (max !== undefined) data.max = max;
                createObj("attribute", data);
            };
            // The name's max shows the card's Show Effects button.
            const hasTechnique = item.itemType === "UsableItem"
                && (item.hasTechnique || (item.getCommonTechniques && item.getCommonTechniques().length > 0));
            create("ItemName", item.name, hasTechnique ? "on" : "0");
            create("ItemCount", count);
            create("ItemIsVisible", "on");
            create("ItemSubGroup", item.group === "Apparel" ? (item.category || "") : "");
            // Food rows hold ingredients too ("Goods", addItemsToSection).
            if (list.section === "RepeatingFoods") create("ItemMainGroup", "Item");
            if (list.section === "RepeatingEquipment") {
                createObj("attribute", { _characterid: charId, name: `${rowPrefix}${WuxDef.GetVariable("Gear_ItemIsEquipped")}`, current: "0" });
            }
            createItemDetails(charId, rowPrefix, item);
            changeInventoryBuild(charId, list, build => build.concat(item.name));
        }
        setCharacterAttribute(charId, WuxDef.GetVariable(list.visible), "on");
    };

    const addGoodsToCharacter = function (charId, itemCounts) {
        addItemsToSection(charId, itemCounts, "RepeatingFoods", "Goods");
    };

    // Returns a character's current RepeatingFoods count for an item (0 if not present).
    const getFoodsItemCount = function (charId, itemName) {
        const nameField  = getGearField("ItemName");
        const countField = getGearField("ItemCount");
        const repeater    = new SandboxRepeatingSectionHandler("RepeatingFoods", charId);
        const prefix      = `${repeater.repeatingSection}_`;
        const nameSuffix  = `_${nameField}`;

        let count = 0;
        findObjs({ _characterid: charId, _type: "attribute" }).forEach(function (a) {
            const n = a.get("name");
            if (n.startsWith(prefix) && n.endsWith(nameSuffix) && a.get("current") === itemName) {
                const rowId = n.slice(prefix.length, n.length - nameSuffix.length);
                const countAttr = findObjs({ _characterid: charId, _type: "attribute", name: `${prefix}${rowId}_${countField}` })[0];
                if (countAttr) count = parseInt(countAttr.get("current")) || 0;
            }
        });
        return count;
    };

    const addAnimalGoodToCharacter = function (charId, itemCounts) {
        addItemsToSection(charId, itemCounts, "RepeatingGear", "Goods");
    };

    // Adds gathered items to a character, routing by group the same way Hunt does:
    // Animal Good and Material goods go to RepeatingGear, everything else to RepeatingFoods.
    const addGatheredItems = function (charId, itemCounts) {
        const foodItems = {};
        const gearItems = {};
        Object.keys(itemCounts).forEach(function (itemName) {
            const item  = WuxGoods.Get(itemName);
            const group = item ? item.group : "";
            if (group === "Animal Good" || group === "Material") {
                gearItems[itemName] = itemCounts[itemName];
            } else {
                foodItems[itemName] = itemCounts[itemName];
            }
        });
        if (Object.keys(foodItems).length > 0) addGoodsToCharacter(charId, foodItems);
        if (Object.keys(gearItems).length > 0) addAnimalGoodToCharacter(charId, gearItems);
    };

    // Creates a new RepeatingCooking row for an ingredient and returns its row id.
    const createCookingRow = function (charId, itemName, itemGroup, count = 1) {
        const repeater        = new SandboxRepeatingSectionHandler("RepeatingCooking", charId);
        const nameField       = getGearField("ItemName");
        const countField      = getGearField("ItemCount");
        const visibleField    = getGearField("ItemIsVisible");
        const mainGroupField  = getGearField("ItemMainGroup");
        const itemGroupField  = getGearField("ItemGroup");
        const rowId           = repeater.generateRowId();
        const prefix          = `${repeater.repeatingSection}_${rowId}_`;

        createObj("attribute", { _characterid: charId, name: `${prefix}${nameField}`,      current: itemName });
        createObj("attribute", { _characterid: charId, name: `${prefix}${countField}`,     current: count });
        createObj("attribute", { _characterid: charId, name: `${prefix}${visibleField}`,   current: "on" });
        createObj("attribute", { _characterid: charId, name: `${prefix}${mainGroupField}`, current: "Goods" });
        createObj("attribute", { _characterid: charId, name: `${prefix}${itemGroupField}`, current: itemGroup });

        return rowId;
    };

    // Increments an existing RepeatingCooking row's count by 1 using its cached row id.
    const incrementCookingRowCount = function (charId, rowId) {
        if (rowId === undefined) return;
        const repeater       = new SandboxRepeatingSectionHandler("RepeatingCooking", charId);
        const countField     = getGearField("ItemCount");
        const countAttrName  = `${repeater.repeatingSection}_${rowId}_${countField}`;
        const countAttr      = findObjs({ _characterid: charId, _type: "attribute", name: countAttrName })[0];
        if (countAttr) {
            const current = parseInt(countAttr.get("current")) || 0;
            countAttr.set("current", current + 1);
        }
    };

    // Decrements an existing RepeatingCooking row's count by 1 using its cached row id,
    // clamped to 0. Returns the resulting count (0 if the row/attribute doesn't exist).
    const decrementCookingRowCount = function (charId, rowId) {
        if (rowId === undefined) return 0;
        const repeater       = new SandboxRepeatingSectionHandler("RepeatingCooking", charId);
        const countField     = getGearField("ItemCount");
        const countAttrName  = `${repeater.repeatingSection}_${rowId}_${countField}`;
        const countAttr      = findObjs({ _characterid: charId, _type: "attribute", name: countAttrName })[0];
        if (!countAttr) return 0;
        const newCount = Math.max(0, (parseInt(countAttr.get("current")) || 0) - 1);
        countAttr.set("current", newCount);
        return newCount;
    };

    // Deletes every attribute belonging to a RepeatingCooking row using its cached row id.
    const deleteCookingRow = function (charId, rowId) {
        if (rowId === undefined) return;
        const repeater = new SandboxRepeatingSectionHandler("RepeatingCooking", charId);
        const prefix   = `${repeater.repeatingSection}_${rowId}_`;
        findObjs({ _characterid: charId, _type: "attribute" }).forEach(function (a) {
            if (a.get("name").startsWith(prefix)) {
                a.remove();
            }
        });
    };

    // Deletes every row in a character's RepeatingCooking section.
    const clearCookingRows = function (charId) {
        const repeater = new SandboxRepeatingSectionHandler("RepeatingCooking", charId);
        const prefix   = `${repeater.repeatingSection}_`;
        findObjs({ _characterid: charId, _type: "attribute" }).forEach(function (a) {
            if (a.get("name").startsWith(prefix)) {
                a.remove();
            }
        });
    };

    // ─── Perks ──────────────────────────────────────────────────────────────────

    // Whether a character has taken a perk, read from their perk build.
    const hasPerk = function (charId, perkName) {
        const perkBuildVar = WuxDef.GetVariable("Perk", WuxDef._build);
        const perkVar = `${WuxDef.GetVariable("Perk")}-${Format.ToFieldName(perkName)}`;
        const perks = new SandboxAttributeHandler(charId).parseJSON(perkBuildVar, undefined, false);
        return !!(perks && perks.keys && perks.keys.includes(perkVar));
    };

    // Rolls a gathering, hunting or fishing check, with Forager's +1 Advantage (its
    // Natural Gatherer technique) for a character who has the perk. skill: only for one that a
    // drink or drug changes.
    const rollGatheringCheck = function (tokenTargetData, skill) {
        const isForager = hasPerk(tokenTargetData.charId, "Forager");
        const dieRoll = CheckRoll.Roll(tokenTargetData, tokenTargetData.getAdvantage() + (isForager ? 1 : 0), skill);
        if (isForager) dieRoll.addNote("Forager: +1 Advantage");
        return dieRoll;
    };

    // ─── Notice Roll Runner ─────────────────────────────────────────────────────

    // Rolls Notice for each target, then calls onResult(result, noticeRoll, tokenTargetData).
    const runGatherCheck = function (targets, tables, onResult) {
        const noticeVar = WuxDef.GetVariable("Skill_Notice");
        _.each(targets, function (tokenTargetData) {
            const noticeRoll = rollGatheringCheck(tokenTargetData, "Notice");

            const attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            attributeHandler.addMod(noticeVar);
            attributeHandler.addFinishCallback(function (attrHandler) {
                const noticeMod = attrHandler.parseInt(noticeVar, 0, false);
                noticeRoll.addModToRoll(noticeMod);
                onResult(noticeRoll.total, noticeRoll, tokenTargetData);
            });
            attributeHandler.run();
        });
    };

    // ─── Meal Helpers ───────────────────────────────────────────────────────────

    const getMeals = function () {
        return WuxItems.Filter([new DatabaseFilterData("group", ["Basic Meal", "Meal"])]);
    };

    // ─── Commands ───────────────────────────────────────────────────────────────

    var
        // The area is one or more location types, saved as "Jungle, Coastal".
        getAreaNames = function () {
            return ((state.WuxAdventureState || {}).currentLocation || "").split(",")
                .map(function (name) { return name.trim(); })
                .filter(function (name) { return name !== ""; });
        },

        // What can be foraged: in the one location named, or "Everywhere" in the area (also
        // when none is named). { title, items, parts: each location's own data }, or null.
        getForageData = function (where) {
            const names = !where || where === "Everywhere" ? getAreaNames() : [where];
            const parts = names.map(getLocationData).filter(function (part) { return part != null; });
            if (parts.length === 0) return null;

            const items = {};
            parts.forEach(function (part) {
                part.items.forEach(function (item) { items[item.name] = item; });
            });
            return {
                title: formatNameList(parts.map(function (part) { return part.locationDef.title; })),
                items: Object.values(items),
                parts: parts
            };
        },

        // The GM's card for !setarea: press a location to add or drop it.
        sendSetAreaCard = function (msg) {
            const card = TargetReference.OptionCard;
            const area = state.WuxAdventureState;
            const picked = getAreaNames();
            const choices = function (command, values, isPicked) {
                return card.Grid(3, values.map(function (value) {
                    return card.Button(value, `${command} ${value}`, isPicked(value) ? "on" : "");
                }));
            };

            let output = card.Header("Set Area", "");
            output += card.Section("Locations");
            output += `<div class="sheet-wuxOptNote">Pick as many as are within reach</div>`;
            output += choices("areatoggle",
                WuxDef.Filter(new DatabaseFilterData("group", "LocationType")).map(function (type) { return type.title; }),
                function (value) { return picked.includes(value); });
            output += card.Section("Water") + choices("areawater", ["No Water", "Freshwater", "Saltwater"],
                function (value) { return value === (area.waterSource || "No Water"); });
            output += card.Section("Items") + choices("areaitems", itemDensityStages,
                function (value) { return value === (area.itemDensity || "Normal"); });
            output += card.Grid(1, [card.Button("Explore", "explore", "primary")]);

            const messageObject = new SystemInfoMessage(output);
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSender(messageObject, msg);
        },

        // !setarea, !areatoggle Location, !areawater Source, !areaitems Density — GM only: where
        // the party is. Nothing is posted to the table until !explore.
        // "!setarea Jungle, Coastal|||Freshwater|||Plentiful" sets it all at once, for a macro.
        commandSetArea = function (msg, tag, content) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can set the area.`, null, { noarchive: true });
                return;
            }
            const area  = state.WuxAdventureState;
            const parts = (content || "").split("|||").map(function (part) { return part.trim(); });
            const value = parts[0];

            if (tag === "!areatoggle" && value) {
                const picked = getAreaNames();
                const names = WuxDef.Filter(new DatabaseFilterData("group", "LocationType"))
                    .map(function (type) { return type.title; })
                    .filter(function (name) { return picked.includes(name) !== (name === value); });
                area.currentLocation = names.join(", ");
            } else if (tag === "!areawater") {
                area.waterSource = value;
            } else if (tag === "!areaitems" && itemDensityStages.includes(value)) {
                area.itemDensity = value;
            } else if (tag === "!setarea" && value) {
                area.currentLocation = value;
                area.waterSource     = parts[1] || "";
                area.itemDensity     = itemDensityStages.includes(parts[2]) ? parts[2] : "Normal";
            }
            sendSetAreaCard(msg);
        },

        // !explorationoptions — whispers the sender the Exploration Options for the set area.
        // !explore — GM only: posts them for everyone.
        commandExplorationOptions = function (msg, isForEveryone) {
            if (isForEveryone && !playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can post the Exploration Options.`, null, { noarchive: true });
                return;
            }
            const resolved    = (state.WuxAdventureState || {}).currentLocation || "";
            const waterSource = (state.WuxAdventureState || {}).waterSource || "";
            const itemDensity = (state.WuxAdventureState || {}).itemDensity || "Normal";

            if (!resolved) {
                sendChat("System", `/w "${msg.who}" No area is set. The GM sets one with Set Area on Adventure Options.`, null, { noarchive: true });
                return;
            }

            const areas = getAreaNames();
            const forage = getForageData();
            // Laid out like the other option cards (!tokenoptions).
            const card = TargetReference.OptionCard;
            const hasWater = !!waterSource && waterSource !== "No Water";
            const conditions = [hasWater ? `Water: ${waterSource}` : "No water", `Items: ${itemDensity}`];
            let output = card.Header("Exploration Options", areas.length > 1 ? `${areas.length} areas` : resolved);
            if (areas.length > 1) {
                output += `<div class="sheet-wuxOptNote">${formatNameList(areas)}</div>`;
            }
            output += `<div class="sheet-wuxOptNote">${conditions.join(" · ")}</div>`;

            // With more than one area, whoever forages picks one, or all of them.
            const where = areas.length > 1 ? `?{Forage Where|Everywhere|${areas.join("|")}}` : resolved;
            const items = forage != null ? forage.items : [];
            const forageButtons = [card.Button("Gather", `gather ${where}`), card.Button("Hunt", "hunt")];
            if (hasWater) {
                forageButtons.push(card.Button("Fish", "fish"));
            }
            output += card.Section("Forage") + card.Grid(forageButtons.length, forageButtons);

            // Everything that can be found, a line for each kind, area by area. Each name
            // opens that material's card, which searches for it in that area.
            if (items.length > 0) {
                output += card.Section("Search for a Material");
                output += `<div class="sheet-wuxOptNote">Click a material to read about it, then press Search for It on its card</div>`;
            }
            (forage != null ? forage.parts : []).forEach(function (part) {
                if (part.items.length === 0) return;
                const area = part.locationDef.title;
                const groups = {};
                part.items.forEach(function (item) {
                    (groups[item.group] = groups[item.group] || []).push(item.name);
                });
                if (areas.length > 1) {
                    output += `<div class="sheet-wuxOptEntryName">${area}</div>`;
                }
                output += Object.keys(groups).sort().map(function (group) {
                    const links = groups[group].sort().map(function (name) {
                        return `<span class="sheet-wuxOptItem">[${name}](!materialinfo ${area}@@@${name})</span>`;
                    });
                    return `<div class="sheet-wuxOptList"><span class="sheet-wuxOptListLabel">${group}</span><span>${links.join("")}</span></div>`;
                }).join("");
            });

            const isCooking = state.WuxCookingEvent.active;
            const cookLinks = [card.Link("Recipes", "viewrecipes")];
            if (isCooking) {
                cookLinks.unshift(card.Link("View Pot", "viewcooking"));
            }
            output += card.Section("Cook");
            output += `<div class="sheet-wuxOptNote">${isCooking ? "A cooking event is in progress" : "No cooking event is in progress"}</div>`;
            output += card.Links("More", cookLinks);

            const messageObject = new SystemInfoMessage(output);
            messageObject.setSender("Wuxing");
            if (isForEveryone) {
                WuxMessage.Send(messageObject);
            } else {
                WuxMessage.SendToSender(messageObject, msg);
            }
        },

        // !gather [Location|Everywhere] — rolls Notice for each selected token and grants random
        // loot. With no location given, gathers everywhere in the set area.
        commandGather = function (msg, targets, where) {
            if ((!where || where === "Everywhere") && getAreaNames().length === 0) {
                sendChat("System", `/w "${msg.who}" No area is set. The GM sets one with Set Area on Adventure Options.`, null, { noarchive: true });
                return;
            }
            if (targets.length === 0) {
                sendChat("System", `/w "${msg.who}" Select your token first, then try again.`, null, { noarchive: true });
                return;
            }
            const forage = getForageData(where);
            if (forage == null) {
                sendChat("System", `/w GM Unknown location or no filter defined: "${where}".`, null, { noarchive: true });
                return;
            }
            if (forage.items.length === 0) {
                sendChat("System", `/w GM No items found for location: ${forage.title}.`, null, { noarchive: true });
                return;
            }

            const tables       = buildLootTables(forage.items);
            const densityDomain = getItemDensityConfig().gather;
            const minThreshold  = applyDensityThreshold(7, densityDomain);
            runGatherCheck(targets, tables, function (result, noticeRoll, tokenTargetData) {
                const lootRolls = resolveLoot(result, tables, densityDomain);
                let itemCounts  = {};
                lootRolls.forEach(function (loot) {
                    itemCounts[loot.item.name] = (itemCounts[loot.item.name] || 0) + loot.count;
                });
                itemCounts = applyRarityToItemCounts(itemCounts);

                if (Object.keys(itemCounts).length > 0) {
                    addGatheredItems(tokenTargetData.charId, itemCounts);
                }

                const rollDisplay = Format.ShowTooltip(result.toString(), noticeRoll.getTooltip());
                const outputLines = [
                    `Area: ${forage.title}`,
                    `Notice Check: ${rollDisplay}`
                ];
                if (Object.keys(itemCounts).length === 0) {
                    outputLines.push(`No materials found (need ${minThreshold}+).`);
                } else {
                    outputLines.push(`Materials gathered:`);
                    Object.keys(itemCounts).sort().forEach(function (itemName) {
                        const item    = WuxGoods.Get(itemName);
                        const display = item ? (item.title || item.name) : itemName;
                        outputLines.push(`${display} x${itemCounts[itemName]}`);
                    });
                }

                sendForageMessage(msg, tokenTargetData, "Gathering", outputLines);
            });
        },

        // !materialinfo <location>@@@<itemName> — whispers a material's item card, with a button
        // to search for it there.
        sendMaterialCard = function (msg, where, itemName) {
            const item = WuxGoods.Get(itemName);
            if (item == undefined) {
                sendChat("System", `/w "${msg.who}" Unknown item: "${itemName}".`, null, { noarchive: true });
                return;
            }
            const card = TargetReference.OptionCard;
            const data = new ItemDisplayData(item);
            let output = card.Header(item.title || item.name, data.group);
            output += `<div class="sheet-wuxOptNote">${getGiveStat("Bulk", `${data.bulk ?? ""}`)}${getGiveStat("Value", data.baseValue ? `${data.baseValue} J` : "")}</div>`;
            if (data.traits) output += `<div class="sheet-wuxOptNote">${data.traits}</div>`;
            if (data.description) output += `<div class="sheet-wuxCardDesc">${data.description.replace(/\n/g, "<br />")}</div>`;
            if (data.location) output += `<div class="sheet-wuxOptNote">${getGiveStat(WuxDef.GetTitle("ItemLocation"), data.location)}</div>`;
            output += `<div class="sheet-wuxOptNote">To search for it, select your token and press the button</div>`;
            output += card.Grid(1, [card.Button("Search for It", `gathermaterial ${where}@@@${item.name}`, "primary")]);

            const messageObject = new SystemInfoMessage(output);
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSender(messageObject, msg);
        },

        // !gathermaterial <location|Everywhere>@@@<itemName> — rolls Notice for a specific item.
        // Roll 1 uses a rarity-based threshold and gives the chosen item; rolls 2-6 give random loot.
        commandGatherSpecific = function (msg, targets, where, itemName) {
            const item = WuxGoods.Get(itemName);
            if (item == undefined) {
                sendChat("System", `/w GM Unknown item: "${itemName}".`, null, { noarchive: true });
                return;
            }
            if (targets.length === 0) {
                sendChat("System", `/w "${msg.who}" Select your token first, then press Search for It again.`, null, { noarchive: true });
                return;
            }
            const forage = getForageData(where);
            if (forage == null) {
                sendChat("System", `/w GM Unknown location or no filter defined: "${where}".`, null, { noarchive: true });
                return;
            }
            const isHere = function (found) { return found.name === item.name; };
            if (!forage.items.some(isHere)) {
                const elsewhere = getAreaNames().filter(function (name) {
                    const data = getLocationData(name);
                    return data != null && data.items.some(isHere);
                });
                const hint = elsewhere.length > 0 ? ` Look in ${formatNameList(elsewhere)}.` : "";
                sendChat("System", `/w "${msg.who}" ${item.title || item.name} isn't found in ${forage.title}.${hint}`, null, { noarchive: true });
                return;
            }

            const densityDomain = getItemDensityConfig().gather;
            const threshold   = applyDensityThreshold(7 + Math.floor((item.rarity || 1) * 1.5), densityDomain);
            const tables      = buildLootTables(forage.items);
            const itemDisplay = item.title || item.name;

            runGatherCheck(targets, tables, function (result, noticeRoll, tokenTargetData) {
                const specificCount = resolveSpecificItemCount(result, item, densityDomain);
                const extraRolls    = resolveExtraLoot(result, tables, densityDomain);

                let itemCounts = {};
                if (specificCount > 0) {
                    itemCounts[item.name] = specificCount;
                }
                extraRolls.forEach(function (loot) {
                    itemCounts[loot.item.name] = (itemCounts[loot.item.name] || 0) + loot.count;
                });
                itemCounts = applyRarityToItemCounts(itemCounts);

                if (Object.keys(itemCounts).length > 0) {
                    addGatheredItems(tokenTargetData.charId, itemCounts);
                }

                const rollDisplay = Format.ShowTooltip(result.toString(), noticeRoll.getTooltip());
                const outputLines = [
                    `Looking for: ${itemDisplay}`,
                    `Notice Check: ${rollDisplay} (need ${threshold}+)`
                ];
                if (Object.keys(itemCounts).length === 0) {
                    outputLines.push(`No materials found (need ${threshold}+).`);
                } else {
                    Object.keys(itemCounts).sort().forEach(function (rolledName) {
                        const rolledItem = WuxGoods.Get(rolledName);
                        const display    = rolledItem ? (rolledItem.title || rolledItem.name) : rolledName;
                        outputLines.push(`${display} x${itemCounts[rolledName]}`);
                    });
                }

                sendForageMessage(msg, tokenTargetData, "Gathering", outputLines);
            });
        },

        // Applies a single meal's technique effects to one token's character sheet.
        applyMealToToken = function (msg, tokenTargetData, meal, technique, isSavory) {
            const surgeVar = WuxDef.GetVariable("Surge");
            const attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            const mealLabel = isSavory ? `Savoury ${meal.name}` : meal.name;
            const outputLines = [`${tokenTargetData.displayName} enjoys a ${mealLabel}`];
            technique.effects.iterate(function (effect) {
                if (effect.type === "Status" && effect.subType === "Remove" && effect.effect === "Stat_Exhausted") {
                    Exhaustion.RemoveFromToken(tokenTargetData, attributeHandler);
                }
            });

            attributeHandler.addFinishCallback(function (attrHandler) {
                technique.effects.iterate(function (effect) {
                    if (effect.type === "Surge" && effect.subType === "Heal") {
                        const base = parseInt(effect.dVal) || 0;
                        const bonus = effect.formula.getValue(attrHandler);
                        const healAmount = base + bonus;
                        if (healAmount > 0) {
                            const current = attrHandler.parseInt(surgeVar, 0, false);
                            const max = attrHandler.parseInt(surgeVar, 0, true);
                            const newValue = Math.min(current + healAmount, max);
                            attrHandler.addUpdate(surgeVar, newValue);
                            const breakdown = bonus > 0 ? `${base} + ${bonus}` : `${base}`;
                            outputLines.push(`${tokenTargetData.displayName} gains ${Format.ShowTooltip(healAmount, breakdown)} Surge`);
                        }
                    } else if (effect.type === "Wounds" && effect.subType === "Heal") {
                        // No daily limit, and it leaves the techniques' once-a-day heal unused.
                        const name = tokenTargetData.displayName;
                        const healAmount = (parseInt(effect.dVal) || 0) + effect.formula.getValue(attrHandler);
                        if (healAmount > 0) {
                            const healed = -1 * Wounds.Add(tokenTargetData, -1 * healAmount);
                            outputLines.push(healed > 0
                                ? `${name} heals ${healed} ${healed == 1 ? "Wound" : WuxDef.GetTitle("Cmb_Wounds")} (${Wounds.GetCount(tokenTargetData)} left)`
                                : `${name} has no Wounds to heal`);
                        }
                    } else if (effect.type === "Status" && effect.subType === "Add") {
                        // Kept on the sheet until a battle's setup moves it to the token. Written with
                        // setCharacterAttribute, as addUpdate skips one the sheet has never stored.
                        const statusDef = WuxDef.Get(effect.effect);
                        if (statusDef && statusDef.presetStatus) {
                            if (statusDef.hasRanks) {
                                const rank = parseInt(effect.dVal) || 1;
                                setCharacterAttribute(tokenTargetData.charId, statusDef.getVariable(), rank);
                                outputLines.push(`${tokenTargetData.displayName} gains ${statusDef.getTitle()} ${rank}`);
                            } else {
                                setCharacterAttribute(tokenTargetData.charId, statusDef.getVariable(), "on");
                                outputLines.push(`${tokenTargetData.displayName} gains ${statusDef.getTitle()}`);
                            }
                        }
                    } else if (effect.type === "Status" && effect.subType === "Remove") {
                        const statusDef = WuxDef.Get(effect.effect);
                        if (statusDef && statusDef.presetStatus) {
                            attrHandler.addUpdate(statusDef.getVariable(), statusDef.hasRanks ? 0 : "");
                            outputLines.push(`${tokenTargetData.displayName} loses ${statusDef.getTitle()}`);
                        }
                    }
                });

                if (isSavory) {
                    outputLines.push(Harmony.Open(tokenTargetData, 1));
                }

                const messageObject = new SystemInfoMessage(outputLines);
                messageObject.setSender(tokenTargetData.displayName || "Wuxing");
                WuxMessage.SendToSenderAndGM(messageObject, msg);
            });

            attributeHandler.run();
        },

        // !givemeal <mealName>[|||savoury] — feeds a meal to each selected token.
        // If "savoury" is appended, also opens each character's Middle Dantian (Food), if the Lower one is open.
        commandGiveMeal = function (msg, targets, content) {
            const parts    = content.split("|||");
            const mealName = parts[0] ? parts[0].trim() : "";
            const isSavory = parts[1] ? parts[1].trim().toLowerCase() === "savoury" : false;

            if (targets.length === 0) {
                sendChat("System", `/w GM No tokens selected.`, null, { noarchive: true });
                return;
            }
            const meal = WuxItems.Get(mealName);
            if (meal == undefined) {
                sendChat("System", `/w GM Unknown meal: "${mealName}".`, null, { noarchive: true });
                return;
            }
            const technique = WuxTechs.Get(mealName);
            if (technique == undefined) {
                sendChat("System", `/w GM No technique found for meal: "${mealName}".`, null, { noarchive: true });
                return;
            }
            targets.forEach(function (tokenTargetData) {
                applyMealToToken(msg, tokenTargetData, meal, technique, isSavory);
            });
        },

        // ─── Cooking Event ───────────────────────────────────────────────────────────

        cookingSchemaVersion = "0.4.0",
        adventureSchemaVersion = "0.3.0",

        checkInstall = function () {
            if (!state.hasOwnProperty("WuxCookingEvent") || state.WuxCookingEvent.version !== cookingSchemaVersion) {
                state.WuxCookingEvent = {
                    version: cookingSchemaVersion,
                    active: false,
                    initiatorName: "",
                    ingredients: {},
                    tokens: {}
                };
            }
            if (!state.hasOwnProperty("WuxAdventureState") || state.WuxAdventureState.version !== adventureSchemaVersion) {
                state.WuxAdventureState = {
                    version: adventureSchemaVersion,
                    currentLocation: "",
                    waterSource: "",
                    itemDensity: "Normal"
                };
            }
        },

        // Removes items from a character's RepeatingFoods section.
        // itemCounts: { "Item Name": quantityToRemove, ... }
        deductGoodsFromCharacter = function (charId, itemCounts) {
            const nameField  = getGearField("ItemName");
            const countField = getGearField("ItemCount");
            const repeater   = new SandboxRepeatingSectionHandler("RepeatingFoods", charId);
            const prefix     = `${repeater.repeatingSection}_`;
            const nameSuffix = `_${nameField}`;

            const existingRowIds = {};
            findObjs({ _characterid: charId, _type: "attribute" })
                .forEach(function (a) {
                    const n = a.get("name");
                    if (n.startsWith(prefix) && n.endsWith(nameSuffix)) {
                        const rowId = n.slice(prefix.length, n.length - nameSuffix.length);
                        existingRowIds[a.get("current")] = rowId;
                    }
                });

            Object.keys(itemCounts).forEach(function (itemName) {
                const rowId = existingRowIds[itemName];
                if (rowId === undefined) return;
                const countAttrName = `${prefix}${rowId}_${countField}`;
                const countAttr = findObjs({ _characterid: charId, _type: "attribute", name: countAttrName })[0];
                if (countAttr) {
                    const current = parseInt(countAttr.get("current")) || 0;
                    countAttr.set("current", Math.max(0, current - itemCounts[itemName]));
                }
            });
        },

        // Returns a formatted ingredient list string for display. If viewerCharName is
        // given, that contributor's own name is shown as "You" instead of their name.
        formatIngredientList = function (viewerCharName) {
            const ingredients = state.WuxCookingEvent.ingredients;
            const entries = Object.values(ingredients);
            if (entries.length === 0) return "No ingredients";

            const groups = {};
            entries.forEach(function (ing) {
                const group = (WuxGoods.Get(ing.name) || {}).group || "Other";
                if (!groups[group]) groups[group] = [];
                groups[group].push(ing);
            });

            const groupNames = Object.keys(groups).sort();
            const sections = [];
            groupNames.forEach(function (group) {
                const ings = groups[group].sort(function (a, b) { return a.name.localeCompare(b.name); });
                const total = ings.reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
                const lines = [`[${group}] (${total})`];
                ings.forEach(function (ing) {
                    const contributorName = viewerCharName != undefined && ing.charName === viewerCharName
                        ? "You" : ing.charName;
                    const entry = ing.quantity > 1
                        ? `${ing.name} x${ing.quantity} (${contributorName})`
                        : `${ing.name} (${contributorName})`;
                    lines.push(`  ${entry}`);
                });
                sections.push(lines.join("\n"));
            });
            return sections.join("\n\n");
        },

        // Returns the recipe name the cooking event currently predicts, defaulting to
        // Tasty Meal when there aren't enough ingredients contributed yet to predict one.
        getCurrentRecipeName = function () {
            const ingredients   = state.WuxCookingEvent.ingredients;
            const totalQuantity = Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
            return totalQuantity > 0 ? predictMeal(ingredients) : "Tasty Meal";
        },

        // Returns the "Feeds: X (Y ingredients)" text for the cooking event's current ingredients.
        getFeedsText = function () {
            const ingredients   = state.WuxCookingEvent.ingredients;
            const totalQuantity = Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
            const feeds         = Math.floor(totalQuantity / 5);
            return `Feeds: ${feeds} (${totalQuantity} ingredient${totalQuantity !== 1 ? "s" : ""})`;
        },

        // Returns the feeds text plus how many people are involved in the cooking event
        // and a reminder of how many more meals are needed for everyone to eat.
        getMealCountText = function () {
            const ingredients      = state.WuxCookingEvent.ingredients;
            const totalQuantity    = Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
            const feeds            = Math.floor(totalQuantity / 5);
            const remainder        = totalQuantity % 5;
            const neededForNext    = remainder === 0 ? 5 : 5 - remainder;
            const participantCount = Object.keys(state.WuxCookingEvent.tokens).length;
            const stillNeeded      = Math.max(0, participantCount - feeds);

            return [
                getFeedsText(),
                `${neededForNext} more ingredient${neededForNext !== 1 ? "s" : ""} needed for another meal.`,
                "",
                `${participantCount} ${participantCount === 1 ? "person is" : "people are"} involved in this cooking event.`,
                stillNeeded > 0
                    ? `You need ${stillNeeded} more meal${stillNeeded !== 1 ? "s" : ""} for everyone to eat.`
                    : `You have enough meals for everyone to eat.`
            ].join("\n");
        },

        // Writes the current recipe (name + description) to a participating token's character sheet.
        applyActiveRecipeToToken = function (tokenTargetData) {
            const recipeName = getCurrentRecipeName();
            const recipeItem = WuxItems.Get(recipeName);
            const description = recipeItem && recipeItem.description ? recipeItem.description : "";

            const activeRecipeVar     = WuxDef.GetVariable("Gear_ActiveRecipe");
            const activeRecipeInfoVar = WuxDef.GetVariable("Gear_ActiveRecipe", WuxDef._info);

            setCharacterAttribute(tokenTargetData.charId, activeRecipeVar, recipeName);
            setCharacterAttribute(tokenTargetData.charId, activeRecipeInfoVar, description);
        },

        // Clears a participant's RepeatingCooking rows and empties the Active Meal data
        // (Gear_ActiveRecipe back to "0") so the Cooking Events section hides again.
        // Deliberately does NOT touch Gear_CookingIsVisible — that flag is only ever set by
        // commandStartCooking (a character joining a cooking event) or by the participant's
        // own Lock In Ingredients (commandLockIngredients). Since the
        // whole Cooking Events panel is already hidden by the Gear_ActiveRecipe reset below,
        // leaving a stale lock-in flag behind is harmless — it gets reset to "0" for real the
        // next time this character joins a cooking event.
        clearCookingDataForToken = function (participant) {
            clearCookingRows(participant.charId);

            const activeRecipeVar     = WuxDef.GetVariable("Gear_ActiveRecipe");
            const activeRecipeInfoVar = WuxDef.GetVariable("Gear_ActiveRecipe", WuxDef._info);

            setCharacterAttribute(participant.charId, activeRecipeVar, "0");
            setCharacterAttribute(participant.charId, activeRecipeInfoVar, "");
        },

        // Same end-state as clearCookingDataForToken, minus the RepeatingCooking row scan —
        // by the time a cook succeeds every participant has already locked in and cleared
        // their own rows client-side, so this only needs the (cheap, targeted) attribute
        // resets. Safe to loop over every participant in one call, unlike clearCookingRows'
        // unfiltered per-character findObjs scan, which is what used to freeze the API here.
        // Also deliberately does NOT touch Gear_CookingIsVisible — see clearCookingDataForToken.
        endCookingForToken = function (participant) {
            setCharacterAttribute(participant.charId, WuxDef.GetVariable("Gear_ActiveRecipe"), "0");
            setCharacterAttribute(participant.charId, WuxDef.GetVariable("Gear_ActiveRecipe", WuxDef._info), "");
        },

        // Pushes the current predicted recipe (if changed), the meal count, and each
        // participant's personalized ingredient list to every character in the cooking event.
        // Deliberately does NOT touch Gear_CookingIsVisible — that flag now means "this
        // participant has locked in," set only by their own Lock in Ingredients click and
        // reset only at the start/end of the event. It must not be recomputed here just
        // because someone else added or removed an ingredient from the shared pot.
        broadcastCookingUpdate = function (recipeChanged) {
            const activeIngredientListVar = WuxDef.GetVariable("Gear_ActiveIngredientList");
            const mealCountVar            = WuxDef.GetVariable("Gear_MealCount");
            const mealCountText            = getMealCountText();
            Object.values(state.WuxCookingEvent.tokens).forEach(function (participant) {
                if (recipeChanged) {
                    applyActiveRecipeToToken(participant);
                }
                setCharacterAttribute(participant.charId, activeIngredientListVar, formatIngredientList(participant.charName));
                setCharacterAttribute(participant.charId, mealCountVar, mealCountText);
            });
        },

        // A character's Cook check: its Cook skill, the Advantage Master Chef gives and Exhausted
        // takes away, a hover line for each (notes), and a rating to compare cooks by. Keeping 2
        // of 3 dice instead of rolling 2 averages about 1.5 more or less, and 2 of 4 about 2.3.
        cookAdvantageRating = [0, 1.5, 2.3],

        getCookCheck = function (charId) {
            const cookSkillVar = WuxDef.GetVariable("Skill_Cook");
            const attributeHandler = new SandboxAttributeHandler(charId);
            attributeHandler.addMod(cookSkillVar);
            const isMasterChef = hasPerk(charId, "Master Chef");
            const condition = CheckRoll.GetState({ charId: charId }, "Cook");
            const check = { mod: 0, advantage: (isMasterChef ? 1 : 0) + condition.advantage, rating: 0, notes: condition.notes };
            if (isMasterChef) check.notes.push("Master Chef: +1 Advantage");
            attributeHandler.addFinishCallback(function (attrHandler) {
                check.mod = attrHandler.parseInt(cookSkillVar, 0, false);
            });
            attributeHandler.run();
            check.rating = check.mod + Math.sign(check.advantage) * cookAdvantageRating[Math.abs(check.advantage)];
            return check;
        },

        // Writes each participant's Cook skill value to Gear_CookingScore, with its
        // Advantage or Disadvantage, marking the best cook (ties included, see getCookCheck).
        updateCookingScores = function () {
            const participants = Object.values(state.WuxCookingEvent.tokens);
            if (participants.length === 0) return;

            const scores = participants.map(function (participant) {
                return { participant: participant, check: getCookCheck(participant.charId) };
            });
            const bestRating = scores.reduce(function (max, s) { return Math.max(max, s.check.rating); }, -Infinity);

            const cookingScoreVar = WuxDef.GetVariable("Gear_CookingScore");
            scores.forEach(function (s) {
                const score = s.check.advantage !== 0
                    ? `${s.check.mod}, +${Math.abs(s.check.advantage)} ${s.check.advantage > 0 ? "Advantage" : "Disadvantage"}` : `${s.check.mod}`;
                const label = s.check.rating === bestRating ? `${score} (You are the best cook)` : score;
                setCharacterAttribute(s.participant.charId, cookingScoreVar, label);
            });
        },

        commandViewCooking = function (msg) {
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w "${msg.who}" No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const ingredients   = state.WuxCookingEvent.ingredients;
            const hasIngredients = Object.keys(ingredients).length > 0;
            const totalQuantity = hasIngredients
                ? Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0)
                : 0;
            const predicted     = hasIngredients ? predictMeal(ingredients) : null;
            const predictedItem = predicted ? WuxItems.Get(predicted) : null;

            const outputLines   = [
                predicted ? `Recipe: ${predicted}` : "",
                predictedItem && predictedItem.description ? predictedItem.description : "",
                `-------------------`,
                `Cooking contributions:`,
                hasIngredients ? formatIngredientList() : "No ingredients contributed yet.",
                `-------------------`,
                getMealCountText(),
                `[View Recipes](!viewrecipes)`
            ].filter(function (l) { return l !== ""; });
            const messageObject = new SystemInfoMessage(outputLines);
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSender(messageObject, msg);
        },

        commandEndCooking = function (msg) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can end a cooking event.`, null, { noarchive: true });
                return;
            }
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w GM No cooking event is in progress.`, null, { noarchive: true });
                return;
            }

            // Return every contributed ingredient to its owner's RepeatingFoods, as if each had been deleted.
            const returnByChar = {};
            Object.values(state.WuxCookingEvent.ingredients).forEach(function (ing) {
                if (!returnByChar[ing.charId]) returnByChar[ing.charId] = {};
                returnByChar[ing.charId][ing.name] = (returnByChar[ing.charId][ing.name] || 0) + ing.quantity;
            });
            Object.keys(returnByChar).forEach(function (charId) {
                addGoodsToCharacter(charId, returnByChar[charId]);
            });

            // Clear RepeatingCooking and reset the Active Recipe for every participant.
            Object.values(state.WuxCookingEvent.tokens).forEach(function (participant) {
                clearCookingDataForToken(participant);
            });

            state.WuxCookingEvent.active = false;
            state.WuxCookingEvent.initiatorName = "";
            state.WuxCookingEvent.ingredients = {};
            state.WuxCookingEvent.tokens = {};
            sendChat("System", `/w GM Cooking event ended. Ingredients cleared.`, null, { noarchive: true });
        },

        formatNameList = function (names) {
            if (names.length === 1) return names[0];
            if (names.length === 2) return `${names[0]} and ${names[1]}`;
            return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
        },

        commandSeeMaterials = function (msg) {
            const foodGroups    = ["Compound", "Fruit", "Protein", "Starch", "Sugar", "Supplement", "Vegetable"];
            const forage          = getForageData();
            const items           = forage ? forage.items.filter(function (item) {
                return foodGroups.indexOf(item.group) !== -1;
            }) : WuxGoods.Filter([new DatabaseFilterData("group", foodGroups)]);

            const grouped = {};
            foodGroups.forEach(function (g) { grouped[g] = []; });
            items.forEach(function (item) {
                if (grouped[item.group]) grouped[item.group].push(item);
            });

            const sections = foodGroups
                .filter(function (g) { return grouped[g].length > 0; })
                .map(function (g) {
                    const sorted  = grouped[g].sort(function (a, b) { return a.name.localeCompare(b.name); });
                    const recipes = WuxItems.Filter([new DatabaseFilterData("goodsComponents", g)]);
                    const recipeList = recipes.length > 0
                        ? `Used in Recipes: ${formatNameList(recipes.map(function (r) { return r.name; }))}`
                        : "";
                    const lines   = [`[${g}]`];
                    sorted.forEach(function (item) {
                        const suffix = recipeList ? ` — ${recipeList}` : "";
                        lines.push(`  ${item.name}${suffix}`);
                    });
                    return lines.join("\n");
                });

            const outputLines = [
                "Available Materials",
                sections.join("\n\n")
            ];
            const messageObject = new SystemInfoMessage(outputLines);
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSender(messageObject, msg);
        },

        // !hunt — anyone can hunt (a downtime option). Rolls Notice (DC 7) then the best
        // Athletic skill (DC 10) for each selected token. On success picks a random AnimalType,
        // rolls a loot table 3+2+1 times (plus 1 per point over 10), and adds Protein items to
        // RepeatingFoods and Animal Good items to RepeatingGear. Problems are whispered to
        // whoever ran the command.
        commandHunt = function (msg) {
            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                sendChat("System", `/w "${msg.who}" No tokens selected.`, null, { noarchive: true });
                return;
            }

            const animalTypes = WuxDef.Filter([new DatabaseFilterData("group", "AnimalType")]);
            if (animalTypes.length === 0) {
                sendChat("System", `/w "${msg.who}" No AnimalType definitions found.`, null, { noarchive: true });
                return;
            }

            const noticeVar    = WuxDef.GetVariable("Skill_Notice");
            const athleticDefs = WuxDef.Filter([new DatabaseFilterData("subGroup", "Athletics")]);

            _.each(targets, function (tokenTargetData) {
                const noticeDie   = rollGatheringCheck(tokenTargetData, "Notice");
                const athleticDie = rollGatheringCheck(tokenTargetData);

                const attrHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                attrHandler.addMod(noticeVar);
                athleticDefs.forEach(function (skillDef) {
                    attrHandler.addMod(WuxDef.GetVariable(skillDef.name));
                });

                attrHandler.addFinishCallback(function (handler) {
                    const noticeMod   = handler.parseInt(noticeVar, 0, false);
                    noticeDie.addModToRoll(noticeMod);
                    const noticeTotal = noticeDie.total;
                    const noticeDisp  = Format.ShowTooltip(noticeTotal.toString(), noticeDie.getTooltip());

                    if (noticeTotal < 7) {
                        sendForageMessage(msg, tokenTargetData, "Hunting", [
                            `Notice Check: ${noticeDisp}`,
                            `No creatures found.`
                        ]);
                        return;
                    }

                    // Pick the athletic skill with the highest modifier.
                    let bestMod  = -Infinity;
                    let bestDef  = null;
                    athleticDefs.forEach(function (skillDef) {
                        const mod = handler.parseInt(WuxDef.GetVariable(skillDef.name), 0, false);
                        if (mod > bestMod) { bestMod = mod; bestDef = skillDef; }
                    });

                    athleticDie.addModToRoll(bestMod);
                    const athleticTotal = athleticDie.total;
                    const skillName     = bestDef ? bestDef.title : "Athletics";
                    const athleticDisp  = Format.ShowTooltip(athleticTotal.toString(), athleticDie.getTooltip());

                    if (athleticTotal < 10) {
                        sendForageMessage(msg, tokenTargetData, "Hunting", [
                            `Notice Check: ${noticeDisp}`,
                            `${skillName} Check: ${athleticDisp}`,
                            `Failed Hunt.`
                        ]);
                        return;
                    }

                    // Pick a random animal type and get its goods.
                    const animalDef    = animalTypes[Math.floor(Math.random() * animalTypes.length)];
                    const desc         = animalDef.getDescription("");
                    const locMatch     = desc.match(/location:([^|;]+)/);
                    const filterValues = locMatch
                        ? locMatch[1].split(",").map(function (s) { return s.trim(); }).filter(Boolean)
                        : [];
                    const animalGoods  = filterValues.length > 0
                        ? WuxGoods.Filter([new DatabaseFilterData("location", filterValues)])
                        : [];

                    if (animalGoods.length === 0) {
                        sendForageMessage(msg, tokenTargetData, "Hunting", [
                            `Notice Check: ${noticeDisp}`,
                            `${skillName} Check: ${athleticDisp}`,
                            `No loot items defined for ${animalDef.title}.`
                        ]);
                        return;
                    }

                    const pickItem = function () {
                        return animalGoods[Math.floor(Math.random() * animalGoods.length)];
                    };

                    // Roll 3 times granting 3, 2, 1. Each point over 10 = 1 bonus roll.
                    const itemCounts = {};
                    const addLoot = function (item, count) {
                        itemCounts[item.name] = (itemCounts[item.name] || 0) + count;
                    };
                    addLoot(pickItem(), 3);
                    addLoot(pickItem(), 2);
                    addLoot(pickItem(), 1);
                    const bonusRolls = athleticTotal - 10;
                    for (let i = 0; i < bonusRolls; i++) {
                        addLoot(pickItem(), 1);
                    }

                    // Route items by group to the correct repeating section.
                    const foodItems = {};
                    const gearItems = {};
                    Object.keys(itemCounts).forEach(function (itemName) {
                        const item  = WuxGoods.Get(itemName);
                        const group = item ? item.group : "";
                        if (group === "Protein") {
                            foodItems[itemName] = itemCounts[itemName];
                        } else if (group === "Animal Good") {
                            gearItems[itemName] = itemCounts[itemName];
                        }
                    });
                    if (Object.keys(foodItems).length > 0) addGoodsToCharacter(tokenTargetData.charId, foodItems);
                    if (Object.keys(gearItems).length > 0) addAnimalGoodToCharacter(tokenTargetData.charId, gearItems);

                    const outputLines = [
                        `Quarry: ${animalDef.title}`,
                        `Notice Check: ${noticeDisp}`,
                        `${skillName} Check: ${athleticDisp}`,
                        `Items obtained:`
                    ];
                    Object.keys(itemCounts).sort().forEach(function (itemName) {
                        const item    = WuxGoods.Get(itemName);
                        const display = item ? (item.title || item.name) : itemName;
                        outputLines.push(`  ${display} x${itemCounts[itemName]}`);
                    });

                    sendForageMessage(msg, tokenTargetData, "Hunting", outputLines);
                });

                attrHandler.run();
            });
        },

        // !fish — anyone can fish (a downtime option). Rolls the best Athletic skill (DC 8) for
        // each selected token and grants loot from items matching the current water source
        // location. Requires a water source to be set in state. The [Fish] button in Adventure
        // Options is hidden when none is set. Problems are whispered to whoever ran the command.
        commandFish = function (msg) {
            const whisperSender = function (text) {
                sendChat("System", `/w "${msg.who}" ${text}`, null, { noarchive: true });
            };
            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                whisperSender(`No tokens selected.`);
                return;
            }

            const waterSource = (state.WuxAdventureState || {}).waterSource || "";
            if (!waterSource || waterSource === "No Water") {
                whisperSender(`No water source is set.`);
                return;
            }

            const fishItems = WuxGoods.Filter([new DatabaseFilterData("location", [waterSource])]);
            if (fishItems.length === 0) {
                whisperSender(`No items found for water source: ${waterSource}.`);
                return;
            }

            const tables        = buildLootTables(fishItems);
            const athleticDefs  = WuxDef.Filter([new DatabaseFilterData("subGroup", "Athletics")]);
            const densityDomain = getItemDensityConfig().fishing;
            const minThreshold  = applyDensityThreshold(8, densityDomain);

            _.each(targets, function (tokenTargetData) {
                const athleticDie = rollGatheringCheck(tokenTargetData);

                const attrHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                athleticDefs.forEach(function (skillDef) {
                    attrHandler.addMod(WuxDef.GetVariable(skillDef.name));
                });

                attrHandler.addFinishCallback(function (handler) {
                    let bestMod = -Infinity;
                    let bestDef = null;
                    athleticDefs.forEach(function (skillDef) {
                        const mod = handler.parseInt(WuxDef.GetVariable(skillDef.name), 0, false);
                        if (mod > bestMod) { bestMod = mod; bestDef = skillDef; }
                    });

                    athleticDie.addModToRoll(bestMod);
                    const athleticTotal = athleticDie.total;
                    const skillName     = bestDef ? bestDef.title : "Athletics";
                    const athleticDisp  = Format.ShowTooltip(athleticTotal.toString(), athleticDie.getTooltip());

                    if (athleticTotal < minThreshold) {
                        sendForageMessage(msg, tokenTargetData, "Fishing", [
                            `Water: ${waterSource}`,
                            `${skillName} Check: ${athleticDisp}`,
                            `No catch.`
                        ]);
                        return;
                    }

                    const rolls = [];
                    addRoll(rolls, athleticTotal, tables.allRarities, applyDensityThreshold(8, densityDomain),  1, applyDensityCap(3, densityDomain));
                    addRoll(rolls, athleticTotal, tables.allRarities, applyDensityThreshold(10, densityDomain), 1, applyDensityCap(2, densityDomain));
                    addRoll(rolls, athleticTotal, tables.allRarities, applyDensityThreshold(12, densityDomain), 1, applyDensityCap(2, densityDomain));
                    addRoll(rolls, athleticTotal, tables.allRarities, applyDensityThreshold(14, densityDomain), 1, applyDensityCap(2, densityDomain));

                    let itemCounts = {};
                    rolls.forEach(function (loot) {
                        itemCounts[loot.item.name] = (itemCounts[loot.item.name] || 0) + loot.count;
                    });
                    itemCounts = applyRarityToItemCounts(itemCounts);

                    const foodItems = {};
                    const gearItems = {};
                    Object.keys(itemCounts).forEach(function (itemName) {
                        const item  = WuxGoods.Get(itemName);
                        const group = item ? item.group : "";
                        if (group === "Protein" || group === "Seafood") {
                            foodItems[itemName] = itemCounts[itemName];
                        } else if (group === "Animal Good") {
                            gearItems[itemName] = itemCounts[itemName];
                        }
                    });
                    if (Object.keys(foodItems).length > 0) addGoodsToCharacter(tokenTargetData.charId, foodItems);
                    if (Object.keys(gearItems).length > 0) addAnimalGoodToCharacter(tokenTargetData.charId, gearItems);

                    const outputLines = [
                        `Water: ${waterSource}`,
                        `${skillName} Check: ${athleticDisp}`,
                        `Items caught:`
                    ];
                    Object.keys(itemCounts).sort().forEach(function (itemName) {
                        const item    = WuxGoods.Get(itemName);
                        const display = item ? (item.title || item.name) : itemName;
                        outputLines.push(`  ${display} x${itemCounts[itemName]}`);
                    });

                    sendForageMessage(msg, tokenTargetData, "Fishing", outputLines);
                });

                attrHandler.run();
            });
        },

        // ─── Crafting ───────────────────────────────────────────────────────────────

        // A project on a character's Crafting card: name(suffix) is the full name of one of its
        // row's attributes (Gear_Project, WuxCrafting.MakeProject), read(suffix) its value.
        getCraftProject = function (charId, rowId) {
            const section = new SandboxRepeatingSectionHandler("RepeatingCrafting", charId);
            const attrHandler = new SandboxAttributeHandler(charId);
            const name = suffix => section.getFieldName(rowId, WuxDef.GetVariable("Gear_Project", suffix));
            return { charId: charId, rowId: rowId, name: name, read: suffix => attrHandler.parseString(name(suffix), "", false) };
        },

        // The character's projects that still need work or are fermenting. The sheet keeps their row ids in one
        // attribute, so this reads a few attributes by name and never scans them all.
        getOpenCraftProjects = function (charId) {
            const ids = new SandboxAttributeHandler(charId).parseString(WuxDef.GetVariable("Gear_Project", "ids"), "", false);
            return `${ids}`.split(",").filter(id => id !== "" && id !== "0")
                .map(id => getCraftProject(charId, id)).filter(project => ["work", "wait"].includes(project.read("state")));
        },

        // Puts a finished project's item in its Inventory list and takes the project off the
        // Crafting card (removeCraftProject). Done here, not by the sheet's own code: a sheet worker the API starts
        // runs inside the API sandbox, which can't do all the sheet's Add Items does (it also
        // rebuilds the technique lists). So the item is never equipped on its own.
        deliverCraftProject = function (project) {
            const item = WuxItems.Get(project.read("item"));
            addCraftedItem(project.charId, item, parseInt(project.read("count")) || 1);
            removeCraftProject(project);
        },

        removeCraftProject = function (project) {
            const prefix = project.name("").slice(0, -WuxDef.GetVariable("Gear_Project", "").length).toLowerCase();
            findObjs({ _characterid: project.charId, _type: "attribute" }).forEach(function (attribute) {
                if (attribute.get("name").toLowerCase().startsWith(prefix)) attribute.remove();
            });
            const idsVar = WuxDef.GetVariable("Gear_Project", "ids");
            const ids = new SandboxAttributeHandler(project.charId).parseString(idsVar, "", false);
            setCharacterAttribute(project.charId, idsVar, `${ids}`.split(",")
                .filter(id => id !== "" && id !== "0" && id.toLowerCase() !== project.rowId.toLowerCase()).join(",") || "0");
        },

        // Whether a character knows a passive technique of one of their jobs: the job is
        // learned and they have reached the technique's tier.
        hasJobTechnique = function (charId, techniqueName) {
            const technique = WuxTechs.Get(techniqueName);
            if (technique == undefined) return false;
            const job = WuxDef.Filter([new DatabaseFilterData("group", "Job")]).find(def => def.getTitle() === technique.techSet);
            const attrHandler = new SandboxAttributeHandler(charId);
            return job != undefined && attrHandler.parseString(job.getVariable(), "", false) === "on"
                && attrHandler.parseInt(WuxDef.GetVariable("CR"), 0, false) >= technique.tier;
        },

        // Content: "charId|||rowId". Craft Check on the sheet's Crafting card or the GM's Rest
        // card: one check on a project. A success fills in its progress; a failure only
        // takes the time. How often is up to the table.
        commandCraftCheck = function (msg, content) {
            const pressed = findPressedProject(msg, content, "work");
            if (pressed == undefined) return;
            const {charId, project, recipe, title, name} = pressed;
            if (recipe.isMeal) {
                cookMealProject(charId, project, recipe, title, name);
                return;
            }

            const check = WuxCrafting.GetCheck(recipe, project.read("way"),
                perkName => hasPerk(charId, perkName), techniqueName => hasJobTechnique(charId, techniqueName));
            const outputLines = [`${name} works on ${title}`];
            let isSuccess = true;
            let isDelivered = false;
            if (check.dc > 0) {
                const roll = CheckRoll.Roll({ charId: charId }, check.advantage, check.skill);
                roll.addModToRoll(new SandboxAttributeHandler(charId).parseInt(WuxDef.GetVariable(`Skill_${check.skill}`), 0, false));
                if (check.advantage > 0) roll.addNote(`${check.source}: +${check.advantage} Advantage`);
                isSuccess = roll.total >= check.dc;
                outputLines.push(`${WuxCrafting.GetSkillTitle(check.skill)} Check: ${Format.ShowTooltip(roll.total, roll.getTooltip())} against DC ${check.dc}`);
            }

            if (isSuccess) {
                const progress = WuxCrafting.MakeProgress(recipe, parseInt(project.read("done")) || 0, check.steps);
                const isFinished = progress.state === "done";
                const isWaiting = isFinished && recipe.wait > 0;
                writeCraftProject(project, isWaiting ? Object.assign({}, progress, WuxCrafting.MakeWait(recipe, 0)) : progress);
                const quickNote = check.steps > 1 && recipe.time > 1 ? ` (${check.quick} counts a success as ${check.steps})` : "";
                outputLines.push(`${check.dc > 0 ? "Success. " : ""}${progress.progress}${quickNote}`);
                if (isFinished) {
                    outputLines.push("The work is finished");
                    outputLines.push(isWaiting ? `Fermenting, ${WuxCrafting.GetWaitProgressText(recipe, 0)}` : getDeliveryText(recipe, title));
                    isDelivered = !isWaiting;
                }
            } else {
                outputLines.push(`No progress this ${check.stretch}, nothing is lost`);
            }

            sendCraftMessage(name, title, outputLines);
            if (isDelivered) deliverCraftProject(project);
        },

        // A meal made on the Crafting card. Its one check always makes something to eat, handed
        // out in the chat like the cooking event's, and the project is over.
        cookMealProject = function (charId, project, recipe, title, name) {
            const count = parseInt(project.read("count")) || 1;
            removeCraftProject(project);
            sendCraftMessage(name, title, [`${name} cooks a meal`].concat(rollMeal(getCookCheck(charId), recipe, count)));
        },

        // Rolls the Cook check for a meal: under its DC it is a Bland Meal, and from SavouryDC a
        // Savoury one. Returns the chat's lines, with the button that gives it to who eats it.
        rollMeal = function (cookCheck, recipe, feeds) {
            const roll = new DieRoll();
            roll.rollSkillCheck(cookCheck.advantage, cookCheck.mod);
            cookCheck.notes.forEach(note => roll.addNote(note));

            const mealName = roll.total < recipe.dc ? "Bland Meal" : recipe.name;
            const isSavoury = roll.total >= WuxCrafting.SavouryDC;
            return [
                `Cook Check: ${Format.ShowTooltip(roll.total, roll.getTooltip())}`,
                `Created a ${isSavoury ? `Savoury ${mealName}` : mealName} for ${feeds}`,
                `[Give Meal](!givemeal ${mealName}${isSavoury ? "|||savoury" : ""})`
            ];
        },

        // Content: "charId|||rowId|||waited". Mark Long Rest on the Crafting card or the GM's
        // Rest card: one long rest of a drink's wait has passed. What counts as one is up to
        // the table. waited is how many were marked off when the button was made, so pressing
        // the same one twice marks it once.
        commandCraftWait = function (msg, content) {
            const pressed = findPressedProject(msg, content, "wait");
            if (pressed == undefined) return;
            const {project, recipe, title, name} = pressed;
            const waited = parseInt(project.read("waited")) || 0;
            if (parseInt(content.split("|||")[2]) !== waited) {
                sendChat("System", `/w "${msg.who}" That long rest is already marked off. ${title}: ${WuxCrafting.GetWaitProgressText(recipe, waited)}.`, null, { noarchive: true });
                return;
            }

            const progress = WuxCrafting.MakeWait(recipe, waited + 1);
            writeCraftProject(project, progress);
            if (progress.state !== "done") {
                sendCraftMessage(name, title, [`${name}'s ${title} is fermenting`, WuxCrafting.GetWaitProgressText(recipe, waited + 1)]);
                return;
            }
            sendCraftMessage(name, title, [`${name}'s ${title} is ready`, WuxCrafting.GetWaitProgressText(recipe, waited + 1), getDeliveryText(recipe, title)]);
            deliverCraftProject(project);
        },

        // The project a crafting button was pressed for: {charId, project, recipe, title, name
        // of the character}. undefined, with a whisper saying why, unless it is in that state.
        findPressedProject = function (msg, content, state) {
            const [charId, rowId] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            const project = character != undefined && rowId ? getCraftProject(charId, rowId) : undefined;
            const recipe = project != undefined ? WuxCrafting.GetRecipe(project.read("item")) : undefined;
            const title = recipe != undefined ? project.read("") : "";
            const currentState = recipe != undefined ? project.read("state") : "";
            if (currentState !== state) {
                const problem = recipe == undefined ? "That project is no longer on the Crafting card."
                    : currentState === "wait" ? `${title} is already finished and fermenting.` : `${title} is ${currentState === "work" ? "not" : "already"} finished.`;
                sendChat("System", `/w "${msg.who}" ${problem}`, null, { noarchive: true });
                return undefined;
            }
            const target = new TargetData();
            target.charId = charId;
            target.setCharacterData();
            return {charId: charId, project: project, recipe: recipe, title: title, name: target.displayName || character.get("name")};
        },

        writeCraftProject = function (project, fields) {
            Object.keys(fields).forEach(suffix => setCharacterAttribute(project.charId, project.name(suffix), fields[suffix]));
        },

        getDeliveryText = function (recipe, title) {
            return `${title} added to ${WuxCrafting.GetGearList(recipe.name).title}`;
        },

        // itemTitle: shown at the right of the card's "Crafting" title.
        sendCraftMessage = function (name, itemTitle, lines) {
            sendTitledMessage(name, "Crafting", itemTitle, lines);
        },

        // A foraging result: what was done and who did it in a title bar, for them and the GM.
        sendForageMessage = function (msg, tokenTargetData, activity, lines) {
            const name = tokenTargetData.displayName || "Wuxing";
            const header = TargetReference.OptionCard.Header(activity, name);
            const messageObject = new SystemInfoMessage([`${header}${lines[0]}`].concat(lines.slice(1)));
            messageObject.setSender(name);
            WuxMessage.SendToSenderAndGM(messageObject, msg);
        },

        sendTitledMessage = function (name, title, itemTitle, lines) {
            sendMessageFrom(name, [`${TargetReference.OptionCard.Header(title, itemTitle)}${lines[0]}`].concat(lines.slice(1)));
        },

        sendMessageFrom = function (name, lines) {
            const messageObject = new SystemInfoMessage(lines);
            messageObject.setSender(name);
            WuxMessage.Send(messageObject);
        },

        // The Rest card's buttons for the projects of the characters who rested, a Craft Check
        // for each open one and a long rest for each that ferments, as one chat line: the card
        // only has room for a few. "" for none.
        getCraftCheckButtons = function (targets) {
            const card = TargetReference.OptionCard;
            const names = new Map(targets.filter(target => target.charId).map(target => [target.charId, target.displayName]));
            const projects = [...names.keys()].flatMap(getOpenCraftProjects);
            const makeSection = (title, state, command, getProgress, getExtra) => {
                const buttons = projects.filter(project => project.read("state") === state).map(project =>
                    card.Button(`${names.size > 1 ? `${names.get(project.charId)}: ` : ""}${project.read("")} (${getProgress(project)})`,
                        `${command} ${project.charId}|||${project.rowId}${getExtra(project)}`));
                return buttons.length > 0 ? card.Section(title) + card.Grid(1, buttons) : "";
            };
            return makeSection("Craft Checks", "work", "craftcheck", project => project.read("progress"), () => "")
                + makeSection("Mark a Long Rest", "wait", "craftwait",
                    project => WuxCrafting.GetWaitProgressText(WuxCrafting.GetRecipe(project.read("item")), project.read("waited")),
                    project => `|||${project.read("waited")}`);
        },

        // ─── Giving Items and Jin ───────────────────────────────────────────────────

        // The sheet's Inventory lists, by the name its Give buttons send (giveButton, WuxGS-Base.js).
        giveLists = { Equipment: "Item", Consumables: "Consumables", Gear: "Gear", Foods: "Foods" },

        whisperToPlayer = function (msg, text) {
            sendChat("System", `/w "${getPlayerName(msg)}" ${text}`, null, { noarchive: true });
        },

        // msg.who is whoever the player speaks as, which a whisper may not reach.
        getPlayerName = function (msg) {
            const player = getObj("player", msg.playerid);
            return (player != undefined ? player.get("_displayname") : "") || msg.who.replace(" (GM)", "");
        },

        // Whether the player may give from this character, with a whisper when not.
        checkCanGive = function (msg, character, problem) {
            const controllers = `${character.get("controlledby") || ""}`.split(",");
            const canGive = playerIsGM(msg.playerid) || controllers.includes("all") || controllers.includes(msg.playerid);
            if (!canGive) whisperToPlayer(msg, `Only someone who controls ${character.get("name")} can ${problem || "give what they have"}.`);
            return canGive;
        },

        getCharacterDisplayName = function (character) {
            const target = new TargetData();
            target.charId = character.get("_id");
            target.setCharacterData();
            return target.displayName || character.get("name");
        },

        // What an offer gives, an item or Jin: {title, spare, problem (why none can be given, ""
        // for nothing), getCard(offerId), move(toId, count), getAmountText(count)}.
        getGift = function (offer, name) {
            return offer.catalog === "Jin" ? getJinGift(offer, name) : getItemGift(offer, name);
        },

        getItemGift = function (offer, name) {
            const list = getInventoryList(offer.catalog);
            const row = findInventoryRow(offer.charId, list.section, offer.itemName);
            return {
                title: offer.itemName,
                spare: row != undefined ? row.spare : 0,
                problem: getSpareProblem(row, name, offer.itemName, "give", "give it away"),
                getCard: offerId => getGiveCard(row, offer.itemName, offerId),
                move: (toId, count) => moveInventoryItem(offer.charId, toId, list, offer.itemName, count),
                getAmountText: count => `${count} ${offer.itemName}`
            };
        },

        // Why none of a row's items can leave it, or "". One that is equipped or on the belt stays.
        getSpareProblem = function (row, name, itemName, verb, verbIt) {
            if (row == undefined || row.count + row.onBelt <= 0) return `${name} has no ${itemName} to ${verb}.`;
            if (row.spare > 0) return "";
            return row.onBelt > 0 ? `${name}'s ${itemName} is on the belt. Take it off to ${verbIt}.`
                : `${name} has ${itemName} equipped. Unequip it to ${verbIt}.`;
        },

        getJin = function (charId) {
            return parseFloat(new SandboxAttributeHandler(charId).parseString(WuxDef.GetVariable("Jin"), "", false)) || 0;
        },

        addJin = function (charId, amount) {
            setCharacterAttribute(charId, WuxDef.GetVariable("Jin"), `${Math.round((getJin(charId) + amount) * 100) / 100}`);
        },

        getJinGift = function (offer, name) {
            const title = WuxDef.GetTitle("Jin");
            const owned = getJin(offer.charId);
            const spare = Math.max(0, Math.floor(owned));
            return {
                title: title,
                spare: spare,
                problem: spare > 0 ? "" : `${name} has no ${title} to give.`,
                getCard: offerId => TargetReference.OptionCard.Header(title, WuxDef.GetTitle("Title_Currency"))
                    + `<div class="sheet-wuxOptNote">${getGiveStat("To give", `${spare} J`)}</div>`
                    + getGiveButton(offerId, spare, `How much of ${spare} J?`),
                move: function (toId, count) {
                    addJin(toId, count);
                    addJin(offer.charId, -1 * count);
                },
                getAmountText: count => `${count} J`
            };
        },

        getGiveStat = function (title, text) {
            return text !== "" ? `<span class="sheet-wuxCardStat">${title} <b>${text}</b></span> ` : "";
        },

        // The button that gives it. Roll20 asks the amount and the token when it is pressed;
        // written out instead of as codes, it would try to now.
        getGiveButton = function (offerId, spare, question) {
            const amount = spare > 1 ? `&#63;{${question}|1}` : "1";
            return TargetReference.OptionCard.Grid(1, [
                TargetReference.OptionCard.Button("Choose Who Gets It", `giveitemto ${offerId}|||${amount}|||&#64;{target|Who gets it?|token_id}`, "primary")
            ]);
        },

        // Why an item can't be given (or sold, with that outcome), as a card like the one Give sends.
        whisperGiveProblem = function (msg, name, itemName, problem, outcome) {
            const messageObject = new SystemInfoMessage(`${TargetReference.OptionCard.Header(itemName, outcome || "Not given")}<div class="sheet-wuxCardDesc">${problem}</div>`);
            messageObject.setSender(name);
            WuxMessage.Send(messageObject, [`"${getPlayerName(msg)}"`]);
        },

        // Content: "charId|||list|||item name". Give on an item's card.
        commandGiveItem = function (msg, content) {
            const [charId, listName, itemName] = content.split("|||").map(part => part.trim());
            if (giveLists[listName] == undefined || !itemName) return;
            sendGiveCard(msg, { charId: charId, catalog: giveLists[listName], itemName: itemName });
        },

        // Content: "charId". Give in the sidebar's Currency section.
        commandGiveJin = function (msg, content) {
            sendGiveCard(msg, { charId: content.trim(), catalog: "Jin", itemName: "" });
        },

        // Whispers what the offer gives to the player, with the button that gives it. Each card
        // gives once (state.WuxGiveOffers), and a new one for the same thing replaces the one before.
        sendGiveCard = function (msg, newOffer) {
            const character = newOffer.charId ? getObj("character", newOffer.charId) : undefined;
            if (character == undefined || !checkCanGive(msg, character)) return;
            const name = getCharacterDisplayName(character);
            const gift = getGift(newOffer, name);
            if (gift.problem !== "") {
                whisperGiveProblem(msg, name, gift.title, gift.problem);
                return;
            }

            const offers = state.WuxGiveOffers = state.WuxGiveOffers || {};
            Object.keys(offers).forEach(function (id) {
                if (["charId", "catalog", "itemName"].every(key => offers[id][key] === newOffer[key])) delete offers[id];
            });
            const offerId = `${Date.now().toString(36)}${randomInteger(1000000).toString(36)}`;
            offers[offerId] = newOffer;

            const messageObject = new SystemInfoMessage(gift.getCard(offerId));
            messageObject.setSender(name);
            WuxMessage.Send(messageObject, [`"${getPlayerName(msg)}"`]);
        },

        getGiveCard = function (row, itemName, offerId) {
            const card = TargetReference.OptionCard;
            const read = function (key, slot) {
                const text = row.get(getGearField(key), slot).trim();
                return text === "0" ? "" : text;
            };
            const group = [read("ItemGroup"), read("ItemGroup", "max")].filter(text => text !== "").join(", ");

            let output = card.Header(itemName, group);
            output += `<div class="sheet-wuxOptNote">${getGiveStat("To give", `${row.spare}`)}${getGiveStat("Bulk", row.get(getGearField("ItemBulk")))}${getGiveStat("Value", read("ItemBaseValue") !== "" ? `${read("ItemBaseValue")} J` : "")}</div>`;
            if (read("ItemTrait") !== "") output += `<div class="sheet-wuxOptNote">${read("ItemTrait")}</div>`;
            if (read("ItemDescription") !== "") output += `<div class="sheet-wuxCardDesc">${read("ItemDescription").replace(/\n/g, "<br />")}</div>`;
            if (read("ItemLocation") !== "") output += `<div class="sheet-wuxOptNote">${getGiveStat(WuxDef.GetTitle("ItemLocation"), read("ItemLocation"))}</div>`;
            output += card.Section("Give");
            if (row.isEquipped) output += `<div class="sheet-wuxOptNote">The equipped one stays. Unequip it to give it too.</div>`;
            return output + getGiveButton(offerId, row.spare, `How many of ${row.spare}?`);
        },

        // Content: "offerId|||amount|||tokenId", the button on a Give card. Anything refused
        // leaves the card usable; once given, it is not.
        commandGiveItemTo = function (msg, content) {
            const [offerId, amount, tokenId] = content.split("|||").map(part => part.trim());
            const offers = state.WuxGiveOffers || {};
            const offer = Object.prototype.hasOwnProperty.call(offers, offerId) ? offers[offerId] : undefined;
            const character = offer != undefined ? getObj("character", offer.charId) : undefined;
            if (character == undefined) {
                whisperToPlayer(msg, "That Give card was already used, or a newer one took its place. Press Give on the sheet for another.");
                return;
            }
            if (!checkCanGive(msg, character)) return;
            const token = tokenId ? getObj("graphic", tokenId) : undefined;
            const receiver = token != undefined && token.get("represents") ? getObj("character", token.get("represents")) : undefined;
            if (receiver == undefined) {
                whisperToPlayer(msg, "That token has no character sheet, so it can't be given anything. Choose another.");
                return;
            }
            const name = getCharacterDisplayName(character);
            if (receiver.get("_id") === offer.charId) {
                whisperToPlayer(msg, `${name} already has it. Choose another token.`);
                return;
            }
            const gift = getGift(offer, name);
            if (gift.problem !== "") {
                whisperGiveProblem(msg, name, gift.title, gift.problem);
                return;
            }
            const count = /^\d+$/.test(amount) ? parseInt(amount) : 0;
            if (count < 1 || count > gift.spare) {
                whisperToPlayer(msg, `${name} can give 1 to ${gift.getAmountText(gift.spare)}. Press the button again.`);
                return;
            }

            delete offers[offerId];
            gift.move(receiver.get("_id"), count);
            sendMessageFrom(name, [`${name} gives ${token.get("name") || getCharacterDisplayName(receiver)} ${gift.getAmountText(count)}`]);
        },

        // ─── Selling Items ──────────────────────────────────────────────────────────

        // What count of a row's items sell for: half of what the shop takes for them, in whole
        // Jin, rounded down. As when buying, a material's value is for five pieces. An item no
        // longer in the catalogs goes by the value on its card.
        getSellPrice = function (row, itemName, count) {
            const isGoods = row.get(getGearField("ItemMainGroup")) === "Goods";
            const item = isGoods ? WuxGoods.Get(itemName) : WuxItems.Get(itemName);
            // An unknown name gives an empty item, worth nothing.
            const value = (item != undefined && parseInt(item.value)) || parseInt(row.get(getGearField("ItemBaseValue"))) || 0;
            return Math.floor(value * count / (isGoods ? 5 : 1) / 2);
        },

        // Content: "charId|||list|||item name|||amount". Sell on an item's card.
        commandSellItem = function (msg, content) {
            const [charId, listName, itemName, amount] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            if (character == undefined || giveLists[listName] == undefined || !itemName || !checkCanGive(msg, character, "sell what they have")) return;
            const name = getCharacterDisplayName(character);
            const list = getInventoryList(giveLists[listName]);
            const row = findInventoryRow(charId, list.section, itemName);
            const refuse = problem => whisperGiveProblem(msg, name, itemName, problem, "Not sold");

            const problem = getSpareProblem(row, name, itemName, "sell", "sell it");
            if (problem !== "") {
                refuse(problem);
                return;
            }
            const count = /^\d+$/.test(amount) ? parseInt(amount) : 0;
            if (count < 1 || count > row.spare) {
                refuse(`${name} can sell 1 to ${row.spare}.${row.isEquipped ? " The equipped one stays." : ""}`);
                return;
            }
            const price = getSellPrice(row, itemName, count);
            if (price < 1) {
                refuse(`${count} ${itemName} ${count === 1 ? "is" : "are"} worth less than 1 J when sold.`);
                return;
            }

            takeInventoryItem(charId, list, row, itemName, count);
            addJin(charId, price);
            sendMessageFrom(name, [`${name} sells ${count} ${itemName} for ${price} J`]);
        },

        // ─── Active Effects ─────────────────────────────────────────────────────────

        // Content: "charId|||item name". Use on a drink or drug: takes one, and starts what it does
        // (WuxActiveEffects). One that is already active starts over, and never counts twice.
        commandUseItem = function (msg, content) {
            const [charId, itemName] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            const effect = WuxActiveEffects.Get(itemName);
            if (character == undefined || effect == undefined || !checkCanGive(msg, character, "use what they have")) return;
            const name = getCharacterDisplayName(character);
            const row = findInventoryRow(charId, getInventoryList("Foods").section, itemName);
            if (row == undefined || row.count < 1) {
                whisperToPlayer(msg, `${name} has no ${itemName} left.`);
                return;
            }
            if (effect.poison != undefined || effect.antidote != undefined) {
                sendDoseCard(msg, charId, name, effect);
                return;
            }

            row.set(getGearField("ItemCount"), row.count - 1);
            const wasActive = ActiveEffects.GetActive(charId).includes(effect);
            const lines = [`${name} uses ${itemName}${wasActive ? ", and it starts over" : ""}`, effect.text];
            if (effect.lasts != undefined) {
                ActiveEffects.Start(charId, effect);
                lines.push(`Lasts: ${effect.lasts.toLowerCase()}`);
            }
            if (effect.removes != undefined) {
                const token = Exhaustion.FindToken({ charId: charId });
                if (token != undefined) {
                    token.setCharacterData();
                    lines.push(token.getNoteReference().statusHandler.getStatusDetailsMessage(token, effect.removes));
                }
            }
            sendTitledMessage(name, "Item Used", itemName, lines);
        },

        // Content: "charId|||item name". End in the sidebar's Active Effects.
        commandEndEffect = function (msg, content) {
            const [charId, itemName] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            if (character == undefined || !checkCanGive(msg, character, "end their effects")) return;
            // A poison isn't ended here: it has to be cured.
            const effect = ActiveEffects.GetActive(charId).find(active => active.name === itemName && active.poison == undefined);
            if (effect == undefined) {
                whisperToPlayer(msg, `${itemName} has already ended.`);
                return;
            }
            const name = getCharacterDisplayName(character);
            const wasHolding = Exhaustion.FindHolding({ charId: charId }) != undefined;
            ActiveEffects.End(charId, [effect]);
            const lines = [`${itemName} wears off`];
            if (effect.leaves != undefined) lines.push(`${name} is ${effect.leavesText}`);
            else if (wasHolding && Exhaustion.IsExhausted({ charId: charId })) lines.push(`${name} is Exhausted again`);
            sendTitledMessage(name, "Effect Ended", itemName, lines);
        },

        // ─── Poisons ────────────────────────────────────────────────────────────────

        // Whispers a card to these chat names ("GM", or a player's or character's).
        whisperCard = function (sender, targets, lines) {
            const messageObject = new SystemInfoMessage(lines);
            messageObject.setSender(sender);
            WuxMessage.Send(messageObject, targets.map(target => target === "GM" ? "GM" : `"${target}"`));
        },

        // To the player who pressed a button, and the GM.
        whisperToPlayerAndGM = function (msg, sender, lines) {
            whisperCard(sender, playerIsGM(msg.playerid) ? ["GM"] : ["GM", getPlayerName(msg)], lines);
        },

        // To whoever plays the character: what a poison makes them feel.
        sendToVictim = function (charId, lines) {
            const character = lines.length > 0 ? getObj("character", charId) : undefined;
            if (character != undefined) whisperCard("Wuxing", [character.get("name")], [`${TargetReference.OptionCard.Header("You Feel", "")}${lines[0]}`].concat(lines.slice(1)));
        },

        makeOfferId = function () {
            return `${Date.now().toString(36)}${randomInteger(1000000).toString(36)}`;
        },

        // The character behind a token chosen from a button, or undefined with a whisper.
        getChosenCharacter = function (msg, tokenId, problem) {
            const token = tokenId ? getObj("graphic", tokenId) : undefined;
            const character = token != undefined && token.get("represents") ? getObj("character", token.get("represents")) : undefined;
            if (character == undefined) {
                whisperToPlayer(msg, `That token has no character sheet, so it can't ${problem}. Choose another.`);
                return undefined;
            }
            return {token: token, charId: character.get("_id"), name: token.get("name") || getCharacterDisplayName(character)};
        },

        // A skill check with what the character's state adds, and its skill.
        rollSkill = function (chosen, skill, advantage, source) {
            const roll = CheckRoll.Roll(new TokenTargetData(chosen.token), advantage, skill);
            roll.addModToRoll(new SandboxAttributeHandler(chosen.charId).parseInt(WuxDef.GetVariable(`Skill_${skill}`), 0, false));
            if (advantage > 0) roll.addNote(`${source}: +${advantage} Advantage`);
            return roll;
        },

        formatCheck = function (skill, roll, dc) {
            return `${WuxDef.GetTitle(`Skill_${skill}`)} Check: ${Format.ShowTooltip(roll.total, roll.getTooltip())}${dc != undefined ? ` against DC ${dc}` : ""}`;
        },

        // Use on a poison or an Antidote: whispers a card whose button gives it to a token. Each
        // card works once (state.WuxDoseOffers), and a new one for the same item replaces it.
        sendDoseCard = function (msg, charId, name, effect) {
            const offers = state.WuxDoseOffers = state.WuxDoseOffers || {};
            Object.keys(offers).forEach(function (id) {
                if (offers[id].charId === charId && offers[id].itemName === effect.name) delete offers[id];
            });
            const offerId = makeOfferId();
            offers[offerId] = { charId: charId, itemName: effect.name };

            const card = TargetReference.OptionCard;
            const notes = effect.poison != undefined
                ? `<div class="sheet-wuxOptNote">${getGiveStat("DC", `${effect.poison.dc}`)}${getGiveStat("Lasts", effect.lasts.toLowerCase())}</div>
                    <div class="sheet-wuxCardDesc">They resist it with a Physique check, and only the GM sees the result. It takes 10 minutes to start. Someone who takes it on purpose doesn't resist.</div>`
                : `<div class="sheet-wuxCardDesc">${effect.text}</div>`;
            whisperCard(name, [getPlayerName(msg)], [card.Header(effect.name, effect.poison != undefined ? "Poison" : "Medicine") + notes
                + card.Grid(1, [card.Button("Choose Who Takes It", `useitemon ${offerId}|||&#64;{target|Who takes it?|token_id}`, "primary")])]);
        },

        // Content: "offerId|||tokenId", the button on that card. Anything refused leaves it usable.
        commandUseItemOn = function (msg, content) {
            const [offerId, tokenId] = content.split("|||").map(part => part.trim());
            const offers = state.WuxDoseOffers || {};
            const offer = Object.prototype.hasOwnProperty.call(offers, offerId) ? offers[offerId] : undefined;
            const character = offer != undefined ? getObj("character", offer.charId) : undefined;
            if (character == undefined) {
                whisperToPlayer(msg, "That card was already used, or a newer one took its place. Press Use on the sheet for another.");
                return;
            }
            if (!checkCanGive(msg, character, "use what they have")) return;
            const target = getChosenCharacter(msg, tokenId, "take anything");
            if (target == undefined) return;
            const name = getCharacterDisplayName(character);
            const row = findInventoryRow(offer.charId, getInventoryList("Foods").section, offer.itemName);
            if (row == undefined || row.count < 1) {
                whisperToPlayer(msg, `${name} has no ${offer.itemName} left.`);
                return;
            }

            delete offers[offerId];
            row.set(getGearField("ItemCount"), row.count - 1);
            const effect = WuxActiveEffects.Get(offer.itemName);
            if (effect.antidote != undefined) takeAntidote(msg, name, target, effect);
            else takePoison(msg, name, target, effect, target.charId === offer.charId);
        },

        // Only the GM learns whether it was resisted, and starts the symptoms when the time comes.
        takePoison = function (msg, name, target, effect, isWilling) {
            const header = TargetReference.OptionCard.Header(effect.name, "Poison");
            const lines = [`${header}${isWilling ? `${name} takes it` : `${name} gives it to ${target.name}`}`];
            let isResisted = false;
            if (!isWilling) {
                const roll = rollSkill(target, "Physique", 0);
                isResisted = roll.total >= effect.poison.dc;
                lines.push(formatCheck("Physique", roll, effect.poison.dc));
            }
            if (isResisted) {
                lines.push(`${target.name} resists it. Nothing happens.`);
            }
            else {
                const doses = state.WuxPoisonDoses = state.WuxPoisonDoses || {};
                const doseId = makeOfferId();
                doses[doseId] = { charId: target.charId, name: target.name, itemName: effect.name };
                lines.push("It takes hold in 10 minutes", `[Start Symptoms](!startpoison ${doseId})`);
            }
            whisperCard("Wuxing", ["GM"], lines);
            if (!playerIsGM(msg.playerid)) {
                whisperToPlayer(msg, isWilling ? `${name} takes the ${effect.name}. The GM starts it in 10 minutes.`
                    : `${target.name} takes the ${effect.name}. Only the GM knows whether it takes hold.`);
            }
        },

        // Content: "doseId". Start Symptoms on the GM's card, which works once.
        commandStartPoison = function (msg, content) {
            if (!playerIsGM(msg.playerid)) return;
            const doses = state.WuxPoisonDoses || {};
            const doseId = content.trim();
            const dose = Object.prototype.hasOwnProperty.call(doses, doseId) ? doses[doseId] : undefined;
            const effect = dose != undefined ? WuxActiveEffects.Get(dose.itemName) : undefined;
            if (effect == undefined || getObj("character", dose.charId) == undefined) {
                whisperToPlayer(msg, "That poison has already started.");
                return;
            }
            delete doses[doseId];
            const changes = Poisons.Start(dose.charId, effect);
            const active = Poisons.Find(dose.charId, WuxActiveEffects.GetSuffix(effect));
            sendToVictim(dose.charId, changes.started.map(Poisons.FormatSymptom));
            whisperCard("Wuxing", ["GM"], [`${TargetReference.OptionCard.Header(effect.name, "Poison")}${dose.name}'s symptoms start`,
                ...active.symptoms.map(Poisons.FormatSymptom),
                `Lasts: ${effect.lasts.toLowerCase()}`, getEndPoisonButton(dose.charId, effect)]);
        },

        takeAntidote = function (msg, name, target, antidote) {
            const poisons = Poisons.GetActive(target.charId);
            const weak = poisons.filter(effect => effect.poison.dc <= antidote.antidote);
            const strong = poisons.filter(effect => effect.poison.dc > antidote.antidote);
            weak.forEach(effect => Poisons.End(target.charId, effect));
            strong.forEach(effect => Poisons.SetAntidote(target.charId, effect, true));
            const lines = [`${TargetReference.OptionCard.Header(antidote.name, "Medicine")}${target.name} takes an ${antidote.name}`];
            weak.forEach(effect => lines.push(`${effect.isKnown ? effect.name : effect.feels}: it ends`));
            strong.forEach(effect => lines.push(`${effect.isKnown ? effect.name : effect.feels}: too strong to end this way. The next check to cure it has +1 Advantage`));
            if (poisons.length === 0) lines.push("It finds no poison to end");
            whisperToPlayerAndGM(msg, name, lines);
        },

        // Content: "charId|||poison key|||tokenId". Examine and Cure in the victim's Active Effects:
        // the chosen token's Medicine check, one Examine for each character and one Cure in all
        // between rests.
        findTreatment = function (msg, content) {
            const [charId, key, tokenId] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            const effect = character != undefined ? Poisons.Find(charId, key) : undefined;
            if (effect == undefined) {
                whisperToPlayer(msg, "That has already passed.");
                return undefined;
            }
            if (!checkCanGive(msg, character, "have them treated")) return undefined;
            const healer = getChosenCharacter(msg, tokenId, "treat anyone");
            return healer != undefined ? {charId: charId, name: getCharacterDisplayName(character), effect: effect, healer: healer} : undefined;
        },

        commandExaminePoison = function (msg, content) {
            const treatment = findTreatment(msg, content);
            if (treatment == undefined) return;
            const {charId, name, effect, healer} = treatment;
            if (effect.isKnown) {
                whisperToPlayer(msg, `It is already known to be ${effect.name}.`);
                return;
            }
            const entry = `examine ${healer.charId}`;
            if (Poisons.GetTried(charId, effect).includes(entry)) {
                whisperToPlayer(msg, `${healer.name} already looked into it. They can try again after a rest.`);
                return;
            }
            Poisons.AddTried(charId, effect, entry);
            const roll = rollSkill(healer, "Medicine", 0);
            const isFound = roll.total >= effect.poison.dc;
            const lines = [`${TargetReference.OptionCard.Header("Examine", effect.feels)}${healer.charId === charId ? `${name} examines themselves` : `${healer.name} examines ${name}`}`,
                formatCheck("Medicine", roll, isFound ? effect.poison.dc : undefined)];
            if (isFound) {
                Poisons.SetKnown(charId, effect);
                lines.push(`It is ${effect.name}. It can now be cured`);
            }
            else {
                lines.push(`${healer.name} can't tell what it is. They can try again after a rest`);
            }
            whisperToPlayerAndGM(msg, healer.name, lines);
        },

        commandCurePoison = function (msg, content) {
            const treatment = findTreatment(msg, content);
            if (treatment == undefined) return;
            const {charId, name, effect, healer} = treatment;
            if (!effect.isKnown) {
                whisperToPlayer(msg, "Someone has to examine it first.");
                return;
            }
            if (Poisons.GetTried(charId, effect).includes("cure")) {
                whisperToPlayer(msg, `Someone already tried to cure it. ${name} has to rest before another try.`);
                return;
            }
            const roll = rollSkill(healer, "Medicine", Poisons.HasAntidote(charId, effect) ? 1 : 0, "Antidote");
            const isCured = roll.total >= effect.poison.dc;
            Poisons.SetAntidote(charId, effect, false);
            if (isCured) Poisons.End(charId, effect);
            else Poisons.AddTried(charId, effect, "cure");
            whisperToPlayerAndGM(msg, healer.name, [`${TargetReference.OptionCard.Header("Cure", effect.name)}${healer.charId === charId ? `${name} treats themselves` : `${healer.name} treats ${name}`}`,
                formatCheck("Medicine", roll, effect.poison.dc),
                isCured ? `${name} is cured${effect.symptoms.some(symptom => symptom.exhausts) ? `. ${WuxDef.GetTitle("Stat_Exhausted")} stays until they rest` : ""}` : "It doesn't work. They can try again after a rest"]);
        },

        getEndPoisonButton = function (charId, effect) {
            return `[End ${effect.name}](!endpoison ${charId}|||${WuxActiveEffects.GetSuffix(effect)})`;
        },

        // Poisons in the Adventure Options (GM only): what each selected token has, with End.
        commandPoisons = function (msg) {
            if (!playerIsGM(msg.playerid)) return;
            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                sendChat("System", `/w GM No tokens selected.`, null, { noarchive: true });
                return;
            }
            const lines = [];
            new Map(targets.map(target => [target.charId, target])).forEach(function (target, charId) {
                const poisons = Poisons.GetActive(charId);
                if (poisons.length === 0) lines.push(`${target.displayName}: no poison`);
                poisons.forEach(function (effect) {
                    const rests = parseInt(ActiveEffects.ReadPoison(charId, effect, "rests")) || 0;
                    lines.push(`${target.displayName}: ${effect.name}, DC ${effect.poison.dc}, ${effect.lasts.toLowerCase()} (${rests} ${rests === 1 ? "rest" : "rests"} so far, ${effect.isKnown ? "known" : "not known"})`,
                        getEndPoisonButton(charId, effect));
                });
            });
            whisperCard("Wuxing", ["GM"], [`${TargetReference.OptionCard.Header("Poisons", "")}${lines[0]}`].concat(lines.slice(1)));
        },

        // Content: "charId|||poison key". End on the GM's cards.
        commandEndPoison = function (msg, content) {
            if (!playerIsGM(msg.playerid)) return;
            const [charId, key] = content.split("|||").map(part => part.trim());
            const character = charId ? getObj("character", charId) : undefined;
            const effect = character != undefined ? Poisons.Find(charId, key) : undefined;
            if (effect == undefined) {
                whisperToPlayer(msg, "That poison has already ended.");
                return;
            }
            Poisons.End(charId, effect);
            sendToVictim(charId, [`${effect.isKnown ? effect.name : effect.feels}: it has passed`]);
            whisperToPlayer(msg, `${getCharacterDisplayName(character)}'s ${effect.name} ends.`);
        },

        commandRest = function (msg) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can call a rest.`, null, { noarchive: true });
                return;
            }
            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                sendChat("System", `/w GM No tokens selected.`, null, { noarchive: true });
                return;
            }

            const surgeVar     = WuxDef.GetVariable("Surge");
            const exhaustedDef = WuxDef.Get("Stat_Exhausted");

            // A rest ends every active drink and drug, and one of them may leave its user
            // Exhausted. Done once for a sheet that several tokens share.
            // Poisons last their own number of rests.
            const endedEffects = new Map();
            const poisonRests = new Map();
            targets.forEach(function (tokenTargetData) {
                const charId = tokenTargetData.charId;
                if (endedEffects.has(charId)) return;
                endedEffects.set(charId, ActiveEffects.GetActive(charId).filter(effect => effect.poison == undefined));
                poisonRests.set(charId, Poisons.Rest(charId));
                sendToVictim(charId, poisonRests.get(charId).felt);
            });

            const results = new Array(targets.length);
            let pending   = targets.length;

            targets.forEach(function (tokenTargetData, index) {
                const attrHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                Exhaustion.RemoveFromToken(tokenTargetData, attrHandler);
                attrHandler.addFinishCallback(function (handler) {
                    const surgeMax = handler.parseInt(surgeVar, 0, true);
                    handler.addUpdate(surgeVar, surgeMax);
                    const ended = endedEffects.get(tokenTargetData.charId);
                    const leaving = ended.find(effect => effect.leaves === exhaustedDef.name);
                    if (ended.length > 0) ActiveEffects.End(tokenTargetData.charId, ended);
                    const poison = poisonRests.get(tokenTargetData.charId);
                    if (poison.exhausts) Exhaustion.Add(tokenTargetData.charId);
                    else if (leaving == undefined) handler.addUpdate(exhaustedDef.getVariable(), "");
                    const harmonyLine = Harmony.Open(tokenTargetData, 0);

                    const healedWounds = Wounds.Rest(tokenTargetData, poison.keepsWounds);

                    results[index] = { name: tokenTargetData.displayName, surgeMax: surgeMax,
                        healedWounds: healedWounds, wounds: Wounds.GetCount(tokenTargetData), harmonyLine: harmonyLine,
                        ended: ended, leaving: leaving, poison: poison };
                    pending--;

                    if (pending === 0) {
                        const nameList   = formatNameList(results.map(function (r) { return r.name; }));
                        const isSingle   = results.length === 1;
                        const outputLines = [
                            `${nameList} take${isSingle ? "s" : ""} a rest`
                        ];
                        results.forEach(function (r) {
                            outputLines.push(`${isSingle ? "" : `${r.name}: `}Surge restored to ${r.surgeMax}`);
                            if (r.healedWounds > 0) {
                                outputLines.push(`${isSingle ? "" : `${r.name}: `}1 Wound healed (${r.wounds} left)`);
                            }
                        });
                        if (results.some(r => r.leaving == undefined && !r.poison.exhausts)) outputLines.push("Exhaustion removed");
                        results.forEach(function (r) {
                            if (r.ended.length === 0) return;
                            const wearsOff = `${formatNameList(r.ended.map(effect => effect.name))} wear${r.ended.length === 1 ? "s" : ""} off`;
                            outputLines.push(`${isSingle ? "" : `${r.name}: `}${wearsOff}${r.leaving != undefined ? `. ${r.name} is ${r.leaving.leavesText}` : ""}`);
                        });
                        results.forEach(function (r) {
                            r.poison.lines.forEach(line => outputLines.push(`${isSingle ? "" : `${r.name}: `}${line}`));
                        });
                        results.forEach(function (r) { outputLines.push(r.harmonyLine); });
                        const craftCheckButtons = getCraftCheckButtons(targets);
                        if (craftCheckButtons !== "") outputLines.push(craftCheckButtons);

                        const messageObject = new SystemInfoMessage(outputLines);
                        messageObject.setSender("Wuxing");
                        WuxMessage.SendToSenderAndGM(messageObject, msg);
                    }
                });
                attrHandler.run();
            });
        },

        // !passion, !wenthungry and !nosleep (GM only): changes the Harmony of each selected token.
        // change(tokenTargetData) makes the change and returns its chat line.
        commandHarmony = function (msg, change) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can change Harmony.`, null, { noarchive: true });
                return;
            }
            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                sendChat("System", `/w GM No tokens selected.`, null, { noarchive: true });
                return;
            }
            const messageObject = new SystemInfoMessage(targets.map(change));
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSenderAndGM(messageObject, msg);
        },

        formatComponentsForDisplay = function (componentsStr) {
            if (!componentsStr || componentsStr.trim() === "") return "5 Any";
            return componentsStr.split(";").map(function (part) {
                part = part.trim();
                if (!part) return "";
                const spaceIdx = part.indexOf(" ");
                const count    = part.substring(0, spaceIdx);
                const typeStr  = part.substring(spaceIdx + 1).trim();
                const display  = typeStr.indexOf("_") !== -1
                    ? typeStr.replace("_", " (") + ")"
                    : typeStr;
                return `${count} ${display}`;
            }).filter(Boolean).join(", ");
        },

        commandViewRecipes = function (msg) {
            const card = TargetReference.OptionCard;
            const entries = getMeals().map(function (meal) {
                return `<div class="sheet-wuxOptEntry">`
                    + `<div class="sheet-wuxOptEntryName">${meal.name}</div>`
                    + `<div class="sheet-wuxOptEntryTag">${formatComponentsForDisplay(meal.components)}</div>`
                    + (meal.description ? `<div class="sheet-wuxOptEntryText">${meal.description}</div>` : "")
                    + `</div>`;
            });
            const messageObject = new SystemInfoMessage(card.Header("Meal Recipes", "") + entries.join(""));
            messageObject.setSender("Wuxing");
            WuxMessage.SendToSender(messageObject, msg);
        },

        commandStartCooking = function (msg) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can start a cooking event.`, null, { noarchive: true });
                return;
            }

            const targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length === 0) {
                sendChat("System", `/w GM No tokens selected. Select the tokens joining the cooking event first.`, null, { noarchive: true });
                return;
            }

            const wasActive = state.WuxCookingEvent.active;
            if (!wasActive) {
                state.WuxCookingEvent.active = true;
                state.WuxCookingEvent.initiatorName = msg.who;
                state.WuxCookingEvent.ingredients = {};
                state.WuxCookingEvent.tokens = {};
            }

            targets.forEach(function (tokenTargetData) {
                if (!state.WuxCookingEvent.tokens[tokenTargetData.charId]) {
                    state.WuxCookingEvent.tokens[tokenTargetData.charId] = {
                        charId: tokenTargetData.charId,
                        tokenId: tokenTargetData.tokenId,
                        charName: tokenTargetData.charName,
                        displayName: tokenTargetData.displayName
                    };
                }
                applyActiveRecipeToToken(tokenTargetData);
                state.WuxCookingEvent.tokens[tokenTargetData.charId].lockedIn = false;
                // Force everyone back to "not locked in" for this meal, regardless of
                // whatever their lock-in state was left at from a previous round — they
                // always have to lock in again from scratch.
                setCharacterAttribute(tokenTargetData.charId, WuxDef.GetVariable("Gear_CookingIsVisible"), "0");
                setCharacterAttribute(tokenTargetData.charId, WuxDef.GetVariable("Gear_ActiveIngredientList"), formatIngredientList(tokenTargetData.charName));
            });

            // Set once the full participant roster is known so the "people involved" count is accurate.
            const mealCountText = getMealCountText();
            Object.values(state.WuxCookingEvent.tokens).forEach(function (participant) {
                setCharacterAttribute(participant.charId, WuxDef.GetVariable("Gear_MealCount"), mealCountText);
            });

            updateCookingScores();

            const participantNames = Object.values(state.WuxCookingEvent.tokens)
                .map(function (t) { return t.displayName; });

            // Laid out like the other option cards.
            const card = TargetReference.OptionCard;
            const line = function (label, text) {
                return `<div class="sheet-wuxOptList"><span class="sheet-wuxOptListLabel">${label}</span><span>${text}</span></div>`;
            };
            let output = card.Header("Cooking Event", wasActive ? "Updated" : "Started");
            if (wasActive) {
                output += line("Joined", formatNameList(targets.map(function (t) { return t.displayName; })));
            }
            output += line("Cooks", formatNameList(participantNames));
            output += `<div class="sheet-wuxOptNote">On your character sheet, add ingredients with the Cook button on each item, lock them in, then press Cook Meal</div>`;
            output += card.Links("More", [card.Link("View Pot", "viewcooking"), card.Link("Recipes", "viewrecipes")]);

            const messageObject = new SystemInfoMessage(output);
            messageObject.setSender("Wuxing");
            WuxMessage.Send(messageObject);
        },

        // Content: "ingredientName|||inventoryCount|||charName"
        commandAddIngredient = function (msg, content) {
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w "${msg.who}" No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const parts          = content.split("|||");
            const ingredientName = parts[0] ? parts[0].trim() : "";
            const inventoryCount = parts[1] ? (parseInt(parts[1].trim()) || 0) : 0;
            const charName       = parts[2] ? parts[2].trim() : msg.who;

            if (!ingredientName) {
                sendChat("System", `/w "${msg.who}" Invalid ingredient.`, null, { noarchive: true });
                return;
            }

            const characters = findObjs({ _type: "character", name: charName });
            if (characters.length === 0) {
                return;
            }
            const charId = characters[0].id;
            if (refuseIfLockedIn(msg, charId)) {
                return;
            }

            if (getFoodsItemCount(charId, ingredientName) <= 0) {
                return;
            }

            const key           = `${ingredientName}:::${charName}`;
            const ingredients   = state.WuxCookingEvent.ingredients;
            const previousRecipe = getCurrentRecipeName();

            deductGoodsFromCharacter(charId, { [ingredientName]: 1 });

            if (ingredients[key]) {
                ingredients[key].quantity += 1;
                incrementCookingRowCount(charId, ingredients[key].rowId);
            } else {
                const itemGroup = (WuxGoods.Get(ingredientName) || {}).group || "";
                const rowId = createCookingRow(charId, ingredientName, itemGroup);
                ingredients[key] = {
                    name: ingredientName,
                    charName: charName,
                    charId: charId,
                    quantity: 1,
                    inventoryCount: inventoryCount,
                    rowId: rowId
                };
            }

            const recipeChanged = getCurrentRecipeName() !== previousRecipe;
            broadcastCookingUpdate(recipeChanged);
        },

        // Content: "ingredientName|||charName"
        commandRemoveIngredient = function (msg, content) {
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w "${msg.who}" No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const parts          = content.split("|||");
            const ingredientName = parts[0] ? parts[0].trim() : "";
            const charName       = parts[1] ? parts[1].trim() : msg.who;

            if (!ingredientName) {
                sendChat("System", `/w "${msg.who}" Invalid ingredient.`, null, { noarchive: true });
                return;
            }

            const characters = findObjs({ _type: "character", name: charName });
            if (characters.length === 0) {
                return;
            }
            const charId = characters[0].id;
            if (refuseIfLockedIn(msg, charId)) {
                return;
            }

            const key         = `${ingredientName}:::${charName}`;
            const ingredients = state.WuxCookingEvent.ingredients;
            const ingredient  = ingredients[key];
            if (!ingredient) {
                return;
            }

            const previousRecipe = getCurrentRecipeName();

            ingredient.quantity -= 1;
            decrementCookingRowCount(charId, ingredient.rowId);

            if (ingredient.quantity <= 0) {
                deleteCookingRow(charId, ingredient.rowId);
                delete ingredients[key];
            }

            addGoodsToCharacter(charId, { [ingredientName]: 1 });

            const recipeChanged = getCurrentRecipeName() !== previousRecipe;
            broadcastCookingUpdate(recipeChanged);
        },

        // Content: "ingredientName|||charName"
        // Removes an ingredient's entire contributed quantity from the cooking event and
        // returns all of it to the character's RepeatingFoods.
        commandDeleteIngredient = function (msg, content) {
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w "${msg.who}" No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const parts          = content.split("|||");
            const ingredientName = parts[0] ? parts[0].trim() : "";
            const charName       = parts[1] ? parts[1].trim() : msg.who;

            if (!ingredientName) {
                sendChat("System", `/w "${msg.who}" Invalid ingredient.`, null, { noarchive: true });
                return;
            }

            const characters = findObjs({ _type: "character", name: charName });
            if (characters.length === 0) {
                return;
            }
            const charId = characters[0].id;
            if (refuseIfLockedIn(msg, charId)) {
                return;
            }

            const key         = `${ingredientName}:::${charName}`;
            const ingredients = state.WuxCookingEvent.ingredients;
            const ingredient  = ingredients[key];
            if (!ingredient) {
                return;
            }

            const previousRecipe = getCurrentRecipeName();
            const removedQuantity = ingredient.quantity;

            deleteCookingRow(charId, ingredient.rowId);
            delete ingredients[key];

            addGoodsToCharacter(charId, { [ingredientName]: removedQuantity });

            const recipeChanged = getCurrentRecipeName() !== previousRecipe;
            broadcastCookingUpdate(recipeChanged);
        },

        parseComponentRequirements = function (componentsStr) {
            const requirements = {};
            componentsStr.split(";").forEach(function (part) {
                part = part.trim();
                if (!part) return;
                const spaceIdx = part.indexOf(" ");
                const count    = parseInt(part.substring(0, spaceIdx));
                const typeStr  = part.substring(spaceIdx + 1).trim();
                // "Supplement_Energy" → "Supplement:Energy"
                const typeKey  = typeStr.indexOf("_") !== -1 ? typeStr.replace("_", ":") : typeStr;
                requirements[typeKey] = (requirements[typeKey] || 0) + count;
            });
            return requirements;
        },

        buildIngredientTypeCounts = function (ingredients) {
            const counts = {};
            Object.values(ingredients).forEach(function (ing) {
                const goods = WuxGoods.Get(ing.name);
                if (goods && goods.group && goods.group !== "") {
                    // Count by plain group (e.g. "Supplement")
                    counts[goods.group] = (counts[goods.group] || 0) + ing.quantity;
                    // Also count by group:category for subcategory requirements
                    if (goods.category && goods.category !== "") {
                        const subKey = `${goods.group}:${goods.category}`;
                        counts[subKey] = (counts[subKey] || 0) + ing.quantity;
                    }
                }
            });
            return counts;
        },

        matchesMealRecipe = function (typeCounts, totalQuantity, requirements) {
            for (const typeKey in requirements) {
                if (typeKey === "Any") continue;
                const required = requirements[typeKey];
                const actual   = typeCounts[typeKey] || 0;
                if (actual * 5 < required * totalQuantity) return false;
            }
            return true;
        },

        predictMeal = function (ingredients) {
            const totalQuantity = Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
            if (totalQuantity === 0) return "No ingredients";
            const typeCounts = buildIngredientTypeCounts(ingredients);
            const meals = getMeals();
            for (let i = 0; i < meals.length; i++) {
                const m = meals[i];
                if (m.name === "Bland Meal" || m.name === "Tasty Meal") continue;
                if (!m.components || m.components.trim() === "" || m.components.trim() === "5 Any") continue;
                const recipe = parseComponentRequirements(m.components);
                if (matchesMealRecipe(typeCounts, totalQuantity, recipe)) return m.name;
            }
            return "Tasty Meal";
        },

        // Content (optional): a character name — used by each character's own "Cook Meal"
        // sheet button so any participant can trigger the cook as themselves. When omitted,
        // falls back to the classic GM/selected-token flow.
        // Names of the participants who haven't locked in their ingredients yet.
        getNotLockedInNames = function () {
            return Object.values(state.WuxCookingEvent.tokens)
                .filter(function (participant) { return !participant.lockedIn; })
                .map(function (participant) { return participant.displayName || participant.charName; });
        },

        // Whispers msg.who that charName has already locked in, when it has; for the
        // ingredient commands, which can't change a locked-in contribution.
        refuseIfLockedIn = function (msg, charId) {
            const participant = state.WuxCookingEvent.tokens[charId];
            if (participant && participant.lockedIn) {
                sendChat("System", `/w "${msg.who}" You've already locked in your ingredients for this meal.`, null, { noarchive: true });
                return true;
            }
            return false;
        },

        // Content: "charName". The sheet's Lock In Ingredients button. Records the lock-in
        // in the cooking state (commandCook checks it), clears the character's own
        // contribution rows (one scan of one character, so it can't freeze the API the
        // way scanning every participant at once did), sets Gear_CookingIsVisible "on" so
        // their sheet shows Cook Meal, and tells the table who is still to lock in.
        commandLockIngredients = function (msg, content) {
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w "${msg.who}" No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const charName = content ? content.trim() : "";
            const characters = findObjs({ _type: "character", name: charName });
            if (characters.length === 0) {
                return;
            }
            const charId = characters[0].id;
            const participant = state.WuxCookingEvent.tokens[charId];
            if (!participant) {
                sendChat("System", `/w "${msg.who}" ${charName} isn't part of this cooking event.`, null, { noarchive: true });
                return;
            }
            if (refuseIfLockedIn(msg, charId)) {
                return;
            }

            participant.lockedIn = true;
            clearCookingRows(charId);
            setCharacterAttribute(charId, WuxDef.GetVariable("Gear_CookingIsVisible"), "on");

            const name = participant.displayName || participant.charName;
            const waiting = getNotLockedInNames();
            const status = waiting.length > 0
                ? `Still waiting on ${formatNameList(waiting)}.`
                : `Everyone has locked in. The meal is ready to cook.`;
            // In the red !a box, like the round upkeep, so the table sees it.
            const lockedMessage = new AttackMessage([`${name} locked in their ingredients.`, status]);
            lockedMessage.setSender("System");
            WuxMessage.Send(lockedMessage);
        },

        // Content: "charId". Adventure Options' Unlock (GM only). Undoes a lock-in: the
        // character's ingredients never left the pot, so their rows are written back for
        // them to change, and their sheet shows Lock In Ingredients again.
        commandUnlockIngredients = function (msg, content) {
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can unlock ingredients.`, null, { noarchive: true });
                return;
            }
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w GM No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const charId = content ? content.trim() : "";
            const participant = state.WuxCookingEvent.tokens[charId];
            if (!participant || !participant.lockedIn) {
                sendChat("System", `/w GM That character has no locked-in ingredients.`, null, { noarchive: true });
                return;
            }

            participant.lockedIn = false;
            clearCookingRows(charId);
            Object.values(state.WuxCookingEvent.ingredients)
                .filter(function (ingredient) { return ingredient.charId === charId; })
                .forEach(function (ingredient) {
                    const group = (WuxGoods.Get(ingredient.name) || {}).group || "";
                    ingredient.rowId = createCookingRow(charId, ingredient.name, group, ingredient.quantity);
                });
            setCharacterAttribute(charId, WuxDef.GetVariable("Gear_CookingIsVisible"), "0");

            const name = participant.displayName || participant.charName;
            const unlockedMessage = new AttackMessage([`${name}'s ingredients are unlocked.`,
                `They can change them and lock in again.`]);
            unlockedMessage.setSender("System");
            WuxMessage.Send(unlockedMessage);
        },

        // Content: "charName". The sheet's Cook Meal button, the only way to cook.
        commandCook = function (msg, content) {
            const charName = content ? content.trim() : "";
            if (!charName) {
                sendChat("System", `/w "${msg.who}" Cook the meal from the Cooking Event on your character sheet.`, null, { noarchive: true });
                return;
            }
            if (!state.WuxCookingEvent.active) {
                sendChat("System", `/w GM No cooking event is in progress.`, null, { noarchive: true });
                return;
            }
            const notLockedIn = getNotLockedInNames();
            if (notLockedIn.length > 0) {
                sendChat("System", `Cannot cook yet — still waiting on ${notLockedIn.join(", ")} to lock in their ingredients.`, null, { noarchive: true });
                return;
            }
            const ingredients = state.WuxCookingEvent.ingredients;
            if (Object.keys(ingredients).length === 0) {
                sendChat("System", `/w GM No ingredients have been added.`, null, { noarchive: true });
                return;
            }

            const cookTarget   = TargetReference.GetTargetDataByName(charName);
            const cookCharId   = cookTarget ? cookTarget.charId : null;

            const performCook = function (cookCheck, cookName) {
                const totalQuantity = Object.values(ingredients).reduce(function (sum, ing) { return sum + ing.quantity; }, 0);
                const feeds = Math.floor(totalQuantity / 5);

                const mealLines = rollMeal(cookCheck, WuxCrafting.GetRecipe(predictMeal(ingredients)), feeds);

                // Ingredients are no longer deducted here — each participant locks in their
                // own ingredients from their sheet (!lockingredients, commandLockIngredients),
                // which clears their RepeatingCooking rows and records the lock-in.
                // commandCook checks every participant has before allowing the cook.
                // A successful cook ends the event for everyone: reset each participant's
                // Active Recipe (hides their Cooking Events panel) and lock-in flag. This is
                // only safe to loop here because rows are already gone and endCookingForToken
                // is cheap, targeted attribute writes — not the unfiltered per-character
                // findObjs scan (clearCookingRows) that used to freeze the API in this loop.
                Object.values(state.WuxCookingEvent.tokens).forEach(function (participant) {
                    endCookingForToken(participant);
                });

                state.WuxCookingEvent.active = false;
                state.WuxCookingEvent.initiatorName = "";
                state.WuxCookingEvent.ingredients = {};
                state.WuxCookingEvent.tokens = {};

                const messageObject = new SystemInfoMessage([`${cookName} cooks a meal`].concat(mealLines));
                messageObject.setSender(cookName || "Wuxing");
                WuxMessage.Send(messageObject);
            };

            if (cookCharId) {
                performCook(getCookCheck(cookCharId), cookTarget.displayName);
            } else {
                performCook({ mod: 0, advantage: 0, notes: [] }, state.WuxCookingEvent.initiatorName);
            }
        },

        handleInput = function (msg, tag, content) {
            switch (tag) {
                case "!setarea":
                case "!areatoggle":
                case "!areawater":
                case "!areaitems":
                    commandSetArea(msg, tag, content);
                    break;
                case "!explore":
                    commandExplorationOptions(msg, true);
                    break;
                case "!explorationoptions":
                    commandExplorationOptions(msg, false);
                    break;
                case "!gather":
                    commandGather(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!materialinfo": {
                    const parts = content.split("@@@");
                    sendMaterialCard(msg, (parts[0] || "").trim(), (parts[1] || "").trim());
                    break;
                }
                case "!gathermaterial": {
                    const parts    = content.split("@@@");
                    const location = parts[0] ? parts[0].trim() : "";
                    const itemName = parts[1] ? parts[1].trim() : "";
                    commandGatherSpecific(msg, TokenReference.GetTokenTargetDataArray(msg), location, itemName);
                    break;
                }
                case "!givemeal":
                    commandGiveMeal(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!startcooking":
                    commandStartCooking(msg);
                    break;
                case "!addingredient":
                    commandAddIngredient(msg, content);
                    break;
                case "!removeingredient":
                    commandRemoveIngredient(msg, content);
                    break;
                case "!deleteingredient":
                    commandDeleteIngredient(msg, content);
                    break;
                case "!cook":
                    commandCook(msg, content);
                    break;
                case "!lockingredients":
                    commandLockIngredients(msg, content);
                    break;
                case "!unlockingredients":
                    commandUnlockIngredients(msg, content);
                    break;
                case "!viewcooking":
                    commandViewCooking(msg);
                    break;
                case "!endcooking":
                    commandEndCooking(msg);
                    break;
                case "!viewrecipes":
                    commandViewRecipes(msg);
                    break;
                case "!craftcheck":
                    commandCraftCheck(msg, content);
                    break;
                case "!craftwait":
                    commandCraftWait(msg, content);
                    break;
                case "!sellitem":
                    commandSellItem(msg, content);
                    break;
                case "!useitem":
                    commandUseItem(msg, content);
                    break;
                case "!endeffect":
                    commandEndEffect(msg, content);
                    break;
                case "!useitemon":
                    commandUseItemOn(msg, content);
                    break;
                case "!startpoison":
                    commandStartPoison(msg, content);
                    break;
                case "!examinepoison":
                    commandExaminePoison(msg, content);
                    break;
                case "!curepoison":
                    commandCurePoison(msg, content);
                    break;
                case "!poisons":
                    commandPoisons(msg);
                    break;
                case "!endpoison":
                    commandEndPoison(msg, content);
                    break;
                case "!giveitem":
                    commandGiveItem(msg, content);
                    break;
                case "!givejin":
                    commandGiveJin(msg, content);
                    break;
                case "!giveitemto":
                    commandGiveItemTo(msg, content);
                    break;
                case "!rest":
                    commandRest(msg);
                    break;
                case "!passion":
                    commandHarmony(msg, tokenTargetData => Harmony.Open(tokenTargetData, 2));
                    break;
                case "!wenthungry":
                    commandHarmony(msg, tokenTargetData => Harmony.Lose(tokenTargetData, 1));
                    break;
                case "!nosleep":
                    commandHarmony(msg, tokenTargetData => Harmony.Lose(tokenTargetData, 0));
                    break;
                case "!seematerials":
                    commandSeeMaterials(msg);
                    break;
                case "!hunt":
                    commandHunt(msg);
                    break;
                case "!fish":
                    commandFish(msg);
                    break;
            }
        };

    return {
        CheckInstall: checkInstall,
        HandleInput: handleInput
    };
}());
