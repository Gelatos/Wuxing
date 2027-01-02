// ====== Classes
// noinspection JSUnusedGlobalSymbols,JSUnresolvedReference,SpellCheckingInspection,ES6ConvertVarToLetConst

class Dictionary {

    constructor() {
        this.keys = [];
        this.values = {};
        this.dataCreationCallback = {};
    }

    import(data, dataCreationCallback) {
        this.dataCreationCallback = dataCreationCallback;
        if (data != undefined) {
            if (Array.isArray(data)) {
                this.importSheets(data, this.dataCreationCallback);
            } else if (typeof data == "string") {
                this.importStringifiedJson(data, this.dataCreationCallback);
            } else {
                this.importJson(data, this.dataCreationCallback);
            }
        }
    }

    importStringifiedJson(stringifiedJSON, dataCreationCallback) {
        if (stringifiedJSON == undefined || stringifiedJSON == "") {
            return;
        }

        try {
            this.importJson(JSON.parse(stringifiedJSON), dataCreationCallback);
        }
        catch {
            Debug.LogError(`[Dictionary] Unable to parse JSON: ${stringifiedJSON}`);
        }
    }

    importJson(json, dataCreationCallback) {
        if (json == undefined) {
            return;
        }
        this.keys = json.keys;
        if (dataCreationCallback != undefined) {
            this.values = {};
            for (let i = 0; i < json.keys.length; i++) {
                this.values[json.keys[i]] = dataCreationCallback(json.values[json.keys[i]]);
            }
        } else {
            this.values = json.values;
        }
    }

    importSheets(dataArray, dataCreationCallback) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = dataCreationCallback(dataArray[i]);
            if (data != undefined) {
                this.add(data.name, data);
            }
        }
    }

    add(key, value) {
        if (!this.keys.includes(key)) {
            this.keys.push(key);
        }
        this.values[key] = value;
    }
    
    remove(key) {
        if (!this.keys.includes(key)) {
            return;
        }
        this.keys = this.keys.filter(k => k !== key);
        delete this.values[key];
    }

    get(key) {
        return this.values[key];
    }

    getkey(index) {
        return this.keys[index];
    }

    getByIndex(index) {
        return this.get(this.getkey(index));
    }

    set(key, value) {
        this.values[key] = value;
    }

    has(key) {
        return this.keys.includes(key);
    }

    iterate(callback) {
        for (let i = 0; i < this.keys.length; i++) {
            callback(this.values[this.keys[i]], this.keys[i]);
        }
    }

    clean(validKeys) {
        let keys = this.keys.filter(key => validKeys.includes(key));
        let values = {};
        for (let i = 0; i < keys.length; i++) {
            values[keys[i]] = this.values[keys[i]];
        }
        this.keys = keys;
        this.values = values;
    }
    
    clear() {
        this.keys = [];
        this.values = {};
    }
    
    length() {
        return this.keys.length;
    }
}

class DatabaseFilterData {
    constructor(property, value) {
        this.property = property;
        
        if (Array.isArray(value)) {
            this.value = value;
        }
        else {
            this.value = [value];
        }
    }
}

class Database extends Dictionary {
    constructor(data, sortingProperties, dataCreationCallback) {
        super();
        if (sortingProperties != undefined) {
            this.addSortingroperties(sortingProperties);
        }

        this.import(data, dataCreationCallback);
    }

    importJson(json, dataCreationCallback) {
        super.importJson(json, dataCreationCallback);
        this.sortingGroups = json.sortingGroups;
    }

    add(key, value) {
        super.add(key, value);
        this.performAddSortingGroups(value);
    }
    performAddSortingGroups(value) {
        for (let property in this.sortingGroups) {
            if (value != undefined && value.hasOwnProperty(property)) {
                this.addSortingGroup(property, value[property], value);
            }
        }
    }

    addSortingroperties(sortingProperties) {
        this.sortingGroups = {};
        for (let i = 0; i < sortingProperties.length; i++) {
            this.sortingGroups[sortingProperties[i]] = {};
        }
    }

    addSortingGroup(property, propertyValue, newEntry) {
        if (this.sortingGroups != undefined) {
            if (!this.sortingGroups[property].hasOwnProperty(propertyValue)) {
                this.sortingGroups[property][propertyValue] = [];
            }
            this.sortingGroups[property][propertyValue].push(newEntry.name);
        }
    }

    filter(filterData) {
        if (!Array.isArray(filterData)) {
            filterData = [filterData];
        }
        
        let filteredGroup = this.getSortedData(filterData[0]);
        for (let i = 1; i < filterData.length; i++) {
            if (filteredGroup == undefined || filteredGroup.length == 0) {
                return [];
            }
            let nextFilter = this.getSortedData(filterData[i]);
            if (nextFilter != undefined) {
                filteredGroup = filteredGroup.filter(item => nextFilter.includes(item))
            }
        }
        
        if (filteredGroup == undefined || filteredGroup.length == 0) {
            return [];
        }
        return this.getGroupData(filteredGroup);
    }
    
    getSortedData(filterData) {
        let filterOutput = this.getSortedGroup(filterData.property, filterData.value[0]);
        // A copy, so the values added below don't go into the stored index itself.
        if (filterData.value.length > 1 && Array.isArray(filterOutput)) {
            filterOutput = filterOutput.slice();
        }
        for (let i = 1; i < filterData.value.length; i++) {
            let nextFilter = this.getSortedGroup(filterData.property, filterData.value[i]);
            for (let item of nextFilter) {
                if (!filterOutput.includes(item)) {
                    filterOutput.push(item);
                }
            }
        }
        return filterOutput;
    }

    getSortedGroup(property, propertyValue) {
        if (!this.sortingGroups.hasOwnProperty(property)) {
            let keys = "";
            for (let key in this.sortingGroups) {
                keys += `${key}, `;
            }
            Debug.Log (`Tried to find property ${property} but it does not exist in the database. Valid properties are ${keys}`);
            return [];
        }
        if (!this.sortingGroups[property].hasOwnProperty(propertyValue)) {
            let keys = "";
            for (let key in this.sortingGroups[property]) {
                keys += `${key}, `;
            }
            // Debug.Log (`Tried to find sub property ${propertyValue} but it does not exist in the database. Valid properties are ${keys}`);
            return [];
        }
        let output = this.sortingGroups[property][propertyValue];
        if (output == undefined) {
            return [];
        }
        return output;
    }

    getGroupData(group) {
        let output = [];
        for (let i = 0; i < group.length; i++) {
            output.push(this.get(group[i]));
        }
        return output;
    }

    getPropertyValues(property) {
        let output = [];
        for (let key in this.sortingGroups[property]) {
            output.push(key);
        }
        return output;
    }

    getValuesByProperty(property) {
        let output = [];
        for (let key in this.values) {
            output.push(this.values[key][property]);
        }
        return output;
    }
}

class WuxDataDatabase extends Database {

    constructor(data, dataCreation, filters) {
        if (filters == undefined) {
            filters = ["group"];
        }
        super(data, filters, dataCreation);
    }

    importSheets(dataArray) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = this.dataCreationCallback(dataArray[i]);
            if (this.has(data.name)) {
                this.values[data.name].descriptions.push(data.descriptions[0]);
            } else {
                if (data.group == "") {
                    continue;
                }
                this.add(data.name, data);
            }
        }
    }

    performAddSortingGroups(value) {
        for (let property in this.sortingGroups) {
            if (property == "group") {
                if (value.group.indexOf(";") >= 0) {
                    let groups = value.group.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("group", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("group", value.group, value);
                }
            }
            else if (value != undefined && value.hasOwnProperty(property)) {
                this.addSortingGroup(property, value[property], value);
            }
        }
    }
}

class ExtendedTechniqueDatabase extends Database {

    constructor(data) {
        let filters = ["style", "group", "affinity", "tier", "action", "skill", "keywords", "rangeType", "damageTypes", "coreDefense"];
        let dataCreation = function (data) {
            return new TechniqueData(data);
        };
        super(data, filters, dataCreation);
    }

    importJson(json) {
        let dataCreationCallback = function (data) {
            return new TechniqueData(data);
        }
        super.importJson(json, dataCreationCallback);
    }

    importSheets(dataArray) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = new TechniqueData(dataArray[i]);
            if (this.has(data.name)) {
                this.get(data.name).importEffectsFromTechnique(data);
            } else {
                if (data.techSet == "") {
                    continue;
                }
                this.add(data.name, data);
            }
        }
    }
    
    performAddSortingGroups(value) {
        for (let property in this.sortingGroups) {
            if (property == "group") {
                if (value.group.indexOf(";") >= 0) {
                    let groups = value.group.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        let tag = groups[i].trim();
                        if (tag != "") {
                            this.addSortingGroup("group", tag, value);
                            // Trait_* tags embedded in the group field (e.g. Social/Support/Utility
                            // keyword traits) are the same concept as forms/impacts/itemTraits keywords
                            // below, just carried on a different field. Index them alongside those so
                            // keyword filters find techniques regardless of which field tagged them.
                            if (tag.indexOf("Trait_") == 0) {
                                this.addSortingGroup("keywords", tag, value);
                            }
                        }
                    }
                }
                else {
                    this.addSortingGroup("group", value.group, value);
                    if (value.group.indexOf("Trait_") == 0) {
                        this.addSortingGroup("keywords", value.group, value);
                    }
                }
            }
            else if (property == "affinity") {
                if (value.affinity.indexOf(";") >= 0) {
                    let groups = value.affinity.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("affinity", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("affinity", value.affinity, value);
                }
            }
            else if (value != undefined && value.hasOwnProperty(property)) {
                this.addSortingGroup(property, value[property], value);
            }
        }
        let styles = value.techSet.split(";");
        for (let i = 0; i < styles.length; i++) {
            this.addSortingGroup("style", styles[i].trim(), value);
        }
        let forms = value.forms.split(";");
        for (let i = 0; i < forms.length; i++) {
            this.addSortingGroup("keywords", forms[i].trim(), value);
        }
        let impacts = value.impacts.split(";");
        for (let i = 0; i < impacts.length; i++) {
            this.addSortingGroup("keywords", impacts[i].trim(), value);
        }
        let itemTraits = value.itemTraits.split(";");
        for (let i = 0; i < itemTraits.length; i++) {
            this.addSortingGroup("keywords", itemTraits[i].trim(), value);
        }
        for (let i = 0; i < value.damageTypes.length; i++) {
            this.addSortingGroup("damageTypes", value.damageTypes[i].trim(), value);
        }
    }
}

class ExtendedTechniqueStyleDatabase extends Database {

    constructor(data) {
        let filters = ["group", "styleCategory", "mainGroup", "subGroup", "baseStyle"];
        let dataCreation = function (data) {
            return new TechniqueStyle(data);
        };
        super(data, filters, dataCreation);

        this.importStyles(data, dataCreation);
    }
    
    import(data, dataCreationCallback) {
        // overriding the import process
    }
    
    importStyles(data, dataCreationCallback) {
        if (data != undefined) {
            if (Array.isArray(data)) {
                this.importSheets(data, dataCreationCallback);
            } else if (typeof data == "string") {
                this.importStringifiedJson(data, dataCreationCallback);
            } else {
                this.importJson(data, dataCreationCallback);
            }
        }
    }

    importJson(json) {
        let dataCreationCallback = function (data) {
            return new TechniqueStyle(data);
        }
        super.importJson(json, dataCreationCallback);
    }

    importSheets(dataArray) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = new TechniqueStyle(dataArray[i]);
            this.add(data.name, data);
        }
    }

    add(key, value) {
        super.add(key, value);

        let groups = value.group.split(";");
        for (let i = 0; i < groups.length; i++) {
            this.addSortingGroup("styleCategory", groups[i].trim(), value);
        }
    }
}

class ExtendedUsableItemDatabase extends Database {

    constructor(data, dataCreationCallback) {
        let filters = ["group", "category", "bulk", "traits", "commonTechniques", "goodsComponents"];
        super(data, filters, dataCreationCallback);
    }

    importJson(json, dataCreationCallback) {
        super.importJson(json, dataCreationCallback);
    }

