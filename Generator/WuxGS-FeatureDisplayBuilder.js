class BaseFeatureDisplayBuilder {
    constructor() {
        this.featureBonusClasses = "";
        this.extraContents = "";
        this.headContents = "";
    }

    // Shown in the card's header, right under the title row (the
    // catalog popup's Select button).
    setHeadContents(headContents) {
        this.headContents = headContents;
    }
    
    setFeatureBonusClasses(featureBonusClasses) {
        this.featureBonusClasses = featureBonusClasses;
    }

    // Shown at the bottom of the card by print() (e.g. an equipped consumable's
    // Use / Buy / Unequip buttons).
    setExtraContents(extraContents) {
        this.extraContents = extraContents;
    }

    print () {
        return `<div class="wuxFeature${this.featureBonusClasses != "" ? ` ${this.featureBonusClasses}` : ""}">
            ${this.printCard(this.extraContents)}
        </div>
        `;
    }

    // The card itself: header (title row, controls, info strip) then body, with
    // extraContents (an item's technique section, a popup's quantity bar) at the
    // bottom and topContents (an owned item's buttons) above it all. The hidden flag in front of it carries the action type or item group,
    // which colours the card's left edge (WCSS-Footer.css, "Feature cards").
    printCard (extraContents, topContents) {
        return `${this.printAccentFlag()}
            <div class="wuxFeatCard">
                ${topContents || ""}
                ${this.printHeaderBlock()}
                ${this.printInfoBlock()}
                ${extraContents}
            </div>`;
    }
    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatAccent-flag" value="0">`;
    }

    // WuxSheetMain.Button's <div>-based markup - same one RankUp/RankDown/the
    // status More Info button already use with no issues. An earlier attempt
    // to wrap this in a <span> instead (on the theory that a nested <div>
    // inside <strong>/<span> breaks parsing) turned out to be solving the
    // wrong problem - HTML doesn't actually auto-correct that nesting, and
    // the <span> version broke the trigger checkbox's own hiding (a stray
    // white box appeared behind the button text). The Field methods that
    // embed this (printTraitsField, etc.) are responsible for not nesting it
    // inside an inline-only wrapper themselves.
    // "wuxManualButton", not "wuxTooltipButton" - that name is already a
    // large, unrelated pre-existing class (a roll-template chat-message
    // hover-tooltip-button system, WCSS-Specialized.css) with its own
    // hover/color/content-reveal rules, which this was silently inheriting
    // and fighting against (that's what caused the orange hover color and
    // other styling that no override seemed to fully fix). Shared by both
    // technique and item display builders - every hover tooltip in both
    // families has been converted to one of these, opening the Manual
    // popup with the tooltip's content instead of showing it on hover.
    printMoreInfoButton (name, moreInfoFieldName) {
        return WuxSheetMain.Button(moreInfoFieldName, name, "wuxManualButton");
    }

    printHeaderBlock() {}
    // Title row (name, then the action/group chip and limit chip grouped so they can
    // stack when the name needs the room), then headContents (setHeadContents), then intro (a technique's
    // flavor text), then contents (the info strip: range/target/cost, or
    // bulk/value/type).
    printHeaderBlockField(contents, intro) {
        return `<div class="wuxFeatHead">
            <div class="wuxFeatTitleRow">
                ${this.printName()}
                <div class="wuxFeatPills">
                    ${this.printActionType()}
                    ${this.printLimit()}
                </div>
            </div>
            ${this.printUnusableWarning()}
            ${this.headContents}
            ${intro != undefined ? intro : ""}
            ${contents}
        </div>`;
    }

    // The attribute saying why the character can't use this technique now ("0" when they
    // can), on the cards that know: the Actions page's (FormeTechniqueDatabase
    // .getUnusableReasons, Worker-Actions.js). undefined on every other card.
    getUnusableAttribute() {
        return undefined;
    }
    printUnusableWarning() {
        let fieldName = this.getUnusableAttribute();
        return fieldName == undefined ? "" : `<input type="hidden" class="wuxFeatUnusable-flag" name="${fieldName}" value="0">
            <div class="wuxFeatWarning"><span class="wuxFeatWarningTitle">&#9888; Can't be used</span><span name="${fieldName}"></span></div>`;
    }
    // The name, as the button that uses the technique; plain text while it can't be used.
    printUseButton(rollTemplate, name) {
        let button = `${this.printElementFlag()}<button class="wuxFeatureHeaderNameButton wuxFeatNameHost" type="roll" value="${rollTemplate}">
            ${name}${this.printElementSymbol()}
        </button>`;
        let fieldName = this.getUnusableAttribute();
        return fieldName == undefined ? button : `<input type="hidden" class="wuxFeatUnusable-flag" name="${fieldName}" value="0">
            ${button}
            <div class="wuxFeatNameDisabled wuxFeatNameHost">${name}${this.printElementSymbol()}</div>`;
    }
    // A name that isn't a button.
    printTechniqueName(name) {
        return `${this.printElementFlag()}<span class="wuxFeatNameHost">${name}${this.printElementSymbol()}</span>`;
    }
    // The symbol of the one element a technique is tied to, after its name: the flag in
    // front holds the element ("0" for none) and picks the symbol (WCSS-Footer.css,
    // "Technique element"). Its value comes from TechniqueData.getSingleElement.
    printElementFlag() {
        return "";
    }
    printElementSymbol() {
        // No-break spaces, so the symbol stays on the same line as the name's last word.
        return `<span class="wuxFeatElement">&nbsp;<span class="wuxFeatElementIcon">&nbsp;</span></span>`;
    }

    printName() {}
    printNameField (contents) {
        return `<div class="wuxFeatName">${contents}</div>`;
    }

    printLimit() {
        return "";
    }
    printLimitField (contents) {
        return `<span class="wuxFeatLimit">${contents}</span>`;
    }

    // One labelled box of the info strip under the title.
    printCellField (cellClass, label, main, note) {
        return `<div class="wuxFeatCell${cellClass != "" ? ` ${cellClass}` : ""}">
            <div class="wuxFeatCellLabel">${label}</div>
            <div class="wuxFeatCellMain">${main}</div>
            ${note != undefined ? note : ""}
        </div>`;
    }

    printActionType() {}
    printActionTypeField (input, contents) {
        return `${input}
        <div class="wuxFeatChip">${contents}</div>`;
    }

    printInfoBlock() {
        return `<div class="wuxFeatureInfoDisplayBlock">
            ${this.printTrigger()}
            ${this.printTraits()}
            ${this.printFlavorText()}
            ${this.printCoreEffects()}
            ${this.printOnEnter()}
            ${this.printCheckEffects()}
            ${this.printEndEffects()}
            ${this.printWillBreakEffects()}
        </div>`;
    }
    printInfoBlockField(contents) {
        return `<div class="wuxFeatureInfoDisplayBlock">
            ${contents}
        </div>`;
    }

}

