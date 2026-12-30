class CharacterBackgroundBuilder {
    constructor() {
    }
    print() {
        return `${this.printBasics()}
            ${this.printOriginStats()}
            ${this.printGenerator()}`;
    }
    
    // The Origin page's Background card contents: the basics beside the backstory.
    // The Origin page's Background card. wuxBackgroundFields (WCSS-Footer.css) evens
    // out the nested flex tables: two equal columns, paired fields side by side at
    // equal widths, every field full width.
    printBackground() {
        return `<div class="wuxBackgroundFields">${WuxSheetMain.MultiRowGroup([this.backgroundBasics(), this.backgroundBackstory()],
            WuxSheetMain.Table.FlexTable, 2)}</div>`;
    }

    printBasics() {
        let definition = WuxDef.Get("Title_Background");
        let hiddenField = definition.getAttribute(WuxDef._expand);
        let header = WuxSheetMain.CollapsibleHeader(definition.getTitle(), hiddenField);
        let contents = WuxSheetMain.MultiRowGroup(
            [this.backgroundBasics(), this.backgroundBackstory()], 
            WuxSheetMain.Table.FlexTable, 2);
        return `${WuxSheetMain.Header(header)} 
        ${WuxSheetMain.HiddenAuxField(hiddenField, contents)}`;
    }

    backgroundBasics() {
        let isPlayerField = WuxSheet.PageDisplay("Origin", WuxDefinition.BuildSelect(WuxDef.Get("Title_IsPlayer"), WuxDef.GetAttribute("Title_IsPlayer"),
                WuxDef.Filter([new DatabaseFilterData("group", "IsPlayer")]), false, true))
            + WuxSheet.PageDisplay("Origin", this.epicBonusFields());

        let sheetNameField = `${WuxSheet.PageDisplay("Origin", WuxDefinition.BuildTextInput(WuxDef.Get("CharSheetName"), WuxDef.GetAttribute("CharSheetName"), undefined, true))}
                ${WuxSheet.PageDisplay("Character", WuxDefinition.BuildTextInput(WuxDef.Get("SheetName"), WuxDef.GetAttribute("SheetName"), undefined, true))}`;
        // Each name on its own full-width row: side by side they were too narrow to read.
        let nameFields = `${sheetNameField}
            ${WuxDefinition.BuildTextInput(WuxDef.Get("FullName"), WuxDef.GetAttribute("FullName"), undefined, true)}`;

        let ancestryField = WuxDefinition.BuildSelect(WuxDef.Get("Ancestry"), WuxDef.GetAttribute("Ancestry"),
            WuxDef.Filter([new DatabaseFilterData("group", "AncestryType")]), undefined, true);
        let ethnicityField = `<input type="hidden" class="wuxAncestrySelection-flag" name="${WuxDef.GetAttribute("Ancestry")}" value="0">
            <div class="wuxAncestrySelection-Human">\n${WuxDefinition.BuildSelect(WuxDef.Get("Ethnicity"), WuxDef.GetAttribute("Ethnicity"),
            WuxDef.Filter([new DatabaseFilterData("group", "RaceType")]), true, true)}\n</div>`;
        let ancestryFields = WuxSheetMain.MultiRowGroup(
            [WuxSheetMain.Table.FlexTableGroup(ancestryField), WuxSheetMain.Table.FlexTableGroup(ethnicityField, " wuxFlexTableItemGroup2")],
            WuxSheetMain.Table.FlexTable, 2);

        let affinityField = WuxDefinition.BuildSelect(WuxDef.Get("Affinity"), WuxDef.GetAttribute("AffinityAspect"),
            [WuxDef.Get("Unaspected")].concat(WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")])),
            false, true);

        let quickDescriptionField = WuxDefinition.BuildTextarea(WuxDef.Get("QuickDescription"), WuxDef.GetAttribute("QuickDescription"),
            "wuxInput wuxHeight30", undefined, true);

        return WuxSheetMain.Table.FlexTableGroup(`${isPlayerField}
        ${nameFields}
        ${ancestryFields}
        ${affinityField}
        ${quickDescriptionField}`);
    }

    // Bonus Vitality and Bonus Potency, under the sheet type, for Epic Characters only
    // (Title_IsPlayer 3). Each writes the stat's own _perk bonus; WuxWorkerPerks clears
    // them when the sheet stops being Epic (WuxEpicBonuses, WAPI-Database.js).
    epicBonusFields() {
        let fields = WuxEpicBonuses.Stats.map(bonus => WuxSheetMain.Table.FlexTableGroup(
            WuxDefinition.BuildNumberInput(WuxDef.Get(bonus.title), WuxDef.GetAttribute(bonus.stat, WuxDef._perk), "0", true)));
        return `<input type="hidden" class="wuxIsPlayerSelection-flag" name="${WuxDef.GetAttribute("Title_IsPlayer")}" value="0">
            <div class="wuxIsPlayerSelection-Epic">${WuxSheetMain.MultiRowGroup(fields, WuxSheetMain.Table.FlexTable, 2)}</div>`;
    }

    backgroundBackstory() {
        let titleField = WuxDefinition.BuildTextInput(WuxDef.Get("Title"), WuxDef.GetAttribute("Title"), undefined, true);
        let ageGenderFields = WuxSheetMain.MultiRowGroup([
            WuxSheetMain.Table.FlexTableGroup(WuxDefinition.BuildTextInput(WuxDef.Get("Age"), WuxDef.GetAttribute("Age"), undefined, true)),
            WuxSheetMain.Table.FlexTableGroup(WuxDefinition.BuildSelect(WuxDef.Get("Gender"), WuxDef.GetAttribute("Gender"),
                WuxDef.Filter([new DatabaseFilterData("group", "GenderType")]), true, true))
        ], WuxSheetMain.Table.FlexTable, 2);
        let homeRegionField = WuxDefinition.BuildTextInput(WuxDef.Get("HomeRegion"), WuxDef.GetAttribute("HomeRegion"), undefined, true);
        let backgroundField = WuxDefinition.BuildTextarea(WuxDef.Get("Backstory"), WuxDef.GetAttribute("Backstory"),
            "wuxInput wuxHeight150", undefined, true);
        return WuxSheetMain.Table.FlexTableGroup(`${titleField}
        ${ageGenderFields}
        ${homeRegionField}
        ${backgroundField}`);
    }
    
    printOriginStats() {
        let contents = WuxSheetMain.MultiRowGroup([this.buildAdvancementData(), WuxCharacterSheetBuilders.BuildInfluences()],
            WuxSheetMain.Table.FlexTable, 2);
        return WuxSheet.PageDisplay("Origin", contents);
    }
    
    // "2d6+4": Potency Dice and Edge.
    potencyDisplay() {
        return `${WuxSheetMain.Span(WuxDef.GetAttribute("PotencyDice"))}<span>d6+</span>${WuxSheetMain.Span(WuxDef.GetAttribute("Edge"))}`;
    }

    buildAdvancementData() {
        let contents = "";
        contents += WuxDefinition.InfoHeader(WuxDef.Get("Title_StartingData"));
        contents += WuxDefinition.BuildNumberInput(WuxDef.Get("Level"), WuxDef.GetAttribute("Level"), undefined, true);
        contents += WuxDefinition.BuildText(WuxDef.Get("CR"), WuxSheetMain.Span(WuxDef.GetAttribute("CR", WuxDef._max)), true);
        contents += WuxDefinition.BuildText(WuxDef.Get("Potency"), this.potencyDisplay(), true);
        contents += WuxDefinition.BuildTextInput(WuxDef.Get("Title_StartingJin"), WuxDef.GetAttribute("Jin"), undefined, true);

        return WuxSheetMain.Table.FlexTableGroup(contents, " wuxMinWidth300");
    }
    
    // The Background Generator as a section at the foot of the Origin page's
    // Background card: a divider, its title with Show/Hide, then the generator.
    // Same _expand attribute as printGenerator, so it starts hidden ("0") and keeps
    // each character's open/closed state.
    printGeneratorSection() {
        let definition = WuxDef.Get("Title_BackgroundGenerator");
        let hiddenField = definition.getAttribute(WuxDef._expand);
        return `<div class="wuxBackgroundGenerator">
            <div class="wuxBackgroundGeneratorHead">${WuxSheetMain.CollapsibleHeaderInverse(`<span class="wuxBackgroundGeneratorTitle">${definition.getTitle()}</span>`, hiddenField)}</div>
            ${WuxSheetMain.HiddenField(hiddenField, this.backgroundGenerator())}
        </div>`;
    }

    printGenerator() {
        let definition = WuxDef.Get("Title_BackgroundGenerator");
        let hiddenField = definition.getAttribute(WuxDef._expand);
        let header = WuxSheetMain.CollapsibleHeaderInverse(definition.getTitle(), hiddenField);
        return `${WuxSheetMain.Header(header)} 
        ${WuxSheetMain.HiddenField(hiddenField, this.backgroundGenerator())}`;
    }

    backgroundGenerator() {
        // Each field sits beside its own lock toggle on one row (wuxGeneratorFieldRow,
        // WCSS-Specialized.css), passed as these builders' own optional extraContent
        // param so it lands beside the input/select itself rather than beside the
        // whole header+input block. Locking a field is what now keeps Generate
        // Character from touching its draft value - see
        // WuxWorkerGeneral.GenerateCharacter, which reads this same "_lock" attribute
        // per field instead of the old "only regenerate if the real character
        // attribute is blank" behavior.
        let lockToggle = definition => WuxSheetMain.LockToggle(definition);

        // Title_Name/Title_FamilyName drive these two headers (and their Manual
        // buttons - see listenerOpenManualForOrigin, WuxGS-Backend.js) instead of
        // Note_GenName/Note_GenFullName's own titles, but the actual data attribute
        // (2nd arg) and lock toggle both still bind to Note_GenName/Note_GenFullName
        // as before - same "title definition != data attribute" split
        // buildAdvancementData already uses for Title_StartingJin/Jin. The Family
        // Name field now holds just the last name (not a full "First Last" string) -
        // WuxWorkerGeneral.GenerateCharacter/UseGeneration compute the real FullName
        // by joining Note_GenName + Note_GenFullName.
        let leftColumn = "";
        leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Title_Name"), WuxDef.GetAttribute("Note_GenName"), undefined, true,
            lockToggle(WuxDef.Get("Note_GenName")));
        leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Title_FamilyName"), WuxDef.GetAttribute("Note_GenFullName"), undefined, true,
            lockToggle(WuxDef.Get("Note_GenFullName")));
        // Gender/Personality/Motivation dropdowns use the exact same groups/builders as
        // their Origin-information counterparts (backgroundBackstory's Gender select,
        // WuxCharacterSheetBuilders.buildInfluences' Personality/Motivation selects) -
        // just bound to the draft Note_Gen* attributes instead of the real ones.
        leftColumn += WuxDefinition.BuildSelect(WuxDef.Get("Note_GenGender"), WuxDef.GetAttribute("Note_GenGender"),
            WuxDef.Filter([new DatabaseFilterData("group", "GenderType")]), true, true, lockToggle(WuxDef.Get("Note_GenGender")));
        leftColumn += WuxDefinition.BuildSelect(WuxDef.Get("Note_GenHomeRegion"), WuxDef.GetAttribute("Note_GenHomeRegion"),
            WuxDef.Filter([new DatabaseFilterData("group", "RegionType")]), undefined, true, lockToggle(WuxDef.Get("Note_GenHomeRegion")));
        leftColumn = WuxSheetMain.Table.FlexTableGroup(leftColumn);

        let rightColumn = "";
        let generatorDefinition = WuxDef.Get("Note_GenerateCharacter");
        let useDefinition = WuxDef.Get("Note_UseGeneration");
        let clearDefinition = WuxDef.Get("Note_ClearBackground");
        rightColumn += WuxCharacterSheetBuilders.BuildInfluenceTypeSelect(WuxDef.Get("Note_GenPersonality"), "PersonalityType",
            lockToggle(WuxDef.Get("Note_GenPersonality")));
        rightColumn += WuxCharacterSheetBuilders.BuildInfluenceTypeSelect(WuxDef.Get("Note_GenMotivation"), "MotivationType",
            lockToggle(WuxDef.Get("Note_GenMotivation")));
        // The actions as one full-width stack, Generate first and primary
        // (wuxGeneratorActions, WCSS-Footer.css "Character Creation and Advancement pages").
        rightColumn += `<div class="wuxGeneratorActions">
            ${WuxSheetMain.Button(generatorDefinition.getAttribute(), generatorDefinition.getTitle(), "wuxPageButton wuxPagePrimaryButton")}
            ${WuxSheetMain.Button(useDefinition.getAttribute(), useDefinition.getTitle(), "wuxPageButton")}
            ${WuxSheetMain.Button(clearDefinition.getAttribute(), clearDefinition.getTitle(), "wuxPageButton")}
        </div>`;
        rightColumn = WuxSheetMain.Table.FlexTableGroup(rightColumn);

        return `${WuxSheetMain.MultiRowGroup([leftColumn, rightColumn], WuxSheetMain.Table.FlexTable, 2)}`;
    }
}