    importSheets(dataArray, dataCreationCallback) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = dataCreationCallback(dataArray[i]);
            if (this.has(data.name)) {
                this.get(data.name).technique.importEffectsFromTechnique(data.technique);
            } else {
                this.add(data.name, data);
            }
        }
    }

    performAddSortingGroups(value) {
        for (let property in this.sortingGroups) {
            if (property == "group") {
                if (value.group.indexOf(";") >= 0) {
                    let groups = value.group.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("group", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("group", value.group, value);
                }
            }
            else if (property == "traits") {
                if (value.traits.indexOf(";") >= 0) {
                    let groups = value.traits.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("traits", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("traits", value.traits, value);
                }
            }
            else if (property == "goodsComponents") {
                const goodsTypes = value.getGoodsTypes ? value.getGoodsTypes(false) : [];
                for (let i = 0; i < goodsTypes.length; i++) {
                    this.addSortingGroup("goodsComponents", goodsTypes[i], value);
                }
            }
            else if (value != undefined && value.hasOwnProperty(property)) {
                this.addSortingGroup(property, value[property], value);
            }
        }
    }
}

class ExtendedDefinitionDatabase extends Database {
    constructor(data) {
        let dataCreation = function (data) {
            let definition = new DefinitionData(data);
            if (definition.group == "Type") {
                definition.variable += `{0}{1}`;
            }
            return definition;
        };
        super(data, ["group", "subGroup", "mainGroup", "formulaMods", "techMods", "hasMax"], dataCreation);
    }

    importSheets(dataArray, dataCreationCallback) {
        let data = {};
        for (let i = 0; i < dataArray.length; i++) {
            data = dataCreationCallback(dataArray[i]);
            if (data == undefined) {
                continue;
            }
            if (this.has(data.name)) {
                this.values[data.name].descriptions.push(data.descriptions[0]);
            } else {
                this.add(data.name, data);
            }
        }
    }

    add(key, value) {
        super.add(key, value);
        let formulaDefs = value.formula.getDefinitions();
        if (value.subGroup != undefined && value.subGroup.includes(";")) {
            let subGroups = value.subGroup.split(";");
            for (let i = 0; i < subGroups.length; i++) {
                this.addSortingGroup("subGroup", subGroups[i].trim(), value);
            }

        }
        for (let i = 0; i < formulaDefs.length; i++) {
            this.addSortingGroup("formulaMods", formulaDefs[i], value);
        }
        if (value.modifiers.includes(WuxDef._tech)) {
            this.addSortingGroup("techMods", WuxDef._tech, value);
        }
        if (value.modifiers.includes(WuxDef._techset)) {
            this.addSortingGroup("techMods", WuxDef._techset, value);
        }
        if (value.modifiers.includes(WuxDef._gear)) {
            this.addSortingGroup("techMods", WuxDef._gear, value);
        }
        if (value.isResource) {
            this.addSortingGroup("hasMax", "true", value);
        }
    }
}

class TechniqueEffectDatabase extends Database {
    constructor(data) {
        let dataCreation = function (data) {
            return new TechniqueEffect(data);
        };
        super(data, ["type"], dataCreation);
        this.useDefaultWillBreak = false;
    }

    importJson(json) {
        let dataCreationCallback = function (data) {
            return new TechniqueEffect(data);
        }
        super.importJson(json, dataCreationCallback);
    }

    importSheets(dataArray) {
        let dataCreationCallback = function (data) {
            return new TechniqueEffect(data);
        }
        super.importSheets(dataArray, dataCreationCallback);
    }

    getBoostEffects() {
        return this.filter(new DatabaseFilterData("type", "Boost"));
    }

    sanitizeSheetRollAction() {
        let sheetRoll = JSON.stringify(this);
        sheetRoll = sheetRoll.replace(/"/g, "%%");
        sheetRoll = sheetRoll.replace(/:/g, "&&");
        sheetRoll = sheetRoll.replace(/{/g, "<<");
        sheetRoll = sheetRoll.replace(/}/g, ">>");
        sheetRoll = sheetRoll.replace(/%/g, "&#37;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
        sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
        sheetRoll = sheetRoll.replace(/@/g, "&#64;");
        sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
        sheetRoll = sheetRoll.replace(/]/g, "&#93;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        return sheetRoll;
    }

    unsanitizeSheetRollAction(jsonString) {
        jsonString = jsonString.replace(/%%/g, '"');
        jsonString = jsonString.replace(/&&/g, ":");
        jsonString = jsonString.replace(/<</g, "{");
        jsonString = jsonString.replace(/>>/g, "}");
        return JSON.parse(jsonString);
    }

    getDefaultWillbreak() {
        let techniqueEffect = new TechniqueEffect();
        techniqueEffect.defense = "WillBreak";
        techniqueEffect.type = "Status";
        techniqueEffect.subType = "Set";
        techniqueEffect.effect = "Stat_Flustered";
        return techniqueEffect;
    }
}

class ExtendedGoodsDatabase extends Database {

    constructor(data) {
        let filters = ["group", "location", "rarity"];
        let dataCreation = function (data) {
            return new GoodsData(data);
        };
        super(data, filters, dataCreation);
    }

    performAddSortingGroups(value) {
        for (let property in this.sortingGroups) {
            if (property == "group") {
                if (value.group.indexOf(";") >= 0) {
                    let groups = value.group.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("group", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("group", value.group, value);
                }
            }
            else if (property == "location") {
                if (value.location.indexOf(";") >= 0) {
                    let groups = value.location.split(";");
                    for (let i = 0; i < groups.length; i++) {
                        if (groups[i].trim() != "") {
                            this.addSortingGroup("location", groups[i].trim(), value);
                        }
                    }
                }
                else {
                    this.addSortingGroup("location", value.location, value);
                }
            }
            else if (value != undefined && value.hasOwnProperty(property)) {
                this.addSortingGroup(property, value[property], value);
            }
        }
    }
}

class dbObj {
    constructor(data) {
        this.createEmpty();
        if (data != undefined) {
            if (Array.isArray(data)) {
                this.importSheets(data);
            } else if (typeof data == "string") {
                this.importStringifiedJson(data);
            } else {
                this.importJson(data);
            }
        }
    }

    importStringifiedJson(stringifiedJSON) {
        if (stringifiedJSON == undefined || stringifiedJSON == "") {
            return;
        }
        
        try {
            let json = JSON.parse(stringifiedJSON);
            this.importJson(json);
        }
        catch {
            Debug.LogError(`[dbObj] Unable to parse JSON: ${stringifiedJSON}`);
        }
    }

    importJson(json) {
    }

    importSheets(dataArray) {
    }

    createEmpty() {
    }
}

class WuxDatabaseData extends dbObj {
    importJson(json) {
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.descriptions = json.descriptions;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.descriptions = [("" + dataArray[i])];
        i++;
        return i;
    }

    createEmpty() {
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.descriptions = [];
        this.variable = "";
    }

    createDefinition(baseDefinition) {
        let definition = new DefinitionData();
        definition.name = baseDefinition.isResource ? `${this.name}` : `${baseDefinition.abbreviation}_${this.name}`;
        definition.fieldName = this.fieldName;
        definition.variable = `${baseDefinition.getVariable(`-${this.variable == "" ? this.fieldName : this.variable}`)}{0}{1}`;
        definition.title = this.name;
        definition.group = baseDefinition.name;
        definition.subGroup = "";
        definition.descriptions = this.descriptions;
        definition.formula = baseDefinition.formula;
        definition.linkedGroups = [];
        definition.isResource = baseDefinition.isResource;
        return definition;
    }

    getDescription(join) {
        if (join == undefined) {
            join = "\n";
        }
        return this.descriptions.join(join);
    }

}

class TechniqueData extends WuxDatabaseData {
    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.techSet = "";
        this.group = "";
        this.version = "";
        this.affinity = "";
        this.tier = 0;
        this.action = "";
        this.forms = "";
        this.impacts = "";
        this.en = 0;
        this.willPower = 0;
        this.boon = 0;
        this.resourceCost = "";
        this.limits = "";
        this.skill = "";
        this.hasAdv = 0;
        this.range = "";
        this.rangeType = "";
        this.target = "";
        this.size = 0;
        this.requirement = "";
        this.itemTraits = "";
        this.trigger = "";
        this.flavorText = "";
        this.coreDefense = "";
        this.definitions = [];
        this.willBreakEffect = undefined;

        this.effects = new TechniqueEffectDatabase();
        this.damageTypes = [];
        this.endEffectConditionName = "";
        this.endEffectConditionEffect = "";
        this.techniqueEffect = {};
        this.isCustom = false;
        this.rank = 0;
    }
    
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.techSet = json.techSet;
        this.group = json.group;
        this.version = json.version;
        this.affinity = json.affinity;
        this.tier = parseInt(json.tier);
        this.action = json.action;
        this.forms = json.forms;
        this.impacts = json.impacts;
        this.en = json.en;
        this.willPower = json.willPower;
        this.boon = json.boon;
        this.resourceCost = json.resourceCost;
        this.limits = json.limits;
        this.skill = json.skill;
        this.hasAdv = json.hasAdv;
        this.range = json.range;
        this.rangeType = json.rangeType;
        this.target = json.target;
        this.size = parseInt(json.size);
        this.requirement = json.requirement;
        this.itemTraits = json.itemTraits;
        this.trigger = json.trigger;
        this.flavorText = json.flavorText;
        this.coreDefense = json.coreDefense;
        this.definitions = json.definitions;
        this.willBreakEffect = json.willBreakEffect == undefined ? undefined : new TechniqueEffect(json.willBreakEffect);
        this.effects = new TechniqueEffectDatabase(json.effects);
        this.damageTypes = json.damageTypes;
        this.endEffectConditionName = json.endEffectConditionName;
        this.endEffectConditionEffect = json.endEffectConditionEffect;
        this.isCustom = json.isCustom != undefined ? json.isCustom : false;
    }
    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.techSet = "" + dataArray[i];
        i++;
        this.group = "" + dataArray[i];
        i++;
        this.updateVersion("" + dataArray[i])
        i++;
        this.affinity = "" + dataArray[i];
        i++;
        this.tier = parseInt(dataArray[i]);
        this.tier = isNaN(this.tier) ? 0 : this.tier;
        i++;
        this.action = "" + dataArray[i]
        i++;
        // Generated Groups
        this.group += `${this.group != "" ? "; " : ""}${dataArray[i]}`;
        i++;
        this.forms = "" + dataArray[i];
        i++;
        this.impacts = "" + dataArray[i];
        i++;
        // Dodging some sheet logic
        this.en = parseInt(dataArray[i]);
        this.en = isNaN(this.en) ? 0 : this.en;
        i++;
        this.willPower = this.getWillpowerCost(parseInt(dataArray[i]));
        i++;
        this.boon = parseInt(dataArray[i]);
        this.boon = isNaN(this.boon) ? 0 : this.boon;
        i++;
        this.limits = "" + dataArray[i];
        i++;
        this.skill = "" + dataArray[i];
        i++;
        this.hasAdv = dataArray[i];
        i++;
        this.range = "" + dataArray[i];
        i++;
        this.target = "" + dataArray[i];
        this.setRangeType();
        i++;
        this.size = parseInt(dataArray[i]);
        i++;
        this.requirement = "" + dataArray[i];
        i++;
        this.itemTraits = "" + dataArray[i];
        i++;
        this.trigger = "" + dataArray[i];
        i++;
        this.flavorText = "" + dataArray[i];
        i++;
        this.coreDefense = "" + dataArray[i];
        i++;
        
        this.techniqueEffect = new TechniqueEffect(dataArray.slice(i));
        this.techniqueEffect.updateSheetImportFormula();
        this.addEffect(this.techniqueEffect);
    }
    
    updateVersion(newVersion) {
        let version = this.getVersionParts(newVersion);
        let baseVersionValue = 3;
        
        if (parseInt(version[0]) != baseVersionValue) {
            version[0] = baseVersionValue;
            for (let i = 1; i < version.length; i++) {
                version[i] = 0;
            }
        }
        this.version = version.join(".");
    }
    incrementVersion() {
        let version = this.getVersionParts();
        let baseValue = parseInt(version[version.length - 1]);
        if (isNaN(baseValue)) {
            version[version.length - 1] = 0;
        }
        else {
            version[version.length - 1] = baseValue + 1;
        }
        this.version = version.join(".");
    }
    getVersionParts(newVersion) {
        if (newVersion != undefined) {
            if (newVersion == "") {
                return ["0", "1"];
            }
            let output = newVersion.split(".");
            if (output.length < 2) {
                output[0] = 0;
                output[1] = newVersion;
            }
            return output;
        }
        if (this.version != undefined) {
            return this.version.split(".");
        }
        return [];
    }
    getWillpowerCost(isMagic) {
        if (isNaN(isMagic)) {
            return 0;
        }
        
        if (this.tier <= 0) {
            return isMagic;
        }

        // Set against the Will formula (data/Definitions.json), so a caster's Will always covers
        // about as many magic techniques: change them together.
        // Always a multiple of 5: 10 a tier for a Full or Social action and 5 for the rest.
        let fives = this.action === "Full" || this.action === "Social" ? 2 * this.tier : this.tier;
        return 5 * fives * isMagic;
    }
    setRangeType() {
        let rangeParts = this.range.split("-");
        let shortRange = parseInt(rangeParts[0]);
        let longRange = rangeParts.length > 1 ? parseInt(rangeParts[1]) : 0;

        let targetingStyle = this.getTargetingStyle();

        if (longRange >= 7) {
            if (this.target == "Target") {
                this.rangeType = `TechFilterType_RangeLong${targetingStyle}`;
            }
            return;
        }
        if (rangeParts[0] == "" || rangeParts[0] == "Self" || this.target == "Self") {
            this.rangeType = "TechFilterType_RangeSelf";
            return;
        }
        if (shortRange == 1) {
            if (longRange >= 2) {
                this.rangeType = `TechFilterType_RangeClose${targetingStyle}`;
                return;
            }
            this.rangeType = "TechFilterType_RangeMelee";
            return;
        }
        if (longRange > 2) {
            this.rangeType = `TechFilterType_RangeShort${targetingStyle}`;
            return;
        }

        this.rangeType = "TechFilterType_RangeSpecial";
    }
    getTargetingStyle() {
        let singleTargetTypes = ["Targets", "Objects", "Targets or Self", "Target", "Object", "Space", "Self", "Target or Self"];
        if (singleTargetTypes.includes(this.target)) {
            return "";
        }
        
        return "Area";
    }

    // Techniques no longer rank up, so a stored rank above 1 is read as 1.
    setRank(rank) {
        this.rank = rank > 1 ? 1 : rank;
    }
    getName() {
        return this.name;
    }
    getQi() {
        return this.en;
    }
    getEffects() {
        return this.effects;
    }

    createDefinition(baseDefinition) {
        let definition = new TechniqueDefinitionData(super.createDefinition(baseDefinition));
        definition.subGroup = this.techSet;
        definition.tier = this.tier;
        definition.affinity = this.affinity;
        if (this.action == "Passive" || this.action == "Boost") {
            definition.passiveBoosts = this.effects.getBoostEffects();
        }
        definition.jsonData = this;
        return definition;
    }

    importEffectsFromTechnique(technique) {
        this.addEffect(technique.techniqueEffect);
    }

    addEffect(effect) {
        switch (effect.defense) {
            case "TechOnEnter":
            case "TechNewTargets":
            case "TechNewOnEnter":
                this.secondEffectConditionName = effect.defense;
                this.secondEffectConditionEffect = effect.effect;
                return;
            case "TechOnRound":
            case "TechOnTurn":
            case "TechOnEndFocus":
                this.endEffectConditionName = effect.defense;
                this.endEffectConditionEffect = effect.effect;
                return;
            case "WillBreak":
                effect.setName(`T${this.getEffectDbLength()}`);
                this.addToEffectsDb(effect);
                if (effect.traits != "") {
                    this.addDefinition(`Trait_${effect.traits}`);
                }
                this.willBreakEffect = effect;
                return;
            default:
                effect.setName(`T${this.getEffectDbLength()}`);
                this.addToEffectsDb(effect);
                if (effect.traits != "") {
                    this.addDefinition(`Trait_${effect.traits}`);
                }
                if (effect.type == "Damage") {
                    if (!this.damageTypes.includes(effect.effect)) {
                        this.damageTypes.push(effect.effect);
                    }
                    // Only fall back to the default willbreak if nothing explicit
                    // has been set yet - an explicit "WillBreak"-defense effect
                    // (case above) always wins regardless of which effect row
                    // gets processed first, so a technique with both a Dmg_Psyche
                    // effect and its own custom willbreak (e.g. Hindering T.
                    // Bladecast's Stat_Flustered) doesn't have that custom
                    // willbreak silently clobbered by this auto-default whenever
                    // the Psyche damage row happens to be processed after it.
                    if (effect.effect == "Dmg_Psyche" && this.willBreakEffect == undefined) {
                        this.willBreakEffect = this.effects.getDefaultWillbreak();
                    }
                }
                return;
        }
    }
    
    getEffectDbLength() {
        return this.effects.length();
    }
    
    addToEffectsDb(effect) {
        this.effects.add(effect.name, effect);
    }
    
    getPrerequisites() {
        let output = "";
        let levelPrereq = Format.GetLevelPrerequisites(this.tier);
        if (levelPrereq > 0) {
            output += `Level ${levelPrereq}`;
        }
        return output;
    }

    getAffinityParts() {
        if (this.affinity === "") return ["Neutral"];
        let parts = this.affinity.split(";").map(s => s.trim()).filter(s => s !== "");
        return parts.length > 0 ? parts : ["Neutral"];
    }

    // The element a technique is tied to, when it is exactly one; "0" with none, several, or
    // an affinity that isn't an element (Spirit, Time...). Its card shows the element's
    // symbol after the name (printTechniqueName, WuxGS-FeatureDisplayBuilder.js).
    getSingleElement() {
        let parts = this.getAffinityParts();
        return parts.length === 1 && ["Wood", "Fire", "Earth", "Metal", "Water"].includes(parts[0]) ? parts[0] : "0";
    }

    addDefinition(definition) {
        if (!this.definitions.includes(definition)) {
            this.definitions.push(definition);
        }
    }
}

// Potency is Potency Dice plus Edge: 1d6+2 at CR 1, then +2 at every even CR and +1d6 at every odd
// one. The Potency attribute holds only the flat part, a copy of Edge. An effect that deals
// 3 Potency names only "Potency*3" in its formula; it also rolls 3 times the Potency Dice, on top
// of any dice of its own.
// An effect's dice: its own (D_Val of D_Type) plus its Potency Dice for each Potency it deals.
// D_Type "P" makes D_Val a count of Potency Dice instead, rolled without Edge. "Edge" in a formula
// adds Edge without the dice, so the two can be mixed: 3 of "P" with "Edge" is 3d6+2 at CR 1.
// Injured characters have an Edge of 0 (EdgeState).
class PotencyRoll {
    static get diceTypes() {
        return ["Damage", "Break", "HP", "WILL", "Status", "Favor", "Request"];
    }

    static get potencyDiceType() {
        return "P";
    }

    static isPotencyDice(effect) {
        return effect != undefined && effect.dType == PotencyRoll.potencyDiceType;
    }

    static getMultiplier(effect) {
        if (effect == undefined || effect.formula == undefined || effect.formula.workers == undefined
            || !PotencyRoll.diceTypes.includes(effect.type)) {
            return 0;
        }
        let multiplier = PotencyRoll.isPotencyDice(effect) ? PotencyRoll.getPotencyDiceCount(effect) : 0;
        effect.formula.workers.forEach(function (worker) {
            if (worker.definitionName.includes("Potency")) {
                let value = parseFloat(worker.multiplier);
                if (!isNaN(value)) {
                    multiplier += value;
                }
            }
        });
        return multiplier;
    }

    static getPotencyDiceCount(effect) {
        let count = parseInt(effect.dVal);
        return isNaN(count) ? 0 : count;
    }

    static getBaseDice(effect) {
        if (PotencyRoll.isPotencyDice(effect)) {
            return 0;
        }
        let base = parseInt(effect.dVal);
        return isNaN(base) ? 0 : base;
    }

    static getDiceType(effect) {
        let type = parseInt(effect.dType);
        return isNaN(type) || type <= 0 ? 6 : type;
    }

    // Without a character there are no Potency Dice to count, so only the effect's own dice.
    static getDiceCount(effect, attributeHandler) {
        let base = PotencyRoll.getBaseDice(effect);
        let multiplier = PotencyRoll.getMultiplier(effect);
        if (multiplier == 0 || attributeHandler == undefined) {
            return base;
        }
        return base + Math.round(multiplier * attributeHandler.parseInt(WuxDef.GetVariable("PotencyDice")));
    }

    static formatDice(effect, attributeHandler) {
        let base = PotencyRoll.getBaseDice(effect);
        let type = PotencyRoll.getDiceType(effect);
        let multiplier = PotencyRoll.getMultiplier(effect);
        if (multiplier != 0 && attributeHandler != undefined) {
            if (attributeHandler.useAttributeReferences) {
                // Bracketed so a card showing the values reads "(1*3)d6", not "1*3d6".
                let expression = `@{${WuxDef.GetVariable("PotencyDice")}}${multiplier != 1 ? `*${multiplier}` : ""}${base > 0 ? ` + ${base}` : ""}`;
                return expression.includes(" ") || expression.includes("*") ? `[[(${expression})]]d${type}` : `[[${expression}]]d${type}`;
            }
            let count = PotencyRoll.getDiceCount(effect, attributeHandler);
            return count > 0 ? `${count}d${type}` : "";
        }
        // With no character to count them for, Potency Dice are named.
        if (PotencyRoll.isPotencyDice(effect)) {
            let count = PotencyRoll.getPotencyDiceCount(effect);
            let title = WuxDef.GetTitle("PotencyDice");
            return count > 0 ? (count == 1 ? title : `${title} × ${count}`) : "";
        }
        return base > 0 ? `${base}d${type}` : "";
    }

    // Dice and what is added to them, unspaced so they read as one amount: "4d6+12(PT)". Dice
    // that are named instead ("Potency Dice x 3") keep the spaces.
    static joinDice(dice, bonus) {
        if (dice == "" || bonus == "") {
            return `${dice}${bonus}`;
        }
        return /d\d+$/.test(dice) ? `${dice}+${bonus}` : `${dice} + ${bonus}`;
    }
}

// Edge, and what being Injured does to it. "edge" is the value in use (0 while Injured),
// "edge_full" the value without Injured, and "edge_injured" is "1" while the sheet shows the
// character as Injured. The potency attribute always follows edge.
class EdgeState {
    static getFullVariable() {
        return WuxDef.GetVariable("Edge", "_full");
    }

    static getInjuredVariable() {
        return WuxDef.GetVariable("Edge", "_injured");
    }

    static getValueVariables() {
        return [WuxDef.GetVariable("Edge"), WuxDef.GetVariable("Potency")];
    }

    // Sheet workers: call before run() wherever stats are worked out again...
    static addMods(attributeHandler) {
        attributeHandler.addFormulaMods(WuxDef.Get("Edge"));
        attributeHandler.addMod([EdgeState.getFullVariable(), EdgeState.getInjuredVariable()].concat(EdgeState.getValueVariables()));
    }

    // ...and this after the stats that Edge depends on are updated.
    static updateStats(attrHandler) {
        let full = WuxDef.Get("Edge").formula.getValue(attrHandler);
        let isInjured = attrHandler.parseString(EdgeState.getInjuredVariable()) == "1";
        attrHandler.addUpdate(EdgeState.getFullVariable(), full);
        EdgeState.getValueVariables().forEach(variable => attrHandler.addUpdate(variable, isInjured ? 0 : full));
    }

    // Sheets that haven't been opened since Edge was added only have the potency attribute.
    static pickFull(full, potency) {
        let value = parseInt(full);
        if (isNaN(value)) {
            value = parseInt(potency);
        }
        return isNaN(value) ? 0 : value;
    }

    // API: the values a technique's roll uses. They follow the token, not the sheet, since
    // several tokens can share one sheet and only some of them be Injured.
    static applyToRoll(attributeHandler, isInjured) {
        let full = EdgeState.pickFull(attributeHandler.parseString(EdgeState.getFullVariable()),
            attributeHandler.parseString(WuxDef.GetVariable("Potency")));
        EdgeState.getValueVariables().forEach(variable => attributeHandler.current[variable] = isInjured ? 0 : full);
    }

    // API: shows a token's Injured on its character's sheet. The flag is written last and with
    // its worker, which rebuilds the technique rows (WuxWorkerActions.UpdateForEdge).
    static setSheet(charId, isInjured) {
        if (charId == undefined || charId == "") {
            return;
        }
        let flag = isInjured ? "1" : "0";
        let stored = getAttrByName(charId, EdgeState.getInjuredVariable());
        if (stored === flag || (!isInjured && stored !== "1")) {
            return;
        }
        let full = EdgeState.pickFull(getAttrByName(charId, EdgeState.getFullVariable()), getAttrByName(charId, WuxDef.GetVariable("Potency")));
        let getAttribute = function (name) {
            return findObjs({_characterid: charId, _type: "attribute", name: name}, {caseInsensitive: true})[0]
                || createObj("attribute", {_characterid: charId, name: name, current: ""});
        };
        getAttribute(EdgeState.getFullVariable()).set("current", full);
        EdgeState.getValueVariables().forEach(variable => getAttribute(variable).set("current", isInjured ? 0 : full));
        getAttribute(EdgeState.getInjuredVariable()).setWithWorker({current: flag});
    }
}

class TechniqueEffect extends dbObj {
    // Qi was once called EN. Technique rows and chat buttons made before the change still say so.
    currentName(name) {
        switch (name) {
            case "EN": return "Qi";
            case "StartEN": return "StartQi";
        }
        return name;
    }

    importJson(json) {
        this.name = json.name;
        this.defense = json.defense;
        this.target = json.target;
        this.type = this.currentName(json.type);
        this.subType = json.subType;
        this.dVal = json.dVal;
        this.dType = json.dType;
        this.formula = new FormulaData(json.formula);
        this.effect = this.currentName(json.effect);
        this.traits = json.traits;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "";
        this.defense = "" + dataArray[i];
        i++;
        this.target = "" + dataArray[i];
        i++;
        this.type = this.currentName("" + dataArray[i]);
        i++;
        this.subType = "" + dataArray[i];
        i++;
        this.dVal = "" + dataArray[i];
        i++;
        this.dType = "" + dataArray[i];
        if (this.dType == "" && this.dVal != "") {
            this.dType = "6";
        }
        i++;
        this.formula = new FormulaData("" + dataArray[i]);
        i++;
        this.effect = this.currentName("" + dataArray[i]);
        switch(this.type) {
            case "Damage":
            case "HP":
                this.effect = `${WuxDef.GetAbbreviation("DamageType")}_${this.effect}`;
                break;
            case "Status":
                this.effect = `${WuxDef.GetAbbreviation("Status")}_${this.effect}`;
                break;
            case "Terrain":
                this.effect = `${WuxDef.GetAbbreviation("TerrainFxType")}_${this.effect}`;
                break;
        }
        i++;
        this.traits = "" + dataArray[i];
        i++;
    }
    updateSheetImportFormula() {
        let formulaString = this.formula.formulaString;
        let autoAddTypes = ["Damage", "Favor"];
        if (formulaString == "0") {
            formulaString = "";
        }
        else if (formulaString == "" && autoAddTypes.includes(this.type)) {
            if (this.type == "Damage") {
                formulaString = `Potency`;
            }
            else if (this.type == "Favor") {
                formulaString = `CR`;
            }
        }
        this.formula = new FormulaData(formulaString);
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.defense = "";
        this.target = "";
        this.type = "";
        this.subType = "";
        this.dVal = "";
        this.dType = "";
        this.formula = new FormulaData();
        this.effect = "";
        this.traits = "";
    }

    setName(name) {
        this.name = name;
    }
    
    // Potency Dice ("P") are valued as the one d6 each rolls at CR 1.
    getDiceSides() {
        return PotencyRoll.getDiceType(this);
    }
    getAverageDiceValue() {
        if (this.dVal > 0) {
            return Math.floor(this.dVal * (this.getDiceSides() / 2 + 0.5));
        }
        return 0;
    }
    getLowDiceValue() {
        return isNaN(parseInt(this.dVal)) ? 0 : parseInt(this.dVal);
    }
    getHighDiceValue() {
        let output = this.dVal * this.getDiceSides();
        return isNaN(output) ? 0 : output;
    }
}

class TechniqueResources extends dbObj {
    importJson(json) {
        this.name = json.name;
        this.en = json.en;
        this.will = json.will;
        this.focus = json.focus === true;
        this.item = json.item || "";
        this.harmony = parseInt(json.harmony) || 0;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.en = "" + dataArray[i];
        i++;
        this.will = "" + dataArray[i];
        i++;
        this.focus = dataArray[i] === true || dataArray[i] === "true";
        i++;
        this.item = dataArray[i] ? "" + dataArray[i] : "";
        i++;
        this.harmony = parseInt(dataArray[i]) || 0;
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.en = 0;
        this.will = 0;
        this.focus = false;
        this.item = "";
        this.harmony = 0;
    }

    sanitizeSheetRollAction(sheetRoll) {
        sheetRoll = sheetRoll.replace(/"/g, "%%");
        sheetRoll = sheetRoll.replace(/:/g, "&&");
        sheetRoll = sheetRoll.replace(/%/g, "&#37;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
        sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
        sheetRoll = sheetRoll.replace(/@/g, "&#64;");
        sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
        sheetRoll = sheetRoll.replace(/]/g, "&#93;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        return sheetRoll;
    }

    unsanitizeSheetRollAction(jsonString) {
        jsonString = jsonString.replace(/%%/g, '"');
        jsonString = jsonString.replace(/&&/g, ":");
        return JSON.parse(jsonString);
    }

    importSandboxJson(jsonString) {
        this.importJson(this.unsanitizeSheetRollAction(jsonString));
    }
}

// Payload for the Create Structure roll template button (TechniqueDisplayData.
// generateRollTemplate, WCS-RollTemplates.html) - same shape/sanitization as
// TechniqueResources above, just carrying a Structure-creating technique's own
// HP (always present) and Armor (0 if the technique never set one) instead of
// resource costs.
class TechniqueStructureData extends dbObj {
    importJson(json) {
        this.name = json.name;
        this.hp = json.hp;
        this.armor = json.armor;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.hp = "" + dataArray[i];
        i++;
        this.armor = "" + dataArray[i];
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.hp = 0;
        this.armor = 0;
    }

    sanitizeSheetRollAction(sheetRoll) {
        sheetRoll = sheetRoll.replace(/"/g, "%%");
        sheetRoll = sheetRoll.replace(/:/g, "&&");
        sheetRoll = sheetRoll.replace(/%/g, "&#37;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
        sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
        sheetRoll = sheetRoll.replace(/@/g, "&#64;");
        sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
        sheetRoll = sheetRoll.replace(/]/g, "&#93;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        return sheetRoll;
    }

    unsanitizeSheetRollAction(jsonString) {
        jsonString = jsonString.replace(/%%/g, '"');
        jsonString = jsonString.replace(/&&/g, ":");
        return JSON.parse(jsonString);
    }

    importSandboxJson(jsonString) {
        this.importJson(this.unsanitizeSheetRollAction(jsonString));
    }
}

class TechniqueUseEffect extends dbObj {
    importJson(json) {
        this.name = json.name;
        this.skill = json.skill;
        this.coreDefense = json.coreDefense;
        this.impacts = json.impacts;
        this.forms = json.forms ?? "";
        this.action = json.action ?? "";
        this.traits = undefined;
        this.effects = new TechniqueEffectDatabase(json.effects);
        this.willBreakEffect = json.willBreakEffect == undefined ? undefined : new TechniqueEffect(json.willBreakEffect);
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.skill = "" + dataArray[i];
        i++;
        this.coreDefense = "" + dataArray[i];
        i++;
        this.impacts = "" + dataArray[i];
        this.traits = undefined;
        i++;
        this.effects = new TechniqueEffectDatabase();
    }

    importFromTechnique(technique) {
        this.import(technique.name, technique.rank, technique.skill, technique.coreDefense, technique.impacts, technique.getEffects(), technique.forms, technique.willBreakEffect, technique.action);
    }

    import(name, rank, skill, coreDefense, impacts, effects, forms, willBreakEffect, action) {
        this.name = name;
        this.rank = rank;
        this.skill = skill;
        this.coreDefense = coreDefense;
        this.impacts = impacts;
        this.forms = forms ?? "";
        this.action = action ?? "";
        if (effects != undefined) {
            this.effects = effects;
        } else {
            this.effects = new TechniqueEffectDatabase();
        }
        this.willBreakEffect = willBreakEffect;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.skill = "";
        this.skillType = "";
        this.coreDefense = "";
        this.impacts = "";
        this.forms = "";
        this.action = "";
        this.traits = undefined;
        this.effects = new TechniqueEffectDatabase();
        this.willBreakEffect = undefined;
    }
    
    setup() {
        this.getTraits();
        this.getSkillData();
    }
    
    getTraits() {
        if (this.traits != undefined) {
            return this.traits;
        }
        
        this.traits = this.impacts.split(";");
        for (let i = 0; i < this.traits.length; i++) {
            this.traits[i] = this.traits[i].trim();
        }
        return this.traits;
    }
    
    getSkillData() {
        let skillData = this.skill.split(":");
        this.skill = skillData[0];
        if (skillData.length > 1) {
            this.skillType = skillData[1];
        }
        else {
            this.skillType = "";
        }
    }

    getUseTech(sheetName, isCustom) {
        return `!utech ${this.getRollActionData(sheetName, isCustom)}`;
    }

    getRollActionData(sheetName, isCustom) {
        if (isCustom) {
            return `${this.sanitizeSheetRollAction(JSON.stringify(this))}$$${sheetName}`;
        }
        return `${this.name}-${this.rank}$$${sheetName}`;
    }

    sanitizeSheetRollAction(sheetRoll) {
        sheetRoll = sheetRoll.replace(/"/g, "%%");
        sheetRoll = sheetRoll.replace(/:/g, "&&");
        sheetRoll = sheetRoll.replace(/{/g, "<<");
        sheetRoll = sheetRoll.replace(/}/g, ">>");
        sheetRoll = sheetRoll.replace(/%/g, "&#37;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
        sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
        sheetRoll = sheetRoll.replace(/@/g, "&#64;");
        sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
        sheetRoll = sheetRoll.replace(/]/g, "&#93;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        return sheetRoll;
    }

    unsanitizeSheetRollAction(jsonString) {
        jsonString = jsonString.replace(/%%/g, '"');
        jsonString = jsonString.replace(/&&/g, ":");
        jsonString = jsonString.replace(/<</g, "{");
        jsonString = jsonString.replace(/>>/g, "}");
        return JSON.parse(jsonString);
    }

    importSandboxJson(jsonString) {
        this.importJson(this.unsanitizeSheetRollAction(jsonString));
    }
}

class TechniqueStyle extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.subGroup = json.subGroup;
        this.baseStyle = json.baseStyle;
        this.affinity = json.affinity;
        this.skills = json.skills;
        this.description = json.description;
        this.effects = json.effects;
        this.isPermanent = json.isPermanent == undefined ? false : json.isPermanent;
        this.cr = json.cr;
        this.maxTier = json.maxTier;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.subGroup = "" + dataArray[i];
        i++;
        this.baseStyle = "" + dataArray[i];
        i++;
        this.affinity = "" + dataArray[i];
        i++;
        this.skills = dataArray[i];
        i++;
        this.description = "" + dataArray[i];
        i++;
        this.effects = dataArray[i];
        i++;
        this.isPermanent = ("" + dataArray[i]) != "";
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.subGroup = "";
        this.baseStyle = "";
        this.affinity = "";
        this.skills = "";
        this.effects = "";
        this.description = "";
        this.isPermanent = false;
        this.cr = 0;
        this.maxTier = 0;
    }

    createDefinition(baseDefinition) {
        let definition = new TechniqueStyleDefinitionData(super.createDefinition(baseDefinition));
        definition.mainGroup = this.group;
        definition.subGroup = this.subGroup;
        definition.tier = this.cr;
        definition.baseStyle = this.baseStyle;
        definition.formula = new FormulaData();
        return definition;
    }
}

class PerkData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.cost = json.cost;
        this.increase = json.increase;
        this.maxRank = new FormulaData(json.maxRank);
        this.statVariable = json.statVariable;
        // Compiled data (WJS-TechDef.js) holds the array; a hand-built entry may hold one.
        this.descriptions = json.descriptions != undefined ? json.descriptions : [json.description];
        this.style = json.style || "";
        this.requires = json.requires || "";
        this.category = json.category || "";
        this.techniques = json.techniques || "";
        this.tab = json.tab || "";
        this.skill = json.skill || "";
        this.element = json.element || "";
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.cost = parseInt(dataArray[i]);
        i++;
        this.increase = parseInt(dataArray[i]);
        i++;
        this.maxRank = new FormulaData("" + dataArray[i]);
        i++;
        this.statVariable = "" + dataArray[i];
        i++;
        this.descriptions = ["" + dataArray[i]];
        i++;
        // An Awakening's style (its title), learned for free with the perk, and the
        // perk it requires first.
        this.style = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        this.requires = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // A Perk Technique's catalog tab (the Perk catalog, PERK_CATALOG_TABS).
        this.category = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // A Perk Technique's techniques, ";" between them; blank: the one named
        // like the perk (getPerkTechniqueNames, WJS-Advancement.js).
        this.techniques = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // A Perk Technique's primary tab in the Perk catalog (its Category is the
        // sub filter under it: getPerkCatalogTabs, Worker-InspectPopup.js).
        this.tab = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // The skill (its title) that must be taken before the perk can be.
        this.skill = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // The element a character needs an affinity for to take an Awakening.
        this.element = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.cost = 0;
        this.increase = 0;
        this.maxRank = new FormulaData();
        this.style = "";
        this.requires = "";
        this.category = "";
        this.techniques = "";
        this.tab = "";
        this.skill = "";
        this.element = "";
    }
}

class SkillData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.subGroup = json.subGroup;
        this.abilityScore = json.abilityScore;
        this.abilityScore2 = json.abilityScore2;
        this.descriptions = json.descriptions;
        this.quickDescription = json.quickDescription;
        this.styleDescription = json.styleDescription || "";
        this.rules = json.rules || [];
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.subGroup = "" + dataArray[i];
        i++;
        this.abilityScore = "" + dataArray[i];
        i++;
        this.abilityScore2 = "" + dataArray[i];
        i++;
        this.descriptions = ["" + dataArray[i]];
        i++;
        this.quickDescription = "" + dataArray[i];
        i++;
        // What kinds of styles the skill holds (the Styles page's skill cards).
        this.styleDescription = dataArray[i] != undefined ? "" + dataArray[i] : "";
        i++;
        // Definition names (";"-separated) whose rules the skill card's Rules section shows.
        this.rules = dataArray[i] != undefined ? ("" + dataArray[i]).split(";").map(name => name.trim()).filter(name => name !== "") : [];
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.subGroup = "";
        this.abilityScore = "";
        this.abilityScore2 = "";
        this.descriptions = [""];
        this.quickDescription = "";
        this.styleDescription = "";
        this.rules = [];
    }

    createDefinition(baseDefinition) {
        let definition = super.createDefinition(baseDefinition);
        definition.subGroup = this.subGroup;
        definition.formula = new FormulaData(`${this.abilityScore}%${this.abilityScore2}`);
        definition.formula.addAttributes(definition.getFormulaMods(`${WuxDef._rank}`));
        return definition;
    }
}

class LanguageData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.location = json.location;
        this.descriptions = json.descriptions;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.location = "" + dataArray[i];
        i++;
        this.descriptions = ["" + dataArray[i]];
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.location = "";
    }

    createDefinition(baseDefinition) {
        let definition = new LanguageDefinitionData(super.createDefinition(baseDefinition));
        definition.subGroup = this.group;
        definition.location = this.location;
        return definition;
    }
}

class LoreData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = json.fieldName;
        this.group = json.group;
        this.descriptions = json.descriptions;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.descriptions = ["" + dataArray[i]];
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
    }

    createDefinition(baseDefinition) {
        let definition = super.createDefinition(baseDefinition);
        definition.subGroup = this.group;
        definition.formula = new FormulaData(`Recall`);
        definition.formula.addAttributes(definition.getFormulaMods(WuxDef._rank));
        return definition;
    }
}

class JobData extends WuxDatabaseData {
    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.role = "";
        this.subRole = "";
        this.difficulty = 0;
        this.skills = "";
        this.techniques = [];
    }

    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = json.group;
        this.role = json.role;
        this.subRole = json.subRole;
        this.difficulty = json.difficulty;
        this.skills = json.skills;
        this.descriptions = json.descriptions;
        this.techniques = json.techniques;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.role = "" + dataArray[i];
        i++;
        this.subRole = "" + dataArray[i];
        i++;
        this.difficulty = parseInt(dataArray[i]);
        this.difficulty = isNaN(this.difficulty) ? 0 : this.difficulty;
        i++;
        this.skills = "" + dataArray[i];
        i++;
        this.descriptions = [("" + dataArray[i])];
        i++;
        this.techniques = this.createJobTechnique(dataArray.slice(i));
        i++;
    }

    createDefinition(baseDefinition) {
        let definition = new JobDefinitionData(super.createDefinition(baseDefinition));
        definition.subGroup = this.group;
        definition.skills = this.skills;
        definition.requirements = this.getRequirements();
        definition.formula = new FormulaData();
        return definition;
    }

    getRequirements() {
        return "None";
    }

    createJobTechnique(modArray) {
        let output = [];
        let i = 0;
        let data = "";
        let dataSplit = {};
        while (true) {
            if (modArray[i] == undefined || modArray[i] == "") {
                break;
            }
            data = "" + modArray[i];
            dataSplit = data.split(";");
            output.push({name: dataSplit[0], level: dataSplit.length > 1 ? dataSplit[1] : 0});
            i++;
        }
        return output;
    }
    
    convertToStyle() {
        let style = new TechniqueStyle();
        style.createEmpty();
        style.name = this.name;
        style.fieldName = this.fieldName;
        style.group = "Job";
        style.subGroup = this.role;
        style.skills = this.skills;
        style.description = this.description;
        style.affinity = "";
        style.cr = 0;
        style.maxTier = 6;
        return style;
    }
}

class StatusData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.fieldName = json.fieldName;
        this.group = json.group;
        this.descriptions = json.descriptions;
        this.shortDescription = json.shortDescription;
        this.points = json.points;
        this.endsOnRoundStart = json.endsOnRoundStart;
        this.endsOnTrigger = json.endsOnTrigger;
        this.hasRanks = json.hasRanks;
        this.isBeneficial = json.isBeneficial;
        this.canBeFiltered = json.canBeFiltered;
        this.presetStatus = json.presetStatus;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.group = "" + dataArray[i];
        i++;
        this.descriptions = ["" + dataArray[i]];
        i++;
        this.shortDescription = "" + dataArray[i];
        i++;
        this.points = "" + dataArray[i];
        i++;
        this.endsOnRoundStart = ("" + dataArray[i]) != "";
        i++;
        this.endsOnTrigger = ("" + dataArray[i]) != "";
        i++;
        this.hasRanks = ("" + dataArray[i]) != "";
        i++;
        this.isBeneficial = ("" + dataArray[i]) != "";
        i++;
        this.canBeFiltered = ("" + dataArray[i]) != "";
        i++;
        this.presetStatus = ("" + dataArray[i]) != "";
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.group = "";
        this.shortDescription = "";
        this.points = 0;
        this.endsOnRoundStart = false;
        this.endsOnTrigger = false;
        this.hasRanks = false;
        this.isBeneficial = false;
        this.canBeFiltered = false;
        this.presetStatus = false;
    }

    createDefinition(baseDefinition) {
        let definition = new StatusDefinitionData(super.createDefinition(baseDefinition));
        
        definition.subGroup = this.group;
        definition.shortDescription = this.shortDescription;
        definition.points = this.points;
        definition.endsOnRoundStart = this.endsOnRoundStart;
        definition.endsOnTrigger = this.endsOnTrigger;
        definition.hasRanks = this.hasRanks;
        definition.isBeneficial = this.isBeneficial;
        definition.canBeFiltered = this.canBeFiltered;
        definition.presetStatus = this.presetStatus;
        return definition;
    }
    
    getDescriptions() {
        let output = this.descriptions;
        if (this.endsOnRoundStart && this.endsOnTrigger) {
            output.push(`This ${this.group} ends when it is triggered or at the start of the next round.`);
        }
        else if (this.endsOnRoundStart) {
            output.push(`This ${this.group} ends at the start of the next round.`);
        }
        else if (this.endsOnTrigger) {
            output.push(`This ${this.group} ends when it is triggered.`);
        }
        return output;
    }
}

class ItemData extends WuxDatabaseData {
    importJson(json) {
        this.createEmpty();
        this.name = json.name;
        this.group = json.group;
        this.category = json.category;
        this.bulk = json.bulk;
        this.value = json.value;
        this.traits = json.traits;
        this.description = json.description;
    }

    importSheets(dataArray) {
        this.createEmpty();
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.group = "" + dataArray[i];
        i++;
        this.category = "" + dataArray[i];
        i++;
        this.bulk = parseInt(dataArray[i]);
        i++;
        this.value = parseInt(dataArray[i]);
        i++;
        this.traits = "" + dataArray[i];
        i++;
        this.description = "" + dataArray[i];
        i++;
        return i;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.group = "";
        this.category = "";
        this.itemType = "None";
        this.bulk = 0;
        this.value = 0;
        this.traits = "";
        this.description = "";
    }

    createDefinition(baseDefinition) {
        let definition = new ItemDefinitionData(super.createDefinition(baseDefinition));
        definition.subGroup = this.group;
        definition.category = this.category;
        definition.value = this.value;
        return definition;
    }
}

class GoodsData extends ItemData {
    importJson(json) {
        super.importJson(json);
        this.affinity = json.affinity;
        this.location = json.location;
        this.rarity = json.rarity;
        if (json.isNotForaged) this.isNotForaged = true;
    }

    importSheets(dataArray) {
        let i = super.importSheets(dataArray);
        this.affinity = "" + dataArray[i];
        i++;
        this.location = "" + dataArray[i];
        i++;
        this.rarity = parseInt(dataArray[i]);
        i++;
        // Its card says where it is found, but foraging there doesn't turn it up.
        if (`${dataArray[i]}`.toLowerCase() === "true") this.isNotForaged = true;
        i++;
        return i;
    }

    createEmpty() {
        super.createEmpty();
        this.itemType = "Goods";
        this.affinity = "";
        this.location = "";
        this.rarity = 0;
    }
}

class UsableItemData extends ItemData {
    importJson(json) {
        super.importJson(json);
        this.valMod = json.valMod;
        this.skill = json.skill;
        this.dc = json.dc;
        this.time = json.time;
        this.wait = json.wait || 0;
        this.components = json.components;
        this.commonTechniques = json.commonTechniques;
        this.technique = new TechniqueData(json.technique);
        this.hasTechnique = json.hasTechnique;
    }

    importSheets(dataArray) {
        let i = super.importSheets(dataArray);
        this.valMod = parseInt(dataArray[i]);
        i++;
        this.skill = "" + dataArray[i];
        i++;
        this.dc = isNaN(parseInt(dataArray[i])) ? 0 : parseInt(dataArray[i]);
        i++;
        this.time = isNaN(parseInt(dataArray[i])) ? 1 : parseInt(dataArray[i]);
        i++;
        // Long rests to wait after the last success, with no more checks (alcohol fermenting).
        this.wait = isNaN(parseInt(dataArray[i])) ? 0 : parseInt(dataArray[i]);
        i++;
        this.components = "" + dataArray[i];
        i++;
        this.commonTechniques = "" + dataArray[i];
        i++;
        let techData = [this.name, "Gear", "", ("" + dataArray[i]), "", 2];
        i++;
        techData = techData.concat(dataArray.slice(i));
        this.technique = new TechniqueData(techData);
        this.hasTechnique = dataArray[i] != "";
        i++;
        return i;
    }

