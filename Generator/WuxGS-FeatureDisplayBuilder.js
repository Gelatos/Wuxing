class BaseFeatureDisplayBuilder {
    constructor() {
        this.featureBonusClasses = "";
        this.extraContents = "";
        this.headContents = "";
    }

    // Shown in the card's header, right under the rank and variant controls (the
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
    // bottom. The hidden flag in front of it carries the action type or item group,
    // which colours the card's left edge (WCSS-Footer.css, "Feature cards").
    printCard (extraContents) {
        return `${this.printAccentFlag()}
            <div class="wuxFeatCard">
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
    // stack when the name needs the room), then the rank and variant
    // controls, then headContents (setHeadContents), then intro (a technique's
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
            ${this.printControls()}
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

    printControls() {
        let contents = `${this.printRankButtons()}${this.printVariants()}`;
        return contents.trim() == "" ? "" : `<div class="wuxFeatControls">${contents}</div>`;
    }

    // One labelled box of the info strip under the title.
    printCellField (cellClass, label, main, note) {
        return `<div class="wuxFeatCell${cellClass != "" ? ` ${cellClass}` : ""}">
            <div class="wuxFeatCellLabel">${label}</div>
            <div class="wuxFeatCellMain">${main}</div>
            ${note != undefined ? note : ""}
        </div>`;
    }

    printVariants() {}

    // Increase/Decrease Rank - only TechniqueRepeaterDisplayBuilderUsable
    // overrides this (the Actions page's sections are the only repeaters with a rank
    // to change). Explicit "" (not the bare no-return stub printVariants() uses
    // above, which prints literally as the string "undefined" unless every
    // other subclass remembers to override it back to "" - see
    // BaseTechniqueDisplayBuilder's own printVariants() comment) since every
    // other caller here (items, static/non-repeater technique displays) has
    // nothing to print for this.
    printRankButtons() {
        return "";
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

    // BaseFeatureDisplayBuilder's own printVariants() stub returns undefined
    // (no return statement), which prints literally as the string "undefined" -
    // TechniqueRepeaterDisplayBuilder (real variant-switcher buttons) overrides
    // this with actual content, but every static/non-repeater technique builder
    // (TechniqueDisplayBuilder and its subclasses) never did, matching the same
    // bug already fixed for BaseItemDisplayBuilder.
    printVariants() {
        return "";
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
            ${this.printWillBreakEffects()}
            ${this.printEnhancementEffects()}`);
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
    printEnCostField (contents) {
        return `<span class="wuxFeatQi">${contents} ${WuxDef.GetTitle("EN")}</span>`;
    }
    printWillCostField (contents) {
        return `<span class="wuxFeatWill">${contents} Will</span>`;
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

    printEndEffects() {}
    printEndEffectsField(contents) {
        return `<div class="wuxFeatEnd">${contents}</div>`;
    }

    printWillBreakEffects() {}
    printWillBreakEffectsField (title, contents) {
        return this.printSectionField(this.printSectionFlag("WillBreak"), title, contents);
    }

    printEnhancementEffects() {}
    // Title_TechEnhancement is a fixed, technique-independent definition (the
    // same writeup for every technique's Enhancement section) - reuses the
    // existing status-effect More Info mechanism directly
    // (WuxWorkerManual.OpenManualWithDefinitions via the definition's own
    // _moreinfo attribute) instead of the per-technique embedded-content path,
    // since there's nothing per-technique to embed.
    printEnhancementEffectsField(contents) {
        let enhancementDef = WuxDef.Get("Title_TechEnhancement");
        let title = this.printMoreInfoButton(enhancementDef.getTitle(), enhancementDef.getAttribute(WuxDef._moreinfo));
        return this.printSectionField(this.printSectionFlag("Enhance"), title, contents,
            `<span class="wuxFeatPerRank">per rank</span>`);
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
        return `<input type="hidden" class="wuxFeatAccent-flag" value="${this.displayData.actionType}">`;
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
            contents += this.printEnCostField(this.printSpan(this.displayData.enCost));
        }
        if (this.displayData.willCost != "") {
            contents += this.printWillCostField(this.printSpan(this.displayData.willCost));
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
            this.printSpan(this.displayData.getCoreEffects("\n"))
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

    printCheckEffects() {
        if (this.displayData.checkEffect == "") {
            return "";
        }
        return this.printCheckEffectsField(
            this.printSectionFlag(this.displayData.checkType),
            this.printTooltip(this.displayData.checkType, "Skill Check Effects", this.displayData.checkEffect.effectTypeDesc,
                this.displayData.definition.getAttribute("_moreinfo_check")),
            this.printSpan(this.displayData.getCheckEffects("\n"))
        );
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
            this.printSpan(this.displayData.getWillBreakEffects("\n"))
        );
    }
    printEnhancementEffects() {
        if (this.displayData.enhanceEffect == "") {
            return "";
        }
        return this.printEnhancementEffectsField(
            this.printSpan(this.displayData.getEnhanceEffects("\n"))
        );
    }
}

class TechniqueDisplayBuilderUsable extends TechniqueDisplayBuilder {
    printName() {
        return this.printNameField(this.printUseButton(this.displayData.getSheetRollTemplate(true), this.printSpan(this.displayData.name)));
    }
}

class TechniqueDisplayBuilderUsableWithCount extends TechniqueDisplayBuilderUsable {
    setCountAttribute(countAttribute) {
        this.countAttribute = countAttribute;
    }
    printName() {
        // wuxHiddenSingleCount-flag mirrors the count attribute's own value so
        // the adjacent-sibling CSS rule (WCSS-Footer.css) can hide the count
        // span specifically when it's exactly "1" - "1 Longbow"/"1 Heal Gel"
        // is redundant, only 2+ needs the prefix.
        let countInput = this.countAttribute
            ? `<input type="hidden" class="wuxHiddenSingleCount-flag" name="${this.countAttribute}" value="0">
               <span class="wuxFeatureHeaderNameCount">&times;<span name="${this.countAttribute}">0</span></span>`
            : "";
        let contents = `${countInput}${this.printUseButton(this.displayData.getSheetRollTemplate(true), this.printSpan(this.displayData.name))}`;
        return this.printNameField(contents);
    }
}

// A basic action's card on the Actions page: printed into the sheet rather than stored in
// a repeating row, but with the same controls as the rows (TechniqueRepeaterDisplayBuilderUsable
// below) - Show/Hide Effects, and rank buttons on the ones that can be ranked. displayData is
// built with stat references (buildBasicTechniqueCard, WuxGS-Base.js), which show on the card as
// live values and stay references in its roll.
class BasicTechniqueDisplayBuilder extends TechniqueDisplayBuilderUsable {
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
    printRankButtons() {
        let technique = this.displayData.technique;
        if (!WuxTechSections.IsRankable(technique)) {
            return "";
        }
        let printButton = (suffix, icon, className) => WuxSheetMain.Button(this.getBasicAttribute(suffix),
            `<span class='wuxFeatureButtonIcon wuxRankButtonIcon-${icon}'></span>`, className);
        let rankDownButton = printButton("_techrankdown", "Down", technique.rank > 1 ? "wuxFeatureButton" : "wuxFeatureButtonDisabled");
        let rankUpButton = WuxSheetMain.HiddenSpanFieldToggle(this.getBasicAttribute("_techcanrankup"),
            printButton("_techrankup", "Up", "wuxFeatureButton"),
            printButton("_techrankup", "Up", "wuxFeatureButtonDisabled"));
        return `<div class="wuxTechRankButtons"><span class="wuxTechRankButtonsLabel">Rank</span>${rankDownButton}${rankUpButton}</div>`;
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
        return `<input type="hidden" class="wuxFeatAccent-flag" name="${this.getActionTypeAttribute("TechDisplayType")}" value="0">`;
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
    printVariants() {
        // 6 slots (2 per attribute pair, base+max - see WJS-Service.js) each hold
        // "ElementName:TechniqueName". CSS matches the ElementName prefix to pick each
        // button's icon (WCSS-Specialized.css). Clicking a button submits its own slot
        // index to the shared select field (pair 3), which Worker-Actions.js /
        // Worker-InspectPopup.js read to find that slot's TechniqueName and swap the
        // display to it. Submitted as i+1 (1-6), not the raw 0-5 index - slot 0's
        // button would otherwise submit "0", the same sentinel this codebase uses
        // everywhere for "off/unset", so if the field's current value was already
        // "0" (its normal resting state), clicking that one button was a no-op:
        // Roll20 only fires change on an actual value transition. Both swap handlers
        // subtract 1 back off before indexing into their own 0-based slot arrays.
        let selectField = this.getActionTypeAttribute("TechVariant", "3");
        let buttons = "";
        for (let i = 0; i < 6; i++) {
            let pairIndex = Math.floor(i / 2);
            let pairSuffix = pairIndex == 0 ? "" : `${pairIndex}`;
            let fieldName = i % 2 == 1
                ? this.getActionTypeAttribute("TechVariant", `${pairSuffix}${WuxDef._max}`)
                : this.getActionTypeAttribute("TechVariant", pairSuffix);
            buttons += `<input type="hidden" class="wuxTechVariant-flag" name="${fieldName}" value="0">
            ${WuxSheetMain.Button(selectField, "", "wuxTechVariantButton", `${i + 1}`)}`;
        }
        // Each slot is a fixed element index (see WJS-Service.js), not sequentially
        // packed, so no single slot reliably indicates "nothing to show" - the whole
        // row hides in CSS instead, based on whether any of the 6 flags is non-empty.
        return `<div class="wuxTechVariantButtons"><span class="wuxTechVariantButtonsLabel">Variant</span>${buttons}</div>`;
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
    // Qi and Will (Will piggybacks on TechEnCost's max slot - see WJS-Service.js),
    // or "Free" when both are 0: the two flags in front of it must both read "0".
    printCost() {
        let enField = this.getActionTypeAttribute("TechEnCost");
        let willField = this.getActionTypeAttribute("TechEnCost", WuxDef._max);
        return this.printCostField(
            `${WuxSheetMain.HiddenSpanField(enField, this.printEnCostField(this.printSpan(enField)))}
            ${WuxSheetMain.HiddenSpanField(willField, this.printWillCostField(this.printSpan(willField)))}
            <input type="hidden" class="wuxFeatFreeA-flag" name="${enField}" value="0"><input type="hidden" class="wuxFeatFreeB-flag" name="${willField}" value="0"><span class="wuxFeatFreeText">Free</span>`);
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
                this.printSpan(fieldName)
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
    printEnhancementEffects() {
        // Enhance effect text is piggybacked onto TechOnEnter's max slot.
        let fieldName = this.getActionTypeAttribute("TechOnEnter", WuxDef._max);
        return WuxSheetMain.HiddenField(fieldName,
            this.printEnhancementEffectsField(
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
    printRankButtons() {
        let rankUpField = this.getActionTypeAttribute("TechRankUp");
        // wuxRankButtonIcon-Up/-Down are empty spans - the triangle itself is
        // drawn in pure CSS (WCSS-Specialized.css), not a text character, so
        // it can't overflow the button's box the way an arrow glyph did.
        let rankUpButton = WuxSheetMain.HiddenSpanFieldToggle(this.getActionTypeAttribute("TechRankUp", WuxDef._max),
            WuxSheetMain.Button(rankUpField, "<span class='wuxFeatureButtonIcon wuxRankButtonIcon-Up'></span>", "wuxFeatureButton"),
            WuxSheetMain.Button(rankUpField, "<span class='wuxFeatureButtonIcon wuxRankButtonIcon-Up'></span>", "wuxFeatureButtonDisabled"));
        let rankDownField = this.getActionTypeAttribute("TechRankDown");
        let rankDownButton = WuxSheetMain.HiddenSpanFieldToggle(this.getActionTypeAttribute("TechRankDown", WuxDef._max),
            WuxSheetMain.Button(rankDownField, "<span class='wuxFeatureButtonIcon wuxRankButtonIcon-Down'></span>", "wuxFeatureButton"),
            WuxSheetMain.Button(rankDownField, "<span class='wuxFeatureButtonIcon wuxRankButtonIcon-Down'></span>", "wuxFeatureButtonDisabled"));
        let contents = `<div class="wuxTechRankButtons"><span class="wuxTechRankButtonsLabel">Rank</span>${rankDownButton}${rankUpButton}</div>`;

        // Only techniques with an enhancement effect can have their rank
        // increased at all - same gate printEnhancementEffects' own text
        // used to apply to this whole block back when the buttons lived
        // there (TechOnEnter's max slot is empty for a technique with no
        // enhancement effect, so HiddenField hides this row entirely for
        // those instead of showing a permanently-disabled pair of arrows).
        let fieldName = this.getActionTypeAttribute("TechOnEnter", WuxDef._max);
        return WuxSheetMain.HiddenField(fieldName, contents);
    }

    // Show/Hide Effects toggle - same button/format the Gear tab's owned-item
    // technique section and the Learned Styles list already use
    // (printCatalogItemTechniqueSection/addStyleListRepeaterContents,
    // WuxGS-Base.js: wuxShowEffectsButton class, TechShowEffects attribute,
    // HiddenFieldToggle). Name/Variants/Rank buttons (printRankButtons above)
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
    // toggle button's own row below the header - Name/Variants/Rank
    // buttons/Action Type/Range/Target/Cost (everything printHeaderBlockField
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
            ${this.printWillBreakEffects()}
            ${this.printEnhancementEffects()}`;
        // HiddenAuxField (the "0"/default branch), not HiddenField - see
        // printShowEffectsToggle's own comment on why "0" means shown here.
        return this.printInfoBlockField(WuxSheetMain.HiddenAuxField(showEffectsAttr, effectsContent));
    }
}

class BaseItemDisplayBuilder extends BaseFeatureDisplayBuilder {
    constructor() {
        super();
    }

    // Items have no variants concept - overrides the inherited stub (which
    // returns undefined, printed literally as the string "undefined" by
    // printHeaderBlockField's template) with an explicit empty string.
    printVariants() {
        return "";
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
        return this.printCellField("", "Bulk", contents, this.printPerFive());
    }
    printBaseValue() {}
    printBaseValueField (contents) {
        return this.printCellField("", "Value", `${contents}<span class="wuxFeatUnit"> J</span>`, this.printPerFive());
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
    // The item's group colours the card's left edge and its chip.
    printAccentFlag() {
        return `<input type="hidden" class="wuxFeatAccent-flag" name="${this.getActionTypeAttribute("ItemGroup")}" value="0">`;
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