class BaseTechniqueDisplayBuilder extends BaseFeatureDisplayBuilder {
    // What an action type costs in action points: two diamonds, one filled for each point.
    // className: " wuxActionPoints0" to " wuxActionPoints2". A card's label leaves it out: the
    // stylesheet reads the action type from the flag in front ("Action points",
    // WCSS-Footer.css), and shows none for a type that doesn't use action points.
    static PrintActionPoints(className) {
        return `<span class="wuxActionPoints${className || ""}"><span class="wuxActionPoint wuxActionPointFirst"></span><span class="wuxActionPoint wuxActionPointSecond"></span></span>`;
    }
    printActionTypeField(input, contents) {
        return super.printActionTypeField(input, `${contents}${BaseTechniqueDisplayBuilder.PrintActionPoints()}`);
    }

    constructor() {
        super();
    }

    // Technique-scoped override of BaseFeatureDisplayBuilder.printTooltip -
    // moreInfoFieldName is a per-technique-instance, per-section trigger
    // attribute (see TechniqueDisplayBuilder's call sites, which mint one via
    // this.displayData.definition.getAttribute("_moreinfo_<section>") - an
    // arbitrary suffix string, not a pre-registered WuxDef modifier, same
    // mechanism WuxDef._moreinfo itself already relies on). Static technique
    // content is fixed at generation time, so the listener that opens the
    // Manual (WuxGS-Backend.js) embeds this exact title/description as
    // literals rather than reading a live attribute - no round-trip needed.
    printTooltip (name, tooltipName, descriptions, moreInfoFieldName) {
        if (descriptions.length > 0) {
            return this.printMoreInfoButton(name, moreInfoFieldName);
        }
        else {
            return this.printSpan(name);
        }
    }