    createEmpty() {
        super.createEmpty();
        this.itemType = "UsableItem";
        this.valMod = 0;
        this.skill = "";
        this.dc = 0;
        this.time = 0;
        this.wait = 0;
        this.components = "";
        this.commonTechniques = "";
        this.technique = new TechniqueData();
        this.hasTechnique = false;
    }

    createDefinition(baseDefinition) {
        let definition = new ItemDefinitionData(super.createDefinition(baseDefinition));
        definition.techInfo = this.technique;
        return definition;
    }

    getGoodsTypes(includeGoodsCat = true) {
        if (!this.components) return [];
        const types = [];
        this.components.split(";").forEach(function (part) {
            part = part.trim();
            if (!part) return;
            const spaceIdx = part.indexOf(" ");
            if (spaceIdx === -1) return;
            const typeAndName = part.substring(spaceIdx + 1).split("_");
            const type = typeAndName[0];
            const name = typeAndName[1];
            if (type === "Goods" || (includeGoodsCat && type === "GoodsCat")) {
                if (name) {
                    const goods = WuxGoods.Get(name);
                    if (goods && types.indexOf(goods.name) === -1) {
                        types.push(goods.name);
                    }
                }
            }
        });
        return types;
    }

    getCommonTechniques() {
        if (!this.commonTechniques) return [];
        return this.commonTechniques
            .split(";")
            .map(name => name.trim())
            .filter(name => name !== "")
            .map(name => WuxTechs.Get(name))
            .filter(technique => technique != undefined);
    }
}

class AttributeGroupData extends dbObj {
    importJson(json) {

    }

    importSheets(modArray) {
        let i = 0;
        this.bod = parseInt(modArray[i]);
        i++;
        this.prc = parseInt(modArray[i]);
        i++;
        this.qck = parseInt(modArray[i]);
        i++;
        this.cnv = parseInt(modArray[i]);
        i++;
        this.int = parseInt(modArray[i]);
        i++;
        this.rsn = parseInt(modArray[i]);
        i++;
        this.removeAttributeNaN();

    }

    createEmpty() {
        this.bod = 0;
        this.prc = 0;
        this.qck = 0;
        this.cnv = 0;
        this.int = 0;
        this.rsn = 0;
    }

    removeAttributeNaN() {
        if (isNaN(this.bod)) {
            this.bod = 0;
        }
        if (isNaN(this.prc)) {
            this.prc = 0;
        }
        if (isNaN(this.qck)) {
            this.qck = 0;
        }
        if (isNaN(this.cnv)) {
            this.cnv = 0;
        }
        if (isNaN(this.int)) {
            this.int = 0;
        }
        if (isNaN(this.rsn)) {
            this.rsn = 0;
        }
    }

    getAttributeNames() {
        return ["Body", "Precision", "Quickness", "Conviction", "Intuition", "Reason"];
    }

    getAttributeAbrNames() {
        return ["BOD", "PRC", "QCK", "CNV", "INT", "RSN"];
    }

    convertAttributesToArr() {
        let output = [];
        output.push(this.bod);
        output.push(this.prc);
        output.push(this.qck);
        output.push(this.cnv);
        output.push(this.int);
        output.push(this.rsn);
        return output;
    }
}

class TemplateData extends dbObj {
    importJson(json) {

    }

    importSheets(dataArray) {

    }

    createEmpty() {

    }
}

// Definitions
class DefinitionData extends WuxDatabaseData {
    importJson(json) {
        this.name = json.name;
        this.fieldName = Format.ToFieldName(this.name);
        this.title = json.title;
        this.group = json.group;
        this.subGroup = json.subGroup;
        this.descriptions = json.descriptions;
        this.abbreviation = json.abbreviation;
        this.variable = json.variable;
        this.baseFormula = json.baseFormula;
        this.modifiers = json.modifiers;
        this.formula = new FormulaData(json.formula);
        this.linkedGroups = json.linkedGroups;
        this.isResource = json.isResource;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.fieldName = Format.ToFieldName(this.name);
        this.title = "" + dataArray[i];
        i++;
        this.group = "" + dataArray[i];
        i++;
        this.subGroup = "" + dataArray[i];
        i++;
        this.descriptions = [("" + dataArray[i])];
        i++;
        this.abbreviation = "" + dataArray[i];
        i++;
        this.variable = "" + dataArray[i];
        i++;
        this.baseFormula = "" + dataArray[i];
        i++;
        this.modifiers = "" + dataArray[i];
        i++;
        this.formula = new FormulaData(this.baseFormula);
        this.formula.addAttributes(this.getFormulaMods(this.modifiers));
        this.linkedGroups = Format.StringToArray("" + dataArray[i]);
        i++;
        this.isResource = dataArray[i];
        i++;
        this.iterateExtraData(("" + dataArray[i]).split(";"));
        i++;
    }

    createEmpty() {
        super.createEmpty();
        this.name = "";
        this.fieldName = "";
        this.title = "";
        this.group = "";
        this.subGroup = "";
        this.descriptions = [];
        this.abbreviation = "";
        this.variable = "";
        this.baseFormula = "";
        this.modifiers = "";
        this.formula = new FormulaData();
        this.linkedGroups = [];
        this.isResource = false;

    }

    createDefinition(baseDefinition) {
        this.definition = "";
        let definition = super.createDefinition(baseDefinition);
        definition.title = this.title;
        definition.subGroup = this.subGroup;
        definition.descriptions = this.descriptions;
        definition.abbreviation = this.abbreviation;
        definition.modifiers = this.modifiers;
        definition.formula = new FormulaData(this.baseFormula);
        definition.formula.addAttributes(definition.getFormulaMods(this.modifiers));
        definition.linkedGroups = this.linkedGroups;
        definition.isResource = this.isResource;

        delete this.description;

        return definition;
    }

    getTitle(mod, mod1) {
        if (mod == undefined) {
            mod = ["", ""];
        }
        else if (mod1 != undefined) {
            mod = [mod, mod1];
        }

        let i = 0;
        return this.title.replace(/{(\d+)}/g, function (_, m) {
            i = parseInt(m);
            if (Array.isArray(mod) && i < mod.length && mod[i] != undefined) {
                return mod[i];
            } else if (i == 0) {
                return mod;
            }
            return "";
        });
    }

    getVariables(array, mod1) {
        let output = [];
        for (let i = 0; i < array.length; i++) {
            output.push(this.getVariable(array[i], mod1));
        }
        return output;
    }

    getVariable(mod, mod1) {
        if (mod == undefined) {
            mod = "";
        }

        if (mod1 != undefined) {
            mod = [mod, mod1];
        }

        let i = 0;
        return this.variable.replace(/{(\d+)}/g, function (_, m) {
            i = parseInt(m);
            if (Array.isArray(mod) && i < mod.length && mod[i] != undefined) {
                return mod[i];
            } else if (i == 0) {
                return mod;
            }
            return "";
        });
    }

    getAttribute(mod, mod1) {
        return `attr_${this.getVariable(mod, mod1)}`;
    }

    getFormulaMods(modifiers) {
        let mods = [];
        if (modifiers != "") {
            let modArray = modifiers.split(";");
            modArray.forEach((mod) => {
                mod = mod.trim();
                if (mod != "") {
                    mods.push(this.getVariable(mod));
                }
            });
        }
        return mods;
    }

    iterateExtraData(extraDataValues) {
        let dataSplit;
        let definition = this;
        extraDataValues.forEach(function (data) {
            if (data.trim().indexOf(":") != -1) {
                dataSplit = data.split(":");
                definition.setImportSheetExtraData(dataSplit[0].trim(), dataSplit[1].trim());
            }
        });
    }

    setImportSheetExtraData(property, value) {
    }
    
    addSubDefinition(subDefinition) {
        this.title = `${this.title} [${subDefinition.getTitle()}]`;
        this.descriptions = this.descriptions.concat(["", `[${subDefinition.getTitle()}]`]);
        this.descriptions = this.descriptions.concat(subDefinition.descriptions);
    }
}

class TechniqueDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.tier = json.tier;
        this.affinity = json.affinity;
        this.passiveBoosts = json.passiveBoosts;
    }

    setImportSheetExtraData(property, value) {
        switch (property) {
            case "tier":
                this.tier = parseInt(value);
                break;
            case "affinity":
                this.affinity = value;
                break;
            case "passiveBoosts":
                this.passiveBoosts = value;
                break;
        }
    }

    createEmpty() {
        super.createEmpty();
        this.tier = 0;
        this.affinity = "";
        this.passiveBoosts = [];
    }

    isPassive() {
        return this.passiveBoosts.length > 0;
    }
}

class TechniqueStyleDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.mainGroup = json.mainGroup;
        this.cr = json.cr;
        this.baseStyle = json.baseStyle;
    }

    setImportSheetExtraData(property, value) {
        switch (property) {
            case "cr":
                this.cr = parseInt(value);
                break;
            case "baseStyle":
                this.baseStyle = value;
                break;
        }
    }

    createEmpty() {
        super.createEmpty();
        this.mainGroup = "";
        this.cr = 0;
        this.baseStyle = "";
    }
}

class LanguageDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.location = json.location;
    }

    setImportSheetExtraData(property, value) {
        switch (property) {
            case "location":
                this.location = value;
                break;
        }
    }

    createEmpty() {
        super.createEmpty();
        this.location = "";
    }
}

class JobDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.skills = json.skills;
        this.requirements = json.requirements;
        this.recommendedStyles = json.recommendedStyles;
    }

    setImportSheetExtraData(property, value) {
        switch (property) {
            case "requirements":
                this.requirements = value;
                break;
            case "recommendedStyles":
                this.recommendedStyles = value;
                break;
        }
    }

    createEmpty() {
        super.createEmpty();
        this.skills = "";
        this.requirements = "";
        this.recommendedStyles = "";
    }
}

class StatusDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.shortDescription = json.shortDescription;
        this.points = json.points;
        this.endsOnRoundStart = json.endsOnRoundStart;
        this.endsOnTrigger = json.endsOnTrigger;
        this.hasRanks = json.hasRanks;
        this.isBeneficial = json.isBeneficial;
        this.canBeFiltered = json.canBeFiltered;
        this.presetStatus = json.presetStatus;
    }

    setImportSheetExtraData(property, value) {
        switch (property) {
            case "endsOnRoundStart":
                this.endsOnRoundStart = value.toLowerCase() == "true";
                break;
            case "endsOnTrigger":
                this.endsOnTrigger = value.toLowerCase() == "true";
                break;
            case "shortDescription":
                this.shortDescription = value;
                break;
            case "hasRanks":
                this.hasRanks = value.toLowerCase() == "true";
                break;
            case "isBeneficial":
                this.isBeneficial = value.toLowerCase() == "true";
                break;
            case "canBeFiltered":
                this.canBeFiltered = value.toLowerCase() == "true";
                break;
            case "presetStatus":
                this.presetStatus = value.toLowerCase() == "true";
                break;
        }
    }

    createEmpty() {
        super.createEmpty();
        this.shortDescription = "";
        this.points = 0;
        this.endsOnRoundStart = false;
        this.endsOnTrigger = false;
        this.hasRanks = false;
        this.isBeneficial = false;
        this.canBeFiltered = false;
        this.presetStatus = false;
    }
}

class ItemDefinitionData extends DefinitionData {
    importJson(json) {
        super.importJson(json);
        this.category = json.category;
        this.value = json.value;
        this.bulk = json.bulk;
        this.traits = json.traits;
        this.description = json.description;
        this.techInfo = json.techInfo;
    }
    createEmpty() {
        super.createEmpty();
        this.category = "";
        this.value = 0;
        this.bulk = 0;
        this.traits = "";
        this.description = "";
        this.techInfo = {};
    }
}

// Display
class TechniqueDisplayData {

    // characterAttributeHandler (optional): when supplied, effect formula text
    // shows the referenced stat's actual current value next to its name
    // instead of the generic "[Title]" bracket text (FormulaData.getCharacterString) -
    // only the FormeTechniques repeater passes this (TechniqueDataAttributeHandler.setTechniqueInfo,
    // WJS-Service.js); every other technique display leaves it undefined and
    // keeps showing the plain bracket text.
    constructor(technique, rank, characterAttributeHandler) {
        this.createEmpty();
        // Stashed here (not just threaded into the effect-text builders
        // below, the only place it was used before) so generateRollTemplate
        // can also use it further down, for a Structure effect's own
        // formula-driven HP/Armor values.
        this.characterAttributeHandler = characterAttributeHandler;
        if (technique != undefined) {
            if (rank != undefined) {
                technique.setRank(rank);
            }
            this.importTechnique(technique, characterAttributeHandler);
        }
    }

    createEmpty() {
        this.technique = {};
        this.definition = {};
        
        this.name = "";
        this.displayname = "";
        this.fieldName = "";
        this.enCost = 0;
        this.willCost = 0;
        this.harmonyCost = 0;
        this.trigger = "";
        this.flavorText = "";
        this.isOnEnter = false;
        this.itemName = "";
        // A consumable's kind, for its card's side bar.
        this.itemGroup = "";

        this.actionType = ""
        // The action type as the card's chip shows it: "TurnStart" reads "Turn Start".
        this.actionLabel = "";
        this.givesQi = false;
        this.actionName = "";
        this.actionsDesc = [];

        this.targetDesc = [];
        this.targetType = "";
        this.range = "";
        // Card text for the range (setTechTargetData): the unit shown beside the number
        // ("spaces") and a note under it on whether an adjacent character can be
        // targeted ("not adjacent").
        this.rangeUnit = "";
        this.rangeNote = "";
        // The technique's use limit on its own ("3/Round", "Focus"), for the card's
        // limit chip; actionName keeps "Quick - 3/Round" for filters and the Manual.
        this.limits = "";

        this.traits = "";
        this.traitsDesc = [];

        this.coreEffect = "";
        this.coreDefense = "";
        this.checkType = "";
        this.tone = undefined;
        this.checkEffect = "";
        this.endEffectDesc = "";
        this.willBreakEffect = "";
    }

    importTechnique(technique, characterAttributeHandler) {
        this.setTechBasics(technique);
        this.setActionName(technique);
        this.setTechTargetData(technique);
        this.setTraitsData(technique);
        this.setTone(technique);
        this.setEffects(technique, characterAttributeHandler);
    }

    setTechBasics(technique) {
        this.technique = technique;
        this.definition = technique.createDefinition(WuxDef.Get("Technique"));
        this.displayname = technique.displayname;
        this.sheetname = technique.sheetname;
        
        this.name = technique.getName();
        this.enCost = technique.getQi();
        this.willCost = technique.willPower;
        this.harmonyCost = parseInt(technique.boon) || 0;
        this.fieldName = Format.ToFieldName(technique.name);
        this.trigger = technique.trigger;
        this.flavorText = technique.flavorText;
        this.isOnEnter = technique.forms.includes("OnEnter");
    }
    
    setActionName(technique) {
        this.actionsDesc = [];
        this.actionType = technique.action;
        this.actionLabel = technique.action.replace(/([a-z])([A-Z])/g, "$1 $2");
        // A free technique that gives its user Qi: a second line on its card's side bar.
        this.givesQi = WuxTechSections.IsQiAction(technique);
        
        let actionTypeDef = WuxDef.Get(`TechFilterType_${technique.action}Action`);
        this.actionsDesc.push(`[${actionTypeDef.getTitle()}]`);
        this.actionsDesc = this.actionsDesc.concat(actionTypeDef.descriptions);
        
        this.actionName = technique.action;
        this.limits = technique.limits;
        if (technique.limits != "") {
            this.actionName += ` - ${technique.limits}`;
            
            let limitDefinition;
            if (technique.limits == "Focus") {
                limitDefinition = WuxDef.Get("Trait_Focus");
            }
            else if (technique.limits.indexOf("/Round") > 0) {
                limitDefinition = WuxDef.Get("Trait_PerRound");
            }
            else if (technique.limits.indexOf("/Turn") > 0) {
                limitDefinition = WuxDef.Get("Trait_PerTurn");
            }
            else if (technique.limits.indexOf("/Conflict") > 0) {
                limitDefinition = WuxDef.Get("Trait_PerConflict");
            }
            // A limits string that doesn't match any of the patterns above
            // (e.g. unexpected spacing like "1/ Round" instead of "1/Round")
            // otherwise left limitDefinition undefined here, crashing on
            // .getTitle() below - skip the extra descriptor instead, same as
            // technique.limits == "" already does.
            if (limitDefinition != undefined) {
                this.actionsDesc.push("");
                this.actionsDesc.push(`[${limitDefinition.getTitle()}]`);
                this.actionsDesc = this.actionsDesc.concat(limitDefinition.descriptions);
            }
        }
    }

    setTechTargetData(technique) {

        let rangeDesc = WuxDef.Get(technique.rangeType);
        if (technique.target == "Self") {
            this.range = "Self";
            this.rangeNote = "only you";
            this.targetType = 0;
            this.targetDesc = rangeDesc.descriptions;
            return;
        }

        if (technique.range != "") {
            this.range = technique.range;
        }
        else if (technique.target != "") {
            this.range = 1;
        }
        else {
            this.range = 0;
        }
        
        if (technique.target != "") {
            let singleTargetTypes = ["Target", "Object", "Space"];
            let isSingleTargetType = singleTargetTypes.some(item => technique.target.includes(item));
            if (technique.size > 0) {
                if (isSingleTargetType) {
                    this.targetType += `${Format.NumberToWord(technique.size)} ${technique.target}`;
                }
                else {
                    this.targetType += `${technique.target} ${technique.size}`;
                }
            }
            else {
                this.targetType += `${technique.target}`;
            }

            // Not rangeDesc.addSubDefinition(...) - WuxDef.Get(technique.rangeType)
            // returns the same cached DefinitionData instance every time (shared by
            // every technique with this rangeType), and addSubDefinition mutates
            // "this" in place (appends to this.descriptions permanently). Since
            // setTechTargetData runs fresh on every TechniqueDisplayData construction
            // (card build, then again for the Manual popup, then again on every
            // rank change/refresh), each call kept re-appending the
            // same sub-definition text onto the shared cached object, so the
            // description grew a duplicate copy every time it was rebuilt. Built as
            // a new array instead (matching addSubDefinition's own concat shape),
            // leaving the cached rangeDesc object untouched.
            let subDefinition = WuxDef.Get(`Pattern_${technique.target}`);
            this.targetDesc = rangeDesc.descriptions
                .concat(["", `[${subDefinition.getTitle()}]`])
                .concat(subDefinition.descriptions);
        }
        this.rangeUnit = this.getRangeUnit(`${this.range}`);
        this.rangeNote = this.getRangeNote(`${this.range}`, technique.target);
    }

    getRangeUnit(range) {
        let parts = range.match(/^(\d+)(?:-(\d+))?$/);
        if (parts == null || range == "0") {
            return "";
        }
        return parts[2] == undefined && parts[1] == "1" ? "space" : "spaces";
    }

    // Plain-language note shown under a technique's range: whether a character right
    // beside the user can be targeted (ranges starting at 2 can't).
    getRangeNote(range, target) {
        if (range == "" || range == "Self") {
            return "only you";
        }
        if (range == "0") {
            return target != "" && target != undefined ? "centered on you" : "";
        }
        let parts = range.match(/^(\d+)(?:-(\d+))?$/);
        if (parts == null) {
            return "";
        }
        let min = parseInt(parts[1]);
        let max = parts[2] != undefined ? parseInt(parts[2]) : min;
        if (min >= 2) {
            return "not adjacent";
        }
        return max == 1 ? "adjacent only" : "adjacent ok";
    }

    // Whether a technique counts as social, by its action type alone: Agreeable, Oppositional,
    // personality and its tone only apply to a Social or Aside technique.
    static isSocialAction(action) {
        return action === "Social" || action === "Aside";
    }

    // The tones a social technique can have (its Soc-<Element> form), shown on its check.
    // strongAgainst: the personality element it has advantage against, the next one in the
    // generating cycle, as in getPersonalityAdvantage (WAPI-Combat.js).
    static getTones() {
        return [
            {element: "Wood", name: "Earnest", strongAgainst: "Fire"},
            {element: "Fire", name: "Bold", strongAgainst: "Earth"},
            {element: "Earth", name: "Empathetic", strongAgainst: "Metal"},
            {element: "Metal", name: "Methodical", strongAgainst: "Water"},
            {element: "Water", name: "Subtle", strongAgainst: "Wood"}
        ];
    }
    setTone(technique) {
        this.tone = !TechniqueDisplayData.isSocialAction(technique.action) ? undefined
            : TechniqueDisplayData.getTones().find(tone => technique.forms.indexOf(`Soc-${tone.element}`) >= 0);
    }

    setTraitsData(technique) {
        this.traits = "";
        this.traitsDesc = [];

        let itemTraits = WuxDef.GetValues(technique.itemTraits, ";");
        if (itemTraits.length > 0) {
            this.traits += "You must equip gear with the trait";
            if (itemTraits.length > 1) {
                this.traits += "s";

                for (let i = 0; i < itemTraits.length; i++) {
                    let item = itemTraits[i];
                    if (i == itemTraits.length - 1) {
                        this.traits += ` and`;
                    }
                    else if (i > 0) {
                        this.traits += ", ";
                    }
                    this.traits += ` ${item.getTitle()}`;
                    if (this.traitsDesc.length > 0) {
                        this.traitsDesc.push("");
                    }
                    this.traitsDesc.push(`[${item.getTitle()}]`);
                    this.traitsDesc = this.traitsDesc.concat(item.descriptions);
                }
            }
            else {
                this.traits += ` ${itemTraits[0].getTitle()}`;
                if (this.traitsDesc.length > 0) {
                    this.traitsDesc.push("");
                }
                this.traitsDesc.push(`[${itemTraits[0].getTitle()}]`);
                this.traitsDesc = this.traitsDesc.concat(itemTraits[0].descriptions);
            }
            this.traits += `. `;
        }
        this.traits += technique.requirement;
    }

    setEffects(technique, characterAttributeHandler) {
        let techDisplayData = this;
        let coreEffects = [];
        let checkedEffects = [];
        technique.getEffects().iterate(function (effect) {
            switch (effect.defense) {
                case "":
                    coreEffects.push(effect);
                    break;
                case "Core":
                    checkedEffects.push(effect);
                    break;
            }
        });
        if (coreEffects.length > 0) {
            techDisplayData.coreEffect = new TechniqueEffectDisplayData(coreEffects, technique, "", undefined, characterAttributeHandler);
        }
        if (checkedEffects.length > 0) {
            let checkDef;
            // The Action page (characterAttributeHandler supplied) words it around the
            // check's value, e.g. "8(Body) check vs. Evasion" / "8(Body) DC12 check";
            // everywhere else keeps "[Body] vs. Evasion" / "DC 12 [Body]".
            let skillCheck = this.printSkillCheck(technique, characterAttributeHandler);
            let showCheckValue = characterAttributeHandler != undefined && technique.skill != "";
            if (isNaN(technique.coreDefense)) {
                this.coreDefense = technique.coreDefense;
                this.checkType = showCheckValue
                    ? `${skillCheck} check vs. ${technique.coreDefense}`
                    : `${skillCheck} vs. ${technique.coreDefense}`;
                checkDef = WuxDef.Get("Trait_SkillCheck-Defense");
            }
            else {
                this.coreDefense = 0;
                this.checkType = showCheckValue
                    ? `${skillCheck} DC${technique.coreDefense} check`
                    : `DC ${technique.coreDefense} ${skillCheck}`;
                checkDef = WuxDef.Get("Trait_SkillCheck-DC");
            }
            let checkDesc = [checkDef];
            if (this.tone != undefined) {
                checkDesc.push(WuxDef.Get(`Trait_Soc-${this.tone.element}`));
            }

            if (technique.impacts.includes("Truehit")) {
                let trueHitDef = WuxDef.Get("Trait_Truehit");
                this.checkType += ` - ${trueHitDef.getTitle()}`;
            }
            if (technique.impacts.includes("Accurate")) {
                let accurateDef = WuxDef.Get("Trait_Accurate");
                this.checkType += ` - ${accurateDef.getTitle()}`;
                checkDesc.push(accurateDef);
            }
            techDisplayData.checkEffect = new TechniqueEffectDisplayData(checkedEffects, technique, technique.coreDefense, checkDesc, characterAttributeHandler);
        }
        if (technique.endEffectConditionName != "") {
            let def = WuxDef.Get(`Title_${technique.endEffectConditionName}`);
            techDisplayData.endEffectDesc = def.descriptions.join("") + technique.endEffectConditionEffect;
        }
        if (technique.willBreakEffect != undefined) {
            techDisplayData.willBreakEffect = new TechniqueEffectDisplayData([technique.willBreakEffect], technique, "", [WuxDef.Get("WillBreak")], characterAttributeHandler);
        }
    }
    // characterAttributeHandler (optional, FormeTechniques repeater only - see
    // Worker-Actions.js's addCharacterFormulaAttributes for how the underlying
    // skill/attribute/group variables get pre-fetched into it): when supplied,
    // shows the check's value followed by its name, the same "value(name)" form
    // FormulaData.getCharacterDisplayString uses - e.g. "8(Body)". In the row's Use
    // roll template (useAttributeReferences) a single skill or attribute is an inline
    // roll, "[[@{skill-body}]](Body)", read when used. A "group" check (Any X) shows
    // the highest value across every skill in that group, matching what the actual
    // roll would use (WAPI-Combat.js's getGroupSkillCheck) - always as a number, since
    // "highest of" needs {a,b}kh1 and a "}}" would end the roll template field early.
    printSkillCheck(technique, characterAttributeHandler) {
        if (technique.skill == "") {
            return technique.action != "Passive" && technique.action != "Boost" ? "[No Check]" : "[]";
        }

        let printValue = (variableName, name) => {
            let value = characterAttributeHandler.useAttributeReferences
                ? `[[@{${variableName}}]]`
                : characterAttributeHandler.parseInt(variableName);
            return `${value}(${name})`;
        };
        let skillData = technique.skill.split(":");
        skillData[0] = skillData[0].trim();
        if (skillData.length > 1) {
            if (skillData[1] == "group") {
                if (characterAttributeHandler != undefined && characterAttributeHandler.getGroupCheckVariable != undefined) {
                    // The basic actions' printed cards read the highest value from the
                    // sheet (WuxTechSections.GetGroupCheckVariable).
                    return printValue(characterAttributeHandler.getGroupCheckVariable(skillData[0]), `Any ${skillData[0]}`);
                }
                if (characterAttributeHandler != undefined) {
                    let skillFilters = WuxDef.GetGroupVariables(new DatabaseFilterData("subGroup", skillData[0]));
                    let highest = 0;
                    skillFilters.forEach((variableName) => {
                        highest = Math.max(highest, characterAttributeHandler.parseInt(variableName));
                    });
                    return `${highest}(Any ${skillData[0]})`;
                }
                return `[Any ${skillData[0]}]`;
            }
            else if (skillData[1] == "attr") {
                let title = WuxDef.GetTitle(Format.GetDefinitionName("Attribute", skillData[0]));
                if (characterAttributeHandler != undefined) {
                    return printValue(WuxDef.GetVariable(Format.GetDefinitionName("Attribute", skillData[0])), title);
                }
                return `[${title}]`;
            }
        }
        if (characterAttributeHandler != undefined) {
            return printValue(WuxDef.GetVariable(Format.GetDefinitionName("Skill", skillData[0])), skillData[0]);
        }
        return `[${skillData[0]}]`;
    }

    addDefintionToArray(definition) {
        if (this.effectTypeDesc.length > 1) {
            this.effectTypeDesc.push("");
        }
        this.effectTypeDesc.push(`[${definition.getTitle()}]`);
        this.effectTypeDesc = this.effectTypeDesc.concat(definition.descriptions);
    }

    getActionsDescriptions(join) {
        return this.actionsDesc.join(join);
    }
    getTraitsDescriptions(join) {
        return this.traitsDesc.join(join);
    }
    getTargetDescriptions(join) {
        return this.targetDesc.join(join);
    }
    getCoreEffects(join) {
        if (this.coreEffect == "") {
            return "";
        }
        return this.coreEffect.effects.join(join);
    }
    getCoreEffectTooltips(join) {
        if (this.coreEffect == "") {
            return "";
        }
        return this.coreEffect.effectTypeDesc.join(join);
    }
    getCheckEffects(join) {
        if (this.checkEffect == "") {
            return "";
        }
        return this.checkEffect.effects.join(join);
    }
    getCheckEffectTooltips(join) {
        if (this.checkEffect == "") {
            return "";
        }
        return this.checkEffect.effectTypeDesc.join(join);
    }
    getWillBreakEffects(join) {
        if (this.willBreakEffect == "") {
            return "";
        }
        return this.willBreakEffect.effects.join(join);
    }
    getWillBreakEffectTooltips(join) {
        if (this.willBreakEffect == "") {
            return "";
        }
        return this.willBreakEffect.effectTypeDesc.join(join);
    }

    // Structured counterpart to getCoreEffectTooltips/getCheckEffectTooltips/
    // getWillBreakEffectTooltips - one {title, subGroup, description} entry
    // per definition involved (Damage type, Status effects applied, the
    // skill-check/DC/Accurate/WillBreak definitions, etc.), instead of one
    // joined "[Title]"-bracketed string. Used by the Manual popup so each
    // concept shows as its own clean entry (Worker-Actions.js's
    // openTechniqueMoreInfo) rather than the compact inline format the old
    // hover tooltip needed.
    getCoreEffectTooltipDefinitions() {
        return this.coreEffect == "" ? [] : this.coreEffect.effectTypeDescDefinitions;
    }
    getCheckEffectTooltipDefinitions() {
        return this.checkEffect == "" ? [] : this.checkEffect.effectTypeDescDefinitions;
    }
    getWillBreakEffectTooltipDefinitions() {
        return this.willBreakEffect == "" ? [] : this.willBreakEffect.effectTypeDescDefinitions;
    }

    getRollTemplate(addTechnique) {
        let output = `&{template:technique} {{Displayname=${this.displayname}}}`;
        return `${output}${this.sanitizeBaseRollAction(this.generateRollTemplate(addTechnique).trim())}`;
    }
    getSheetRollTemplate(addTechnique) {
        let output = `&{template:technique} {{Displayname=${this.displayname}}}`;
        return `${output}${this.sanitizeSheetRollAction(this.generateRollTemplate(addTechnique).trim())}`;
    }
    