class CharacterStatisticsBuilder {
    constructor() {
    }
    print() {
        return `<div class="wuxCharacterStatistics">
            ${this.printBasics()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printDefenses()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printExpandedStats()}
        </div>`;
    }
    
    printBasics() {
        let fullNameDef = WuxDef.Get("FullName");
        let levelDef = WuxDef.Get("Level");
        let jobDef = WuxDef.Get("Forme_JobSlot");
        let crDef = WuxDef.Get("CR");
        let potencyDef = WuxDef.Get("Potency");

        let filteredStats = WuxDef.Filter([new DatabaseFilterData("subGroup", "CoreResource")]);
        // Potency isn't part of the CoreResource subGroup (it's a single computed value, not a
        // current/max pool like HP/WILL/Surge/Vitality below), so it's prepended here directly
        // rather than through the filter - using its own plain attribute, since it has no _max
        // variant to read.
        let resourceContents = `<div class="wuxRow">
        ${this.printStatDisplay(potencyDef, potencyDef.abbreviation,
            `${WuxSheetMain.Span(WuxDef.GetAttribute("PotencyDice"))}<span>d6+</span>${WuxSheetMain.Span(WuxDef.GetAttribute("Edge"))}`)}
        </div>`;
        for (let definition of filteredStats) {
            resourceContents += `<div class="wuxRow">
            ${this.printStat(definition, definition.abbreviation,
                definition.getAttribute(WuxDef._max), true)}
            </div>`;
        }
        
        return `${WuxSheetMain.Header(WuxSheetMain.Span(fullNameDef.getAttribute()))}
            <div class="wuxRow">
                <span>[</span><span>${crDef.getTitle()}</span><span> </span>${WuxSheetMain.Span(crDef.getAttribute())}<span>]</span>
                <span> </span>
                <span>${levelDef.abbreviation}</span>${WuxSheetMain.Span(levelDef.getAttribute())}
                <span> </span>
                ${WuxSheetMain.Span(jobDef.getAttribute())}
            </div>
            ${resourceContents}`;
    }
    printDefenses() {
        let defenseOrder = ["Def_Brace", "Def_Resolve", "Def_Warding", "Def_Logic", "Def_Evasion", "Def_Insight"];
        let filteredStats = defenseOrder.map(name => WuxDef.Get(name));
        let contents = this.printHeader(WuxDef.GetTitle("Defense"));
        for (let definition of filteredStats) {
            let abilityScores = [];
            let defenseDefinitionNames = definition.formula.getDefinitions();
            for (let defenseDefinitionName of defenseDefinitionNames) {
                if (defenseDefinitionName == "CR") {
                    continue;
                }
                let defenseDefinition = WuxDef.Get(defenseDefinitionName);
                abilityScores.push(defenseDefinition.abbreviation);
            }
            let attributesLine = "";
            if (abilityScores.length > 0) {
                attributesLine = `(${abilityScores.join("/")})`;
            }
            
            contents += this.printStat(definition, `${definition.getTitle()} ${attributesLine}`,
                definition.getAttribute(), true);
        }
        return contents;
    }