    // A technique in one line, in front of its card, which opens under it ("Starred techniques",
    // WCSS-Footer.css). openField: "on" while the card is open. unusableField: why it can't be
    // used, or "0"; left out where that can't happen. lead: what comes before the name.
    printLineField(openField, unusableField, lead, name, text, roll) {
        return `<input type="hidden" class="wuxTechOpen-flag" name="${openField}" value="0">
            <div class="wuxTechLine">
                ${lead}
                ${this.printElementFlag()}
                ${unusableField != undefined ? `<input type="hidden" class="wuxFeatUnusable-flag" name="${unusableField}" value="0">` : ""}
                <div class="wuxTechLineInfo wuxFeatNameHost">
                    <input type="checkbox" class="wuxTechLineToggle" name="${openField}" value="on" title="Show or hide the full card">
                    <span class="wuxTechLineName"><span class="wuxTechLineCaret wuxTechLineCaretOpen">&#9662;</span><span class="wuxTechLineCaret wuxTechLineCaretClosed">&#9656;</span>${name}${this.printElementSymbol()}</span>
                    <span class="wuxTechLineCost">${this.printCost()}</span>
                    ${text}
                    ${unusableField != undefined ? `<span class="wuxTechLineWarning">&#9888; Can't be used: <span name="${unusableField}"></span></span>` : ""}
                </div>
                <button class="wuxTechLineUse" type="roll" value="${roll}"><span>Use</span></button>
            </div>`;
    }

    // The flavor text sits under the title and controls, above the strip.
    printHeaderBlock() {
        return this.printHeaderBlockField(
            `<div class="wuxFeatStrip">
            ${this.printRange()}
            ${this.printTargetType()}
            ${this.printCost()}
        </div>`, this.printFlavorText());
    }

    printInfoBlock() {
        return this.printInfoBlockField(
            `${this.printTrigger()}
            ${this.printTraits()}
            ${this.printCoreEffects()}
            ${this.printOnEnter()}
            ${this.printCheckEffects()}
            ${this.printEndEffects()}
            ${this.printWillBreakEffects()}`);
    }

    // label: "Range" (a More Info button when there's a description), main: the
    // range itself plus its unit, note: the "not adjacent"-style line under it.
    printRange() {}
    printRangeField (label, main, note) {
        return this.printCellField("wuxFeatCellRange", label, main, note);
    }

    printTargetType() {}
    // label: the cell's header - plain "Target" unless a caller passes its own (the
    // repeater builder's More Info button, like Range's).
    printTargetTypeField (contents, label) {
        return this.printCellField("wuxFeatCellTarget", label != undefined ? label : "Target", contents);
    }

    printCost() {}
    printCostField (contents) {
        return this.printCellField("wuxFeatCellCost", "Cost", contents);
    }
    printQiCostField (contents) {
        return `<span class="wuxFeatQi">${contents} ${WuxDef.GetTitle("Qi")}</span>`;
    }
    printWillCostField (contents) {
        return `<span class="wuxFeatWill">${contents} Will</span>`;
    }
    printHarmonyCostField (contents) {
        return `<span class="wuxFeatHarmony">${contents} ${WuxDef.GetTitle("Harmony")}</span>`;
    }

    printTrigger() {}
    printTriggerField (contents) {
        return `<div class="wuxFeatTrigger"><span class="wuxFeatTriggerLabel">Trigger</span> ${contents}</div>`;
    }

    printTraits() {}
    // title used to always be plain text ("Traits"), rendered bold+the
    // trailing "." via a <strong> wrapper ("Traits. {contents}"). Now that
    // title is usually a whole More Info button (a <div>, via
    // WuxSheetMain.Button), it's placed directly instead - a <div> nested
    // inside <strong> is semantically off even though browsers render it
    // fine, and the "." would've glued onto the end of a button rather than
    // a word. Bold is now applied via .wuxFeatureHeaderInfoTraits's own CSS
    // (WCSS-Specialized.css), matching how every other section header here
    // (Core/Check/Will Break/Action) gets its bold from its own container
    // class rather than a native <strong> tag.
    // A boxed section, like the effects (printSectionField below).
    printTraitsField (title, contents) {
        return this.printSectionField(this.printSectionFlag("Traits"), title, contents);
    }

    printFlavorText() {}
    printFlavorTextField (contents) {
        return `<div class="wuxFeatFlavor">${contents}</div>`;
    }

    // An effect section: flag (its kind - Core, a check title, WillBreak, Enhance -
    // which colours its left edge), title line, then the effect text.
    printSectionField (flag, title, contents, titleExtra) {
        return `${flag}
        <div class="wuxFeatSection">
            <div class="wuxFeatSectionTitle">${title}${titleExtra != undefined ? titleExtra : ""}</div>
            <div class="wuxFeatSectionText">${contents}</div>
        </div>`;
    }
    printSectionFlag (value) {
        return `<input type="hidden" class="wuxFeatSection-flag" value="${value}">`;
    }

    printCoreEffects() {}
    printCoreEffectsField (title, contents) {
        return this.printSectionField(this.printSectionFlag("Core"), title, contents);
    }

    printOnEnter() {}
    printOnEnterField(contents) {
        return `<div class="wuxFeatOnEnter">${contents}</div>`;
    }

    printCheckEffects() {}
    printCheckEffectsField (input, title, contents) {
        return this.printSectionField(input, title, contents);
    }
    // A Social technique's tone, above the check's effects. The flag holds the tone's element
    // and shows its line (WCSS-Footer.css). On one line: the section keeps line breaks.
    printToneLines (flag, tones) {
        return flag + tones.map(tone => `<div class="wuxFeatTone wuxFeatTone-${tone.element}"><strong>${tone.name} tone:</strong> advantage against <span class="wuxFeatToneIcon wuxFeatToneIcon-${tone.strongAgainst}">&nbsp;</span>${tone.strongAgainst} personalities</div>`).join("");
    }

    printEndEffects() {}
    printEndEffectsField(contents) {
        return `<div class="wuxFeatEnd">${contents}</div>`;
    }

    printWillBreakEffects() {}
    printWillBreakEffectsField (title, contents) {
        return this.printSectionField(this.printSectionFlag("WillBreak"), title, contents);
    }
}

class TechniqueDisplayBuilder extends BaseTechniqueDisplayBuilder {
    constructor(displayData) {
        super();
        this.displayData = displayData;
    }
    printSpan (contents) {
        return `<span>${contents}</span>`;
    }

    printName() {
        return this.printNameField(this.printTechniqueName(this.printSpan(this.displayData.name)));
    }
    printElementFlag() {
        return `<input type="hidden" class="wuxFeatElement-flag" value="${this.displayData.technique.getSingleElement()}">`;
    }
    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatGivesQi-flag" value="${this.displayData.givesQi ? "1" : "0"}">
        <input type="hidden" class="wuxFeatAccent-flag" value="${this.displayData.actionType}">`;
    }
    printActionType () {
        return this.printActionTypeField(
            `<input type="hidden" class="wuxFeatChip-flag" value="${this.displayData.actionType}">`,
            this.printSpan(this.displayData.actionType));
    }
    printLimit() {
        if (this.displayData.limits == "") {
            return "";
        }
        return this.printLimitField(this.displayData.limits);
    }
    printRange() {
        let range = `${this.displayData.range}`;
        if (range == "" || range == "0") {
            return "";
        }
        let unit = this.displayData.rangeUnit != "" ? `<span class="wuxFeatUnit"> ${this.displayData.rangeUnit}</span>` : "";
        let noteClass = this.displayData.rangeNote == "not adjacent" ? "wuxFeatNote wuxFeatNoteFar" : "wuxFeatNote";
        let note = this.displayData.rangeNote != "" ? `<div class="${noteClass}">${this.displayData.rangeNote}</div>` : "";
        return this.printRangeField(
            this.printTooltip("Range", "Range", this.displayData.targetDesc,
                this.displayData.definition.getAttribute("_moreinfo_range")),
            `${this.printSpan(range)}${unit}`, note);
    }
    printTargetType() {
        if (this.displayData.targetType == "") {
            return "";
        }
        // Same trigger/descriptions as printRange's own button - clicking
        // either opens the exact same Manual entry, since Range and Target
        // Type are two different spots on the card describing the same
        // underlying concept.
        return this.printTargetTypeField(
            this.printTooltip(this.displayData.targetType, "Range", this.displayData.targetDesc,
                this.displayData.definition.getAttribute("_moreinfo_range")));
    }
    printCost() {
        let contents = "";
        if (this.displayData.enCost != "") {
            contents += this.printQiCostField(this.printSpan(this.displayData.enCost));
        }
        if (this.displayData.willCost != "") {
            contents += this.printWillCostField(this.printSpan(this.displayData.willCost));
        }
        if (this.displayData.harmonyCost > 0) {
            contents += this.printHarmonyCostField(this.printSpan(this.displayData.harmonyCost));
        }
        return this.printCostField(contents != "" ? contents : `<span class="wuxFeatFreeText">Free</span>`);
    }
    printTrigger() {
        if (this.displayData.trigger == "") {
            return "";
        }
        return this.printTriggerField(this.printSpan(this.displayData.trigger));
    }
    printTraits() {
        if (this.displayData.traits == "") {
            return "";
        }
        return this.printTraitsField(
            this.printTooltip("Traits", "Traits", this.displayData.traitsDesc,
                this.displayData.definition.getAttribute("_moreinfo_traits")),
            this.printSpan(this.displayData.traits));
    }
    printFlavorText() {
        if (this.displayData.flavorText == "") {
            return "";
        }
        return this.printFlavorTextField(this.printSpan(this.displayData.flavorText));
    }
    printCoreEffects() {
        if (this.displayData.coreEffect == "") {
            return "";
        }
        return this.printCoreEffectsField(
            this.printTooltip("Effects", "Core Effects", this.displayData.coreEffect.effectTypeDesc,
                this.displayData.definition.getAttribute("_moreinfo_core")),
            this.printEffectText("_techcore", this.displayData.getCoreEffects("\n"))
        );
    }
    // Trait_OnEnter is a fixed, technique-independent definition (same
    // writeup regardless of which technique it's shown on) - reuses the
    // status-effect More Info mechanism directly (definition's own _moreinfo
    // attribute) instead of the per-technique embedded-content path.
    printOnEnter() {
        if (!this.displayData.isOnEnter) {
            return "";
        }
        let onEnterDef = WuxDef.Get("Trait_OnEnter");
        return this.printOnEnterField(this.printMoreInfoButton("On Enter Effects", onEnterDef.getAttribute(WuxDef._moreinfo)));
    }