    generateRollTemplate(addTechnique) {
        let output = `{{Name=${this.name}}}{{type-${this.actionType}=1}}{{action=${this.actionName}}}`;
        if (this.itemGroup != "") {
            output += `{{item-${this.itemGroup}=1}}`;
        }
        if (this.givesQi) {
            output += `{{gives-qi=1}}`;
        }
        if (this.enCost != "") {
            output += `{{En=${this.enCost}}}`;
        }
        if (this.willCost != "") {
            output += `{{Will=${this.willCost}}}`;
        }
        if (this.harmonyCost > 0) {
            output += `{{Harmony=${this.harmonyCost}}}`;
        }
        if (this.range != "") {
            output += `{{Range=${this.range}}}`;
        }
        if (this.rangeUnit != "") {
            output += `{{RangeUnit=${this.rangeUnit}}}`;
        }
        if (this.rangeNote != "") {
            output += `{{RangeNote=${this.rangeNote}}}`;
        }
        if (this.rangeNote == "not adjacent") {
            output += `{{RangeFar=1}}`;
        }
        if (this.limits != "") {
            output += `{{Limits=${this.limits}}}`;
        }
        if (this.targetType != "") {
            output += `{{Target=${this.targetType}}}`;
        }
        if (this.trigger != "") {
            output += `{{Trigger=${this.trigger}}}`;
        }
        if (this.traits != "") {
            output += `{{Traits=${this.traits}}}`;
        }
        if (this.flavorText != "") {
            output += `{{FlavorText=${this.flavorText}}}`;
        }
        output += this.rollTemplateEffects();
        if (addTechnique) {
            if (this.enCost > 0 || this.willCost > 0 || this.harmonyCost > 0 || this.technique.limits == "Focus" || this.itemName != "") {
                let consumeData = new TechniqueResources([this.technique.name, this.enCost, this.willCost, this.technique.limits == "Focus", this.itemName, this.harmonyCost]);
                output += `{{consumeData=!ctech ${consumeData.sanitizeSheetRollAction(JSON.stringify(consumeData))}$$${this.sheetname}}}`;
            }
            if (this.technique.effects.keys.length > 0) {
                let effectData = new TechniqueUseEffect();
                effectData.importFromTechnique(this.technique, false);

                output += `{{targetData=${effectData.getUseTech(this.sheetname, this.technique.isCustom)}}}`;
                if (this.isSelfUse()) {
                    output += `{{selfUse=1}}`;
                }
            }
            if (this.technique.hasAdv != 0) {
                output += `{{hascheck=${this.technique.hasAdv}}}`;
            }
            // Structure-creating techniques (Granite Wall, etc.) - a "Structure"
            // type effect with subType "HP" (always present when the technique
            // creates a structure at all) and optionally "Armor" carries the
            // values for the token this technique's own Create Structure button
            // (WCS-RollTemplates.html) spawns. Same formula-driven value every
            // other effect uses (FormulaData.getValue), and the same
            // !command <sanitized>$$sheetname button-payload shape consumeData
            // uses above - only emitted when there's actually Structure data to
            // read, so the roll template's own {{#structureData}} conditional
            // block only shows the button when it applies.
            let structureEffects = this.technique.effects.filter(new DatabaseFilterData("type", "Structure"));
            if (structureEffects.length > 0) {
                let hpEffect = structureEffects.find((effect) => effect.subType === "HP");
                if (hpEffect != undefined) {
                    let armorEffect = structureEffects.find((effect) => effect.subType === "Armor");
                    let hpValue = hpEffect.formula.getValue(this.characterAttributeHandler);
                    let armorValue = armorEffect != undefined ? armorEffect.formula.getValue(this.characterAttributeHandler) : 0;
                    let structureData = new TechniqueStructureData([this.name, hpValue, armorValue]);
                    output += `{{structureData=!cstruct ${structureData.sanitizeSheetRollAction(JSON.stringify(structureData))}$$${this.sheetname}}}`;
                }
            }
        }
        return output;
    }
    // Techniques with no target, or only the user, show a Use button that needs no target picked;
    // the API resolves "self" to the user's own token. Not when any effect is checked against a
    // defense (Brace, Evasion...): that is aimed at another creature, so it keeps Target Effects.
    // A "Core" defense is a check against the technique's own fixed DC, which is fine.
    isSelfUse() {
        if (this.technique.target != "" && this.technique.target != "Self") {
            return false;
        }
        let aimedAtOthers = false;
        this.technique.effects.iterate(function (effect) {
            if (effect.defense != "" && effect.defense != "Core") {
                aimedAtOthers = true;
            }
        });
        return !aimedAtOthers;
    }

    rollTemplateDefinitions(definition, traitType) {
        let output = "";
        for (let i = 0; i < definition.length; i++) {
            output += `{{${traitType}${i}=${definition[i].title}}} {{${traitType}${i}Desc=${definition[i].getDescription()}}} `;
        }
        return output;
    }
    rollTemplateEffects() {
        let output = "";
        if (this.coreEffect != "") {
            output += this.iterateRollTemplateEffects(this.coreEffect, "Core");
        }
        if (this.isOnEnter) {
            output += "{{OnEnter=1}}";
        }
        if (this.checkEffect != "") {
            output += `{{Def-${this.coreDefense}=1}}{{CheckTitle=${this.checkType}}}`;
            if (this.tone != undefined) {
                output += `{{Tone=${this.tone.name}}}{{ToneAgainst=${this.tone.strongAgainst}}}`;
            }
            output += this.iterateRollTemplateEffects(this.checkEffect, "Check");
        }
        if (this.endEffectDesc) {
            output += `{{EndEffect=${this.endEffectDesc}}}`;
        }
        if (this.willBreakEffect != "") {
            output += this.iterateRollTemplateEffects(this.willBreakEffect, "Willbreak");
        }
        
        return output;
    }
    iterateRollTemplateEffects(techniqueDisplay, prefix) {
        if (techniqueDisplay == "") {
            return "";
        }
        let output = "";
        for (let i = 0; i < techniqueDisplay.effects.length; i++) {
            output+= `{{${prefix}${i}Data=${techniqueDisplay.effects[i]}}}`;
        }
        for (let i = 0; i < techniqueDisplay.effectTypeDesc.length; i++) {
            output+= `{{${prefix}${i}Tooltip=${techniqueDisplay.effectTypeDesc[i]}}}`;
        }
        return output;
    }

    sanitizeBaseRollAction(roll) {
        let sheetRoll = roll;
        sheetRoll = sheetRoll.replace(/'/g, "&#39;");
        return sheetRoll;
    }
    sanitizeSheetRollAction(roll) {
        let sheetRoll = roll;
        sheetRoll = sheetRoll.replace(/'/g, "&#39;");
        sheetRoll = sheetRoll.replace(/%/g, "&#37;");
        sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
        sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
        sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
        sheetRoll = sheetRoll.replace(/"/g, "&#34;");
        sheetRoll = sheetRoll.replace(/:/g, "");
        sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
        sheetRoll = sheetRoll.replace(/@/g, "&#64;");
        sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
        sheetRoll = sheetRoll.replace(/]/g, "&#93;");
        // sheetRoll = sheetRoll.replace(/\n/g, "&&");
        return sheetRoll;
    }
}

class BaseTechniqueEffectDisplayData {
    
    constructor() {
        this.effectType = "";
        this.effectTypeDesc = [];
        // Parallel to effectTypeDesc, but structured ({title, subGroup,
        // description} per definition instead of one big joined "[Title]"-
        // bracketed string) - lets a consumer like the Manual popup show each
        // concept as its own clean entry instead of the compact inline
        // bracket format the old hover tooltip needed. Populated in the same
        // place effectTypeDesc is (addDefintionToEffectDescription below).
        this.effectTypeDescDefinitions = [];
        this.effectDescription = "";
        this.focusType = "";
        this.evasionDefense = "";
        this.includedAp = false;
        this.includedBrutal = false;
    }

    formatEffect(effect, technique) {
        if (this.effectDescription != "" && !this.effectDescription.endsWith(".")) {
            if (this.effectType != "Damage") {
                this.effectDescription += ". ";
            }
        }
        switch (effect.type) {
            case "Damage":
                if (this.effectType != "Damage") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get(`Trait_Damage${this.evasionDefense}`));
                }
                this.formatDamageEffect(effect, technique);
                break;
            case "Break":
                if (this.effectType != "Damage") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get(`Trait_Damage${this.evasionDefense}`));
                }
                this.formatBreakEffect(effect, technique);
                break;
            case "HP":
                this.effectType = effect.type;
                this.formatHpEffect(effect);
                break;
            case "WILL":
                this.effectType = effect.type;
                this.formatWillEffect(effect);
                break;
            case "Vitality":
                if (this.effectType != "Vitality") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Cmb_Vitality"));
                }
                this.formatVitalityEffect(effect);
                break;
            case "Wounds":
                if (this.effectType != "Wounds") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Cmb_Wounds"));
                }
                this.formatWoundsEffect(effect);
                break;
            case "Surge":
                if (this.effectType != "Surge") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Surge"));
                }
                this.formatSurgeEffect(effect);
                break;
            case "Impatience":
                if (this.effectType != "Impatience") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Soc_Impatience"));
                }
                this.formatImpatienceMeterEffect(effect);
                break;
            case "Favor":
                if (this.effectType != "Favor") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Soc_Favor"));
                }
                this.formatFavorEffect(effect);
                break;
            case "Influence":
                if (this.effectType != "Influence") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Soc_InfluenceCombat"));
                }
                this.formatInfluenceMeterEffect(effect);
                break;
            case "Request":
                if (this.effectType != "Request") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Soc_RequestCheck"));
                    this.effectTypeDesc.push("Request DCs");
                    let requestFilters = WuxDef.Filter([new DatabaseFilterData("group", "SeverityRank")]);
                    requestFilters.forEach(filter => {
                        this.addDefintionToEffectDescription(filter);
                    });
                }
                this.formatRequestEffect(effect, technique);
                break;
            case "Status":
                let state = WuxDef.Get(effect.effect);
                if (this.effectType != state.name) {
                    this.effectType = state.name;
                    this.addDefintionToEffectDescription(state);
                }
                this.formatStatusEffect(effect, state);
                break;
            case "BreakFocus":
                if (this.effectType != "BreakFocus") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Trait_Focus"));
                }
                this.formatBreakFocusEffect(effect);
                break;
            case "CallAssist":
                if (this.effectType != "CallAssist") {
                    this.effectType = effect.type;
                }
                this.formatCallAssistEffect(effect);
                break;
            case "Boost":
                this.effectType = effect.type;
                // Unlike every other case here, the concept to explain isn't
                // fixed per effect type - it's whichever stat this specific
                // effect raises (effect.effect, e.g. "Physique"), so the usual
                // "did effectType just change" guard doesn't apply: two Boost
                // effects back to back can easily raise two different stats,
                // each needing its own definition, while the same stat boosted
                // twice shouldn't
                // repeat itself. Tracked per stat name instead.
                if (this.includedBoostStats == undefined) {
                    this.includedBoostStats = [];
                }
                if (!this.includedBoostStats.includes(effect.effect)) {
                    this.includedBoostStats.push(effect.effect);
                    let boostedStat = WuxDef.Get(effect.effect);
                    if (boostedStat != undefined) {
                        this.addDefintionToEffectDescription(boostedStat);
                    }
                }
                this.formatBoostEffect(effect);
                break;
            case "Terrain":
                let terrainType = WuxDef.Get(effect.effect);
                if (this.effectType != terrainType.name) {
                    this.effectType = terrainType.name;
                    this.addDefintionToEffectDescription(terrainType);
                }
                this.formatTerrainEffect(effect, terrainType);
                break;
            case "Structure":
                this.effectType = effect.type;
                this.focusType = "Structure";
                this.formatStructureEffect(effect);
                break;
            case "Move":
                if (this.effectType != "Move") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Trait_Move"));
                }
                this.addMoveSubTypeDefinition(effect.subType);
                this.formatMoveEffect(effect);
                break;
            case "Qi":
                if (this.effectType != "Qi") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Qi"));
                }
                this.formatQiEffect(effect);
                break;
            case "FreeFocus":
                if (this.effectType != "FreeFocus") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Trait_Focus"));
                }
                this.formatFreeFocusEffect(effect);
                break;
            case "Illusion":
                if (this.effectType != "Illusion") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(WuxDef.Get("Trait_Illusion"));
                    this.focusType = "Illusion";
                }
                this.formatDescriptionEffect(effect);
                break;
            case "Overdose":
                let statusEffect = WuxDef.Get("Stat_Dazed");
                if (this.effectType != "Overdose") {
                    this.effectType = effect.type;
                    this.addDefintionToEffectDescription(statusEffect);
                }
                this.formatOverdoseEffect(statusEffect, technique);
            default:
                this.effectType = effect.type;
                this.formatDescriptionEffect(effect);
                break;
        }

        return this.effectDescription;
    }



    formatDamageEffect(effect, technique) {
        let subTypeParts = effect.subType.split(":");
        let subType = subTypeParts[0];
        
        let traits = "";
        if (technique.impacts.indexOf("AP") >= 0) {
            traits += "[AP] ";
            if (!this.includedAp) {
                this.includedAp = true;
                this.addDefintionToEffectDescription(WuxDef.Get("Trait_AP"));
            }
        }
        if (technique.impacts.indexOf("Brutal") >= 0) {
            traits += "[Brutal] ";
            if (!this.includedBrutal) {
                this.includedBrutal = true;
                this.addDefintionToEffectDescription(WuxDef.Get("Trait_Brutal"));
            }
        }
        switch (subType) {
            case "Burst Damage":
                this.effectDescription += (this.effectDescription == "" ? `${this.formatTargetTake(effect)}` : " and");
                this.effectDescription += ` ${this.formatCalcBonus(effect)} ${traits}${WuxDef.GetTitle(effect.effect)} damage per rank of your Burst condition. You then lose the Burst condition`;
                return;
            case "Status":
                let status = WuxDef.Get(Format.GetDefinitionName("Status", subTypeParts[1]));
                this.addDefintionToEffectDescription(status);
                this.effectDescription += (this.effectDescription == "" ? "" : ". ");
                this.effectDescription += `If ${this.formatTarget(effect)} has ${status.getTitle()}, ${this.formatTargetTake(effect)} ${this.formatCalcBonus(effect)} ${traits}${WuxDef.GetTitle(effect.effect)} damage`;
                return;
            case "Cond":
                let conditionalEffect = WuxDef.GetTitle(Format.GetDefinitionName("Status", subTypeParts[1]));
                this.effectDescription += (this.effectDescription == "" ? "" : ". ");
                this.effectDescription += `If you have ${conditionalEffect}, ${this.formatTargetTake(effect)} ${this.formatCalcBonus(effect)} ${traits}${WuxDef.GetTitle(effect.effect)} damage`;
                return;
            case "Special":
                this.effectDescription += (this.effectDescription == "" ? "" : ". ");
                this.effectDescription += effect.effect;
                return;
            default:
                this.effectDescription += (this.effectDescription == "" ? `${this.formatTargetTake(effect)}` : " and");
                this.effectDescription += ` ${this.formatCalcBonus(effect)} ${traits}${WuxDef.GetTitle(effect.effect)} damage`;
        }
    }

    formatBreakEffect(effect, technique) {

        let traits = "";
        this.addDefintionToEffectDescription(WuxDef.Get("Trait_Break"));
        if (technique.impacts.indexOf("AP") >= 0) {
            traits += "[AP] ";
            if (!this.includedAp) {
                this.includedAp = true;
                this.addDefintionToEffectDescription(WuxDef.Get("Trait_AP"));
            }
        }
        this.effectDescription += (this.effectDescription == "" ? `(Objects only) ${this.formatTargetTake(effect)}` : " and");
        this.effectDescription += ` ${this.formatCalcBonus(effect)} ${traits} damage`;
        
    }

    formatHpEffect(effect) {
        let hp = WuxDef.GetTitle("HP");
        let subTypeParts = effect.subType.split(":");
        let subType = subTypeParts[0];
        switch (subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${hp}`;
                return;
            case "Surge":
                this.effectDescription += `If ${this.formatTarget(effect)} has a surge, they must spend one and heal ${this.formatCalcBonus(effect)} ${hp}`;
                return;
            case "Special":
                this.effectDescription += effect.effect;
                return;
            default:
                this.effectDescription += `${this.formatTargetTake(effect)} ${this.formatCalcBonus(effect)} ${WuxDef.GetTitle(effect.effect)} damage`;
        }
    }

    formatWillEffect(effect) {
        let willpower = WuxDef.GetTitle("WILL");
        switch (effect.subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${willpower}`;
                return;
            default:
                this.effectDescription += `${this.formatTargetTake(effect)} ${this.formatCalcBonus(effect)} ${willpower} damage`;
        }
    }

    formatVitalityEffect(effect) {
        let vitality = WuxDef.GetTitle("Cmb_Vitality");
        switch (effect.subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${vitality}`;
                return;
            default:
                this.effectDescription += `${this.formatTargetLose(effect)} ${this.formatCalcBonus(effect)} ${vitality}`;
        }
    }

    // Wounds are only ever healed by a technique (Wounds.Treat, WAPI-Combat.js).
    formatWoundsEffect(effect) {
        let count = this.formatCalcBonus(effect).trim();
        let verb = effect.target == "Self" ? "heal" : "heals";
        this.effectDescription += `${this.formatTarget(effect)} ${verb} ${count} ${count == "1" ? "Wound" : WuxDef.GetTitle("Cmb_Wounds")} (by technique, once per day for each character)`;
    }

    formatSurgeEffect(effect) {
        let surge = WuxDef.GetTitle("Surge");
        switch (effect.subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${surge}`;
                return;
            default:
                this.effectDescription += `${this.formatTargetLose(effect)} ${this.formatCalcBonus(effect)} ${surge}`;
        }
    }

    formatFavorEffect(effect) {
        let favorTitle = WuxDef.GetTitle("Soc_Favor");
        switch (effect.subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetLose(effect)} ${this.formatCalcBonus(effect)} ${favorTitle}`;
                return;
            default:
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${favorTitle}`;
        }
    }

    formatInfluenceMeterEffect(effect) {
        let subTypes = effect.subType.split(":");
        switch (subTypes[0]) {
            case "Raise":
                this.effectDescription += `Raise the severity of an influence on your target`;
                return;
            case "Lower":
                this.effectDescription += `Lower the severity of an influence on your target`;
                return;
            case "Adjust":
                this.effectDescription += `Raise or lower the severity of an influence on your target`;
                return;
            case "Reveal":
                this.effectDescription += "A related influence is revealed to you.";
                return;
            case "RevealNeg":
                this.effectDescription += "A related oppositional influence to the statement is revealed to you";
                return;
            case "RevealPos":
                this.effectDescription += "A related supportive influence to the statement is revealed to you";
                return;
            case "Add":
                this.effectDescription += `${this.formatTargetGain(effect)} the influence, "${effect.effect}" which is at ${subTypes[1]} Severity. This influence is removed if the target becomes hostile towards you or the social conflict ends`;
        }
    }

    formatImpatienceMeterEffect(effect) {
        let impatience = WuxDef.GetTitle("Soc_Impatience");
        switch (effect.subType) {
            case "Heal":
                this.effectDescription += `${this.formatTargetLose(effect)} ${this.formatCalcBonus(effect)} ${impatience}`;
                return;
            default:
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${impatience}`;
        }
    }

    // technique: only on the card, where a passed check's part adds to the request check the
    // technique makes either way (addRequestCheck, WAPI-Combat.js).
    formatRequestEffect(effect, technique) {
        if (technique != undefined && effect.defense != "") {
            let isAddition = false;
            technique.effects.iterate(other => isAddition = isAddition || (other.type == "Request" && other.defense == ""));
            if (isAddition) {
                this.effectDescription += `Add ${this.formatCalcBonus(effect).trim()} to the request check`;
                return;
            }
        }
        this.effectDescription += `Make a request check on the target with ${this.formatCalcBonus(effect)}`;
        if (effect.subType == "Bargain") {
            this.effectDescription += `. When making your request, you may attempt to bargain at the same time by offering goods, services, or favors. You may also choose to threaten and offering them things they do not want at the risk of angering them. This may increase the results of your request check. `;
            
        }
    }

    // "Target gains 2 ranks in the Aflame Status" - TechniqueEffectDisplayUseData words it for chat.
    formatStatusRankGain(effect, state, formula) {
        return `${this.formatTargetGain(effect)} ${formula} ranks in the ${state.title} ${state.group}`;
    }

    formatStatusEffect(effect, state) {
        let formula = this.formatCalcBonus(effect).trim();

        switch (effect.subType) {
            case "Set":
                if (formula == "") {
                    this.effectDescription += `${this.formatTargetGain(effect)} the ${state.title} ${state.group}`;
                }
                else {
                    this.effectDescription += `${this.formatTargetGain(effect)} ${state.title} ${state.group} [Rank ${formula}]`; 
                }
                return;
            case "Add":
            case "Enhancing":
                if (formula == "") {
                    this.effectDescription += `${this.formatTargetGain(effect)} the ${state.title} ${state.group}`;
                }
                else {
                    this.effectDescription += this.formatStatusRankGain(effect, state, formula);
                }
                return;
            case "Focus":
                if (formula == "") {
                    this.effectDescription += `While you maintain focus on this technique, ${this.formatTargetGain(effect)} the ${state.title} ${state.group}`;
                }
                else {
                    this.effectDescription += `While you maintain focus on this technique, ${this.formatStatusRankGain(effect, state, formula)}`;
                }

                return;
            case "Trigger":
                this.effectDescription += `If ${this.formatTarget(effect)} has ${state.getTitle()}, trigger the effects`;
                return;
            case "Remove":
                this.effectDescription += `${this.formatTargetLose(effect)} the ${state.title} ${state.group}`;
                return;
            case "Remove Any":
                this.effectDescription += `${this.formatTargetLose(effect)} any condition of your choice`;
                return;
            case "Remove All":
                this.effectDescription += `${this.formatTargetLose(effect)} all conditions of your choice`;
                return;
            case "Remove Will":
                this.effectDescription += `${this.formatTargetLose(effect)} all emotions of ${this.formatTargetOwnership(effect)} choice`;
                return;
            case "Self":
                this.effectDescription += `${this.formatTargetGain(effect)} the ${state.title} ${state.group} targeted towards the caster`;
                return;
            case "Choose":
                this.effectDescription += `${this.formatTargetGain(effect)} the ${state.title} ${state.group} targeted towards a character of your choice. The chosen character must be one that is antagonistic to the target`;
                return;
            default:
                this.effectDescription += `${this.formatTargetGain(effect)} the ${state.title} ${state.group}`;
        }
    }
    
    formatBreakFocusEffect() {
        this.effectDescription += `A technique of your choice that is being focused on by the target ends`;
    }

    formatCallAssistEffect() {
        this.effectDescription += `The target may use a Tempo action`;
    }

    formatResistanceEffect(effect) {
        let resistance = WuxDef.GetTitle("Resistance");
        let damageType = WuxDef.GetTitle(effect.effect);
        this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} ${resistance} against ${damageType} damage`;
    }

    formatBoostEffect(effect) {
        switch (effect.subType) {
            case "Set":
                this.effectDescription += `${WuxDef.GetTitle(effect.effect)} is set to ${this.formatCalcBonus(effect)}`;
                return;
            case "Penalty":
                this.effectDescription += `${WuxDef.GetTitle(effect.effect)} decreases by ${this.formatCalcBonus(effect)}`;
                return;
            default:
                this.effectDescription += `${WuxDef.GetTitle(effect.effect)} increases by ${this.formatCalcBonus(effect)}`;
        }
    }

    formatTerrainEffect(effect, terrainType) {
        switch (effect.subType) {
            case "Add":
                this.effectDescription += `The area is considered [${terrainType.getTitle()}]`;
                return;
            case "Remove":
                this.effectDescription += `Any effects in the area considered [${terrainType.getTitle()}] are removed`;
        }
    }

    formatStructureEffect(effect) {
        let count = this.formatCalcBonus(effect);
        switch (effect.subType) {
            case "Count":
                this.effectDescription += `You create ${count} ${effect.effect} at the targeted space(s). `;
                if (count > 1) {
                    this.effectDescription += `Each object must be within range of this technique. `;
                }
                return;
            case "Dimensions":
                this.effectDescription += `${effect.effect} `;
                return;
            case "HP":
                this.effectDescription += `Each ${effect.effect} has ${count} ${WuxDef.GetTitle("HP")}. `;
                return;
            case "Armor":
                this.effectDescription += `Each ${effect.effect} has ${count} ${WuxDef.GetTitle("Cmb_DamageResist")}. `;
                return;
            default:
                this.effectDescription += effect.effect;
        }
    }

    // A special movement (Fly, Jump, Teleport...) adds its own entry to the
    // effect's More Info after the general Move one, once per effect block - only
    // the subtypes with a Trait_Move-<SubType> definition have one.
    addMoveSubTypeDefinition(subType) {
        if (subType == undefined || subType == "") {
            return;
        }
        if (this.addedMoveSubTypes == undefined) {
            this.addedMoveSubTypes = [];
        }
        if (this.addedMoveSubTypes.includes(subType)) {
            return;
        }
        this.addedMoveSubTypes.push(subType);
        let definition = WuxDef.Get(`Trait_Move-${subType}`);
        if (definition.name.endsWith("Not Found")) {
            return;
        }
        this.addDefintionToEffectDescription(definition);
    }

    formatMoveEffect(effect) {
        switch (effect.subType) {
            case "Fly":
                this.effectDescription += `${this.formatTarget(effect)} may Fly up to ${this.formatCalcBonus(effect)} spaces${effect.effect == "" ? "" : " " + effect.effect}`;
                return;
            case "Charge":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} Move Charge`;
                return;
            case "Jump":
                let jump = "";
                let jumpHeight = parseInt(effect.effect);
                if (!isNaN(jumpHeight) && jumpHeight != 0) {
                    jump += `${jumpHeight} space${jumpHeight > 1 ? "s" : ""} high`;
                } 
                let calc = this.formatCalcBonus(effect);
                if (calc > 0) {
                    if (jump != "") {
                        jump += " and ";
                    }
                    jump += `${calc} space${calc > 1 ? "s" : ""} wide`;
                }
                this.effectDescription += `${this.formatTargetJump(effect)} ${jump}`;
                return;
            case "Pushed":
                this.effectDescription += `${this.formatTargetCopula(effect)} Pushed ${this.formatCalcBonus(effect)} spaces ${effect.effect == "" ? "from you" : effect.effect}`;
                return;
            case "Pulled":
                this.effectDescription += `${this.formatTargetCopula(effect)} Pulled ${this.formatCalcBonus(effect)} spaces ${effect.effect == "" ? "towards you." : effect.effect}`;
                return;
            case "ForceMove":
                this.effectDescription += `${this.formatTargetCopula(effect)} Force Moved ${this.formatCalcBonus(effect)} spaces${effect.effect == "" ? "" : " " + effect.effect}`;
                return;
            case "Float":
                this.effectDescription += `${this.formatTarget(effect, " Float", " Floats")}`;
                return;
            case "FreeMove":
                let spaces = this.formatCalcBonus(effect);
                if (spaces == "") {
                    this.effectDescription += `${this.formatTarget(effect)} may Free Move ${effect.effect == "" ? "" : " " + effect.effect}`;
                }
                this.effectDescription += `${this.formatTarget(effect)} may Free Move up to ${this.formatCalcBonus(effect)} spaces${effect.effect == "" ? "" : " " + effect.effect}`;
                return;
            case "Sneak":
                this.effectDescription += `${this.formatTarget(effect)} may Move up to ${this.formatCalcBonus(effect)} spaces. This movement does not break the hidden or invisible condition`;
                return;
            case "Fall":
                this.effectDescription += `${this.formatTarget(effect)} falls`;
                return;
            case "Teleport":
                this.effectDescription += `${this.formatTarget(effect)} teleports up to ${this.formatCalcBonus(effect)} spaces${effect.effect == "" ? "" : " " + effect.effect}`;
                return;
            case "Temporal":
                this.effectDescription += `${this.formatTargetGain(effect)} ${this.formatCalcBonus(effect)} Temporal Movement Actions`;
                return;
            default:
                this.effectDescription += `${this.formatTarget(effect)} may Move up to ${this.formatCalcBonus(effect)} spaces${effect.effect == "" ? "" : " " + effect.effect}`;
        }
    }

    formatQiEffect(effect) {
        let effectTotal = `${this.formatCalcBonus(effect)}`.trim();
        // A plain negative amount drains it (Drain Ki): "loses 2", not "gains -2".
        let isDrain = /^-\s*\d+$/.test(effectTotal);
        this.effectDescription += `${isDrain ? this.formatTargetLose(effect) : this.formatTargetGain(effect)} ${isDrain ? effectTotal.slice(1).trim() : effectTotal} ${WuxDef.GetTitle("Qi")}`;
    }

    formatFreeFocusEffect() {
        this.effectDescription += `You may maintain focus on the triggering technique without expending Qi and it does not count against your limit of focus techniques`;
    }

    formatOverdoseEffect(statusEffect, technique) {
        return `If the target has already consumed ${Format.IndefiniteArticle(technique.name)} ${technique.name} since their last Brief Rest, they gain the ${statusEffect.name} status at the start of next round.`;
    }

    formatDescriptionEffect(effect) {
        this.effectDescription += effect.effect;
    }

    formatTargetTake(effect) {
        return this.formatTarget(effect, " takes", " take");
    }

    formatTargetGain(effect) {
        return this.formatTarget(effect, " gains", " gain");
    }

    formatTargetLose(effect) {
        return this.formatTarget(effect, " loses", " lose");
    }

    formatTargetCopula(effect) {
        return this.formatTarget(effect, " is", " are");
    }

    formatTargetJump(effect) {
        return this.formatTarget(effect, " jumps", " jump");
    }

    formatTarget(effect, targetSuffix, selfSuffix) {
        if (targetSuffix == undefined) {
            targetSuffix = "";
        }
        if (selfSuffix == undefined) {
            selfSuffix = "";
        }
        
        if (effect.target == "Self") {
            return `You${selfSuffix}`;
        }
        return `Target${targetSuffix}`;
    }
    
    formatTargetOwnership(effect) {
        return effect.target == "Self" ? "your" : "their";
    }

    formatCalcBonus(effect) {
    }

    addDefintionToEffectDescription(definition) {
        if (this.effectTypeDesc.length > 1) {
            this.effectTypeDesc.push("");
        }
        this.effectTypeDesc.push(`[${definition.getTitle()}]`);
        this.effectTypeDesc = this.effectTypeDesc.concat(definition.descriptions);
        this.effectTypeDescDefinitions.push({
            title: definition.getTitle(),
            subGroup: definition.group,
            description: definition.descriptions.filter(d => d !== "").join("\n\n")
        });
    }
}

class TechniqueEffectDisplayData extends BaseTechniqueEffectDisplayData {

    // effectDefinitions (optional): raw WuxDef definitions to seed
    // effectTypeDesc/effectTypeDescDefinitions with, before any effect-specific
    // formatting runs - e.g. setEffects (below) passes the check/DC definition
    // (and Truehit/Accurate, when the technique has those impacts) for
    // checkEffect, and the WillBreak definition for willBreakEffect. Routed
    // through addDefintionToEffectDescription (same as every other definition
    // added while formatting effects) so both representations - the joined
    // bracket-header string and the structured per-definition list - stay in
    // sync from a single call site, instead of each seed definition needing
    // to be hand-formatted into a matching string here.
    constructor(techniqueEffects, technique, coreDefense, effectDefinitions, characterAttributeHandler) {
        super();
        this.characterAttributeHandler = characterAttributeHandler;
        if (techniqueEffects == undefined) {
            return;
        }
        this.effects = [];
        if (effectDefinitions != undefined) {
            effectDefinitions.forEach((definition) => this.addDefintionToEffectDescription(definition));
        }

        this.setEvasionDefense(technique, coreDefense);
        this.importEffectData(techniqueEffects, technique);
    }

    getEffectDescriptions(join) {
        return this.effectTypeDesc.join(join);
    }

    getEffects(join) {
        return this.effects.join(join);
    }
    
    setEvasionDefense(technique, coreDefense) {
        this.evasionDefense = this.getDodgeDefense(technique, coreDefense);
    }
    getDodgeDefense(technique, coreDefense) {
        if (coreDefense == "Brace" || coreDefense == "Warding") {
            if (technique.impacts.includes("Truehit")) {
                return "True";
            }
            return "Evasion";
        }
        if (coreDefense == "Logic" || coreDefense == "Resolve") {
            if (technique.impacts.includes("Truehit")) {
                return "True";
            }
            return "Insight";
        }
        return "";
    }

    importEffectData(effectData, technique) {
        let currentEffect = effectData[0].type;
        for (let i = 0; i < effectData.length; i++) {
            let effect = effectData[i];
            if (effect.type != currentEffect || effect.type == "Boost") {
                if (this.effectDescription != "") {
                    currentEffect = effect.type;
                    this.effects.push(this.effectDescription);
                    this.effectDescription = "";
                }
            }
            
            this.formatEffect(effect, technique);
        }
        this.effects.push(this.effectDescription);
        this.effectDescription = "";
    }

    formatCalcBonus(effect) {
        let output = this.formatEffectDice(effect);
        if (effect.formula.workers.length == 0) {
            return output;
        }

        let formulaString;
        try {
            formulaString = this.characterAttributeHandler != undefined
                ? effect.formula.getCharacterDisplayString(this.characterAttributeHandler)
                : effect.formula.getString();
        } catch (e) {
            formulaString = `Something went wrong: ${JSON.stringify(e)}`;
        }
        // "1d6 + 0" says nothing the dice alone don't.
        if (formulaString == "0" && output != "") {
            formulaString = "";
        }
        return PotencyRoll.joinDice(output, formulaString);
    }

    formatEffectDice(effect) {
        return PotencyRoll.formatDice(effect, this.characterAttributeHandler);
    }
}

// A technique's effects in a few words, for its one-line version on the Actions page
// (printTechniqueLine, WuxGS-FeatureDisplayBuilder.js): "Gain Dodge, 20 Piercing, +8 Piercing if
// Hindered". In the card's order, so a condition stays in front of what it applies to. The
// amounts are the card's own; the card has the full wording.
class TechniqueShortEffects extends BaseTechniqueEffectDisplayData {
    constructor(technique, characterAttributeHandler) {
        super();
        this.characterAttributeHandler = characterAttributeHandler;
        this.parts = [];
        // As on the card, a passed check adds to the request the technique makes either way.
        this.hasRequest = false;
        technique.getEffects().iterate(effect => this.hasRequest = this.hasRequest || (effect.type == "Request" && effect.defense == ""));
        technique.getEffects().iterate((effect) => {
            if (effect.defense == "" || effect.defense == "Core") {
                this.addPart(this.shortenEffect(effect));
            }
        });
        if (technique.willBreakEffect != undefined) {
            this.addPart(`${WuxDef.GetTitle("WillBreak")}: ${this.shortenEffect(technique.willBreakEffect)}`, true);
        }
    }
    formatCalcBonus(effect) {
        // Only the numbers: "20(PT)" is 20 and "2d6+0(Edge)" is 2d6. The card names the stats.
        return TechniqueEffectDisplayData.prototype.formatCalcBonus.call(this, effect)
            .replace(/(\d)\([^)]*\)/g, "$1")
            .replace(/\[[^:\]]*:(-?\d+)]/g, "$1")
            .replace(/\s*\+\s*0(?![\dd])/g, "").trim();
    }
    formatEffectDice(effect) {
        return PotencyRoll.formatDice(effect, this.characterAttributeHandler);
    }
    // A sentence (a written description) stands apart from the short phrases around it.
    addPart(text, isSentence) {
        text = `${text}`.replace(/\s+/g, " ").trim().replace(/\.$/, "");
        if (text == "") {
            return;
        }
        this.parts.push({text: text, isSentence: isSentence || text.length > 40 || text.includes(". ")});
    }
    getText() {
        let output = "";
        this.parts.forEach((part, index) => {
            let isNewSentence = index == 0 || part.isSentence || this.parts[index - 1].isSentence;
            output += index == 0 ? "" : isNewSentence ? ". " : ", ";
            output += isNewSentence ? part.text.charAt(0).toUpperCase() + part.text.slice(1) : part.text;
        });
        // More than fits on the line on a wide sheet, so the rest would only be stored.
        return output.length > 200 ? `${output.slice(0, 197).trim()}...` : output;
    }
    shortenEffect(effect) {
        let isSelf = effect.target == "Self";
        let amount = this.formatCalcBonus(effect);
        let title = () => WuxDef.GetTitle(effect.effect);
        let subTypes = effect.subType.split(":");
        switch (effect.type) {
            case "Damage":
                let damage = `${amount} ${`${title()}`.trim() || "damage"}${isSelf ? " to yourself" : ""}`;
                switch (subTypes[0]) {
                    case "Status":
                        return `+${damage} if ${WuxDef.GetTitle(Format.GetDefinitionName("Status", subTypes[1]))}`;
                    case "Cond":
                        return `+${damage} if you have ${WuxDef.GetTitle(Format.GetDefinitionName("Status", subTypes[1]))}`;
                    case "Burst Damage":
                        return `${damage} per Burst`;
                    case "Special":
                        return effect.effect;
                }
                return damage;
            case "Break":
                return `${amount} to objects`;
            case "HP":
                return subTypes[0] == "Heal" ? `heal ${amount} ${WuxDef.GetTitle("HP")}`
                    : subTypes[0] == "Surge" ? `spend a ${WuxDef.GetTitle("Surge")} to heal ${amount} ${WuxDef.GetTitle("HP")}`
                    : subTypes[0] == "Special" ? effect.effect
                    : `${amount} ${title()}${isSelf ? " to yourself" : ""}`;
            case "WILL":
                return effect.subType == "Heal" ? `heal ${amount} ${WuxDef.GetTitle("WILL")}`
                    : `${amount} ${WuxDef.GetTitle("WILL")} damage${isSelf ? " to yourself" : ""}`;
            case "Vitality":
            case "Surge":
                return `${effect.subType == "Heal" ? "+" : "-"}${amount} ${WuxDef.GetTitle(effect.type == "Surge" ? "Surge" : "Cmb_Vitality")}`;
            case "Wounds":
                return `heal ${amount} ${amount == "1" ? "Wound" : WuxDef.GetTitle("Cmb_Wounds")}`;
            case "Favor":
                return `${effect.subType == "Heal" ? "-" : amount.startsWith("-") ? "" : "+"}${amount} ${WuxDef.GetTitle("Soc_Favor")}`;
            case "Impatience":
                return `${effect.subType == "Heal" ? "-" : amount.startsWith("-") ? "" : "+"}${amount} ${WuxDef.GetTitle("Soc_Impatience")}`;
            case "Request":
                return effect.defense == "" || !this.hasRequest ? `request check with ${amount}` : `+${amount} to the request check`;
            case "Status":
                return this.shortenStatus(effect, WuxDef.GetTitle(effect.effect), amount, isSelf);
            case "Resistance":
                return `${amount} ${WuxDef.GetTitle("Resistance")} against ${title()}`;
            case "Boost":
                return `${title()} ${effect.subType == "Set" ? "is" : effect.subType == "Penalty" ? "-" : "+"}${effect.subType == "Set" ? " " : ""}${amount}`;
            case "Terrain":
                return effect.subType == "Remove" ? `remove ${title()}` : `area is ${title()}`;
            case "Structure":
                return effect.subType == "Count" ? `create ${amount} ${effect.effect}` : "";
            case "Move":
                return this.shortenMove(effect, amount, isSelf);
            case "Qi":
                return /^-/.test(amount) ? `${isSelf ? "lose" : "target loses"} ${amount.slice(1).trim()} ${WuxDef.GetTitle("Qi")}`
                    : `${isSelf ? "gain" : "target gains"} ${amount} ${WuxDef.GetTitle("Qi")}`;
            case "CallAssist":
                return "target may use a Tempo action";
            case "FreeFocus":
                return "focus for free";
            case "BreakFocus":
                return "end one of the target's focused techniques";
            case "Influence":
                return subTypes[0] == "Add" ? `add the influence "${effect.effect}"` : this.getFullText(effect);
        }
        return effect.effect.replace(/^While you maintain focus on this technique, /, "Focus: ");
    }
    shortenStatus(effect, title, amount, isSelf) {
        let status = amount == "" ? title : `${title} ${amount}`;
        switch (effect.subType) {
            case "Focus":
                return `${isSelf ? "gain " : ""}${status} while focused`;
            case "Trigger":
                return `trigger ${title}`;
            case "Remove":
                return `${isSelf ? "lose" : "remove"} ${title}`;
            case "Remove Any":
                return `remove any condition`;
            case "Remove All":
                return `remove all conditions`;
            case "Remove Will":
                return `remove all emotions`;
        }
        return `${isSelf ? "gain " : ""}${status}`;
    }
    shortenMove(effect, amount, isSelf) {
        // Where to, when the technique says: "push 2 away from the blast". A jump's is its height.
        if (effect.subType != "Jump") {
            amount = `${amount} ${effect.effect}`.trim();
        }
        let mover = isSelf ? "" : "target may ";
        switch (effect.subType) {
            case "Pushed":
                return `push ${amount}`;
            case "Pulled":
                return `pull ${amount}`;
            case "ForceMove":
                return `force move ${amount}`;
            case "Fall":
                return isSelf ? "fall" : "target falls";
            case "Fly":
            case "Teleport":
            case "Sneak":
                return `${mover}${effect.subType.toLowerCase()} ${amount}`;
            case "Jump":
                return `${mover}jump`;
            case "Float":
                return `${mover}float`;
            case "FreeMove":
                return `${mover}free move ${amount}`;
            case "Temporal":
            case "Charge":
                return this.getFullText(effect);
        }
        return `${mover}move ${amount}`;
    }
    // The card's own sentence, for the few effects that have no shorter form.
    getFullText(effect) {
        this.effectDescription = "";
        effect.type == "Influence" ? this.formatInfluenceMeterEffect(effect) : this.formatMoveEffect(effect);
        return this.effectDescription;
    }
}

class TechniqueEffectDisplayUseData extends BaseTechniqueEffectDisplayData {

    // senderAttributeHandler (optional): the acting character's own live
    // attribute handler, already fully populated by the time this is built
    // (TechniqueUseResolver.performEffects, WAPI-Combat.js, pre-fetches every
    // effect formula's attributes via tryGetSenderAttributes). Every formula
    // roll in combat is computed against the sender's own stats regardless of
    // who the effect targets (see calculateFormula's callers), so
    // formatCalcBonus uses it to show the resolved number with the source
    // stat as hover text - see formatCalcBonus below.
    // targetAttributeHandler (optional): same, for the technique's own cast
    // target - only used for a handful of stats (Move/Dash Speed, same
    // "resolve off whoever's affected, not the sender" fix as Regen Value
    // gets in TechniqueUseResolver.addHPEffect) that formatCalcBonus special-
    // cases below.
    constructor(props, senderName, targetName, senderAttributeHandler, targetAttributeHandler) {
        super(props);
        this.senderName = senderName;
        this.targetName = targetName;
        this.senderAttributeHandler = senderAttributeHandler;
        this.targetAttributeHandler = targetAttributeHandler;
    }

    // Where a formula's value comes from, e.g. "Power[2]" - "" when it's just a flat number.
    getFormulaSource(effect) {
        if (effect.formula.workers.length == 0 || this.senderAttributeHandler == undefined) {
            return "";
        }
        try {
            let source = effect.formula.getCharacterString(this.senderAttributeHandler)
                .replace(/\[([^:\]]*):([^\]]*)\]/g, "$1[$2]").trim();
            return source.includes("[") ? source : "";
        } catch (e) {
            return "";
        }
    }

    // A status definition's description lines, made safe for hover text.
    getStatusDescriptions(state) {
        return (state.descriptions || [])
            .map(description => `${description == undefined ? "" : description}`.trim())
            .filter(description => description != "")
            .map(description => description.replace(/"/g, "&quot;"));
    }

    // Chat result for the remaining rank-gain wording (Focus): "Aileen gains Aflame [1]", where
    // "Aflame [1]" is one hover link showing the status, where its rank came from, and its
    // description. Set/Add effects get the same look from TechniqueUseResolver.addStatusGainLine
    // (WAPI-Combat.js), which also totals several effects on one status. formula (already a hover
    // link of its own) isn't used: links can't nest, so the rank is worked out here as plain text.
    // The brackets are entities so they can't combine with the link's own [...] into Roll20's
    // [[inline roll]] syntax.
    formatStatusRankGain(effect, state, formula) {
        let rank = this.formatEffectDice(effect);
        let details = [`${state.title} (${state.subGroup || state.group})`];
        if (effect.formula.workers.length > 0 && this.senderAttributeHandler != undefined) {
            try {
                let value = effect.formula.getValue(this.senderAttributeHandler);
                rank = PotencyRoll.joinDice(rank, `${value}`);
            } catch (e) {
                rank = PotencyRoll.joinDice(rank, effect.formula.getString());
            }
            let source = this.getFormulaSource(effect);
            if (source != "") {
                details.push(`Rank: ${source}`);
            }
        }
        else if (rank == "") {
            rank = effect.formula.getString();
        }
        details = details.concat(this.getStatusDescriptions(state));
        return `${this.formatTargetGain(effect)} ` +
            Format.ShowTooltip(`${state.title} &#91;${rank}&#93;`, details.join("\n"));
    }

    formatEffect(effect) {
        this.effectDescription = "";
        switch (effect.type) {
            case "Damage":
            case "HP":
            case "WILL":
            case "Favor":
                return;
            case "Vitality":
                this.formatVitalityEffect(effect);
                break;
            case "Wounds":
                this.formatWoundsEffect(effect);
                break;
            case "Surge":
                this.formatSurgeEffect(effect);
                break;
            case "Impatience":
                this.formatImpatienceMeterEffect(effect);
                break;
            case "Influence":
                this.formatInfluenceMeterEffect(effect);
                break;
            case "Request":
                this.formatRequestEffect(effect);
                break;
            case "Status":
                let state = WuxDef.Get(effect.effect);
                this.formatStatusEffect(effect, state);
                break;
            case "Resistance":
                this.formatResistanceEffect(effect);
                break;
            case "Terrain":
                let terrainType = WuxDef.Get(effect.effect);
                this.formatTerrainEffect(effect, terrainType);
                break;
            case "Move":
                this.formatMoveEffect(effect);
                break;
            case "BreakFocus":
                this.formatBreakFocusEffect();
                break;
            case "Qi":
                this.formatQiEffect(effect);
                break;
            case "Desc":
                this.formatDescriptionEffect(effect);
                break;
        }

        return this.effectDescription;
    }

    // The user picks which technique ends, so the target's Focus isn't removed for them.
    formatBreakFocusEffect() {
        this.effectDescription += `${this.senderName} ends a technique of their choice that ${this.targetName} is focusing on`;
    }

    formatTargetTake(effect) {
        return this.formatTarget(effect, " takes", " takes");
    }

    formatTargetGain(effect) {
        return this.formatTarget(effect, " gains", " gains");
    }

    formatTargetLose(effect) {
        return this.formatTarget(effect, " loses", " loses");
    }

    formatTargetCopula(effect) {
        return this.formatTarget(effect, " is", " is");
    }

    formatTarget(effect, targetSuffix, selfSuffix) {
        if (targetSuffix == undefined) {
            targetSuffix = "";
        }
        if (selfSuffix == undefined) {
            selfSuffix = "";
        }

        if (effect.target == "Self") {
            return `${this.senderName}${selfSuffix}`;
        }
        return `${this.targetName}${targetSuffix}`;
    }

    formatCalcBonus(effect) {
        let output = this.formatEffectDice(effect);
        if (effect.formula.workers.length == 0) {
            return output;
        }

        // Move/Dash Speed (Cmb_Mv/Cmb_MvDash) describe whoever's actually
        // moving, not necessarily the caster - same "resolve off the
        // affected side, not the sender" fix as Regen Value (Cmb_HV,
        // TechniqueUseResolver.addHPEffect, WAPI-Combat.js). effect.target
        // ("Self" vs. the cast target) routes to the same side
        // TechniqueTargetObjectCollection.getObjByTarget would, so a
        // Self-targeted Move effect still reads your own speed.
        let usesMoveStat = effect.formula.hasWorker(WuxDef.GetVariable("Cmb_Mv")) || effect.formula.hasWorker(WuxDef.GetVariable("Cmb_MvDash"));
        let attributeHandler = usesMoveStat && effect.target != "Self" && this.targetAttributeHandler != undefined
            ? this.targetAttributeHandler
            : this.senderAttributeHandler;

        let formulaString;
        try {
            // Same hover-tooltip convention as damage/skill-check totals
            // (Format.ShowTooltip, see e.g. TokenTargetEffectsData's damage
            // messages in WAPI-Target.js, and DieRoll.addModToRoll's own
            // "Label[value]" breakdown text) - show the resolved number
            // inline and put the source, in that same "Label[value]" style,
            // in the hover text. getCharacterString already produces this
            // per term (including suppressing "Target's X" values) just with
            // "[Label:value]" delimiters for the FormeTechniques repeater -
            // reformat those into "Label[value]" rather than duplicating all
            // of its branching a third time.
            formulaString = attributeHandler != undefined
                ? Format.ShowTooltip(
                    effect.formula.getValue(attributeHandler),
                    effect.formula.getCharacterString(attributeHandler).replace(/\[([^:\]]*):([^\]]*)\]/g, "$1[$2]"))
                : effect.formula.getString();
        } catch (e) {
            formulaString = `Something went wrong: ${e}`;
        }
        return PotencyRoll.joinDice(output, formulaString);
    }

    formatEffectDice(effect) {
        return PotencyRoll.formatDice(effect, this.characterAttributeHandler);
    }
}