    printExpandedStats() {
        let contents = this.printHeader(WuxDef.GetTitle("Title_Conflict"));
        contents += this.printFilteredSubGroupStats("QiStat", true);
        contents += this.printFilteredSubGroupStats("MoveStat", true);
        contents += this.printFilteredSubGroupStats("CombatStat", true);
        return contents;
    }
    printFilteredSubGroupStats(subGroupName, useEvaluation) {
        let contents = "";
        let filteredStats = WuxDef.Filter([new DatabaseFilterData("subGroup", subGroupName)]);
        for (let definition of filteredStats) {
            contents += this.printStat(definition, definition.getTitle(),
                definition.getAttribute(), useEvaluation);
        }
        return `${contents}
        `;
    }
    
    printHeader(header) {
        return WuxSheetMain.Header(header);
    }

    printSetStat(definition, title, fieldAttr, useEvaluation) {
        let valueDisplay = useEvaluation
            ? WuxSheetMain.EvaluatedSpan(fieldAttr, definition.getAttribute(WuxDef._evaluation))
            : WuxSheetMain.Span(fieldAttr);
        return `<div class="wuxFlexTableItemGroup">
            <strong>${WuxSheetMain.Button(definition.getAttribute(WuxDef._moreinfo), title, "wuxManualButton")}</strong>
            <div class="wuxCharacterStatisticsStat">
                ${valueDisplay}
            </div>
        </div>`;
    }