    // suffix: see WuxTechSections.GetStatText.
    printEffectText(suffix, contents) {
        return this.printSpan(contents);
    }
    getCheckTitle() {
        return this.displayData.checkType;
    }
    printCheckEffects() {
        if (this.displayData.checkEffect == "") {
            return "";
        }
        return this.printCheckEffectsField(
            this.printSectionFlag(this.displayData.checkType),
            this.printTooltip(this.getCheckTitle(), "Skill Check Effects", this.displayData.checkEffect.effectTypeDesc,
                this.displayData.definition.getAttribute("_moreinfo_check")),
            this.printTone() + this.printEffectText("_techcheck", this.displayData.getCheckEffects("\n"))
        );
    }
    printTone() {
        let tone = this.displayData.tone;
        return tone == undefined ? ""
            : this.printToneLines(`<input type="hidden" class="wuxFeatTone-flag" value="${tone.element}">`, [tone]);
    }
    printEndEffects() {
        if (!this.displayData.endEffectDesc) {
            return "";
        }
        return this.printEndEffectsField(this.printSpan(this.displayData.endEffectDesc));
    }
    printWillBreakEffects() {
        if (this.displayData.willBreakEffect == "") {
            return "";
        }
        return this.printWillBreakEffectsField(
            this.printTooltip("Will Break Effects", "Will Break Effects", this.displayData.willBreakEffect.effectTypeDesc,
                this.displayData.definition.getAttribute("_moreinfo_willbreak")),
            this.printEffectText("_techbreak", this.displayData.getWillBreakEffects("\n"))
        );
    }
}

class TechniqueDisplayBuilderUsable extends TechniqueDisplayBuilder {
    printName() {
        return this.printNameField(this.printUseButton(this.displayData.getSheetRollTemplate(true), this.printSpan(this.displayData.name)));
    }
}

// A basic action or a consumable on the Actions page: its line, then its card. Both are printed
// into the sheet; the worker fills in the texts that have the character's numbers in them.
class TechniqueDisplayBuilderPrinted extends TechniqueDisplayBuilderUsable {
    // suffix: see WuxTechSections.GetStatText. Until the worker has written it, it names the stats.
    printStatText(suffix, className) {
        let technique = this.displayData.technique;
        let field = `attr_${WuxTechSections.GetBasicVariable(technique, suffix)}`;
        let text = WuxTechSections.GetStatText(technique, suffix).replace(/\s*\n\s*/g, ". ").replace(/"/g, "&quot;");
        return `<input type="hidden" name="${field}" value="${text}"><span${className != undefined ? ` class="${className}"` : ""} name="${field}"></span>`;
    }
    printEffectText(suffix, contents) {
        return WuxTechSections.HasStatText(this.displayData.technique, suffix) ? this.printStatText(suffix) : super.printEffectText(suffix, contents);
    }
    getCheckTitle() {
        return WuxTechSections.HasStatText(this.displayData.technique, "_techskill") ? this.printStatText("_techskill") : super.getCheckTitle();
    }
    // lead: see printLineField.
    printTechniqueLine(lead) {
        let technique = this.displayData.technique;
        return this.printLineField(`attr_${WuxTechSections.GetBasicVariable(technique, "_techopen")}`, this.getUnusableAttribute(), lead || "",
            this.printSpan(this.displayData.name),
            WuxTechSections.HasStatText(technique, "_techline") ? this.printStatText("_techline", "wuxTechLineText")
                : `<span class="wuxTechLineText">${WuxTechSections.GetStatText(technique, "_techline")}</span>`,
            this.displayData.getSheetRollTemplate(true));
    }
}

class TechniqueDisplayBuilderUsableWithCount extends TechniqueDisplayBuilderPrinted {
    setCountAttribute(countAttribute) {
        this.countAttribute = countAttribute;
    }
    // A consumable always shows how many are left, even its last one.
    printCount() {
        return this.countAttribute
            ? `<span class="wuxFeatureHeaderNameCount">&times;<span name="${this.countAttribute}">0</span></span>`
            : "";
    }
    printTechniqueLine() {
        return super.printTechniqueLine(`<span class="wuxTechLineCount">${this.printCount()}</span>`);
    }
    printName() {
        let contents = `${this.printCount()}${this.printUseButton(this.displayData.getSheetRollTemplate(true), this.printSpan(this.displayData.name))}`;
        return this.printNameField(contents);
    }
}

// A basic action's card on the Actions page: printed into the sheet rather than stored in
// a repeating row, but with the same controls as the rows (TechniqueRepeaterDisplayBuilderUsable
// below) - Show/Hide Effects, and rank buttons on the ones that can be ranked. displayData is
// built with stat references (buildBasicTechniqueCard, WuxGS-Base.js), which show on the card as
// live values and stay references in its roll.
class BasicTechniqueDisplayBuilder extends TechniqueDisplayBuilderPrinted {
    getBasicAttribute(suffix) {
        return `attr_${WuxTechSections.GetBasicVariable(this.displayData.technique, suffix)}`;
    }
    getUnusableAttribute() {
        return WuxTechSections.IsRestricted(this.displayData.technique) ? this.getBasicAttribute("_techunusable") : undefined;
    }
    // "[[@{potency}+2]]" as text the page can show: the attribute's own value in a span.
    printReferences(contents) {
        return `${contents}`.replace(/\[\[([^\]]*)]]/g, (match, expression) =>
            expression.replace(/@\{([^}]+)}/g, `<span name="attr_$1"></span>`));
    }
    printSpan(contents) {
        return super.printSpan(this.printReferences(contents));
    }
    printMoreInfoButton(name, moreInfoFieldName) {
        return super.printMoreInfoButton(this.printReferences(name), moreInfoFieldName);
    }
    // The section's colour is picked by the defense in this text, so the stat is left out.
    printSectionFlag(value) {
        return super.printSectionFlag(`${value}`.replace(/\[\[[^\]]*]]/g, ""));
    }
    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatAccent-flag" value="${this.displayData.actionLabel}">`;
    }
    printActionType() {
        return this.printActionTypeField(
            `<input type="hidden" class="wuxFeatChip-flag" value="${this.displayData.actionLabel}">`,
            this.printTooltip(this.displayData.actionLabel, "Action", this.displayData.actionsDesc, this.getBasicAttribute("_moreinfo_action")));
    }
    // As the rows print it: the button is the cell's header.
    printTargetType() {
        if (this.displayData.targetType == "") {
            return "";
        }
        return this.printTargetTypeField(this.printSpan(this.displayData.targetType),
            this.printTooltip("Target", "Range", this.displayData.targetDesc, this.getBasicAttribute("_moreinfo_range")));
    }
    // "0" means the effects show - see TechniqueRepeaterDisplayBuilderUsable.printShowEffectsToggle.
    printHeaderBlockField(contents, intro) {
        let effectsAttr = this.getBasicAttribute("_techeffects");
        return `${super.printHeaderBlockField(contents, intro)}
            <div class="wuxCatalogSelectSection">
                <input type="hidden" class="wuxTechEffects-flag" name="${effectsAttr}" value="0">
                ${WuxSheetMain.HiddenFieldToggle(effectsAttr,
                    WuxSheetMain.Button(effectsAttr, "&#9662; Show Effects", "wuxShowEffectsButton"),
                    WuxSheetMain.Button(effectsAttr, "&#9656; Hide Effects", "wuxShowEffectsButton"))}
            </div>`;
    }
    printInfoBlockField(contents) {
        return super.printInfoBlockField(WuxSheetMain.HiddenAuxField(this.getBasicAttribute("_techeffects"), contents));
    }
}