class ItemDisplayData {
    constructor(item) {
        this.createEmpty();
        if (item != undefined) {
            this.importItem(item);
        }
    }

    createEmpty() {
        this.item = {};
        this.name = "";
        this.displayname = "";
        this.sheetname = "";
        this.group = "";
        this.stats = "";
        this.bulk = "";
        this.baseValue = "";
        this.traits = "";
        this.traitsDesc = [];
        this.description = "";
        this.location = "";
        this.craftComponents = [];
        this.craftData = [];
        this.craftDesc = [];
    }

    importItem(item) {
        this.item = item;
        this.name = item.name;
        this.displayname = item.displayname;
        this.sheetname = item.sheetname;
        this.group = `${item.group}${item.category != "" ? ` (${item.category})` : ""}`;
        // The card shows the group as its chip and the category in its own cell.
        this.groupName = item.group;
        this.category = item.category;
        this.bulk = item.bulk;
        // A meal has no price: 0 hides it.
        this.baseValue = item.value || 0;
        this.stats = `Base Value: ${item.value}; Bulk: ${item.bulk}`;
        this.description = item.description;
        this.location = ItemDisplayData.FormatLocation(item.location);
        this.setTraitsData();
        
        if (item.itemType == "UsableItem") {
            if (item.components != "") {
                this.setComponents(item.components);
            }
        }
        this.setCrafting();
    }

    // Goods only: "Coastal; Forest" as the card shows it, "" for goods found nowhere in
    // particular (most materials, and whatever is made).
    static FormatLocation(location) {
        const shown = {Any: "Anywhere", Beast: "Beasts", Bird: "Birds", Lizard: "Lizards"};
        return (Array.isArray(location) ? location : `${location || ""}`.split(";"))
            .map(name => name.trim()).filter(name => name !== "")
            .map(name => shown[name] || name).join(", ");
    }

    setTraitsData() {
        this.traits = "";
        this.traitsDesc = [];
        let traitDefinitions = WuxDef.GetValues(this.item.traits, ";", "Trait_");

        if (traitDefinitions.length > 0) {
            for (let i = 0; i < traitDefinitions.length; i++) {
                let item = traitDefinitions[i];
                if (traitDefinitions.length > 1) {
                    if (i == traitDefinitions.length - 1) {
                        this.traits += ` and`;
                    } else if (i > 0) {
                        this.traits += ", ";
                    }
                }
                this.traits += ` ${item.getTitle()}`;
                if (this.traitsDesc.length > 0) {
                    this.traitsDesc.push("");
                }
                this.traitsDesc.push(`[${item.getTitle()}]`);
                this.traitsDesc = this.traitsDesc.concat(item.descriptions);
            }
        }
    }

    setComponents(components) {
        let setDelimiter = ";";
        let quantityDelimiter = " ";
        let typeDelimiter = "_";
        
        components = components.split(setDelimiter).map(c => c.trim());

        this.craftComponents = [];
        let splitter = "";
        let quantity = "";
        let type = "";
        let name = "";
        let item = {};

        for (let i = 0; i < components.length; i++) {
            item = undefined;
            let firstIndex = components[i].indexOf(quantityDelimiter);
            quantity = components[i].substring(0, firstIndex);
            splitter = components[i].substring(firstIndex + 1).split(typeDelimiter);
            type = splitter[0];
            name = splitter[1];
            switch (type) {
                case "Goods":
                    item = WuxGoods.Get(name);
                    break;
                case "GoodsCat":
                    item = WuxGoods.Get(name);
                    type = "Goods Category";
                    break;
                case "GoodsGroup":
                    // Any goods of the group will do, so there is no single item to look up.
                    item = { name: `${name} (any)`, description: `Any goods from the ${name} group.` };
                    type = "Goods Group";
                    break;
                case "Item":
                    item = WuxItems.Get(name);
                    break;
                default:
                    // A meal's "3 Starch", "3 Supplement_Energy" or "2 Any".
                    item = { name: type == "Any" ? "Ingredient (any)" : `${name ? `${name} ` : ""}${type} (any)`,
                        description: type == "Any" ? "Any edible ingredient." : `Any edible goods from the ${type} group.` };
                    type = "Goods Group";
                    break;
            }
            
            if (item != undefined) {
                this.craftComponents.push({
                    quantity: quantity,
                    type: type,
                    item: item,
                    name: `${quantity} ${item.name}`,
                    desc: item.description
                });
            }
        }
    }
    
    setCrafting() {
        this.craftData = [];
        this.craftDesc = [];
        if (!this.item.skill) return;
        let isBlueprint = this.item.skill == "Engineer";
        
        this.addDefinitionToCraftDesc(WuxDef.Get(isBlueprint ? "System_CraftingBlueprint" : "System_CraftingRecipe"));
        
        if (this.item.dc == 0) {
            this.craftData.push(`${this.item.skill} Training`);
            this.addDefinitionToCraftDesc(WuxDef.Get(isBlueprint ? "System_CraftSkillCheckBlueprintTraining" : "System_CraftSkillCheckTraining"));
        }
        else {
            this.craftData.push(`DC ${this.item.dc} ${this.item.skill} Check`);
            this.addDefinitionToCraftDesc(WuxDef.Get(isBlueprint ? "System_CraftSkillCheckBlueprint" : "System_CraftSkillCheck"));
        }
        
        this.craftData.push(`Time: ${this.item.time}`);
        if (this.item.wait > 0) {
            this.craftData.push(`Wait: ${this.item.wait} long rests`);
        }
        this.addDefinitionToCraftDesc(WuxDef.Get(isBlueprint ? "System_CraftTimeBlueprint" : "System_CraftTime"));
        
        let craftComponentData = "";
        this.addDefinitionToCraftDesc(WuxDef.Get("System_CraftingComponent"));
        if (isBlueprint) {
            craftComponentData += `${this.item.bulk} bulk materials`;
            this.addDefinitionToCraftDesc(WuxDef.Get("System_CraftMaterials"));
        }
        
        for (let i = 0; i < this.craftComponents.length; i++) {
            let item = this.craftComponents[i];
            if (this.craftComponents.length > 1) {
                if (i == this.craftComponents.length - 1) {
                    craftComponentData += ` and`;
                } else if (i > 0) {
                    craftComponentData += ", ";
                }
            }
            craftComponentData += ` ${item.name}`;
            this.addComponentToCraftDesc(item);
        }

        if (craftComponentData != "") {   
            this.craftData.push(`Components: ${craftComponentData}`);
        }
    }
    addDefinitionToCraftDesc(definition) {
        this.addToCraftDesc(definition.getTitle(), definition.descriptions);
    }
    addComponentToCraftDesc(item) {
        this.addToCraftDesc(item.item.name, item.desc);
    }
    addToCraftDesc(name, descriptions) {
        if (this.craftDesc.length > 0) {
            this.craftDesc.push("");
        }
        this.craftDesc.push(`[${name}]`);
        this.craftDesc = this.craftDesc.concat(descriptions);
    }

    getTraitsDescriptions(join) {
        return this.traitsDesc.join(join);
    }
    getCraftingDescriptions(join) {
        return this.craftData.join(join);
    }
    getCraftingTooltip(join) {
        return this.craftDesc.join(join);
    }
}

// Helper

class FormulaData {

    constructor(data) {
        this.createEmpty();
        if (data != undefined) {
            if (data.workers == undefined) {
                this.formulaString = "" + data;
                this.importFormula(data);
            } else {
                this.importJson(data);
            }
        }
    }

    createEmpty() {
        this.formulaString = "";
        this.workers = [];
    }

    importJson(json) {
        this.workers = json.workers;
    }

    importFormula(data) {
        if (data == "" || data == undefined) {
            return;
        }

        let formulaData = this;
        this.iterateFormulaComponentsForImport(data, function (definitionName, definitionNameModifier, multiplier, max) {
            if (isNaN(parseInt(definitionName))) {
                let definition = [];
                let modDefinition = {};
                let definitionNames = [];
                let formulaVar = [];
                if (definitionName.includes("%")) {
                    let tempDefinition = definitionName.split("%");
                    definition.push(WuxDef.Get(tempDefinition[0]));
                    definition.push(WuxDef.Get(tempDefinition[1]));
                    definitionNames.push(tempDefinition[0]);
                    definitionNames.push(tempDefinition[1]);
                }
                else {
                    definition.push(WuxDef.Get(definitionName));
                    definitionNames.push(definitionName);
                }
                
                if (definitionNameModifier == "") {
                    for (let i = 0; i < definition.length; i++) {
                      formulaVar.push(definition[i].getVariable());  
                    }
                } else {
                    modDefinition = WuxDef.Get(definitionNameModifier);
                    for (let i = 0; i < definition.length; i++) {
                        formulaVar.push(definition[i].getVariable(modDefinition.getVariable()));
                    }
                }

                formulaData.workers.push(formulaData.makeWorker(formulaVar, definitionNames, 0, multiplier, max));
            } else {
                formulaData.workers.push(formulaData.makeWorker([], [], parseFloat(definitionName), multiplier, max));
            }
        })
    }

    iterateFormulaComponentsForImport(baseFormula, callback) {
        let definitionName = "";
        let definitionNameModifier = "";
        let multiplier = 1.0;
        let max = 0;
        let formulaArray = baseFormula.split(";");
        formulaArray.forEach((formula) => {
            definitionName = formula.trim();
            max = 0;
            multiplier = 1;
            if (formula.indexOf("$") > -1) {
                let split = definitionName.split("$");
                definitionName = split[0];
                max = parseInt(split[1]);
            }
            if (formula.indexOf("*") > -1) {
                let split = definitionName.split("*");
                definitionName = split[0];
                multiplier = split[1];
                if (isNaN(parseFloat(multiplier))) {
                    if (multiplier.trim() == "") {
                        multiplier = 1.0;
                    }
                    else {
                        multiplier = WuxDef.GetVariable(multiplier);
                    }
                } else {
                    multiplier = parseFloat(multiplier);
                }
            }

            definitionNameModifier = "";
            if (formula.indexOf(":") > -1) {
                let split = definitionName.split(":");
                definitionName = split[0];
                definitionNameModifier = split[1];
            }

            callback(definitionName, definitionNameModifier, multiplier, max);
        });
    }