    printStat(definition, title, fieldAttr, useEvaluation) {
        let valueDisplay = useEvaluation
            ? WuxSheetMain.EvaluatedSpan(fieldAttr, definition.getAttribute(WuxDef._evaluation))
            : WuxSheetMain.Span(fieldAttr);
        return this.printStatDisplay(definition, title, valueDisplay);
    }

    printStatDisplay(definition, title, valueDisplay) {
        return `<div class="wuxFlexTableItemGroup">
            ${WuxSheetMain.Button(definition.getAttribute(WuxDef._moreinfo), title, "wuxManualButton")}
            <div class="wuxCharacterStatisticsStat">
                ${WuxSheetMain.Button(`${definition.getAttribute(WuxDef._moreinfo)}value`, valueDisplay, "wuxManualButton")}
            </div>
        </div>`;
    }

}

class ExtendedCharacterStatisticsBuilder extends CharacterStatisticsBuilder {

    print() {
        let leftColumn = `<div class="wuxCharacterStatistics">
            ${this.printBasics()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printAttributes()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printDefenses()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printExpandedStats()}
        </div>`;
        let rightColumn = `<div class="wuxCharacterStatistics">
            ${this.printSkills()}
            <span class="wuxRow">&nbsp;</span>
            ${this.printKnowledges()}
        </div>`;

        return WuxSheetMain.MultiRowGroup(
            [WuxSheetMain.Table.FlexTableGroup(leftColumn), WuxSheetMain.Table.FlexTableGroup(rightColumn)],
            WuxSheetMain.Table.FlexTable, 2);
    }
    