class TechniqueRepeaterDisplayBuilder extends BaseTechniqueDisplayBuilder {
    constructor(baseDefinition, rootSuffix) {
        super();
        this.baseDefinition = baseDefinition;
        this.rootSuffix = rootSuffix;
    }

    getActionTypeAttribute (attribute, suffix) {
        if (this.rootSuffix != undefined) {
            suffix = `${suffix != undefined ? suffix : ""}${this.rootSuffix}`;
        }
        return this.baseDefinition.getAttribute(`-${WuxDef.GetVariable(attribute, suffix)}`);
    }
    printSpan (fieldName) {
        return `<span name="${fieldName}"></span>`;
    }
    printSpanActionTypeAttribute (attribute, suffix) {
        return `<span name="${this.getActionTypeAttribute(attribute, suffix)}"></span>`;
    }
    // name: the button's own visible label (sometimes itself a live
    // <span name="..."> for a value that changes per-technique, e.g. the
    // check line's "Body vs. Evasion" text). fieldName: the row's own
    // already-computed content attribute (e.g. TechTraits_max) - still used
    // to gate button-vs-plain-text (HiddenSpanFieldToggle), same as when this
    // held an inline tooltip, even though the content itself is no longer
    // rendered here. moreInfoFieldName: the new per-row trigger attribute the
    // button is bound to - clicking it fires a shared listener
    // (WuxGS-Backend.js) that reads fieldName's current value and forwards it
    // to the Manual popup (WuxWorkerManual.OpenManualWithContent,
    // Worker-Manual.js) instead of showing a hover tooltip.
    printAttributeTooltip (name, fieldName, moreInfoFieldName) {
        return WuxSheetMain.HiddenSpanFieldToggle(fieldName,
            this.printMoreInfoButton(name, moreInfoFieldName),
            `${name}`);
    }

    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatGivesQi-flag" name="${this.getActionTypeAttribute("TechDisplayType", WuxDef._max)}" value="0">
        <input type="hidden" class="wuxFeatAccent-flag" name="${this.getActionTypeAttribute("TechDisplayType")}" value="0">`;
    }
    printName() {
        let contents = this.printTechniqueName(this.printSpanActionTypeAttribute("TechName"));
        return `<input type="hidden" name="${this.getActionTypeAttribute("TechTrueName")}">
        ${this.printNameField(contents)}`;
    }
    printElementFlag() {
        return `<input type="hidden" class="wuxFeatElement-flag" name="${this.getActionTypeAttribute("TechAffinity")}" value="0">`;
    }
    printLimit() {
        let fieldName = this.getActionTypeAttribute("TechLimit");
        return WuxSheetMain.HiddenSpanField(fieldName, this.printLimitField(this.printSpan(fieldName)));
    }
    // The chip shows the action type alone (TechDisplayType); its limit has its
    // own chip (printLimit). Its flag colours the chip by type (WCSS-Footer.css).
    // The More Info still opens the action's description (TechActionName's max).
    printActionType () {
        return this.printActionTypeField(
            `<input type="hidden" class="wuxFeatChip-flag" name="${this.getActionTypeAttribute("TechDisplayType")}">`,
            this.printAttributeTooltip(`<span name="${this.getActionTypeAttribute("TechDisplayType")}"></span>`,
                this.getActionTypeAttribute("TechActionName", WuxDef._max),
                this.getActionTypeAttribute("TechActionName", WuxDef._moreinfo))
        )
    }
    // Range, then its unit: "spaces", "space" for exactly 1, nothing for Self or a
    // distance that names its own unit (CSS reads the flag, WCSS-Footer.css). The
    // note under it (TechLimit's max slot) says whether adjacent targets are allowed.
    printRange() {
        let fieldName = this.getActionTypeAttribute("TechRange");
        let noteField = this.getActionTypeAttribute("TechLimit", WuxDef._max);
        let main = `<span name="${fieldName}"></span><input type="hidden" class="wuxFeatUnit-flag" name="${fieldName}" value="0"><span class="wuxFeatUnitMany"> spaces</span><span class="wuxFeatUnitOne"> space</span>`;
        let note = `<input type="hidden" class="wuxFeatNote-flag" name="${noteField}" value="0"><div class="wuxFeatNote"><span name="${noteField}"></span></div>`;
        return WuxSheetMain.HiddenField(fieldName,
            this.printRangeField(
                // Target description is piggybacked onto TechTargetType's max slot.
                this.printAttributeTooltip("Range",
                    this.getActionTypeAttribute("TechTargetType", WuxDef._max),
                    this.getActionTypeAttribute("TechTargetType", WuxDef._moreinfo)),
                main, note)
        );
    }
    printTargetType() {
        let fieldName = this.getActionTypeAttribute("TechTargetType");
        return WuxSheetMain.HiddenField(fieldName,
            this.printTargetTypeField(
                this.printSpan(fieldName),
                // The More Info button is the cell's header, as Range's is. Both
                // open the same Manual entry (TechTargetType's max slot/_moreinfo):
                // Range and Target describe the same underlying concept.
                this.printAttributeTooltip("Target",
                    this.getActionTypeAttribute("TechTargetType", WuxDef._max),
                    this.getActionTypeAttribute("TechTargetType", WuxDef._moreinfo))
            )
        );
    }
    // Qi, Will (it piggybacks on TechQiCost's max slot - see WJS-Service.js) and Harmony,
    // or "Free" when all are 0: the three flags in front of it must all read "0".
    printCost() {
        let enField = this.getActionTypeAttribute("TechQiCost");
        let willField = this.getActionTypeAttribute("TechQiCost", WuxDef._max);
        let harmonyField = this.getActionTypeAttribute("TechHarmonyCost");
        return this.printCostField(
            `${WuxSheetMain.HiddenSpanField(enField, this.printQiCostField(this.printSpan(enField)))}
            ${WuxSheetMain.HiddenSpanField(willField, this.printWillCostField(this.printSpan(willField)))}
            ${WuxSheetMain.HiddenSpanField(harmonyField, this.printHarmonyCostField(this.printSpan(harmonyField)))}
            <input type="hidden" class="wuxFeatFreeA-flag" name="${enField}" value="0"><input type="hidden" class="wuxFeatFreeB-flag" name="${willField}" value="0"><input type="hidden" class="wuxFeatFreeC-flag" name="${harmonyField}" value="0"><span class="wuxFeatFreeText">Free</span>`);
    }
    printTrigger() {
        // Trigger text is piggybacked onto TechRange's max slot.
        let fieldName = this.getActionTypeAttribute("TechRange", WuxDef._max);
        return WuxSheetMain.HiddenField(fieldName, this.printTriggerField(this.printSpan(fieldName)));
    }
    printTraits() {
        let fieldName = this.getActionTypeAttribute("TechTraits");
        return WuxSheetMain.HiddenField(fieldName,
            this.printTraitsField(
                this.printAttributeTooltip("Traits", this.getActionTypeAttribute("TechTraits", WuxDef._max),
                    this.getActionTypeAttribute("TechTraits", WuxDef._moreinfo)),
                this.printSpan(fieldName)
            )
        );
    }
    printFlavorText() {
        let fieldName = this.getActionTypeAttribute("TechFlavorText");
        return WuxSheetMain.HiddenField(fieldName, this.printFlavorTextField(this.printSpan(fieldName)));
    }
    printCoreEffects() {
        let fieldName = this.getActionTypeAttribute("TechCoreEffect");
        return WuxSheetMain.HiddenField(fieldName,
            this.printCoreEffectsField(
                this.printAttributeTooltip("Effects",
                    this.getActionTypeAttribute("TechCoreEffect", WuxDef._max),
                    this.getActionTypeAttribute("TechCoreEffect", WuxDef._moreinfo)),
                this.printSpan(fieldName)
            )
        );
    }
    // Trait_OnEnter is a fixed, technique-independent definition (same
    // writeup regardless of which technique it's shown on) - reuses the
    // status-effect More Info mechanism directly (definition's own _moreinfo
    // attribute) instead of the per-technique embedded-content path.
    printOnEnter() {
        let fieldName = this.getActionTypeAttribute("TechOnEnter");
        let onEnterDef = WuxDef.Get("Trait_OnEnter");
        return WuxSheetMain.HiddenField(fieldName,
            this.printOnEnterField(this.printMoreInfoButton("On Enter Effects", onEnterDef.getAttribute(WuxDef._moreinfo))));
    }

    // The hidden flag input and the visible title span both bind to
    // TechCoreDefense's max slot (the check title text - "{skill} vs.
    // {defense}", or "DC {n} {skill}" for a flat DC - TechniqueDisplayData,
    // WAPI-Database.js) instead of the flag using the base slot for a
    // separate, type-only value. WCSS-Specialized.css matches the defense
    // name as a substring (" vs. Brace" etc.) since it sits mid-string, and
    // the flat-DC case as a "DC " prefix, rather than needing a second
    // attribute written just for styling.
    printCheckEffects() {
        let fieldName = this.getActionTypeAttribute("TechCheckEffect");
        return WuxSheetMain.HiddenField(fieldName,
            this.printCheckEffectsField(
                `<input type="hidden" class="wuxFeatSection-flag" name="${this.getActionTypeAttribute("TechCoreDefense", WuxDef._max)}">`,
                this.printAttributeTooltip(this.printSpanActionTypeAttribute("TechCoreDefense", WuxDef._max),
                    this.getActionTypeAttribute("TechCheckEffect", WuxDef._max),
                    this.getActionTypeAttribute("TechCheckEffect", WuxDef._moreinfo)),
                // The tone's element is on TechCoreDefense's base slot.
                this.printToneLines(`<input type="hidden" class="wuxFeatTone-flag" name="${this.getActionTypeAttribute("TechCoreDefense")}" value="0">`,
                    TechniqueDisplayData.getTones()) + this.printSpan(fieldName)
            )
        );
    }
    printEndEffects() {
        // End effect text is piggybacked onto TechFlavorText's max slot.
        let fieldName = this.getActionTypeAttribute("TechFlavorText", WuxDef._max);
        return WuxSheetMain.HiddenField(fieldName, this.printEndEffectsField(this.printSpan(fieldName)));
    }
    printWillBreakEffects() {
        let fieldName = this.getActionTypeAttribute("TechWillBreakEffect");
        return WuxSheetMain.HiddenField(fieldName,
            this.printWillBreakEffectsField(
                this.printAttributeTooltip("Will Break Effects",
                    this.getActionTypeAttribute("TechWillBreakEffect", WuxDef._max),
                    this.getActionTypeAttribute("TechWillBreakEffect", WuxDef._moreinfo)),
                this.printSpan(fieldName)
            )
        );
    }
}

class TechniqueRepeaterDisplayBuilderUsable extends TechniqueRepeaterDisplayBuilder {
    // TechniqueDataAttributeHandler.setUnusableReason (WJS-Service.js).
    getUnusableAttribute() {
        return this.getActionTypeAttribute("TechRequirement");
    }
    printName() {
        return this.printNameField(this.printUseButton(`@{${WuxDef.GetVariable("Action_Use")}}`, this.printSpanActionTypeAttribute("TechName")));
    }

    // Show/Hide Effects toggle - same button/format the Gear tab's owned-item
    // technique section and the Learned Styles list already use
    // (printCatalogItemTechniqueSection/addStyleListRepeaterContents,
    // WuxGS-Base.js: wuxShowEffectsButton class, TechShowEffects attribute,
    // HiddenFieldToggle). The name
    // and the header's Action Type/Range/Cost row (printHeaderBlockField
    // below) stay visible regardless of this toggle - only printInfoBlock's
    // effects gate on it.
    //
    // Deliberately inverted from what the attribute name suggests: "0"
    // (every never-before-set attribute's own reliable starting value - see
    // every other HiddenFieldToggle in this app) means effects ARE shown;
    // non-"0" means the user explicitly collapsed them. An earlier attempt
    // gave HiddenField's own copy of the flag a "1" default (trying to make
    // shown the default) while HiddenAuxField's own copy stayed hardcoded at
    // "0" (it has no defaultValue parameter to override) - each button's own
    // CSS condition matched its own literal starting value independently, so
    // both showed at once instead of one hiding the other. Building this
    // from the standard, unmodified HiddenFieldToggle - both branches
    // sharing the one default they always agree on - avoids that entirely.
    printShowEffectsToggle() {
        let showEffectsAttr = this.getActionTypeAttribute("TechShowEffects");
        // The extra flag tells the Actions page whether any card's effects show, for its
        // Show/Hide All Effects button (WCSS-Footer.css, wuxActionsToolHideEffects).
        return `<input type="hidden" class="wuxTechEffects-flag" name="${showEffectsAttr}" value="0">
            ${WuxSheetMain.HiddenFieldToggle(showEffectsAttr,
            WuxSheetMain.Button(showEffectsAttr, "&#9662; Show Effects", "wuxShowEffectsButton"),
            WuxSheetMain.Button(showEffectsAttr, "&#9656; Hide Effects", "wuxShowEffectsButton"))}`;
    }

    // Overrides BaseFeatureDisplayBuilder's own version only to add the
    // toggle button's own row below the header - Name/Action Type/Range/Target/Cost (everything printHeaderBlockField
    // already prints) stay visible either way, matching the header of every
    // other technique display in the app; only printInfoBlock's effects
    // (below) collapse.
    printHeaderBlockField(contents, intro) {
        return `${super.printHeaderBlockField(contents, intro)}
            <div class="wuxCatalogSelectSection">
                ${this.printShowEffectsToggle()}
            </div>`;
    }

    // Overrides BaseTechniqueDisplayBuilder's own version to gate everything
    // it normally prints behind TechShowEffects too.
    printInfoBlock() {
        let showEffectsAttr = this.getActionTypeAttribute("TechShowEffects");
        let effectsContent = `${this.printTrigger()}
            ${this.printTraits()}
            ${this.printCoreEffects()}
            ${this.printOnEnter()}
            ${this.printCheckEffects()}
            ${this.printEndEffects()}
            ${this.printWillBreakEffects()}`;
        // HiddenAuxField (the "0"/default branch), not HiddenField - see
        // printShowEffectsToggle's own comment on why "0" means shown here.
        return this.printInfoBlockField(WuxSheetMain.HiddenAuxField(showEffectsAttr, effectsContent));
    }
}

// A row of the Actions page (printFormTechniqueFullActionDisplay, WuxGS-Base.js): the technique in
// one line, then its card. The stylesheet shows the card for a starred technique and the line for
// the others, whose card opens under the line ("Starred techniques", WCSS-Footer.css).
class TechniqueRepeaterDisplayBuilderStarred extends TechniqueRepeaterDisplayBuilderUsable {
    print() {
        return `${this.printTechniqueLine()}
            ${super.print()}`;
    }
    // "on" = starred. Nothing but this checkbox writes it.
    printStar() {
        return `<div class="wuxTechStar" title="Star: keep this technique's card at the top">
            <input type="checkbox" class="wuxTechStarToggle" name="${this.getActionTypeAttribute("TechStar")}" value="on">
            <span class="wuxTechStarOff">&#9734;</span><span class="wuxTechStarOn">&#9733;</span>
        </div>`;
    }
    printTechniqueLine() {
        return `<input type="hidden" class="wuxTechStar-flag" name="${this.getActionTypeAttribute("TechStar")}" value="0">
            ${this.printLineField(this.getActionTypeAttribute("TechStar", WuxDef._expand), this.getUnusableAttribute(), this.printStar(),
                this.printSpanActionTypeAttribute("TechName"),
                `<span class="wuxTechLineText" name="${this.getActionTypeAttribute("TechStar", WuxDef._max)}"></span>`,
                `@{${WuxDef.GetVariable("Action_Use")}}`)}`;
    }
    // The card's own star sits at the end of its Show/Hide Effects row, where it takes no room.
    printShowEffectsToggle() {
        return `${super.printShowEffectsToggle()}
            ${this.printStar()}`;
    }
}

class BaseItemDisplayBuilder extends BaseFeatureDisplayBuilder {
    constructor() {
        super();
    }

    // Title row, the flavor text just under it (as on technique cards), the
    // editable Quantity row (stored items only), then the Bulk / Value / Type strip.
    printHeaderBlock() {
        return this.printHeaderBlockField(
            `${this.printQuantity()}
            <div class="wuxFeatStrip">
            ${this.printBulk()}
            ${this.printBaseValue()}
            ${this.printItemType()}
        </div>`, this.printFlavorText());
    }

    printInfoBlock() {
        return this.printInfoBlockField(
            `${this.printTraits()}
            ${this.printLocation()}
            ${this.printCraft()}`);
    }

    printQuantity() {
        return "";
    }

    printPerFive() {
        return WuxSheetMain.HiddenField(this.getActionTypeAttribute("ItemPerFive"),
            `<div class="wuxFeatNote">${WuxDef.GetTitle("ItemPerFive")}</div>`);
    }
    printBulk() {}
    printBulkField (contents) {
        return this.printCellField("", "Bulk", contents);
    }
    printBaseValue() {}
    printBaseValueField (contents) {
        return this.printCellField("", "Value", `${contents}<span class="wuxFeatUnit">${WuxSheetMain.JinCoin()}</span>`, this.printPerFive());
    }
    printItemType() {
        return "";
    }
    printItemTypeField (contents) {
        return this.printCellField("", "Type", contents);
    }

    printFlavorText() {}
    printFlavorTextField (contents) {
        return `<div class="wuxFeatFlavor">${contents}</div>`;
    }

    printTraits() {}
    // Drawn as a technique card's Traits (BaseTechniqueDisplayBuilder.printTraitsField):
    // a one-line box, its label (plain text or a More Info button) in front.
    printTraitsField (title, contents) {
        return `<input type="hidden" class="wuxFeatSection-flag" value="Traits">
        <div class="wuxFeatSection">
            <div class="wuxFeatSectionTitle">${title}</div>
            <div class="wuxFeatSectionText">${contents}</div>
        </div>`;
    }
    // Where an ingredient is often found.
    printLocation() {
        return "";
    }
    // A labelled line in the old Traits look, for the (hidden) crafting line.
    printTagLineField (title, contents) {
        return `<div class="wuxFeatTraits"><div class="wuxFeatTag">${title}</div> ${contents}</div>`;
    }

    printCraft() {
        return "";
    }
}
// Item cards' crafting line (ItemRepeaterDisplayBuilder.printCraft) and its
// More Info listener (WuxGS-Backend.js) - off until a craft mode needs them.
BaseItemDisplayBuilder.ShowCrafting = false;

class ItemRepeaterDisplayBuilder extends BaseItemDisplayBuilder {
    constructor(baseDefinition, rootSuffix) {
        super();
        this.baseDefinition = baseDefinition;
        this.rootSuffix = rootSuffix;
    }

    getActionTypeAttribute (attribute, suffix) {
        if (this.rootSuffix != undefined) {
            suffix = `${suffix != undefined ? suffix : ""}${this.rootSuffix}`;
        }
        return this.baseDefinition.getAttribute(`-${WuxDef.GetVariable(attribute, suffix)}`);
    }
    printSpan (fieldName) {
        return `<span name="${fieldName}"></span>`;
    }
    printSpanActionTypeAttribute (attribute, suffix) {
        return `<span name="${this.getActionTypeAttribute(attribute, suffix)}"></span>`;
    }
    // name: the button's own visible label (fixed text - items have nothing
    // per-instance like techniques' live effect text to show here instead).
    // fieldName: the row's own already-computed content attribute - still
    // used to gate button-vs-plain-text (HiddenSpanFieldToggle), same as
    // when this held an inline tooltip. moreInfoFieldName: the per-row
    // trigger attribute the button is bound to - clicking it fires a shared
    // listener (WuxGS-Backend.js) that reads fieldName's current value and
    // forwards it to the Manual popup (WuxWorkerManual.OpenManualWithContent,
    // Worker-Gear.js) instead of showing a hover tooltip.
    printAttributeTooltip (name, fieldName, moreInfoFieldName) {
        return WuxSheetMain.HiddenSpanFieldToggle(fieldName,
            this.printMoreInfoButton(name, moreInfoFieldName),
            `${name}`);
    }

    // Optional read-only count badge before the name ("x3"), for equipped items.
    // wuxHiddenSingleCount-flag mirrors the count so CSS (WCSS-Footer.css) hides
    // the badge at exactly 1.
    setCountAttribute(countAttribute) {
        this.countAttribute = countAttribute;
    }
    // Optional editable Quantity row under the title, for stored items: the count
    // field between Remove One / Add One buttons (Gear_CountDown / Gear_CountUp,
    // WuxWorkerGear.AdjustItemCount).
    setQuantityAttribute(countAttribute, downAttribute, upAttribute) {
        this.quantityAttribute = countAttribute;
        this.quantityDownAttribute = downAttribute;
        this.quantityUpAttribute = upAttribute;
    }
    printQuantity() {
        if (!this.quantityAttribute) {
            return "";
        }
        return `<div class="wuxFeatQty">
            <span class="wuxFeatQtyLabel">Quantity</span>
            <div class="wuxFeatQtyStepper">
                ${WuxSheetMain.Button(this.quantityDownAttribute, "&minus;", "wuxFeatQtyStep")}
                <input type="number" class="wuxFeatQtyInput" name="${this.quantityAttribute}" value="1" min="0">
                ${WuxSheetMain.Button(this.quantityUpAttribute, "&plus;", "wuxFeatQtyStep")}
            </div>
            <span class="wuxFeatQtyHint">owned</span>
        </div>`;
    }
    // The item's group colours the card's left edge and its chip. A consumable's edge takes the
    // colour of its technique's action type instead, from the flag in front.
    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatItemAction-flag" name="${WuxDef.Get("Action").getAttribute(`-${WuxDef.GetVariable("TechDisplayType")}`)}" value="0">
        <input type="hidden" class="wuxFeatAccent-flag" name="${this.getActionTypeAttribute("ItemGroup")}" value="0">`;
    }
    printName() {
        let countInput = this.countAttribute
            ? `<input type="hidden" class="wuxHiddenSingleCount-flag" name="${this.countAttribute}" value="0">
               <span class="wuxFeatureHeaderNameCount">&times;<span name="${this.countAttribute}">0</span></span>`
            : "";
        let contents = `${countInput}${this.printSpanActionTypeAttribute("ItemName")}`;
        return this.printNameField(contents);
    }
    // The group alone ("Weapon"); its category ("Scattershot") is the strip's
    // Type cell, piggybacked onto ItemGroup's max slot (WJS-Service.js).
    printActionType () {
        let fieldName = this.getActionTypeAttribute("ItemGroup");
        return this.printActionTypeField(
            `<input type="hidden" class="wuxFeatChip-flag" name="${fieldName}">`,
            this.printSpan(fieldName));
    }
    printItemType() {
        let fieldName = this.getActionTypeAttribute("ItemGroup", WuxDef._max);
        return WuxSheetMain.HiddenField(fieldName, this.printItemTypeField(this.printSpan(fieldName)));
    }
    printBulk() {
        let fieldName = this.getActionTypeAttribute("ItemBulk");
        return WuxSheetMain.HiddenField(fieldName, this.printBulkField(this.printSpan(fieldName)));
    }
    printBaseValue() {
        let fieldName = this.getActionTypeAttribute("ItemBaseValue");
        return WuxSheetMain.HiddenField(fieldName, this.printBaseValueField(this.printSpan(fieldName)));
    }
    printFlavorText() {
        let fieldName = this.getActionTypeAttribute("ItemDescription");
        return WuxSheetMain.HiddenField(fieldName, this.printFlavorTextField(this.printSpan(fieldName)));
    }
    printTraits() {
        let fieldName = this.getActionTypeAttribute("ItemTrait");
        return WuxSheetMain.HiddenField(fieldName,
            this.printTraitsField(
                this.printAttributeTooltip("Traits", fieldName, this.getActionTypeAttribute("ItemTrait", WuxDef._moreinfo)),
                this.printSpan(fieldName)
            )
        );
    }
    printLocation() {
        let fieldName = this.getActionTypeAttribute("ItemLocation");
        return WuxSheetMain.HiddenField(fieldName,
            this.printTraitsField(WuxDef.GetTitle("ItemLocation"), this.printSpan(fieldName)));
    }
    // The item's crafting recipe (DC/skill check, time, components - see
    // ItemDisplayData.setCrafting, WAPI-Database.js) as its own line, shown only
    // when the item has crafting data (ItemCraft's base slot); "Craft" opens the
    // same recipe in the Manual (the listener reads ItemCraft, Worker-Gear.js).
    // Hidden until there's a craft mode to show it in: set
    // BaseItemDisplayBuilder.ShowCrafting to true to bring it back. The worker
    // still writes the ItemCraft fields, so the recipe is there when it returns.
    printCraft() {
        if (!BaseItemDisplayBuilder.ShowCrafting) {
            return "";
        }
        let fieldName = this.getActionTypeAttribute("ItemCraft");
        return WuxSheetMain.HiddenField(fieldName,
            this.printTagLineField(
                this.printMoreInfoButton("Craft", this.getActionTypeAttribute("ItemCraft", WuxDef._moreinfo)),
                this.printSpan(fieldName)
            )
        );
    }
}
