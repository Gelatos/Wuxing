// Shared by the sheet worker and the sheet generator (build/manifest.mjs lists it in
// both), like WJS-StyleSets.js: the Gear page catalogs' sub categories, listed down the
// left of the item popup (printItemViewList, WuxGS-Base.js) under the open category tab.
// Picking one lists only its items (WuxWorkerInspectPopup.OpenItemSubCategory).
//
// A category is an EquipmentType, ConsuType, GearType, GoodsType, FoodType or IngType
// definition, whose description names its items' Groups ("group:Drug;Poison"). Each of its
// sub categories holds the items of some Categories (the Category column in Gear,
// Consumables and Goods) or Groups, and/or items by name, for items without either of
// their own. An item no sub category holds goes in the one
// marked rest, else in an "Other" added at the end, so a new item always shows.
var WuxGearSets = WuxGearSets || (function () {
    'use strict';

    const TYPE_GROUPS = ["EquipmentType", "ConsuType", "GearType", "GoodsType", "FoodType", "IngType"];
    const GOODS_GROUPS = ["GoodsType", "IngType"];
    const OTHER = "Other";

    // Groups whose categories share one tab in the catalog, listed together down its left
    // under their own names. key: the tab's flag, Popup_InspectSelectType "Tab<key>" (never
    // a section's name, WuxGearCatalogs, WuxGS-Base.js). The others have a tab per category.
    const GROUP_TABS = {
        ConsuType: {key: "Consumables", title: "Consumables"},
        GearType: {key: "GearItems", title: "Gear"},
        GoodsType: {key: "Materials", title: "Materials"},
        FoodType: {key: "Drinks", title: "Drinks and Drugs"},
        IngType: {key: "Ingredients", title: "Ingredients"}
    };

    const SUB_CATEGORIES = {
        EquipType_Weapon: [
            {heading: "Blades", title: "Light Blades", categories: ["Light Blade"]},
            {heading: "Blades", title: "Versatile Blades", categories: ["Versatile Blade"]},
            {heading: "Blades", title: "Heavy Blades", categories: ["Heavy Blade"]},
            {heading: "Blades", title: "Thrown Blades", categories: ["Thrown Blade"]},
            {heading: "Blunt and Reach", title: "Hammers", categories: ["Hammer"]},
            {heading: "Blunt and Reach", title: "Polearms", categories: ["Polearm"]},
            {heading: "Blunt and Reach", title: "Whips", categories: ["Whip"]},
            {heading: "Ranged", title: "Bows", categories: ["Bow"]},
            {heading: "Ranged", title: "Handguns", categories: ["Handgun"]},
            {heading: "Ranged", title: "Longshots", categories: ["Longshot"]},
            {heading: "Ranged", title: "Scattershots", categories: ["Scattershot"]}
        ],
        EquipType_Apparel: [
            {heading: "Upper Body", title: "Head", categories: ["Head"]},
            {heading: "Upper Body", title: "Eyes", categories: ["Eyes"]},
            {heading: "Upper Body", title: "Chest", categories: ["Chest"]},
            {heading: "Upper Body", title: "Arms", categories: ["Arms"]},
            {heading: "Upper Body", title: "Back", categories: ["Back"]},
            {heading: "Lower Body", title: "Legs", categories: ["Legs"]},
            {heading: "Lower Body", title: "Feet", categories: ["Feet"]}
        ],
        EquipType_Tool: [
            {title: "Field Tools", rest: true},
            {title: "Exploration", categories: ["Exploration", "Light"]},
            {title: "Comms", categories: ["Comms"]},
            {title: "Bindings", categories: ["Bindings"]}
        ],
        ConsuType_Recovery: [{title: "Recovery", rest: true}],
        ConsuType_Tonic: [{title: "Tonics", rest: true}],
        ConsuType_Bomb: [{title: "Bombs", rest: true}],
        ConsuType_Powder: [{title: "Powders", rest: true}],
        ConsuType_Talisman: [{title: "Talismans", rest: true}],
        GearType_Supplies: [
            {title: "Rest and Shelter", categories: ["Rest"]},
            {title: "Clothing", categories: ["Clothing"]},
            {title: "Containers", categories: ["Container"]},
            {title: "Travel", categories: ["Travel"]}
        ],
        GearType_Implements: [
            {title: "Kits", categories: ["Kit"]},
            {title: "Lights and Fire", categories: ["Light"]},
            {title: "Sundries", categories: ["Sundries"]},
            {title: "Hardware", categories: ["Hardware", "Lock"]},
            {title: "Instruments", categories: ["Instrument"]}
        ],
        GearType_Records: [
            {title: "Writing", categories: ["Writing"]},
            {title: "Information", categories: ["Information"]}
        ],
        GoodsType_Material: [
            {title: "Wood and Fiber", names: ["Pine", "Ironwood", "Cotton", "Hemp", "Reed", "Jungle Vine Fiber", "Peat"]},
            {title: "Metals", names: ["Iron", "Steel", "Nickel", "Silver", "Gold", "Platinum", "Mithral", "Adamantine"]},
            {title: "Stone and Clay", names: ["Clay", "Granite", "Pumice", "Basalt", "Obsidian", "White Obsidian"]},
            {title: "Glass and Ice", names: ["Glass", "Fireglass", "Viridium", "Rubrumium", "Ice", "Snow", "Glaceum"]},
            {title: "Crystals and Gems", names: ["Crystal", "Mana Gem", "Altillite", "Morillite", "Sigilite", "Albryst", "Ventu Stone", "Pnevmarite", "Amber"]}
        ],
        GoodsType_Goods: [
            {title: "Parts and Sundries", categories: ["Gear"], rest: true},
            {title: "Chemicals", categories: ["Acid", "Explosive", "Resin"], names: ["Alcohol"]}
        ],
        "GoodsType_Animal Good": [
            {title: "Bones", categories: ["Bone"]},
            {title: "Pelts and Hides", categories: ["Pelt"]},
            {title: "Wax and Insects", categories: ["Wax"], rest: true}
        ],
        FoodType_Beverage: [
            {title: "Caffeine", categories: ["Caffeine"]},
            {title: "Alcohol", categories: ["Alcohol"]}
        ],
        FoodType_Drug: [
            {title: "Drugs", rest: true},
            {title: "Poisons", groups: ["Poison"]}
        ],
        IngType_Compound: [
            {title: "Cooking Bases", categories: ["Gelatin", "Oil"], rest: true},
            {title: "Volatiles", categories: ["Explosive"], names: ["Ignarock"]}
        ],
        IngType_Supplement: [
            {heading: "Seasoning", title: "Salts", categories: ["Salt"]},
            {heading: "Seasoning", title: "Spices", categories: ["Pepper", "Ginger", "Garlic", "Yeast"], names: ["Turmeric", "Wild Sage", "Bog Myrtle"]},
            {heading: "Herbs", title: "Remedies", categories: ["Caswinnis", "Endura"], rest: true},
            {heading: "Herbs", title: "Stimulants", categories: ["Energy", "Joza Leaf"], names: ["Ginseng"]},
            {heading: "Poisonous", title: "Toxic Plants", names: ["Nightshade", "Larkspur", "Bog Onion", "Rage Fruit", "Rhynoseed", "Yidash",
                "Henbane", "Ergot", "Arum Root", "Webcap", "Datura", "Wormwood", "Oleander", "Moonseed", "Hemlock"]},
            {heading: "Poisonous", title: "Venoms and Minerals", names: ["Poison Dart Frog Toxin", "Pufferfish Liver", "Viper Venom", "Cinnabar", "Arsenic", "Lead"]}
        ],
        IngType_Protein: [
            {heading: "Animal", title: "Meat", categories: ["Meat"]},
            {heading: "Animal", title: "Fish and Shellfish", categories: ["Fish"]},
            {heading: "Animal", title: "Eggs", categories: ["Egg"]},
            {heading: "Plant", title: "Beans", categories: ["Beans", "Soybeans"]},
            {heading: "Plant", title: "Nuts and Seeds", categories: ["Seeds"]}
        ],
        IngType_Starch: [
            {title: "Grains", categories: ["Wheat", "Rice", "Corn", "Barley"]},
            {title: "Roots and Nuts", categories: ["Popato", "Cattail", "Chestnuts"], rest: true}
        ],
        IngType_Sugar: [{title: "All Sugars", rest: true}],
        IngType_Fruit: [
            {title: "Orchard Fruit", categories: ["Apple", "Pear", "Peach", "Apricots"], names: ["Mangrove Plum"]},
            {title: "Berries and Grapes", categories: ["Berries", "Grapes"]},
            {title: "Citrus and Tropical", categories: ["Orange", "Melon"], rest: true}
        ],
        IngType_Vegetable: [
            {title: "Leafy Greens", categories: ["Cabbage", "Lettuce", "Spinach", "Broccoli", "Fern", "Duckweed"], rest: true},
            {title: "Root Vegetables", categories: ["Carrot", "Radish", "Turnip"], names: ["Sunroot"]},
            {title: "Onions", categories: ["Onion"]},
            {title: "Mushrooms", categories: ["Mushrooms"]},
            {title: "Garden Vegetables", categories: ["Tomato", "Cucumber", "Peas", "Chickpeas", "Pumpkin", "Olives"], names: ["Milkweed Pods"]}
        ]
    };

    let subCategoryCache = {};

    const
        getTypes = function () {
            return TYPE_GROUPS.flatMap(group => WuxDef.Filter([new DatabaseFilterData("group", group)]));
        },

        // A type group's shared tab ({key, title}), else undefined.
        getGroupTab = function (group) {
            return GROUP_TABS[group];
        },
        // The name of the tab a category is under.
        getTabTitle = function (type) {
            return GROUP_TABS[type.group] != undefined ? GROUP_TABS[type.group].title : type.getTitle();
        },

        // The category a catalog titled with its name shows, else undefined (a custom
        // filter's results).
        getTypeByTitle = function (title) {
            return getTypes().find(type => type.getTitle() === title);
        },

        getTypeItems = function (type) {
            let filters = type.descriptions.map(description => description.split(":"))
                .filter(parts => parts.length === 2)
                .map(parts => new DatabaseFilterData(parts[0], parts[1].split(";")));
            let database = GOODS_GROUPS.includes(type.group) ? WuxGoods : WuxItems;
            return database.Filter(filters).filter(item => item != undefined);
        },

        // A category's sub categories in list order, each with its items' names:
        // {type, key, title, heading, itemNames}. Ones without items are left out.
        getSubCategories = function (type) {
            if (subCategoryCache[type.name] == undefined) {
                let subs = (SUB_CATEGORIES[type.name] || []).map(sub => ({
                    type: type, key: Format.ToFieldName(sub.title), title: sub.title, heading: sub.heading || "",
                    categories: sub.categories || [], groups: sub.groups || [], names: sub.names || [], rest: sub.rest === true, itemNames: []
                }));
                getTypeItems(type).forEach(item => {
                    let sub = subs.find(entry => entry.names.includes(item.name))
                        || (item.category ? subs.find(entry => entry.categories.includes(item.category)) : undefined)
                        || subs.find(entry => entry.groups.includes(item.group))
                        || subs.find(entry => entry.rest);
                    if (sub == undefined) {
                        sub = {type: type, key: Format.ToFieldName(OTHER), title: OTHER, heading: "",
                            categories: [], groups: [], names: [], rest: true, itemNames: []};
                        subs.push(sub);
                    }
                    sub.itemNames.push(item.name);
                });
                subCategoryCache[type.name] = subs.filter(sub => sub.itemNames.length > 0);
            }
            return subCategoryCache[type.name];
        },

        // A sub category's fields, slots on its category's definition: its button in
        // the list, and the flag that lights it while it's open.
        getButtonSlot = function (sub) {
            return `_sub_${sub.key}`;
        },
        getLitSlot = function (sub) {
            return `_sublit_${sub.key}`;
        },

        getByButton = function (sourceAttribute) {
            let source = (sourceAttribute || "").toLowerCase();
            for (let type of getTypes()) {
                // Only the pressed category's items are read.
                if (!source.startsWith(type.getVariable("_sub_").toLowerCase())) continue;
                let sub = getSubCategories(type).find(entry => type.getVariable(getButtonSlot(entry)).toLowerCase() === source);
                if (sub != undefined) return sub;
            }
            return undefined;
        }
        ;

    return {
        GetTypes: getTypes,
        GetGroupTab: getGroupTab,
        GetTabTitle: getTabTitle,
        GetTypeByTitle: getTypeByTitle,
        GetSubCategories: getSubCategories,
        GetButtonSlot: getButtonSlot,
        GetLitSlot: getLitSlot,
        GetByButton: getByButton
    };
}());