    printAttributes() {
        let attributeOrder = ["Attr_BOD", "Attr_CNV", "Attr_PRC", "Attr_RSN", "Attr_QCK", "Attr_INT"];
        let filteredStats = attributeOrder.map(name => WuxDef.Get(name));
        let contents = this.printHeader(WuxDef.GetTitle("Attribute"));
        for (let definition of filteredStats) {
            contents += this.printSetStat(definition, definition.getTitle(), definition.getAttribute(), true);
        }
        return contents;
    }

    // The value shows the tier's name (Skilled, Professional, Expert) and the check total,
    // tier + Recall, like the skills' totals. Both are written per row by
    // WuxWorkerKnowledges.UpdateStats (WJS-Advancement.js).
    // The name is the lore's type, or what the player typed when that is "1" (custom), or just
    // "Lore" before one is picked ("0"); wuxLoreRowType-flag, WCSS-Base.css, shows the right one.
    // defaultType: as on the Knowledge page (buildSubLoreRepeater, WuxGS-Advancement.js), "1" for
    // a category with no types to pick, whose rows never store one.
    printLoreStat(defaultType) {
        let typeAttr = WuxDef.GetAttribute("Lore_SubType");
        let name = `<span class="wuxLoreRowType" name="${typeAttr}"></span><span class="wuxLoreRowCustom" name="${WuxDef.GetAttribute("Lore_Name")}"></span><span class="wuxLoreRowUnset">${WuxDef.GetTitle("Page_Lore")}</span>`;
        return `<div class="wuxFlexTableItemGroup">
            <input type="hidden" class="wuxLoreRowType-flag" name="${typeAttr}" value="${defaultType}">
            ${WuxSheetMain.Button(WuxDef.Get("Lore_SubType").getAttribute(WuxDef._moreinfo), name, "wuxManualButton")}
            <div class="wuxCharacterStatisticsStat">
                <span class="wuxLoreRankName" name="${WuxDef.GetAttribute("LoreRankName")}"></span>
                ${WuxSheetMain.Span(WuxDef.GetAttribute("LoreTotal"))}
            </div>
        </div>`;
    }