    addAttributes(attributes) {
        for (let i = 0; i < attributes.length; i++) {
            if (attributes[i] != "" && attributes[i] != "0") {
                this.workers.push(this.makeWorker([attributes[i]], [], 0, 1, 0));
            }
        }
    }
    
    // Makes the whole formula worth this many times as much (Burst ranks). Copies the workers
    // first: importJson shares them with the formula this one was made from.
    multiplyBy(amount) {
        this.workers = this.workers.map(function (worker) {
            let multiplier = parseFloat(worker.multiplier);
            return Object.assign({}, worker, {multiplier: isNaN(multiplier) ? worker.multiplier : multiplier * amount});
        });
    }

    makeWorker(variableName, definitionName, value, multiplier, max) {
        return {
            variableName: variableName,
            definitionName: definitionName,
            value: isNaN(parseInt(value)) ? 0 : parseInt(value),
            multiplier: isNaN(parseFloat(multiplier)) ? multiplier : parseFloat(multiplier),
            max: max
        }
    }

    getAttributes() {
        let attributes = [];
        for (let i = 0; i < this.workers.length; i++) {
            if (this.workers[i].variableName.length > 0) {
                for (let j = 0; j < this.workers[i].variableName.length; j++) {
                    attributes.push(this.workers[i].variableName[j]);
                }
            }
            if (isNaN(this.workers[i].multiplier)) {
                attributes.push(this.workers[i].multiplier);
            }
            // Potency's dice are read alongside it (PotencyRoll).
            if (this.workers[i].definitionName.includes("Potency")) {
                attributes.push(WuxDef.GetVariable("PotencyDice"));
            }
        }
        return attributes;
    }

    getDefinitions() {
        let definitions = [];
        for (let i = 0; i < this.workers.length; i++) {
            for (let j = 0; j < this.workers[i].definitionName.length; j++) {
                definitions.push(this.workers[i].definitionName[j]);
            }
        }
        return definitions;
    }

    hasFormula() {
        return this.workers.length > 0;
    }
    
    hasWorker(variableName) {
        for (let i = 0; i < this.workers.length; i++) {
            if (this.workers[i].variableName.length > 0) {
                for (let j = 0; j < this.workers[i].variableName.length; j++) {
                    if (this.workers[i].variableName[j] == variableName) {
                        return true;
                    }
                }
            }
            
        }
        return false;
    }

    getValue(attributeHandler, printName) {
        let output = 0;
        let mod = 0;
        let printOutput = "";
        this.workers.forEach((worker) => {
            let multiplier = parseFloat(worker.multiplier);
            if (isNaN(multiplier)) {
                if (attributeHandler == undefined) {
                    Debug.LogError(`[Formula.GetValue] No AttributeHandler defined.`);
                    return;
                }
                
                multiplier = attributeHandler.parseInt(Math.round(worker.multiplier));
            }
            if (worker.variableName.length == 1) {
                if (attributeHandler == undefined) {
                    Debug.LogError(`[Formula.GetValue] No AttributeHandler defined.`);
                    return;
                }
                worker.value = attributeHandler.parseInt(worker.variableName[0]);
                if (printName != undefined) {
                    printOutput = this.addPrintModifier(printOutput, `${worker.variableName[0]}(${worker.value})`, multiplier);
                }
            } else if (worker.variableName.length >= 2) {
                if (attributeHandler == undefined) {
                    Debug.LogError(`[Formula.GetValue] No AttributeHandler defined.`);
                    return;
                }
                worker.value = 0;
                for (let j = 0; j < worker.variableName.length; j++) {
                    let tempValue = attributeHandler.parseInt(worker.variableName[j]);
                    if (tempValue > worker.value) {
                        worker.value = tempValue;
                    }
                }
                if (printName != undefined) {
                    printOutput = this.addPrintModifier(printOutput, `MultValue(${worker.value})`, multiplier);
                }
            } else if (printName != undefined) {
                printOutput = this.addPrintModifier(printOutput, `${worker.value}`, multiplier);
            }
            if (printName != undefined && worker.max > 0) {
                printOutput += `(min:${worker.max})`;
            }
            mod = worker.value * multiplier;
            if (worker.max > 0 && mod < worker.max) {
                mod = worker.max;
            }
            output += mod;
        });
        if (printName != undefined) {
            Debug.Log(`${printName} Formula: ${printOutput} = ${output}`);
        }
        return Math.ceil(output);
    }
    
    addPrintModifier(printOutput, value, multiplier) {
        if (printOutput != "") {
            printOutput += ` + `;
        }
        printOutput += value;
        if (multiplier != 1) {
            printOutput += `*${multiplier}`;
        }
        return printOutput;
    }

    getBaseString() {
        let output = "";
        this.workers.forEach((worker) => {
            if (worker.variableName.length > 0 && worker.definitionName.length === 0) return;
            if (worker.definitionName.length > 0) {
                let definition = WuxDef.Get(worker.definitionName[0]);
                if (definition != undefined) {
                    if (output != "") {
                        output += " + ";
                    }
                    if (definition.group == "StatBonus") {
                        output += `${definition.formula.getBaseString()} `;
                    } else if (worker.multiplier != 1) {
                        if (isNaN(parseFloat(worker.multiplier))) {
                            let text = "";
                            if (worker.multiplier == "adv-cr") {
                                text = WuxDef.GetTitle("CR");
                            }
                            else {
                                text = WuxDef.GetTitle(worker.multiplier);
                            }
                            output += `[${definition.title} x ${text}] `;
                        } else if (worker.multiplier > 1) {
                            output += `[${definition.title} x ${worker.multiplier}] `;
                        } else {
                            switch (worker.multiplier) {
                                case 0.5:
                                    output += `[½ ${definition.title}] `;
                                    break;
                                case 0.33:
                                    output += `[⅓ ${definition.title}] `;
                                    break;
                                case 0.25:
                                    output += `[¼ ${definition.title}] `;
                                    break;
                                case 0.2:
                                    output += `[⅕ ${definition.title}] `;
                                    break;
                            }
                        }
                    } else {
                        let secondDefinition;
                        if (worker.definitionName.length > 1) {
                            secondDefinition = WuxDef.Get(worker.definitionName[1]);
                        }
                        if (secondDefinition != undefined && secondDefinition != "" && secondDefinition.getTitle() != "") {
                            output += `[Highest of ${definition.getTitle()} or ${secondDefinition.getTitle()}] `;
                        }
                        else {
                            output += `[${definition.title}] `;
                        }
                    }

                    if (worker.max > 0) {
                        output += `(min:${worker.max}) `;
                    }
                }
            } else if (worker.value > 0) {
                output += `${output != "" ? "+ " : ""} ${worker.value} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }
            else if (worker.value < 0) {
                output += `- ${Math.abs(worker.value)} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }
        });
        return output;
    }

    getString() {
        let output = "";
        this.workers.forEach((worker) => {
            if (worker.definitionName.length > 0) {
                let definition = WuxDef.Get(worker.definitionName[0]);
                if (definition != undefined) {
                    if (output != "") {
                        output += " + ";
                    }
                    // Abbreviation when the definition has one, else its full title
                    // (WuxDef.GetAbbreviation already falls back for us) - e.g.
                    // "[Potency]" becomes "[Pot]".
                    let label = WuxDef.GetAbbreviation(worker.definitionName[0]);
                    if (definition.group == "StatBonus") {
                        output += `${definition.formula.getString()} `;
                    } else if (worker.multiplier != 1) {
                        if (isNaN(parseFloat(worker.multiplier))) {
                            let text = "";
                            if (worker.multiplier == "adv-cr") {
                                text = WuxDef.GetAbbreviation("CR");
                            }
                            else {
                                text = WuxDef.GetAbbreviation(worker.multiplier);
                            }
                            output += `[${label} x ${text}] `;
                        } else if (worker.multiplier > 1) {
                            output += `[${label} x ${worker.multiplier}] `;
                        } else {
                            switch (worker.multiplier) {
                                case 0.5:
                                    output += `[½ ${label}] `;
                                    break;
                                case 0.33:
                                    output += `[⅓ ${label}] `;
                                    break;
                                case 0.25:
                                    output += `[¼ ${label}] `;
                                    break;
                                case 0.2:
                                    output += `[⅕ ${label}] `;
                                    break;
                            }
                        }
                    } else {
                        let secondDefinition;
                        if (worker.definitionName.length > 1) {
                            secondDefinition = WuxDef.Get(worker.definitionName[1]);
                        }
                        if (secondDefinition != undefined && secondDefinition != "" && secondDefinition.getTitle() != "") {
                            let secondLabel = WuxDef.GetAbbreviation(worker.definitionName[1]);
                            output += `[Highest of ${label} or ${secondLabel}] `;
                        }
                        else {
                            output += `[${label}] `;
                        }
                    }

                    if (worker.max > 0) {
                        output += `(min:${worker.max}) `;
                    }
                }
            } 
            else if (worker.value > 0) {
                output += `${output != "" ? "+ " : ""} ${worker.value} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }
            else if (worker.value < 0) {
                output += `- ${Math.abs(worker.value)} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }

        });
        return output;
    }

    // Mirrors getString() exactly, but for each stat-referencing worker shows
    // the character's actual current value alongside the same bracketed label
    // instead of the bracket alone - e.g. "[Potency]" becomes "[Potency:6]"
    // (or "[Pot:6]" if Potency has an abbreviation - see WuxDef.GetAbbreviation,
    // which already falls back to the title when a definition has none) for a
    // character whose Potency is 6. Used only where an attributeHandler for a
    // specific character is available (the FormeTechniques repeater - see
    // TechniqueEffectDisplayData.
    // formatCalcBonus); every other technique display (catalog, learned
    // styles, perks) keeps calling getString() and never sees this.
    // Multiplier terms (½ Potency, Potency x 2, etc.) show the raw referenced
    // stat value with the multiplier kept as descriptive text in the label,
    // rather than the multiplied contribution - getValue() sums and rounds
    // across all of a formula's workers together, so replicating its per-term
    // arithmetic here risks a displayed number that silently disagrees with
    // the real total once multiple fractional terms combine.
    // Whether any term is a "Target's X" stat - a value that belongs to whoever the
    // technique is used against, so the user's own sheet can't supply it.
    hasTargetStat() {
        return this.workers.some((worker) => worker.definitionName.some((definitionName) => {
            let definition = WuxDef.Get(definitionName);
            return definition != undefined && definition.title != undefined && definition.title.startsWith("Target's");
        }));
    }

    // The Action page's (FormeTechniques repeater) text for this formula: the computed
    // value followed by the stats it comes from, e.g. "8(PT)" rather than
    // "[PT:6] + 2". When the handler is marked useAttributeReferences (the row's Use roll
    // template, see TechniqueDataAttributeHandler.setTechniqueInfo) the value is instead an
    // inline roll over the same attributes, e.g. "[[@{potency}+2]](PT)", so the
    // posted value is read from the sheet at the moment of use.
    // A formula with a "Target's X" term keeps getCharacterString's bracket text, since
    // that value can't be known from this sheet.
    getCharacterDisplayString(attributeHandler) {
        if (this.hasTargetStat()) {
            return this.getCharacterString(attributeHandler).trim();
        }
        let statLabel = this.getStatLabel();
        let label = statLabel == "" ? "" : `(${statLabel})`;
        if (attributeHandler.useAttributeReferences) {
            let expression = this.getAttributeReferenceExpression();
            if (expression != undefined) {
                return `[[${expression}]]${label}`;
            }
        }
        return `${this.getDisplayValue(attributeHandler)}${label}`;
    }

    // The abbreviations of the stats this formula uses, e.g. "PT" or "CR, Dash" -
    // "" for a plain number.
    getStatLabel() {
        let titles = [];
        let addTitle = (definitionName) => {
            let title = WuxDef.GetAbbreviation(definitionName);
            if (title != undefined && title != "" && !titles.includes(title)) {
                titles.push(title);
            }
        };
        this.workers.forEach((worker) => {
            worker.definitionName.forEach(addTitle);
            if (isNaN(parseFloat(worker.multiplier))) {
                addTitle(worker.multiplier == "adv-cr" ? "CR" : worker.multiplier);
            }
        });
        return titles.join(", ");
    }

    // A "StatBonus" term (sb-lowdef, sb-meddef...) names a definition whose own formula is
    // the value - most aren't stored on the sheet at all - so, like getCharacterString,
    // these are worked out from that formula rather than read as an attribute.
    getStatBonusDefinition(worker) {
        if (worker.definitionName.length != 1) {
            return undefined;
        }
        let definition = WuxDef.Get(worker.definitionName[0]);
        return definition != undefined && definition.group == "StatBonus" ? definition : undefined;
    }

    // getValue, with StatBonus terms worked out from their own formulas.
    getDisplayValue(attributeHandler) {
        let expanded = new FormulaData();
        expanded.workers = this.workers.map((worker) => {
            let statBonus = this.getStatBonusDefinition(worker);
            if (statBonus == undefined) {
                return Object.assign({}, worker);
            }
            return expanded.makeWorker([], [], statBonus.formula.getDisplayValue(attributeHandler), worker.multiplier, worker.max);
        });
        return expanded.getValue(attributeHandler);
    }

    // This formula as an inline-roll expression over @{attribute} references, matching
    // getDisplayValue. Undefined when no attribute is involved (a plain number is shown
    // instead) or a term can't be written without curly braces - "highest of" and minimum
    // terms would need {a,b}kh1, and a "}}" inside a roll template field ends the field
    // early. No technique formula uses those today; they fall back to the computed value.
    getAttributeReferenceExpression() {
        let terms = [];
        let hasAttribute = false;
        let needsCeil = false;
        for (let worker of this.workers) {
            if (worker.variableName.length > 1 || worker.max > 0 || isNaN(parseFloat(worker.multiplier))) {
                return undefined;
            }
            let term;
            let statBonus = this.getStatBonusDefinition(worker);
            if (statBonus != undefined) {
                let nested = statBonus.formula.getAttributeReferenceExpression();
                if (nested != undefined) {
                    term = `(${nested})`;
                    hasAttribute = true;
                } else {
                    term = `${statBonus.formula.getValue()}`;
                }
            } else if (worker.variableName.length == 1) {
                term = `@{${worker.variableName[0]}}`;
                hasAttribute = true;
            } else if (worker.value != 0) {
                term = `${worker.value}`;
            } else {
                continue;
            }
            let multiplier = parseFloat(worker.multiplier);
            if (multiplier != 1) {
                term += `*${multiplier}`;
                if (!Number.isInteger(multiplier)) {
                    needsCeil = true;
                }
            }
            terms.push(term);
        }
        if (!hasAttribute) {
            return undefined;
        }
        let expression = terms.reduce((sum, term) => sum == "" ? term : (term.startsWith("-") ? `${sum}${term}` : `${sum}+${term}`), "");
        return needsCeil ? `ceil(${expression})` : expression;
    }