    // Recall heads the list: every Lore check adds it.
    printKnowledges() {
        const loreRepeaterIds = [
            "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
            "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
        ];
        let loreCategoryDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "LoreCategory"));
        let recallDef = WuxDef.Get("Recall");
        let generalLoreTitle = WuxDef.GetTitle("Title_GeneralLore");
        let loreCategoryDef = WuxDef.Get("Title_LoreCategory");
        let contents = this.printSkillGroupHeader(WuxDef.GetTitle("Page_Knowledge"), "Lore", WuxDef.GetTitle("Page_Knowledge"));
        contents += WuxSheetMain.Row(this.printStat(recallDef, recallDef.getTitle(), recallDef.getAttribute()));

        for (let i = 0; i < loreCategoryDefinitions.length; i++) {
            let categoryDef = loreCategoryDefinitions[i];
            let repeaterDef = WuxDef.Get(loreRepeaterIds[i]);

            let categoryHeader = WuxSheetMain.Header2(loreCategoryDef.getTitle(categoryDef.getTitle()));

            // General Lore's rank name and total, written by WuxWorkerKnowledges.UpdateStats
            // onto the category's own <variable>_lorerankname / _loretotal.
            let categoryContents = WuxSheetMain.HiddenField(categoryDef.getAttribute(WuxDef._rank),
                `<div class="wuxFlexTableItemGroup">${WuxSheetMain.Button(categoryDef.getAttribute(WuxDef._moreinfo), generalLoreTitle, "wuxManualButton")}
                <div class="wuxCharacterStatisticsStat">
                    <span class="wuxLoreRankName" name="${categoryDef.getAttribute("_lorerankname")}"></span>
                    ${WuxSheetMain.Span(categoryDef.getAttribute("_loretotal"))}
                </div></div>`);

            let hasTypes = WuxDef.Filter([new DatabaseFilterData("group", "Lore"), new DatabaseFilterData("subGroup", categoryDef.getTitle())]).length > 0;
            categoryContents += `<div class="wuxNoRepControl"><fieldset class="${repeaterDef.getVariable()}">
                ${this.printLoreStat(hasTypes ? "0" : "1")}
            </fieldset></div>`;

            contents += `<input type="hidden" class="wuxHiddenField-flag" name="${categoryDef.getAttribute("_display")}" value="0">
            <div class="wuxHiddenBlockField">
                ${categoryHeader}
                <div class="wuxFlexTable">
                    ${categoryContents}
                </div>
            </div>`;
        }
        return `<div class="wuxCharSkillGroup">${contents}</div>`;
    }

    // A skill group's header with its own Roll button, which rolls that group straight
    // away - no skill group or advantage prompt (the sidebar's Roll Skill still asks both).
    // groupName is the group's title, as !cskillgroupcheck expects ("Lore" for knowledge).
    // The button says "Roll" and rollName, or groupName if that's left out.
    printSkillGroupHeader(title, groupName, rollName, extraClass) {
        let rollValue = `!cskillgroupcheck @{${WuxDef.GetVariable("SheetName")}}@@@${groupName}`;
        return `<div class="wuxHeader wuxSkillGroupHeader${extraClass ? ` ${extraClass}` : ""}">
            <span class="wuxSkillGroupTitle">${title}</span>
            <button class="wuxSmallButton wuxSkillGroupRoll" type="roll" value="${rollValue}"><span>Roll ${rollName || groupName}</span></button>
        </div>`;
    }

    printSkills() {
        let groups = "";

        let skillGroups = ["ActiveSkills", "SocialSkills", "WorldSkills"];
        for (let skillGroup of skillGroups) {

            let subSkillGroups = WuxDef.Filter([new DatabaseFilterData("subGroup", skillGroup)]);
            for (let subSkillGroup of subSkillGroups) {
                let contents = this.printSkillGroupHeader(`${subSkillGroup.getTitle()} Skills`, subSkillGroup.getTitle());

                let skillDefinitions = WuxDef.Filter([new DatabaseFilterData("group", "Skill"),
                    new DatabaseFilterData("subGroup", subSkillGroup.getTitle())]);
                for (let definition of skillDefinitions) {
                    contents += this.printStat(definition, definition.getTitle(), definition.getAttribute(), true);
                }
                groups += `<div class="wuxCharSkillGroup">${contents}</div>`;
            }
        }
        return groups;
    }

}

class ChatDisplayBuilder {
    print() {
        let contents = WuxSheetMain.MultiRowGroup([this.outfitCollection()], WuxSheetMain.Table.FlexTable, 2);
        contents = WuxSheetMain.TabBlock(contents);

        let definition = WuxDef.Get("Title_Emotes");
        return WuxSheetMain.CollapsibleTab(definition.getAttribute(WuxDef._tab, WuxDef._expand), definition.title, contents, definition);
    }