    getCharacterString(attributeHandler) {
        let output = "";
        this.workers.forEach((worker) => {
            if (worker.definitionName.length > 0) {
                let definition = WuxDef.Get(worker.definitionName[0]);
                if (definition != undefined) {
                    if (output != "") {
                        output += " + ";
                    }
                    let label = WuxDef.GetAbbreviation(worker.definitionName[0]);
                    // A "Target's X" stat (e.g. "Target's Favor") lives on whoever
                    // this technique is used against, not on the character whose
                    // sheet/repeater this is - attributeHandler has no meaningful
                    // value for it (either unfetched or some unrelated local
                    // attribute), so fall back to the generic label-only bracket
                    // text instead of printing a wrong/misleading number.
                    let isTargetStat = definition.title != undefined && definition.title.startsWith("Target's");
                    if (definition.group == "StatBonus") {
                        output += isTargetStat
                            ? `${definition.formula.getString()} `
                            : `${definition.formula.getCharacterString(attributeHandler)} `;
                    } else if (worker.multiplier != 1) {
                        let statValue = isTargetStat ? undefined : attributeHandler.parseInt(worker.variableName[0]);
                        if (isNaN(parseFloat(worker.multiplier))) {
                            let text = "";
                            if (worker.multiplier == "adv-cr") {
                                text = WuxDef.GetAbbreviation("CR");
                            }
                            else {
                                text = WuxDef.GetAbbreviation(worker.multiplier);
                            }
                            output += isTargetStat ? `[${label} x ${text}] ` : `[${label} x ${text}:${statValue}] `;
                        } else if (worker.multiplier > 1) {
                            output += isTargetStat ? `[${label} x ${worker.multiplier}] ` : `[${label} x ${worker.multiplier}:${statValue}] `;
                        } else {
                            let fractionText = {0.5: "½", 0.33: "⅓", 0.25: "¼", 0.2: "⅕"}[worker.multiplier];
                            if (fractionText != undefined) {
                                output += isTargetStat ? `[${fractionText} ${label}] ` : `[${fractionText} ${label}:${statValue}] `;
                            }
                        }
                    } else {
                        let secondDefinition;
                        if (worker.definitionName.length > 1) {
                            secondDefinition = WuxDef.Get(worker.definitionName[1]);
                        }
                        if (secondDefinition != undefined && secondDefinition != "" && secondDefinition.getTitle() != "") {
                            let secondLabel = WuxDef.GetAbbreviation(worker.definitionName[1]);
                            let isSecondTargetStat = secondDefinition.title != undefined && secondDefinition.title.startsWith("Target's");
                            if (isTargetStat || isSecondTargetStat) {
                                output += `[Highest of ${label} or ${secondLabel}] `;
                            } else {
                                let value1 = attributeHandler.parseInt(worker.variableName[0]);
                                let value2 = attributeHandler.parseInt(worker.variableName[1]);
                                output += `[Highest of ${label} or ${secondLabel}:${Math.max(value1, value2)}] `;
                            }
                        }
                        else {
                            output += isTargetStat ? `[${label}] ` : `[${label}:${attributeHandler.parseInt(worker.variableName[0])}] `;
                        }
                    }

                    if (worker.max > 0) {
                        output += `(min:${worker.max}) `;
                    }
                }
            }
            else if (worker.value > 0) {
                output += `${output != "" ? "+ " : ""} ${worker.value} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }
            else if (worker.value < 0) {
                output += `- ${Math.abs(worker.value)} `;
                if (worker.max > 0) {
                    output += `(min:${worker.max}) `;
                }
            }

        });
        return output;
    }
}

class DieRoll {
    constructor(dieRoll) {
        this.createEmpty();
        if (dieRoll != undefined) {
            this.clone(dieRoll);
        }
    }

    createEmpty() {
        this.rolls = [];
        this.keeps = [];
        this.message = "";
        this.total = 0;
        // Lines explaining the result (bonus damage sources, statuses used up, Mantle) - shown
        // above the roll in its hover text rather than as chat lines of their own.
        this.notes = [];
    }

    clone(dieRoll) {
        this.rolls = dieRoll.rolls;
        this.keeps = dieRoll.keeps;
        this.message = dieRoll.message;
        this.total = dieRoll.total;
        this.notes = (dieRoll.notes || []).slice();
    }

    addNote(note) {
        this.notes.push(note);
    }

    // Hover text: the notes, then the roll's working.
    getTooltip() {
        return this.notes.concat([`Roll: ${this.message}`]).join("\n");
    }

    // pool (optional): dice rolled earlier, used in order before any new one, which joins them.
    rollDice(dieValue, dieType, pool) {
        this.rolls = [];
        this.message = "Rolls(";
        let dieRoll = 0;
        while (dieValue > 0) {
            dieValue--;
            dieRoll = pool != undefined && pool.length > this.rolls.length ? pool[this.rolls.length] : randomInteger(dieType);
            if (pool != undefined && pool.length == this.rolls.length) {
                pool.push(dieRoll);
            }
            this.rolls.push(dieRoll);
            this.message += `${dieRoll}`;
            if (dieValue > 0) {
                this.message += `, `;
            }
        }
        this.message += `)`;
        this.total = this.totalValues(this.rolls);
    }

    totalValues(values) {
        let total = 0;
        _.each(values, function (obj) {
            total += obj;
        });
        return total;
    }

    sortRollsAscending() {
        this.rolls.sort();
    }

    sortRollsDescending() {
        this.rolls = Format.SortArrayDecrementing(this.rolls);
    }

    dropRollDice(dieCount, dieType, keepCount, keepHigh, pool) {
        this.rollDice(dieCount, dieType, pool);
        
        this.keeps = this.rolls.slice();
        if (keepHigh) {
            this.keeps = this.keeps.sort((a, b) => b - a).slice(0, keepCount);
        } else {
            this.keeps = this.keeps.sort((a, b) => a - b).slice(0, keepCount);
        }

        let used = {};
        let result = this.rolls
            .map(n => {
                if (this.keeps.includes(n) && (used[n] || 0) < this.keeps.filter(x => x === n).length) {
                    used[n] = (used[n] || 0) + 1;
                    return `[${n}]`;
                }
                return `${n}`;
            })
            .join(", ");
        
        this.message = `Rolls(${result})`;
        this.total = this.totalValues(this.keeps);
    }

    // pool: shared by the checks of one roll, so that each uses the same dice and only adds to them.
    rollCheck(advantages, pool) {
        let dieCount = 2 + Math.abs(advantages);
        let dieType = 6;
        this.dropRollDice(dieCount, dieType, 2, advantages >= 0, pool);
    }

    addModToRoll(mod, modName) {
        if (modName == undefined) {
            modName = "Mod";
        }
        this.total += mod;
        this.message += ` + ${modName}[${mod}]`;
    }

    rollSkillCheck(advantages, mod) {
        this.rollCheck(advantages);
        this.addModToRoll(mod);
    }
    
    addDieRoll(dieRoll) {
        this.rolls = this.rolls.concat(dieRoll.rolls);
        this.keeps = this.keeps.concat(dieRoll.keeps);
        if (this.message != "") {
            this.message += " + ";
        }
        this.message += dieRoll.message;
        this.total += dieRoll.total;
        this.notes = this.notes.concat(dieRoll.notes || []);
    }
}

class DamageRoll extends DieRoll {
    createEmpty() {
        super.createEmpty();
        this.damageType = "";
        this.traits = "";
    }
    
    setDamageType(damageType) {
        this.damageType = damageType;
    }
    
    setTraits(traits) {
        this.traits = traits;
    }
    
    isSame(damageRoll) {
        return this.damageType == damageRoll.damageType &&
        this.traits == damageRoll.traits;
    }
}

class ResistanceData {
    constructor(json) {
        if (json != undefined) {
            this.importJson(json);
        } else {
            this.createEmpty();
        }
    }

    importJson(json) {
        this.damageTypes = json.damageTypes;
        for (let i = 0; i < this.damageTypes.length; i++) {
            this[this.damageTypes[i]] = json[this.damageTypes[i]];
        }
    }

    createEmpty() {
        let damageTypeDefs = WuxDef.Filter(new DatabaseFilterData("group", "DamageType"));
        this.damageTypes = [];
        for (let i = 0; i < damageTypeDefs.length; i++) {
            this.damageTypes.push(damageTypeDefs[i].name);
            this[damageTypeDefs[i].name] = 0;
        }
    }

    addResistanceData(resistanceData) {
        for (let i = 0; i < this.damageTypes.length; i++) {
            this[this.damageTypes[i]] += resistanceData[this.damageTypes[i]];
        }
    }

    addResistanceValue(damageType, value) {
        this[damageType] += value;
    }

    getResistanceValue(damageType) {
        return this[damageType];
    }

    getResistanceString(damageType) {
        if (this[damageType] == 0) {
            return "";
        } else if (this[damageType] > 0) {
            return `${damageType} Resistance: ${this[damageType]}`;
        } else {
            return `${damageType} Weakness: ${Math.abs(this[damageType])}`;
        }
    }

    getAllResistancesString() {
        let output = "";
        for (let i = 0; i < this.damageTypes.length; i++) {
            if (this[this.damageTypes[i]] > 0) {
                if (output != "") {
                    output += "\n";
                }
                output += `${damageType}: ${this[damageType]}`;
            }
        }

        return output;
    }

    getAllWeaknessesString() {
        let output = "";
        for (let i = 0; i < this.damageTypes.length; i++) {
            if (this[this.damageTypes[i]] < 0) {
                if (output != "") {
                    output += "\n";
                }
                output += `${damageType}: ${this[damageType]}`;
            }
        }

        return output;
    }
}

class StatusHandler {
    constructor(data) {
        this.createEmpty();
        if (data != undefined) {
            if (typeof data == "string") {
                this.importStringifiedJson(data);
            } else {
                this.importJson(data);
            }
        }
    }

    importStringifiedJson(stringifiedJSON) {
        if (stringifiedJSON == undefined || stringifiedJSON == "") {
            return;
        }

        try {
            let json = JSON.parse(stringifiedJSON);
            this.importJson(json);
        }
        catch {
            Debug.LogError(`[StatusHandler] Unable to parse JSON: ${stringifiedJSON}`);
        }
    }
    createEmpty() {
        this.statusEffects = {};
        this.conditions = {};
        this.emotions = {};
    }
    importJson(json) {
        this.statusEffects = json.statusEffects != undefined ? json.statusEffects : {};
        this.conditions = json.conditions != undefined ? json.conditions : {};
        this.emotions = json.emotions != undefined ? json.emotions : {};
        this.migrateRenamedStatuses();
        // Iron Plates was deleted (its techniques grant Mantle); drop it from older token notes.
        delete this.conditions["Stat_Iron Plates"];
    }

    // Token notes saved before a status was renamed still use its old name; move them to the
    // new one so it can be read, removed and printed under its current title.
    migrateRenamedStatuses() {
        let renamed = { "Stat_Downed": "Stat_Injured" };
        for (let oldName in renamed) {
            let oldStatus = this.statusEffects[oldName];
            if (oldStatus == undefined) {
                continue;
            }
            delete this.statusEffects[oldName];
            let newName = renamed[oldName];
            let newStatus = new StatusHandlerStatusData(WuxDef.Get(newName));
            newStatus.rank = oldStatus.rank;
            this.statusEffects[newName] = newStatus;
        }
    }

    hasStatus(defName) {
        let definition = new StatusHandlerStatusData(WuxDef.Get(defName));
        switch(definition.subGroup) {
            case "Status":
                if (this.statusEffects[defName] != undefined) {
                    let status = new StatusHandlerStatusData(this.statusEffects[defName]);
                    if (status.rank > 0) {
                        return status.rank;
                    }
                    return true;
                }
                return false;
            case "Condition":
                if (this.conditions[defName] != undefined) {
                    let status = new StatusHandlerStatusData(this.conditions[defName]);
                    if (status.rank > 0) {
                        return status.rank;
                    }
                    return true;
                }
                return false;
            case "Emotion":
                if (this.emotions[defName] != undefined) {
                    let status = new StatusHandlerStatusData(this.emotions[defName]);
                    if (status.rank > 0) {
                        return status.rank;
                    }
                    return true;
                }
                return false;
        }
        return false;
    }
    setStatus(defName, rank) {
        let statusEffect = new StatusHandlerStatusData(WuxDef.Get(defName));
        statusEffect.rank = rank;
        switch(statusEffect.subGroup) {
            case "Status":
                this.statusEffects[defName] = statusEffect;
                break;
            case "Condition":
                this.conditions[defName] = statusEffect;
                break;
            case "Emotion":
                this.emotions[defName] = statusEffect;
                break;
        }
    }
    addStatus(defName, rank) {
        let statusEffect = new StatusHandlerStatusData(WuxDef.Get(defName));
        statusEffect.rank = rank;
        switch(statusEffect.subGroup) {
            case "Status":
                if (this.statusEffects[defName] != undefined) {
                    statusEffect = new StatusHandlerStatusData(this.statusEffects[defName]);
                    statusEffect.rank += rank;
                }
                this.statusEffects[defName] = statusEffect;
                break;
            case "Condition":
                if (this.conditions[defName] != undefined) {
                    statusEffect = new StatusHandlerStatusData(this.conditions[defName]);
                    statusEffect.rank += rank;
                }
                this.conditions[defName] = statusEffect;
                break;
            case "Emotion":
                if (this.emotions[defName] != undefined) {
                    statusEffect = new StatusHandlerStatusData(this.emotions[defName]);
                    statusEffect.rank += rank;
                }
                this.emotions[defName] = statusEffect;
                break;
        }
    }
    removeStatus(defName) {
        let statusEffect = new StatusHandlerStatusData(WuxDef.Get(defName));
        switch(statusEffect.subGroup) {
            case "Status":
                delete this.statusEffects[defName];
                break;
            case "Condition":
                delete this.conditions[defName];
                break;
            case "Emotion":
                delete this.emotions[defName];
                break;
        }
    }
    // keptNames (optional): statuses to leave on.
    removeAllStatus(keptNames = []) {
        let keep = statuses => Object.fromEntries(
            Object.entries(statuses).filter(([name]) => keptNames.includes(name)));
        this.statusEffects = keep(this.statusEffects);
        this.conditions = keep(this.conditions);
        this.emotions = keep(this.emotions);
    }
    
    printStatusSummary() {
        let output = ` ==========STATUS========== `;
        let statuses = Object.values(this.statusEffects);
        let conditions = Object.values(this.conditions);
        let emotions = Object.values(this.emotions);
        if (statuses.length == 0 && conditions.length == 0 && emotions.length == 0) {
            output += "None";
            return output;
        }
        if (statuses.length > 0) {
            output += "Statuses: ";
            for (let i = 0; i < statuses.length; i++) {
                let status = new StatusHandlerStatusData(statuses[i]);
                output += status.printStatusTitle();
                if (i < statuses.length - 1) {
                    output += "; ";
                }
            }
        }
        if (conditions.length > 0) {
            if (output != "") {
                output += " | ";
            }
            output += "Conditions: ";
            for (let i = 0; i < conditions.length; i++) {
                let condition = new StatusHandlerStatusData(conditions[i]);
                output += condition.printStatusTitle();
                if (i < conditions.length - 1) {
                    output += "; ";
                }
            }
        }
        if (emotions.length > 0) {
            if (output != "") {
                output += " | ";
            }
            output += "Emotions: ";
            for (let i = 0; i < emotions.length; i++) {
                let emotion = new StatusHandlerStatusData(emotions[i]);
                output += emotion.printStatusTitle();
                if (i < emotions.length - 1) {
                    output += "; ";
                }
            }
        }
        return output;
    }
    // The Statuses/Conditions/Emotions sections of a unit's card. statusType "All" prints all
    // three; showAddOption puts an Add button on each section's heading.
    getStatusDetailsMessage(tokenTargetData, statusType, showAddOption) {
        let statusTypes = statusType == "All" ? ["Status", "Condition", "Emotion"] : [statusType];
        let output = "";
        for (let i = 0; i < statusTypes.length; i++) {
            // A single section sent on its own has no card header, so it says whose it is.
            let owner = statusType == "All" ? "" : `${tokenTargetData.displayName} `;
            output += this.printStatusDetailsByStatusType(tokenTargetData, statusTypes[i], showAddOption, owner);
        }
        return output;
    }
    
    printStatusDetailsByStatusType(tokenTargetData, statusType, showAddOption, owner) {
        let sections = {
            "Status": ["Statuses", this.statusEffects],
            "Condition": ["Conditions", this.conditions],
            "Emotion": ["Emotions", this.emotions]
        };
        if (sections[statusType] == undefined) {
            return "";
        }
        let [title, entries] = sections[statusType];
        let addButton = showAddOption ? this.printAddButtons(tokenTargetData, statusType) : "";
        let output = `<div class="sheet-wuxCardSection"><span class="sheet-wuxCardSectionTitle">${owner || ""}${title}</span>${addButton}</div>`;

        let statuses = Object.values(entries);
        if (statuses.length == 0) {
            return `${output}<div class="sheet-wuxCardNone">None</div>`;
        }
        for (let i = 0; i < statuses.length; i++) {
            output += this.printRemoveStatusDetails(new StatusHandlerStatusData(statuses[i]), tokenTargetData);
        }
        return output;
    }
    
    // A section heading's Add buttons, each opening a dropdown of what can be added. Ranked
    // entries have their own button, which then asks for the ranks: a popup that only asks for
    // some choices would need a query nested in a query, which API buttons don't do reliably.
    printAddButtons(tokenTargetData, statusType) {
        let definitions = WuxDef.Filter(new DatabaseFilterData("subGroup", statusType));
        return `<span>${this.printAddButton(tokenTargetData, "+ Add", `Add ${statusType}`, definitions.filter(definition => !definition.hasRanks), "")}
            ${this.printAddButton(tokenTargetData, "+ Ranked", `Add Ranked ${statusType}`, definitions.filter(definition => definition.hasRanks), ";?{Ranks To Add|1}")}</span>`
            .replace(/\n\s*/g, " ");
    }

    printAddButton(tokenTargetData, buttonName, queryTitle, definitions, rankQuery) {
        if (definitions.length == 0) {
            return "";
        }
        let options = definitions.map(definition => `${definition.getTitle()},${definition.name}`);
        // A query with a single option would be read as a text box with that default.
        let choice = options.length == 1 ? definitions[0].name : `?{${queryTitle}|${options.join("|")}}`;
        return `<span class="sheet-wuxCardAdd">[${buttonName}](!maddstatus ${tokenTargetData.tokenId}@@@${choice}${rankQuery})</span>`;
    }

    printRemoveStatusDetails(statusData, tokenTargetData) {
        let rank = statusData.rank > 0 ? `<span class="sheet-wuxCardRank">${statusData.rank}</span>` : "";
        let subject = statusData.subject != "" ? ` (${statusData.subject})` : "";
        let output = `<div class="sheet-wuxCardEntry">`;
        output += `<div class="sheet-wuxCardEntryHead"><span class="sheet-wuxCardName">${statusData.title}${subject}${rank}</span>${this.removeButton(tokenTargetData, statusData.name)}</div>`;
        let description = WuxDef.GetDescription(statusData.name);
        if (description != "") {
            output += `<div class="sheet-wuxCardDesc">${description.trim().replace(/\n/g, "<br />")}</div>`;
        }
        return `${output}</div>`;
    }

    removeButton(tokenTargetData, statusName) {
        let message = `mremstatus ${tokenTargetData.tokenId}@@@${statusName}`;
        return `<span class="sheet-wuxCardRemove">[Remove](!${message})</span>`;
    }
}
class StatusHandlerStatusData {
    constructor(statusEffects) {
        this.createEmpty();
        if (statusEffects != undefined) {
            this.importStatusEffects(statusEffects);
        }
    }

    createEmpty() {
        this.name = "";
        this.title = "";
        this.subGroup = "";
        this.rank = 0;
        this.subject = "";
    }

    importStatusEffects(json) {
        this.name = json.name != undefined ? json.name : "";
        this.title = json.title != undefined ? json.title : "";
        this.subGroup = json.subGroup != undefined ? json.subGroup : "";
        this.rank = json.rank != undefined ? parseInt(json.rank) : 0;
        this.subject = json.subject != undefined ? json.subject : "";
    }
    
    printStatusTitle() {
        Debug.Log(`[StatusHandlerStatusData] printStatusTitle: ${this.title} - Rank: ${this.rank}`);
        if (this.rank > 0 && this.subject != "") {
            return `${this.title}[${this.rank}/${this.subject}]`;
        } else if (this.subject != "") {
            return `${this.title} [${this.subject}]`;
        }
        else if (this.rank > 0) {
            return `${this.title}[${this.rank}]`;
        }
        return this.title;
    }
}

class CombatDetails {
    constructor(json) {
        this.createEmpty();
        if (json != undefined) {
            this.importJson(json);
        }
    }

    createEmpty() {
        this.displayStyle = "";
        this.displayName = "";
        this.affinity = "";
        this.cr = 0;
        this.job = "";
        this.jobDefenses = "";
        this.defenses = new CombatDetailsDefenses();
        this.surges = 2;
        this.maxsurges = 2;
        this.vitality = 1;
        this.maxvitality = 1;
        this.healvalue = 0;
        this.damageResist = 0;
        this.burnResist = 0;
        this.coldResist = 0;
        this.energyResist = 0;
        this.forceResist = 0;
        this.piercingResist = 0;
        this.psycheResist = 0;
        this.mvSpeed = 0;
        this.dashSpeed = 0;
        this.weaponDamage = "";
        this.en = 0;
    }

    importJson(json) {
        this.displayStyle = json.displayStyle != undefined ? json.displayStyle : "";
        this.displayName = json.displayName != undefined ? json.displayName : "";
        this.affinity = json.affinity != undefined ? json.affinity : "";
        this.cr = json.cr != undefined ? json.cr : 1;
        this.job = json.job != undefined ? json.job : "";
        this.jobDefenses = json.jobDefenses != undefined ? json.jobDefenses : "";
        if (json.defenses != undefined) {
            try {
                this.defenses.importJson(json.defenses);
            }
            catch {
                Debug.LogError(`[CombatDetails] Unable to parse Defenses JSON: ${json.defenses}`);
                this.defenses = new CombatDetailsDefenses();
            }
        }
        this.surges = json.surges != undefined ? json.surges : 2;
        this.maxsurges = json.maxsurges != undefined ? json.maxsurges : 2;
        this.vitality = json.vitality != undefined ? json.vitality : 1;
        this.maxvitality = json.maxvitality != undefined ? json.maxvitality : 1;
        this.healvalue = json.healvalue;
        this.damageResist = json.damageResist != undefined ? json.damageResist : 0;
        this.burnResist = json.burnResist != undefined ? json.burnResist : 0;
        this.coldResist = json.coldResist != undefined ? json.coldResist : 0;
        this.energyResist = json.energyResist != undefined ? json.energyResist : 0;
        this.forceResist = json.forceResist != undefined ? json.forceResist : 0;
        this.piercingResist = json.piercingResist != undefined ? json.piercingResist : 0;
        this.psycheResist = json.psycheResist != undefined ? json.psycheResist : 0;
        this.mvSpeed = json.mvSpeed;
        this.dashSpeed = json.dashSpeed;
        this.weaponDamage = json.weaponDamage != undefined ? json.weaponDamage : "Force";
        this.en = json.en != undefined ? json.en : 0;
    }

    printTooltip() {
        let output = `${this.displayName} [CR${this.cr}] ${this.affinity == 0 ? "" : ` ${this.affinity}`} ${this.job}`;
        if (this.displayStyle == "Defenses") {
            // Out of a conflict (!ttooltip on an unprepped token): defenses only, no Qi or resources.
            output += ` =========================== `;
            output += this.defenses.printDefenses(this.cr);
            return output;
        }
        output += `\nQi:${this.en}`;
        output += ` =========================== `;
        output += `${this.defenses.printDefenses(this.cr)} - `;
        switch (this.displayStyle) {
            case "Battle":
                // Only worth showing to those with Vitality to spare, mostly bosses.
                if ((parseInt(this.maxvitality) || 0) >= 2) {
                    output += `${this.printVitality()}.`;
                }
                output += this.printSurges();
                output += ` Regen:${this.healvalue}`;
                output += `;.Mv:${this.mvSpeed}`;
                output += `;.Dash:${this.dashSpeed}`;
                output += this.printResistances();
                
                break;
            case "Social":
                output += this.printSurges();
                output += this.printResistances();
                break;
        }
        return output;
    }
    // !mcheckstatus: what printTooltip shows, laid out as a header and labeled rows.
    printStatCard(displayName) {
        let summary = [`CR ${this.cr}`, this.affinity == 0 ? "" : this.affinity, this.job]
            .filter(part => part).join(" · ");
        let output = `<div class="sheet-wuxOptHeader"><span class="sheet-wuxOptTitle">${displayName}</span><span class="sheet-wuxOptPhase">${summary}</span></div>`;
        output += this.printCardRow("Defenses", this.defenses.printCardStats(["Evasion", "Brace", "Warding"]));
        output += this.printCardRow("Senses", this.defenses.printCardStats(["Resolve", "Insight", "Logic"]));
        // Out of a conflict (an unprepped token): defenses only, as in the tooltip.
        if (this.displayStyle != "Battle" && this.displayStyle != "Social") {
            return output;
        }
        let pools = [this.printCardStat("Qi", this.en)];
        if (this.displayStyle == "Battle" && (parseInt(this.maxvitality) || 0) >= 2) {
            pools.push(this.printCardStat("Vitality", Format.PrintIcons(this.vitality, this.maxvitality, `♥`, `♡`)));
        }
        pools.push(this.printCardStat("Surges", Format.PrintIcons(this.surges, this.maxsurges, `⛊`, `⛉`)));
        output += this.printCardRow("Pools", pools.join(""));
        if (this.displayStyle == "Battle") {
            output += this.printCardRow("Battle", this.printCardStat("Regen", this.healvalue) +
                this.printCardStat("Move", this.mvSpeed) + this.printCardStat("Dash", this.dashSpeed));
        }
        let resistances = this.getResistanceList()
            .map(([name, value]) => this.printCardStat(name, value))
            .join("");
        output += this.printCardRow("Resist", resistances == "" ? "None" : resistances);
        return output;
    }
    printCardRow(label, content) {
        if (content == "") {
            return "";
        }
        return `<div class="sheet-wuxOptRow"><span class="sheet-wuxOptLabel">${label}</span><span class="sheet-wuxOptButtons">${content}</span></div>`;
    }
    printCardStat(name, value) {
        return `<span class="sheet-wuxCardStat">${name} <b>${value}</b></span> `;
    }
    printVitality() {
        return `Vit:${Format.PrintIcons(this.vitality, this.maxvitality, `♥`, `♡`)}`;
    }
    printSurges() {
        return `Surges:${Format.PrintIcons(this.surges, this.maxsurges, `⛊`, `⛉`)}`;
    }
    // Only the non-zero ones; a missing value (older combat details) counts as 0.
    getResistanceList() {
        return [["Damage", this.damageResist], ["Burn", this.burnResist], ["Cold", this.coldResist],
            ["Energy", this.energyResist], ["Force", this.forceResist], ["Piercing", this.piercingResist],
            ["Psyche", this.psycheResist]]
            .filter(([name, value]) => (parseInt(value) || 0) != 0);
    }
    printResistances() {
        let resistances = this.getResistanceList()
            .map(([name, value]) => `;.${name}:${value}`)
            .join("");
        return ` Resistances-${resistances == "" ? "None" : resistances}`;
    }
}

class CombatDetailsDefenses {
    constructor(json) {
        this.createEmpty();
        if (json != undefined) {
            this.importJson(json);
        }
    }

    createEmpty() {
        this.brace = 0;
        this.warding = 0;
        this.reflex = 0;
        this.evasion = 0;
        this.resolve = 0;
        this.insight = 0;
        this.logic = 0;
    }

    importJson(json) {
        this.brace = json.brace != undefined ? json.brace : 0;
        this.warding = json.warding != undefined ? json.warding : 0;
        this.reflex = json.reflex != undefined ? json.reflex : 0;
        this.evasion = json.evasion != undefined ? json.evasion : 0;
        this.resolve = json.resolve != undefined ? json.resolve : 0;
        this.insight = json.insight != undefined ? json.insight : 0;
        this.logic = json.logic != undefined ? json.logic : 0;
    }
    
    calculateAverageDefense(cr) {
        return 11 + cr; // 11 = 7 (base) + 2 (job) + 2 (attribute)
    }
    
    calculateAverageEvasion(cr) {
        return 9 + cr; // 9 = 5 (base) + 2 (job) + 2 (attribute)
    }
    
    printDefenses() {
        let defParts = [];
        if (this.evasion != 0) defParts.push(`${WuxDef.GetAbbreviation("Def_Evasion")}${this.evasion}`);
        if (this.brace != 0) defParts.push(`${WuxDef.GetAbbreviation("Def_Brace")}${this.brace}`);
        if (this.warding != 0) defParts.push(`${WuxDef.GetAbbreviation("Def_Warding")}${this.warding}`);
        if (this.reflex != 0) defParts.push(`${WuxDef.GetAbbreviation("Def_Reflex")}${this.reflex}`);
        let output = defParts.length > 0 ? `Defs:${defParts.join(";.")}` : "";
        
        let senseParts = [];
        if (this.resolve != 0) senseParts.push(`${WuxDef.GetAbbreviation("Def_Resolve")}${this.resolve}`);
        if (this.insight != 0) senseParts.push(`${WuxDef.GetAbbreviation("Def_Insight")}${this.insight}`);
        if (this.logic != 0) senseParts.push(`${WuxDef.GetAbbreviation("Def_Logic")}${this.logic}`);
        if (senseParts.length > 0) {
            output += ` Sens:${senseParts.join(";.")}`;
        }

        return output;
    }

    // The named defenses (those that aren't zero) as card stats, under their full titles.
    printCardStats(defenseNames) {
        return defenseNames
            .filter(name => this[name.toLowerCase()] != 0)
            .map(name => `<span class="sheet-wuxCardStat">${WuxDef.GetTitle(`Def_${name}`)} <b>${this[name.toLowerCase()]}</b></span> `)
            .join("");
    }
    
}

class CombatDetailsHandler {
    constructor(attributeHandler) {
        if (attributeHandler == undefined) {
            return;
        }
        this.combatDetailsVar = WuxDef.GetVariable("CombatDetails");
        attributeHandler.addMod([this.combatDetailsVar]);
        this.combatDetails = new CombatDetails();
    }
    
    getCr() {
        return this.combatDetails.cr;
    }
    getSurge() {
        return this.combatDetails.surges;
    }
    getVitality() {
        return this.combatDetails.vitality;
    }
    getRegenValue() {
        return this.combatDetails.healvalue;
    }
    getWeaponDamage() {
        return this.combatDetails.weaponDamage;
    }
    getQi() {
        return this.combatDetails.en;
    }
    getResistance(resistance) {
        switch (resistance) {
            case "Burn":
                return this.combatDetails.burnResist + this.combatDetails.damageResist;
            case "Cold":
                return this.combatDetails.coldResist + this.combatDetails.damageResist;
            case "Energy":
                return this.combatDetails.energyResist + this.combatDetails.damageResist;
            case "Force":
                return this.combatDetails.forceResist + this.combatDetails.damageResist;
            case "Piercing":
                return this.combatDetails.piercingResist + this.combatDetails.damageResist;
            case "Psyche":
                return this.combatDetails.psycheResist + this.combatDetails.damageResist;
            default:
                return 0;
        }
    }
    
    getDefense(defense) {
        switch (defense) {
            case "Brace":
                return this.combatDetails.defenses.brace;
            case "Evasion":
                return this.combatDetails.defenses.evasion;
            case "Reflex":
                return this.combatDetails.defenses.reflex;
            case "Warding":
                return this.combatDetails.defenses.warding;
            case "Insight":
                return this.combatDetails.defenses.insight;
            case "Resolve":
                return this.combatDetails.defenses.resolve;
            case "Logic":
                return this.combatDetails.defenses.logic;
            default:
                return 0;
        }
    }
    

    printTooltip(attrHandler, displayname) {
        this.setData(attrHandler);
        this.combatDetails.displayName = displayname;
        return this.combatDetails.printTooltip();
    }
    
    hasDisplayStyle() {
        return this.combatDetails.displayStyle != "";
    }

    onUpdateDisplayStyle(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.displayStyle = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateDisplayName(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.displayName = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateAffinity(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.affinity = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateCR(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.cr = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateJob(attrHandler, jobName) {
        this.setData(attrHandler);
        let jobCatDef = WuxDef.Get("Job");
        let jobDefinitionName = `${jobCatDef.abbreviation}_${jobName}`;
        let jobDef = WuxDef.Get(jobDefinitionName);

        this.combatDetails.job = jobDef.title;
        this.combatDetails.jobDefenses = jobDef.defenses;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }
    
    onUpdateDefenses(attrHandler, brace, warding, reflex, evasion, resolve, logic, insight) {
        this.setData(attrHandler);
        this.combatDetails.defenses.brace = brace;
        this.combatDetails.defenses.warding = warding;
        this.combatDetails.defenses.reflex = reflex;
        this.combatDetails.defenses.evasion = evasion;
        this.combatDetails.defenses.resolve = resolve;
        this.combatDetails.defenses.insight = insight;
        this.combatDetails.defenses.logic = logic;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateHealValue(attrHandler, healValue) {
        this.setData(attrHandler);
        this.combatDetails.healvalue = healValue;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }
    
    onUpdateResistanceValues(attrHandler, damage, burn, cold, energy, force, piercing, psyche) {
        this.setData(attrHandler);
        this.combatDetails.damageResist = damage;
        this.combatDetails.burnResist = burn;
        this.combatDetails.coldResist = cold;
        this.combatDetails.energyResist = energy;
        this.combatDetails.forceResist = force;
        this.combatDetails.piercingResist = piercing;
        this.combatDetails.psycheResist = psyche;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateMoveSpeedValue(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.mvSpeed = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateDashSpeedValue(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.dashSpeed = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateSurges(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.surges = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateMaxSurges(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.maxsurges = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateVitality(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.vitality = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateMaxVitality(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.maxvitality = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }
    
    onUpdateWeaponDamageType(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.weaponDamage = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }

    onUpdateQi(attrHandler, value) {
        this.setData(attrHandler);
        this.combatDetails.en = value;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }
    
    onUpdateNoteStats(attrHandler, tokenNoteReference) {
        this.setData(attrHandler);
        this.combatDetails.surges = tokenNoteReference.surges.current;
        this.combatDetails.maxsurges = tokenNoteReference.surges.max;
        this.combatDetails.vitality = tokenNoteReference.vitality.current;
        this.combatDetails.maxvitality = tokenNoteReference.vitality.max;
        attrHandler.addUpdate(this.combatDetailsVar, JSON.stringify(this.combatDetails));
    }
    
    // A real character's Surge and Vitality, current and max, straight from the sheet's own
    // attributes rather than the copy in this JSON (which only sheet workers and the API keep up).
    setResourcesFromSheet(attrHandler) {
        let surgeVar = WuxDef.GetVariable("Surge");
        let vitalityVar = WuxDef.GetVariable("Cmb_Vitality");
        this.combatDetails.surges = attrHandler.parseInt(surgeVar, 0, false);
        this.combatDetails.maxsurges = attrHandler.parseInt(surgeVar, 0, true);
        this.combatDetails.vitality = attrHandler.parseInt(vitalityVar, 0, false);
        this.combatDetails.maxvitality = attrHandler.parseInt(vitalityVar, 0, true);
    }

    setData(attrHandler) {
        if (this.combatDetails.cr == 0 && attrHandler != undefined) {
            this.combatDetails.importJson(attrHandler.parseJSON(this.combatDetailsVar));
        }
    }
    // Real characters' Surge and Vitality come from their sheet instead (setResourcesFromSheet), so
    // includeResources is false for them; the note only holds these for generic NPC tokens, which
    // share one sheet between many tokens.
    setDataFromTokenNote(tokenNote, includeResources) {
        if (includeResources !== false && tokenNote.surges != undefined) {
            this.combatDetails.surges = tokenNote.surges.current;
            this.combatDetails.maxsurges = tokenNote.surges.max;
        }
        if (includeResources !== false && tokenNote.vitality != undefined) {
            this.combatDetails.vitality = tokenNote.vitality.current;
            this.combatDetails.maxvitality = tokenNote.vitality.max;
        }
        // Structure tokens (TechniqueCreateStructureResolver, WAPI-Combat.js)
        // have no linked character, so these live purely on the token note
        // instead - undefined (TokenNoteReference's own default) for every
        // ordinary character-linked token, so this never overrides their
        // real CombatDetails attribute values.
        if (tokenNote.defenses != undefined) {
            this.combatDetails.defenses = new CombatDetailsDefenses(tokenNote.defenses);
        }
        if (tokenNote.damageResist != undefined) {
            this.combatDetails.damageResist = tokenNote.damageResist;
        }
        if (tokenNote.displayStyle != undefined) {
            this.combatDetails.displayStyle = tokenNote.displayStyle;
        }
        if (tokenNote.displayName != undefined) {
            this.combatDetails.displayName = tokenNote.displayName;
        }
    }
}

class AttributeHandler {
    constructor(mods) {
        if (Array.isArray(mods)) {
            this.mods = mods;
        } else {
            this.mods = [];
            if (mods != undefined) {
                this.mods.push(mods);
            }
        }
        this.current = {};
        this.update = {};
        this.getCallbacks = [];
        this.finishCallbacks = [];
    }

    addMod(mods) {
        if (Array.isArray(mods)) {
            this.mods = this.mods.concat(mods);
        } else {
            this.mods.push(mods);
        }
    }

    addFormulaMods(definition, printLog) {
        if (printLog) {
            Debug.Log(`Adding formula mods for ${definition.name}`);
        }
        this.addMod(definition.formula.getAttributes());
    }

    addUpdate(attr, value) {
        // A definition without a variable has nowhere to be stored (see parseInt).
        if (attr === "") {
            return;
        }
        if (value == undefined) {
            Debug.LogError(`[AttributeHandler][addUpdate] Tried to add undefined value for ${attr}. This is not allowed.`);
            return;
        }
        this.update[attr] = value;
    }

    addGetAttrCallback(callback) {
        this.getCallbacks.push(callback);
    }

    addFinishCallback(callback) {
        this.finishCallbacks.push(callback);
    }

    run() {
    }

    getCurrentValue(fieldName) {
        return this.current[fieldName];
    }

    getUpdateValue(fieldName) {
        return this.update[fieldName];
    }

    validateDefaultValue(defaultValue, newDefaultValue) {
        if (defaultValue == undefined) {
            return newDefaultValue;
        }
        return defaultValue;
    }

    parseString(fieldName, defaultValue) {
        defaultValue = this.validateDefaultValue(defaultValue, "");
        let output = this.databaseParseString(fieldName);
        if (output == undefined || output == "") {
            output = defaultValue;
        }
        return output;
    }

    databaseParseString(fieldName) {
        if (this.update[fieldName] != undefined) {
            return this.getUpdateValue(fieldName);
        } else if (this.current[fieldName] != undefined) {
            return this.getCurrentValue(fieldName);
        }
        return undefined;
    }

    parseInt(fieldName, defaultValue) {
        defaultValue = this.validateDefaultValue(defaultValue, 0);
        // A one-attribute skill's formula names a blank second attribute ("Attr_BOD%"). A sheet can
        // have a value stored under the blank name, which used to count as that attribute.
        if (fieldName === "") {
            return defaultValue;
        }
        let output = this.databaseParseInt(fieldName);
        if (output == undefined || isNaN(output) || output == "") {
            output = defaultValue;
        }
        return output;
    }

    databaseParseInt(fieldName) {
        if (this.update[fieldName] != undefined) {
            return parseInt(this.getUpdateValue(fieldName));
        } else if (this.current[fieldName] != undefined) {
            return parseInt(this.getCurrentValue(fieldName));
        }
        return undefined;
    }

    parseFloat(fieldName, defaultValue) {
        defaultValue = this.validateDefaultValue(defaultValue, 0);
        let output = this.databaseParseFloat(fieldName);
        if (output == undefined || isNaN(output) || output == "") {
            output = defaultValue;
        }
        return output;
    }

    databaseParseFloat(fieldName) {
        if (this.update[fieldName] != undefined) {
            return parseFloat(this.getUpdateValue(fieldName));
        } else if (this.current[fieldName] != undefined) {
            return parseFloat(this.getCurrentValue(fieldName));
        }
        return undefined;
    }

    parseJSON(fieldName, defaultValue) {
        defaultValue = this.validateDefaultValue(defaultValue, "");
        let output = this.databaseParseJSON(fieldName);
        if (output == undefined || output == "") {
            output = defaultValue;
        }
        return output;
    }

    databaseParseJSON(fieldName) {
        if (this.update[fieldName] != undefined && this.update[fieldName] != "") {
            try {
                return JSON.parse(this.getUpdateValue(fieldName));
            }
            catch {
                return undefined;
            }
        } else if (this.current[fieldName] != undefined && this.current[fieldName] != "") {
            try {
                return JSON.parse(this.getCurrentValue(fieldName));
            }
            catch {
                return undefined;
            }
        }
        return undefined;
    }
}

class SandboxAttributeHandler extends AttributeHandler {
    constructor(characterId, mods) {
        super(mods);
        this.characterId = characterId;
        this.attributes = {};
        this.maxCheck = false;
        // getAttrByName results for reads that fall through current/update (e.g. CombatDetails
        // parsed by refreshCombatDetails before this handler has run). Each attribute is fetched
        // from Roll20 once instead of on every read. Cleared when run() starts, so everything read
        // while the handler runs (callbacks included) is fresh.
        this.fetched = {};
    }

    fetchAttrValue(fieldName, which) {
        let key = `${fieldName}|${which}`;
        if (!this.fetched.hasOwnProperty(key)) {
            this.fetched[key] = getAttrByName(this.characterId, fieldName, which);
        }
        return this.fetched[key];
    }

    // A new handler for the same character that starts with this one's fetched values, so reads
    // made before it runs don't go back to Roll20 for attributes this handler already read.
    // TechniqueUseResolver uses it to build its write handlers from its read handlers.
    createFollowUp() {
        let followUp = new SandboxAttributeHandler(this.characterId);
        Object.assign(followUp.fetched, this.fetched);
        for (let property in this.current) {
            followUp.fetched[`${property}|current`] = this.current[property];
        }
        return followUp;
    }

    setMaxCheck(isMax) {
        if (isMax == undefined) {
            this.maxCheck = false;
        }
        this.maxCheck = isMax;
    }

    getUpdateValue(fieldName) {
        let which = this.maxCheck ? "max" : "current";
        let value = this.update[fieldName][which];
        if (value === undefined) {
            // Only the other half of this attribute has been changed so far (usually current), so
            // this half is still the stored value. Without this, reading HP's max after an HP change
            // in the same action gave NaN, read as 0, and capped the next change at 0.
            let attribute = this.attributes[fieldName];
            return attribute != undefined ? attribute.get(which) : this.fetchAttrValue(fieldName, which);
        }
        return value;
    }

    parseString(fieldName, defaultValue, isMax) {
        this.setMaxCheck(isMax);
        return super.parseString(fieldName, defaultValue);
    }

    databaseParseString(fieldName) {
        let output = super.databaseParseString(fieldName);
        if (output == undefined) {
            if (this.attributes[fieldName] != undefined) {
                return this.attributes[fieldName].get(this.maxCheck ? "max" : "current");
            }
            else {
                return this.fetchAttrValue(fieldName, this.maxCheck ? "max" : "current");
            }
        }
        return output;
    }

    parseInt(fieldName, defaultValue, isMax) {
        this.setMaxCheck(isMax);
        return super.parseInt(fieldName, defaultValue);
    }

    databaseParseInt(fieldName) {
        let output = super.databaseParseInt(fieldName);
        if (output == undefined) {
            if (this.attributes[fieldName] != undefined) {
                return parseInt(this.attributes[fieldName].get(this.maxCheck ? "max" : "current"));
            }
            else {
                Debug.Log("Trying to parse int " + fieldName + " for char id " + this.characterId);
                return parseInt(this.fetchAttrValue(fieldName, this.maxCheck ? "max" : "current"));
            }
        }
        return output;
    }

    parseFloat(fieldName, defaultValue, isMax) {
        this.setMaxCheck(isMax);
        return super.parseFloat(fieldName, defaultValue);
    }

    databaseParseFloat(fieldName) {
        let output = super.databaseParseFloat(fieldName);
        if (output == undefined) {
            if (this.attributes[fieldName] != undefined) {
                return parseFloat(this.attributes[fieldName].get(this.maxCheck ? "max" : "current"));
            }
            else {
                return parseFloat(this.fetchAttrValue(fieldName, this.maxCheck ? "max" : "current"));
            }
        }
        return output;
    }

    parseJSON(fieldName, defaultValue, isMax) {
        this.setMaxCheck(isMax);
        return super.parseJSON(fieldName, defaultValue);
    }

    databaseParseJSON(fieldName) {
        let output = super.databaseParseJSON(fieldName);
        if (output == undefined) {
            if (this.attributes[fieldName] != undefined) {
                try {
                    return JSON.parse(this.attributes[fieldName].get(this.maxCheck ? "max" : "current"));
                }
                catch {
                    return undefined;
                }
            }
            else {
                try {
                    return JSON.parse(this.fetchAttrValue(fieldName, this.maxCheck ? "max" : "current"));
                }
                catch {
                    return undefined;
                }
            }
        }
        return output;
    }

    addAttribute(attrs) {
        if (Array.isArray(attrs)) {
            for (let i = 0; i < attrs.length; i++) {
                if (!this.attributes.hasOwnProperty(attrs[i])) {
                    this.attributes[attrs[i]] = this.getCharacterAttribute(attrs[i]);
                }
            }
        } else {
            if (this.attributes.hasOwnProperty(attrs)) {
                return;
            }
            this.attributes[attrs] = this.getCharacterAttribute(attrs);
        }
    }

    getAttribute(attr) {
        if (!this.attributes.hasOwnProperty(attr)) {
            return undefined;
        }
        return this.attributes[attr];
    }

    addUpdate(attr, value, isMax, showDebug) {
        if (showDebug) {
            Debug.Log(`Adding update ${attr} with value ${value}`);
        }
        if (this.attributes[attr] == undefined) {
            this.addAttribute(attr);
        }

        if (this.update[attr] != undefined && this.update[attr] != "") {
            this.update[attr][isMax ? "max" : "current"] = value;
        } else {
            let newUpdate = {};
            newUpdate[isMax ? "max" : "current"] = value;
            super.addUpdate(attr, newUpdate);
        }
    }

    run() {
        let attributeHandler = this;
        attributeHandler.fetched = {};
        // Each attribute once, however many times it was added (refreshCombatDetails and formula
        // attributes add the same names repeatedly); skip blank names (undefined variables).
        let loaded = {};
        attributeHandler.mods.forEach((property) => {
            if (property == undefined || property === "" || loaded[property]) {
                return;
            }
            loaded[property] = true;
            attributeHandler.current[property] = attributeHandler.fetchAttrValue(property, "current");
        });
        attributeHandler.getCallbacks.forEach((callback) => {
            callback(attributeHandler);
        });
        attributeHandler.finishCallbacks.forEach((callback) => {
            callback(attributeHandler);
        });

        // set the update changes
        let attribute = {};
        let updateData = {};
        for (let property in attributeHandler.update) {
            attribute = attributeHandler.attributes[property];
            updateData = attributeHandler.update[property];
            if (attribute != undefined && updateData != undefined) {
                for (let subProperty in updateData) {
                    attribute.set(subProperty, updateData[subProperty]);
                }
            }
        }

    }

    getCharacterAttribute(attrName) {
        let returnVal = undefined;
        let chracterAttributes = findObjs({
            _characterid: this.characterId,
            _type: "attribute",
            name: attrName
        }, {caseInsensitive: true});

        if (chracterAttributes.length > 0) {
            returnVal = chracterAttributes[0];
        }

        return returnVal;
    }
}


class RepeatingSectionHandler {
    constructor(definitionId, variableSuffix) {
        this.definitionId = definitionId;
        this.definition = WuxDef.Get(definitionId);
        this.repeatingSection = this.definition.getVariable(variableSuffix);
        this.ids = [];
        this.fieldNames = [];
        this.iteratorIndex = 0;
    }

    addIds(ids) {
        if (Array.isArray(ids)) {
            this.ids = this.ids.concat(ids);
        } else {
            this.ids.push(ids);
        }
    }

    clearIds() {
        this.ids = [];
    }

    generateRowId() {
        return "";
    }

    getNextId() {
        while (this.iteratorIndex >= this.ids.length) {
            let generatedRowId = this.generateRowId();
            Debug.Log(`Adding generated row id ${generatedRowId}`)
            this.addIds(generatedRowId);
        }
        let value = this.getIdAtIndex(this.iteratorIndex);
        this.iteratorIndex++;
        return value;
    }

    removeAllIdsAfterIteratorIndex() {
        Debug.Log (`Removing ${this.ids.length - this.iteratorIndex} ids after iterator index ${this.iteratorIndex}`)
        while (this.ids.length > this.iteratorIndex) {
            this.removeId(this.ids[this.iteratorIndex]);
        }
    }
    
    getIdAtIndex(index) {
        return this.ids[index];
    }
    
    addFieldNames(fieldNames) {
        if (Array.isArray(fieldNames)) {
            this.fieldNames = this.fieldNames.concat(fieldNames);
        } else {
            this.fieldNames.push(fieldNames);
        }
    }

    iterate(callback) {
        for (let i = 0; i < this.ids.length; i++) {
            callback(this.ids[i]);
        }
    }

    getFieldName(id, fieldName) {
        return `${this.repeatingSection}_${id}_${fieldName}`;
    }

    addAttributeMods(attributeHandler, fieldNames, showDebug) {
        let repeater = this;
        
        if (fieldNames == undefined) {
            fieldNames = this.fieldNames;
        }

        if (!Array.isArray(fieldNames)) {
            fieldNames = [fieldNames];
        }
        let debugOutput = "";
        this.iterate(function (id) {
            for (let i = 0; i < fieldNames.length; i++) {
                let fieldName = repeater.getFieldName(id, fieldNames[i])
                attributeHandler.addMod(fieldName);
                if (showDebug) {
                    debugOutput += `${fieldName}, `;
                }
            }
        });
        if (showDebug) {
            Debug.Log(`Adding the following mods: ${debugOutput}`);
        }
    }

    getIdFromFieldName(fieldName) {
        return fieldName.split("_")[2];
    }

    removeId(id) {
        const index = this.ids.indexOf(id);
        if (index !== -1) {
            this.ids.splice(index, 1);
        }
    }

    removeAllIds(debugName) {
        while (this.ids.length > 0) {
            if (debugName != undefined) {
                Debug.Log(`[${debugName}] Removed ${this.ids[0]}`);
            }
            this.removeId(this.ids[0]);
        }
    }
}

class SandboxRepeatingSectionHandler extends RepeatingSectionHandler {
    
    constructor(definitionId, characterId, variableId) {
        super(definitionId, variableId);
        this.characterId = characterId;
    }

    generateUUID() {
        let a = 0, b = [];
        return function () {
            let c = (new Date()).getTime() + 0, d = c === a;
            let e, f;
            a = c;
            for (e = new Array(8), f = 7; 0 <= f; f--) {
                e[f] = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz".charAt(c % 64);
                c = Math.floor(c / 64);
            }
            c = e.join("");
            if (d) {
                for (f = 11; 0 <= f && 63 === b[f]; f--) {
                    b[f] = 0;
                }
                b[f]++;
            } else {
                for (f = 0; 12 > f; f++) {
                    b[f] = Math.floor(64 * Math.random());
                }
            }
            for (f = 0; 12 > f; f++) {
                c += "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz".charAt(b[f]);
            }
            return c;
        };
    }

    generateRowId() {
        return this.generateUUID()().replace(/_/g, "Z");
    }
    
    findRepeatingRowIdAttribute(id) {
        let chracterAttributes = findObjs({
            _characterid: this.characterId,
            _type: "attribute",
            name: id
        }, { caseInsensitive: true });

        if (chracterAttributes.length > 0) {
            return chracterAttributes[0];
        }
        return undefined;
    }
    
    removeId(id) {
        super.removeId(id);
        
        if (this.fieldNames.length == 0) {
            Debug.LogError(`[RepeatingSectionHandler][removeId] No field names to remove for ${this.repeatingSection}`);
            return;
        }
        
        for(let i = 0; i < this.fieldNames.length; i++) {
            let chracterAttribute = this.findRepeatingRowIdAttribute(this.getFieldName(id, this.fieldNames[i]));
            if (chracterAttribute != undefined) {
                chracterAttribute.remove();
            }
        }
    }
}

class WorkerBuildStat extends dbObj {
    importJson(json) {
        this.name = json.name;
        this.value = json.value;
    }

    importSheets(dataArray) {
        let i = 0;
        this.name = "" + dataArray[i];
        i++;
        this.value = "" + dataArray[i];
        i++;
    }

    createEmpty() {
        this.name = "";
        this.value = "0";
    }
}

class WorkerBuildStats extends Dictionary {

    constructor() {
        super();
    }

    getIntValue(name) {
        let stat = this.get(name);
        return stat == undefined ? 0 : isNaN(parseInt(stat.value)) ? 0 : parseInt(stat.value);
    }

    getPointsTotal() {
        if (this.keys == undefined) {
            return 0;
        }
        let points = 0;
        for (let i = 0; i < this.keys.length; i++) {
            let val = this.values[this.keys[i]];
            if (val.value == "on") {
                points++;
            } else {
                points += isNaN(parseInt(val.value)) ? 0 : parseInt(val.value);
            }
        }
        return points;
    }

    cleanValues() {
        let key = "";
        let keys = [];
        let values = {};
        for (let i = 0; i < this.keys.length; i++) {
            key = this.keys[i];
            if (parseInt(this.values[key].value) != 0) {
                keys.push(key);
                values[key] = this.values[key];
            }
        }
        this.keys = keys;
        this.values = values;
    }
}

class WorkerFormula {
    constructor(variableName, definitionName, value, multiplier) {
        this.variableName = variableName;
        this.definitionName = definitionName;
        this.value = isNaN(parseInt(value)) ? 0 : parseInt(value);
        this.multiplier = isNaN(parseInt(multiplier)) ? 1 : parseInt(multiplier);
    }
}

// ====== Formatters

var FeatureService = FeatureService || (function () {
    'use strict';

    var
        // Formatting
        // ------------------------,

        rollTemplateTraits = function (traitsDb, rtPrefix) {
            let output = "";
            for (let i = 0; i < traitsDb.length; i++) {
                output += `{{${rtPrefix}${i}=${traitsDb[i].name}}} {{${rtPrefix}${i}Desc=${traitsDb[i].description}}} `;
            }
            return output;
        },

        getDamageString = function (feature) {

            let output = "";

            if (feature.dVal != "" && feature.dVal > 0) {
                output += feature.dVal + "d" + feature.dType;
            }
            if (feature.dBonus != "" && feature.dBonus != undefined) {
                let elements = feature.dBonus.split(";");
                for (let i = 0; i < elements.length; i++) {
                    output += `+${elements[i]}`;
                }
            }
            if (feature.damageType != "") {
                output += ` ${feature.damageType}`;
            }
            if (feature.element != undefined && feature.element != "") {
                output += ` [${feature.element}]`;
            }

            return output;
        },

        getPrerequisiteString = function () {
            return "";
        },

        // Technique Effects
        // ------------------------,

        getActionEffects = function (effects) {
            let actionEffectsObj = getActionEffectObj();

            if (effects != undefined && effects != "") {
                let keywordsSplit = effects.split(";");

                for (let i = 0; i < keywordsSplit.length; i++) {
                    parseActionEffect(actionEffectsObj, keywordsSplit[i]);
                }

            }

            return actionEffectsObj;
        },

        parseActionEffect = function (actionEffectsObj, actionEffect) {
            let data = actionEffect.split(":");
            let action = data[0];
            let effect = data[1];

            let targetSelf = false;
            if (action.includes("*")) {
                targetSelf = true;
                action = action.replace("*", "");
            }

            setActionEffectData(actionEffectsObj, action, effect, targetSelf);
        },

        setActionEffectData = function (actionEffectsObj, action, effect, targetSelf) {
            switch (action) {
                case "S":
                    actionEffectsObj.addState(effect, targetSelf);
                    break;
                case "C":
                    actionEffectsObj.addCondition(effect, targetSelf);
                    break;
                case "R":
                    actionEffectsObj.addRemoval(effect, targetSelf);
                    break;
                case "SR":
                    actionEffectsObj.addStatusRemoval(effect, targetSelf);
                    break;
                case "H":
                    actionEffectsObj.addHeal(effect, targetSelf);
                    break;
                case "T":
                    actionEffectsObj.addTempHeal(effect, targetSelf);
                    break;
                case "K":
                    actionEffectsObj.addEnergyRecovery(effect, targetSelf);
                    break;
            }
        },

        getActionEffectObj = function () {
            return {
                states: [],
                conditions: [],
                removals: [],
                statusRemovals: [],
                heals: [],
                tempHeals: [],
                kiRecoveries: [],

                createTargetData: function (name, targetSelf) {
                    return {name: name, targetSelf: targetSelf};
                },

                addState: function (name, targetSelf) {
                    this.states.push(this.createTargetData(name, targetSelf));
                },

                addCondition: function (name, targetSelf) {
                    this.conditions.push(this.createTargetData(name, targetSelf));
                },

                addRemoval: function (name, targetSelf) {
                    this.removals.push(this.createTargetData(name, targetSelf));
                },

                addStatusRemoval: function (name, targetSelf) {
                    this.statusRemovals.push(this.createTargetData(name, targetSelf));
                },

                addHeal: function (name, targetSelf) {
                    this.heals.push(this.createTargetData(name, targetSelf));
                },

                addTempHeal: function (name, targetSelf) {
                    this.tempHeals.push(this.createTargetData(name, targetSelf));
                },

                addEnergyRecovery: function (name, targetSelf) {
                    this.kiRecoveries.push(this.createTargetData(name, targetSelf));
                }
            };
        }

    ;
    return {
        RollTemplateTraits: rollTemplateTraits,
        GetDamageString: getDamageString,
        GetPrerequisiteString: getPrerequisiteString,
        GetActionEffects: getActionEffects
    };

}());

var Format = Format || (function () {
    'use strict';

    let toCamelCase = function (inputString) {

            if (inputString == "" || inputString == undefined) {
                return inputString;
            }

            // Split the input string by spaces and iterate through the words
            let words = inputString.split(' ');
            words[0] = words[0][0].toLowerCase() + words[0].slice(1);
            for (let i = 1; i < words.length; i++) {
                if (words[i].length > 0) {
                    // Capitalize the first letter of each word (except the first word)
                    words[i] = words[i][0].toUpperCase() + words[i].slice(1);
                }
            }

            return words.join('');
        },

        toUpperCamelCase = function (inputString) {

            if (inputString == "" || inputString == undefined) {
                return inputString;
            }

            // Split the input string by spaces and iterate through the words
            let words = inputString.split(" ");

            for (let i = 0; i < words.length; i++) {
                // Capitalize the first letter of each word 
                words[i] = words[i][0].toUpperCase() + words[i].slice(1);
            }

            return words.join('');
        },

        toFieldName = function (inputString) {
            return inputString.toLowerCase().replace(/ /g, "_");
        },

        romanize = function (num) {
            if (isNaN(num))
                return NaN;
            let digits = String(+num).split(""),
                key = ["", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM",
                    "", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC",
                    "", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
            let roman = "",
                i = 3;
            while (i--)
                roman = (key[+digits.pop() + (i * 10)] || "") + roman;
            return Array(+digits.join("") + 1).join("M") + roman;
        },

        numberToWord = function (num) {
            const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six"];
    
            if (Number.isInteger(num) && num >= 0 && num <= 6) {
                return words[num];
            } else {
                return num;
            }
        },
        
        getDefinitionName = function (baseDefinitionName, definitionName) {
            if (baseDefinitionName == undefined || baseDefinitionName == "") {
                return definitionName;
            }
            return `${WuxDef.GetAbbreviation(baseDefinitionName)}_${definitionName}`;

        },

        getLevelPrerequisites = function (tier) {
        switch (tier) {
            case 1:
                return 0;
            case 2:
                return 4;
            case 3:
                return 9;
            case 4:
                return 15;
            case 5:
                return 22;
            case 6:
                return 30;
            case 7:
                return 39;
            case 8:
                return 49;
            case 9:
                return 60;
            default:
                return 0;
        }
    },

        printIcons = function(current, max, filledIcon, emptyIcon) {
            let output = "";
            if (max == 0) {
                output += emptyIcon;
            }
            else {
                for (let i = 0; i < max; i++) {
                    output += i < current ? filledIcon : emptyIcon;
                }
            }
            return output;
        },

        // Array Formatting
        // ------------------------

        stringToArray = function (string, delimeter) {
            if (string == "" || string == undefined) {
                return [];
            }

            if (delimeter == undefined) {
                delimeter = ";";
            }
            let arr = string.split(delimeter);
            for (let i = 0; i < arr.length; i++) {
                arr[i] = arr[i].trim();
            }
            return arr;
        },

        arrayToString = function (array, delimeter) {
            if (delimeter == undefined) {
                delimeter = ", ";
            }
            let output = "";
            _.each(array, function (obj) {
                if (output != "") {
                    output += delimeter;
                }
                output += obj;
            });
            return output;
        },

        sortArrayDecrementing = function (array) {
            array.sort();
            array.reverse();
            return array;
        },

        // Chat Formatting
        // ------------------------

        showTooltip = function (message, tooltip) {
            return `[${message}](#" class="showtip" title="${sanitizeSheetRoll(tooltip)})`;
        },


        // Chat Formatting
        // ------------------------

        sanitizeMacroJSON = function (macro) {
            macro = macro.replace(/"/g, "%#");
            macro = macro.replace(/\{/gi, "&#123;");
            macro = macro.replace(/\}/gi, "&#125;");
            return macro;
        },

        parseMacroJSON = function (macro) {
            macro = macro.replace(/%#/g, '"');
            return JSON.parse(macro);
        },

        sanitizeMacroRollTemplate = function (roll) {
            let sheetRoll = roll;
            sheetRoll = sheetRoll.replace(/\{/gi, "&#123;");
            sheetRoll = sheetRoll.replace(/}/gi, "&#125;");
            return sheetRoll;
        },

        sanitizeSheetRoll = function (roll) {
            let sheetRoll = roll;
            sheetRoll = sheetRoll.replace(/%/g, "&#37;");
            sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
            sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
            sheetRoll = sheetRoll.replace(/</g, "&#60;");
            sheetRoll = sheetRoll.replace(/>/g, "&#62;");
            sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
            sheetRoll = sheetRoll.replace(/@/g, "&#64;");
            sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
            sheetRoll = sheetRoll.replace(/]/g, "&#93;");
            sheetRoll = sheetRoll.replace(/\n/g, "<br />");
            return sheetRoll;
        },

        sanitizeSheetRollAction = function (roll) {
            let sheetRoll = roll;
            sheetRoll = sheetRoll.replace(/%/g, "&#37;");
            sheetRoll = sheetRoll.replace(/\(/g, "&#40;");
            sheetRoll = sheetRoll.replace(/\)/g, "&#41;");
            sheetRoll = sheetRoll.replace(/\*/g, "&#42;");
            sheetRoll = sheetRoll.replace(/:/g, "");
            sheetRoll = sheetRoll.replace(/\?/g, "&#63;");
            sheetRoll = sheetRoll.replace(/@/g, "&#64;");
            sheetRoll = sheetRoll.replace(/\[/g, "&#91;");
            sheetRoll = sheetRoll.replace(/]/g, "&#93;");
            sheetRoll = sheetRoll.replace(/\n/g, "&&");
            return sheetRoll;
        },

        indefiniteArticle = function (word) {
            if (!word) return "a";
            const vowelSoundExceptions = ["hour", "heir", "honest", "honor", "herb"];
            const consonantSoundExceptions = ["uni", "use", "eu", "ewe", "one", "once"];
            let lower = word.toLowerCase();
            for (let ex of vowelSoundExceptions) {
                if (lower.startsWith(ex)) return "an";
            }
            for (let ex of consonantSoundExceptions) {
                if (lower.startsWith(ex)) return "a";
            }
            return /^[aeiou]/i.test(word) ? "an" : "a";
        },

        // Buckets a value against an average into the Stat Summary's evaluation scale:
        // -2 greatly below, -1 below, 0 average, then four steps above: 1 at aboveThreshold,
        // 3 at greatThreshold, 2 halfway between them and 4 as far again past great.
        // A skill (1/3) goes up one step per point.
        // aboveThreshold/greatThreshold default to 2/4 (Attributes/Defenses/Skills); pass explicit
        // values for stats with their own thresholds (e.g. Armor uses CR/CR*2).
        // Pass allowBelowAverage = false to clamp negative results to 0 (e.g. Skills should never read as below average).
        evaluateAgainstAverage = function (value, average, allowBelowAverage, aboveThreshold, greatThreshold) {
            if (aboveThreshold == undefined) {
                aboveThreshold = 1;
            }
            if (greatThreshold == undefined) {
                greatThreshold = 3;
            }
            let diff = value - average;
            let evaluation;
            if (diff <= -greatThreshold) {
                evaluation = -2;
            } else if (diff <= -aboveThreshold) {
                evaluation = -1;
            } else if (diff >= aboveThreshold) {
                let halfStep = (greatThreshold - aboveThreshold) / 2;
                evaluation = halfStep > 0 ? Math.min(4, 1 + Math.floor((diff - aboveThreshold) / halfStep)) : 4;
            } else {
                evaluation = 0;
            }
            if (allowBelowAverage == false && evaluation < 0) {
                evaluation = 0;
            }
            return evaluation;
        },

        // Roll20's CSS sanitizer mishandles a literal "-" inside an attribute-value selector
        // (e.g. input[value="-2"]) and silently drops chat/rolltemplate styling as a result.
        // Encode negative evaluations as "n2"/"n1" instead so the CSS never needs a minus sign.
        evaluationToAttrValue = function (evaluation) {
            return evaluation < 0 ? `n${-evaluation}` : `${evaluation}`;
        }

    ;
    return {
        ToCamelCase: toCamelCase,
        ToUpperCamelCase: toUpperCamelCase,
        ToFieldName: toFieldName,
        Romanize: romanize,
        EvaluateAgainstAverage: evaluateAgainstAverage,
        EvaluationToAttrValue: evaluationToAttrValue,
        NumberToWord: numberToWord,
        GetDefinitionName: getDefinitionName,
        GetLevelPrerequisites: getLevelPrerequisites,
        PrintIcons: printIcons,
        StringToArray: stringToArray,
        ArrayToString: arrayToString,
        SortArrayDecrementing: sortArrayDecrementing,
        ShowTooltip: showTooltip,
        SanitizeMacroJSON: sanitizeMacroJSON,
        ParseMacroJSON: parseMacroJSON,
        SanitizeMacroRollTemplate: sanitizeMacroRollTemplate,
        SanitizeSheetRoll: sanitizeSheetRoll,
        SanitizeSheetRollAction: sanitizeSheetRollAction,
        IndefiniteArticle: indefiniteArticle
    };
}());

var RowId = RowId || (function () {
    'use strict';

    let buildId = function (sectionName, currentID, variableName) {

            if (variableName.startsWith("attr")) {
                variableName = variableName.substring(4);
            }
            return `${sectionName}${!sectionName.endsWith("_") ? "_" : ""}${currentID}${!variableName.startsWith("_") ? "_" : ""}${variableName}`;
        },
        buildIdFromArray = function (sectionName, currentID, variableNames) {
            let output = [];
            for (let i = 0; i < variableNames.length; i++) {
                output.push(buildId(sectionName, currentID, variableNames[i]));
            }
            return output;
        }

    ;
    return {
        BuildId: buildId,
        BuildIdFromArray: buildIdFromArray
    };
})();


// ====== Section Ids

function GetSectionIdName(sectionName, currentID, variableName) {

    if (variableName.startsWith("attr")) {
        variableName = variableName.substring(4);
    }

    if (currentID != "") {
        if (!variableName.startsWith("_")) {
            variableName = "_" + variableName;
        }
        if (!sectionName.endsWith("_")) {
            sectionName += "_";
        }
    }
    return sectionName + currentID + variableName;
}

function GetSectionIdNameFromArray(sectionName, currentID, variableNames) {
    let output = [];
    for (let i = 0; i < variableNames.length; i++) {
        output.push(GetSectionIdName(sectionName, currentID, variableNames[i]));
    }
    return output;
}

function GetFieldNameAttribute(fieldName) {
    if (fieldName.indexOf("_") >= 0) {
        fieldName = fieldName.match(/_([^_]*)$/)[1];
    }
    if (fieldName.indexOf("-") >= 0) {
        fieldName = fieldName.match(/-(?!.*-)(.*)$/)[1];
    }
    return fieldName;
}

function GetRepeatingSectionFromFieldName(fieldName) {
    if (fieldName.indexOf("_") >= 0) {
        fieldName = fieldName.substring(fieldName.indexOf("_") + 1);
        if (fieldName.indexOf("_") >= 0) {
            fieldName = "repeating_" + fieldName.substring(0, fieldName.indexOf("_"));
        }
    }
    return fieldName;
}

function GetRepeatingSectionIdFromId(id, repeatingSection) {
    let len = repeatingSection.length + 1;
    return id.substring(len, 20);
}

// ===== Generators
// =================================================

class WuxingHumanCharacterGenerator {
    constructor() {
        this.character = this.getBlankCharacter();
    }

    getBlankCharacter() {
        return {
            firstName: "",
            fullName: "",
            homeRegion: "",
            ancestry: "",
            gender: "",
            personality: "",
            motivation: ""
        };
    }
    
    generateCharacter() {
        if (this.character.ancestry == "" || this.character.ancestry == "0") {
            if (this.character.homeRegion == "" || this.character.homeRegion == "0") {
                this.generateRandomHomeRegion();
            }
            this.generateAncestryFromHomeRegion();
        }
        else if (this.character.homeRegion == "" || this.character.homeRegion == "0") {
            this.generateHomeRegionFromAncestry();
        }
        if (this.character.gender == "" || this.character.gender == "0") {
            this.generateGender();
        }
        if (this.character.firstName == "" || this.character.fullName == "") {
            this.generateName();
        }

        if (this.character.personality == "" || this.character.personality == "0") {
            this.generateRandomPersonality();
        }
        if (this.character.motivation == "" || this.character.motivation == "0") {
            this.generateRandomMotivation();
        }
    }
    
    generateRandom(groupName) {
        let filter = WuxDef.Filter(new DatabaseFilterData("group", groupName));
        let rnd = Math.floor(Math.random() * filter.length);
        if (rnd > filter.length) {
            rnd = 0;
        }
        return filter[rnd].getTitle();
    }

    generateRandomHomeRegion() {
        this.character.homeRegion = this.generateRandom("RegionType");
    }

    generateHomeRegionFromAncestry() {
        this.character.homeRegion = WuxNames.GetRegionByAncestry(this.character.ancestry);
    }
    
    generateAncestryFromHomeRegion() {
        this.character.ancestry = WuxNames.GetAncestryByRegion(this.character.homeRegion);
    }
    
    generateGender() {
        let options = ["Male", "Female"];
        let rnd = Math.floor(Math.random() * options.length);
        if (rnd >= options.length) {
            rnd = 0;
        }
        this.character.gender = options[rnd];
    }
    
    generateName() {
        if (this.character.firstName.trim() == "") {
            this.character.firstName = WuxNames.GetName(this.character.homeRegion, this.character.gender);
        }
        if (this.character.fullName.trim() == "") {
            this.character.fullName += `${this.character.firstName} `;
            if (this.character.homeRegion == "Aridsha") {
                this.character.fullName += `${WuxNames.GetName(this.character.homeRegion, "Family")}-`;
            }
            this.character.fullName += `${WuxNames.GetName(this.character.homeRegion, "Family")}`;
        }
    }

    generateRandomPersonality() {
        this.character.personality = this.generateRandom("PersonalityType");
    }

    generateRandomMotivation() {
        this.character.motivation = this.generateRandom("MotivationType");
    }
}


// "Enough to convert" flags for XP (to levels) and PP (to bonus Training Points): "1"
// once the value reaches what one conversion needs, "0" below it. The Character page
// Advancement button reads Level Up or Spend Training Points while one is "1". Shared by the sheet (its own
// edits and conversions, WJS-Advancement.js) and the API (XP and PP awards,
// TokenTargetData.addModNoCap), since API writes don't trigger sheet workers.
var WuxConversionFlags = WuxConversionFlags || (function () {
    'use strict';

    const definitionNames = ["XP", "PP"];

    var
        isConvertible = function (definitionName) {
            return definitionNames.includes(definitionName);
        },

        // Adds the flag update for definitionName ("XP" or "PP") at value.
        write = function (attributeHandler, definitionName, value) {
            if (!isConvertible(definitionName)) {
                return;
            }
            let definition = WuxDef.Get(definitionName);
            let needed = parseInt(definition.formula.getValue()) || 0;
            let current = parseInt(value) || 0;
            attributeHandler.addUpdate(definition.getVariable("_convert"), needed > 0 && current >= needed ? "1" : "0");
        };

    return {
        IsConvertible: isConvertible,
        Write: write
    };
}());

// The bonuses only an Epic Character (Title_IsPlayer 3) can have, entered under the sheet
// type on the Origin page (CharacterBackgroundBuilder.epicBonusFields). Each field is the
// stat's own _perk bonus; WuxWorkerPerks.ClearEpicBonuses zeroes them for any other sheet.
var WuxEpicBonuses = WuxEpicBonuses || (function () {
    'use strict';

    var
        epicValue = 3,
        stats = [
            {title: "Title_EpicVitality", stat: "Cmb_Vitality"},
            {title: "Title_EpicPotency", stat: "Edge"}
        ],

        getVariables = function () {
            return stats.map(bonus => WuxDef.GetVariable(bonus.stat, WuxDef._perk));
        };

    return {
        EpicValue: epicValue,
        Stats: stats,
        GetVariables: getVariables
    };
}());

// Harmony: the three Dantian, lowest first (Rest, Food, Passion). One only counts while those
// below it are open, so a character's Harmony is how many are open in a row from the bottom.
// Saved under the old boon attributes (boon-rest, boon-savor, boon-passion).
var WuxHarmony = WuxHarmony || (function () {
    'use strict';

    var
        getDantian = function () {
            return ["Harmony_Rest", "Harmony_Food", "Harmony_Passion"].map(name => WuxDef.Get(name));
        },
        getVariables = function () {
            return getDantian().map(definition => definition.getVariable());
        },
        // "Lower Dantian (Rest)"
        getName = function (definition) {
            return `${definition.getTitle()} (${definition.abbreviation})`;
        },
        isOpen = function (value) {
            return value != undefined && value !== "" && value !== "0" && value !== 0;
        },
        // values: each Dantian's attribute value, lowest first.
        getLevel = function (values) {
            let firstClosed = values.findIndex(value => !isOpen(value));
            return firstClosed === -1 ? values.length : firstClosed;
        };

    return {
        GetDantian: getDantian,
        GetVariables: getVariables,
        GetName: getName,
        IsOpen: isOpen,
        GetLevel: getLevel
    };
}());