    outfitCollection() {
        let contents = "";
        let titleDefinition = WuxDef.Get("Title_Outfits");
        contents += WuxDefinition.InfoHeader(titleDefinition);
        contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_SetId"));
        contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_Emotes"));
        contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_PostName"));
        contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_PostURL"));

        let outfitNameDef = WuxDef.Get("Chat_OutfitName");
        let emoteContents = `${WuxSheetMain.InteractionElement.ExpandableBlockIcon(outfitNameDef.getAttribute(WuxDef._expand))}
            ${WuxSheetMain.InteractionElement.CheckboxBlockIcon(outfitNameDef.getAttribute(WuxDef._learn),
                WuxSheetMain.Header(WuxSheetMain.Span(outfitNameDef.getAttribute(), "New Outfit")))}
            ${WuxSheetMain.SectionBlockHeaderFooter()}
            ${WuxSheetMain.InteractionElement.ExpandableBlockContents(outfitNameDef.getAttribute(WuxDef._expand),
                WuxSheetMain.SectionBlockContents(this.buildOutfitContents()))}`;

        emoteContents = `<div class="wuxSectionBlock wuxMinWidth200 wuxMaxWidth220">
            ${WuxSheetMain.InteractionElement.Build(true, emoteContents)}
        </div>`;

        contents += `<div class="wuxRepeatingFlexSection wuxNoRepControl">
            <fieldset class="${WuxDef.GetVariable("RepeatingOutfits")}">
                ${emoteContents}
            </fieldset>
        </div>`;

        let addOutfitDef = WuxDef.Get("Title_AddOutfit");
        contents += `<div>${WuxSheetMain.Button(addOutfitDef.getAttribute(),
            `<span style="color:#4CAF50;">&#43;</span> ${addOutfitDef.getTitle()}`, "wuxRepeatingTechActionButton")}</div>`;

        return WuxSheetMain.Table.FlexTableGroup(contents, " wuxMinWidth150 wuxFlexTableItemGroup2");
    }

    buildOutfitContents() {
        let contents = "";
        contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_OutfitEmotes", WuxDef._true));

        let deleteDef = WuxDef.Get("Delete");
        contents += `<div class="wuxEquipableButtonRow">
            ${WuxSheetMain.Button(deleteDef.getAttribute(), `<span style="color:#cc3333;">&#10008;</span> ${deleteDef.getTitle()}`, "wuxRepeatingTechActionButton")}
        </div>`;

        let outfitNameDefinition = WuxDef.Get("Chat_OutfitName");
        contents += WuxSheetMain.Header2(outfitNameDefinition.title) + "\n" +
            WuxSheetMain.Input("text", outfitNameDefinition.getAttribute(), "New Outfit");

        let outfitEmotesDef = WuxDef.Get("Chat_OutfitEmotes");
        contents += WuxSheetMain.Header2(`${outfitEmotesDef.title}`) + "\n" +
            WuxSheetMain.Textarea(outfitEmotesDef.getAttribute(), "wuxInput wuxHeight60");

        // One row per emote: its number (or Default), name, then URL (WCSS-Base.css .wuxOutfitEmoteRow).
        let emoteRow = function (label, nameAttribute, urlAttribute) {
            return `<div class="wuxOutfitEmoteRow"><span class="wuxOutfitEmoteNumber">${label}</span>
                ${WuxSheetMain.CustomInput("text", nameAttribute, "wuxInput wuxOutfitEmoteName", ` placeholder="Name"`)}
                ${WuxSheetMain.CustomInput("text", urlAttribute, "wuxInput wuxOutfitEmoteURL", ` placeholder="URL"`)}</div>`;
        };
        let nameDefinition = WuxDef.Get("Chat_EmoteName");
        let urlDefinition = WuxDef.Get("Chat_EmoteURL");
        contents += WuxSheetMain.Header2(WuxDef.GetTitle("Chat_Emotes"));
        contents += emoteRow("Default", WuxDef.GetAttribute("Chat_OutfitDefault"), WuxDef.GetAttribute("Chat_OutfitDefaultURL"));
        for (let i = 2; i <= 30; i++) {
            contents += emoteRow(i, nameDefinition.getAttribute() + i, urlDefinition.getAttribute() + i);
        }

        return contents;
    }
}

