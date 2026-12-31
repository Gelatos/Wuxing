class TechniqueAssessment {
    constructor(technique, sheet, row, versionColumn, assessColumn, generatedGroupsColumn) {
        this.sheet = sheet;
        this.row = row;
        this.versionColumn = versionColumn;
        this.assessColumn = assessColumn;
        this.generatedGroupsColumn = generatedGroupsColumn;

        this.technique = technique;
        this.assessment = "";
        this.averagePoints = 0;
        this.assessmentPercentage = 0;
        this.pointDifference = undefined;
        this.isInvalid = false;
        this.invalidReason = "";
        this.cappedDamage = [];
        this.cappedWill = [];
        this.hasDamageRider = false;
        this.damageCapWarning = "";
        this.favorWarning = "";

        this.impactTraits = {};
        this.utilitySet = false;

        this.target = technique.target;
        this.size = technique.size;
        this.onEnterEffect = false;
        this.statusCount = 0;
        this.addedStatuses = [];

        this.basePoints = 8;
        this.points = 0;
        this.defenseModifier = 0;
        this.defenseModName = "";
        this.setDefenseModifier();
        this.pointsCalc = "";
        this.pointsRubric = "";
        this.willbreakPoints = 0;
        this.willbreakPointsRubric = "";
        this.patience = 0;
        this.pointBreakdown = [];

        this.dps = 0;
        this.lowDps = 0;
        this.highDps = 0;
        this.dpsVariance = false;

        this.will = 0;
        this.lowWill = 0;
        this.highWill = 0;
        this.willVariance = false;

        this.structureCount = 0;
        this.structureHP = 0;
        this.structureArmor = 0;

        this.favor = 0;
        this.lowFavor = 0;
        this.highFavor = 0;
        this.favorVariance = false;

        this.request = 0;
        this.lowRequest = 0;
        this.highRequest = 0;
        this.requestVariance = false;

        this.isCombat = false;
        this.isSocial = false;

        this.assessTechnique();
    }

    setDefenseModifier() {
        let modNames = [];
        let defenseValue = parseInt(this.technique.coreDefense);
        if (this.technique.coreDefense == "") {
            this.defenseModifier += 0.65;
            modNames.push("Unavoidable");
        }
        else if (!isNaN(defenseValue)) {
            defenseValue -= this.technique.tier + 4;
            if (defenseValue <= 5) {
                this.defenseModifier += 0.5;
                modNames.push("Easy DC");
            }
            else if (defenseValue >= 9) {
                this.defenseModifier -= 0.2;
                modNames.push("Hard DC");
            }
        }
        else {
            let accurateDefenses = ["Evasion", "Insight"];
            if (accurateDefenses.some(type => type == this.technique.coreDefense)) {
                this.defenseModifier += 0.25;
                modNames.push("Effective");
            }
        }
        if (this.technique.impacts.includes("Truehit")) {
            this.defenseModifier += 0.4;
            modNames.push("Truehit");
        }
        if (this.technique.impacts.includes("Accurate")) {
            this.defenseModifier += 0.2;
            modNames.push("Accurate");
        }
        this.defenseModName = modNames.join(", ");
    }

    setAssessment() {
        if (this.technique.en > this.getEnergyRestriction()) {
            this.isInvalid = true;
            this.invalidReason = "Costs more Qi than its tier allows";
        }
        if (this.isInvalid) {
            this.assessment = "INVALID";
            return;
        }
        if (this.assessmentPercentage == undefined) {
            this.assessment = "???";
            return;
        }

        // Against its budget, a technique may be 4 points under or over (6 for a Full or Social
        // action) before it is Too Weak or Too Strong. Within 1 point it is Average.
        if (this.pointDifference != undefined) {
            let difference = Math.round(this.pointDifference);
            if (difference <= -this.ratingRange) {
                this.assessment = "Too Weak";
            } else if (difference < -1) {
                this.assessment = "Weak";
            } else if (difference <= 1) {
                this.assessment = "Average";
            } else if (difference < this.ratingRange) {
                this.assessment = "Strong";
            } else {
                this.assessment = "Too Strong";
            }
            return;
        }

        if (this.assessmentPercentage < 20) {
            this.assessment = "Too Weak";
        } else if (this.assessmentPercentage < 40) {
            this.assessment = "Weak";
        } else if (this.assessmentPercentage < 60) {
            this.assessment = "Average";
        } else if (this.assessmentPercentage < 80) {
            this.assessment = "Strong";
        } else {
            this.assessment = "Too Strong";
        }
    }

    // The most Potency a technique's HP damage may add up to, by its Qi cost. Set so one turn (two
    // Quicks or one Full, plus 2x from Swifts and 2x from an ally's Tempo) can't drop a healthy
    // character. That only needs 12x for a Full and 6x for a Quick, so a technique with a rider (bonus
    // damage that needs a status or Burst) may reach those at any Qi cost. The rest climb to them.
    // A Tempo stays at 4x and a Swift at 2x, rider or not. A technique that costs Harmony has no cap.
    getDamageCap() {
        if (this.technique.boon > 0) {
            return Infinity;
        }
        if (this.technique.action == "Swift") {
            return 2;
        }
        if (this.technique.action == "Tempo") {
            return 4;
        }
        if (this.hasDamageRider) {
            return this.isFullAction() ? 12 : 6;
        }
        let qi = parseInt(this.technique.en);
        qi = isNaN(qi) ? 0 : Math.min(qi, 5);
        if (this.isFullAction()) {
            return [6, 6, 8, 9, 10, 12][qi];
        }
        return [4, 4, 4, 5, 6, 6][qi];
    }

    // The most Potency a technique's Will damage may add up to: no technique empties a full Will on
    // its own. The lowest Will is about 9x, which breaks in about 2 turns of Social techniques, so
    // 6x and one more 1x hit are safe in a turn but an ally's 2x Tempo or several Asides may not be.
    // Unlike HP, a rider or a Harmony cost never raises it.
    getWillCap() {
        switch (this.technique.action) {
            case "Swift":
            case "Aside":
                return 1;
            case "Tempo":
                return 2;
            default:
                return this.isFullAction() ? 6 : 3;
        }
    }

    // Adds an effect that lowers a target's Will (Psyche damage or lost Will) to the total checked
    // against the Will cap, counted the same way as HP damage.
    addCappedWill(effect, attributeHandler) {
        if (effect.target == "Self") {
            return;
        }
        let ranks = effect.subType == "Burst Damage" ? 3 : 1;
        this.cappedWill.push(ranks * this.getDiceFormula(effect, attributeHandler).value / this.potencyPoints);
    }

    // Adds a damage effect to the total checked against the cap: every one that deals HP damage to a
    // target (Psyche hits Will, which has a cap of its own), and bonus damage as if its condition is met (Burst Damage
    // for all 3 ranks a character can hold). Potency Dice and Edge count for their share of a full
    // Potency, so 6 Potency Dice (24 points) count as 4 Potency.
    addCappedDamage(effect, attributeHandler) {
        if (effect.effect == "Dmg_Psyche") {
            this.addCappedWill(effect, attributeHandler);
            return;
        }
        if (effect.target == "Self") {
            return;
        }
        if (["Status", "Cond", "Burst Damage"].includes(effect.subType.split(":")[0])) {
            this.hasDamageRider = true;
        }
        let ranks = effect.subType == "Burst Damage" ? 3 : 1;
        this.cappedDamage.push(ranks * this.getDiceFormula(effect, attributeHandler).value / this.potencyPoints);
    }

    checkDamageCap() {
        let format = value => `${Math.round(value * 10) / 10}`;
        let check = function (name, values, cap) {
            let total = values.reduce((sum, value) => sum + value, 0);
            if (total <= cap + 0.001) {
                return "";
            }
            let parts = values.length > 1 ? ` (${values.map(format).join(" + ")})` : "";
            return `Over the damage cap: all ${name} damage together is worth ${format(total)}x Potency${parts}, and the cap is ${cap}x.`;
        };
        this.damageCapWarning = [
            check("HP", this.cappedDamage, this.getDamageCap()),
            check("Will", this.cappedWill, this.getWillCap())
        ].filter(warning => warning != "").join("\n");
    }

    // Favor belongs behind a Will Break, where it is always (Tier + 1)d6 + Edge. Favor gained without
    // one is at most 2 at tier 1-2, 3 at tier 3-4 and 4 from tier 5, and costs at least 3 Qi unless a
    // job grants it.
    checkFavorLimit(effect, attributeHandler) {
        let favor = this.getDiceFormula(effect, attributeHandler).value;
        if (effect.target == "Self" || favor <= 0) {
            return;
        }
        let tier = parseInt(this.technique.tier);
        let warnings = [];
        if (effect.defense == "WillBreak") {
            let workers = effect.formula.workers;
            let isEdge = workers.length == 1 && workers[0].definitionName == "Edge" && parseFloat(workers[0].multiplier) == 1;
            if (parseInt(effect.dVal) != tier + 1 || PotencyRoll.isPotencyDice(effect) || PotencyRoll.getDiceType(effect) != 6 || !isEdge) {
                warnings.push(`Favor from a Will Break is ${tier + 1}d6 + Edge at tier ${tier}`);
            }
        } else {
            let limit = tier >= 5 ? 4 : tier >= 3 ? 3 : 2;
            if (favor > limit) {
                warnings.push(`Favor without a Will Break is at most ${limit} at tier ${tier}`);
            }
            let isJob = !["", "Style", "Basic", "Perk", "Gear", "Custom"].includes(this.technique.techSet);
            if (!isJob && !(parseInt(this.technique.en) >= 3)) {
                warnings.push("Favor without a Will Break costs at least 3 Qi outside of jobs");
            }
        }
        if (warnings.length > 0) {
            this.favorWarning = `Favor limit: ${warnings.join("; ")}.`;
        }
    }

    printCellValues() {
        // The rating says so too, so it shows in the table and can be filtered for.
        this.checkDamageCap();
        if (this.damageCapWarning != "" && !this.isInvalid) {
            this.assessment += " (Over Cap)";
        }
        if (this.favorWarning != "" && !this.isInvalid) {
            this.assessment += " (Favor Limit)";
        }
        this.printAssessmentNote();
        this.printAssessmentPointValues();
        this.printVersionChange();
        this.printSortingValues();
    }
    printAssessmentNote() {
        let range = this.sheet.getRange(this.row, this.assessColumn, 1, 1);
        if (this.isInvalid) {
            range.setNote(this.invalidReason);
            return;
        }
        range.setNote(this.getAssessmentNote());
    }
    printAssessmentPointValues() {
        let values = [];
        values[0] = [this.assessment, `${this.pointVarianceRange()}\n${this.points}; ${this.pointBreakdown[0].points}`];
        for (let i = 1; i < this.pointBreakdown.length; i++) {
            values.push(["", `${this.pointBreakdown[i].points}; ${this.pointBreakdown[i].rubric}`]);
        }

        let range = this.sheet.getRange(this.row, this.assessColumn, this.pointBreakdown.length, 2);
        range.setValues(values);
    }
    printVersionChange() {
        let range = this.sheet.getRange(this.row, this.versionColumn, 1, 1);
        range.setValue("CHANGE");
    }
    printSortingValues() {
        let range = this.sheet.getRange(this.row, this.generatedGroupsColumn, 1, 1);
        range.setValue(this.printImpactTraits());
    }

    getAssessmentNote() {
        let output = this.damageCapWarning != "" ? `${this.damageCapWarning}\n` : "";
        output += this.favorWarning != "" ? `${this.favorWarning}\n` : "";
        output += `Point ${this.pointsCalc != "" ? this.pointsCalc : " (Avg)"}: `;
        output += this.pointVarianceRange();
        output += `\nTotal Points: ${this.points}\n${this.pointsRubric}`;
        if (this.willbreakPoints > 0) {
            output += `\nWill Break: ${this.willbreakPoints}\n${this.willbreakPointsRubric}`;
        }
        output += "\n";

        if (this.dps > 0) {
            output += `\nDPS: ${this.lowDps} => ${this.dps} <= ${this.highDps}`;
            if (this.dpsVariance) {
                output += " (High Variance)";
            }
        }
        if (this.will > 0) {
            output += `\nWill: ${this.lowWill} => ${this.will} <= ${this.highWill}`;
            if (this.willVariance) {
                output += " (High Variance)";
            }
        }
        if (this.favor > 0) {
            output += `\nFavor: ${this.lowFavor} => ${this.favor} <= ${this.highFavor}`;
            if (this.favorVariance) {
                output += " (High Variance)";
            }
        }
        if (this.request > 0) {
            output += `\nRequest: ${this.lowRequest} => ${this.request} <= ${this.highRequest}`;
            if (this.requestVariance) {
                output += " (High Variance)";
            }
        }
        return output;
    }

    printImpactTraits() {
        let output = "";
        if (this.isCombat) {
            this.addImpactTrait("TechFilterType_Combat");
        }
        else if (this.isSocial) {
            this.addImpactTrait("TechFilterType_Social")
        }
        for(let key in this.impactTraits) {
            if (output != "") {
                output += "; ";
            }
            if (this.impactTraits[key] == "") {
                output += key;
            }
            else {
                output += `${key}-${this.impactTraits[key]}`
            }
        }
        return output;
    }

    // How far from its budget a technique is when it becomes Too Weak or Too Strong.
    get ratingRange() {
        return this.isFullAction() ? 7 : 5;
    }

    pointVarianceRange() {

        let restTypes = ["Brief", "Short", "Long"];
        if (restTypes.includes(this.technique.action) || this.technique.action == "Passive" || this.technique.action == "Boost") {
            return "0 < 15 < 30";
        }

        // The lowest and highest points still in range, with the budget marked between them.
        let reach = this.ratingRange - 1;
        return `${this.averagePoints - reach} <${this.averagePoints}. <${this.averagePoints + reach}`;
    }

    assessTechnique() {
        let assessor = this;
        let attributeHandler = this.getFakeAttributeHandler();

        if (this.technique.forms.includes("OnEnter")) {
            assessor.onEnterEffect = true;
        }

        // Damage is valued by its Potency and a Request at face value; every other effect is worth
        // a quarter more.
        this.technique.effects.iterate(function (effect) {
            assessor.pointBreakdown.push({points: 0, rubric: ""});
            assessor.effectScale = ["Damage", "Request"].includes(effect.type) ? 1 : assessor.otherEffectScale;
            assessor.assessEffect(effect, attributeHandler);
        });

        this.effectScale = this.otherEffectScale;
        this.getStructureAssessment();
        this.effectScale = 1;
        let customPoints = this.sheet.getRange(this.row, this.assessColumn + 2, 1, 1).getValues()[0];
        customPoints = isNaN(parseInt(customPoints)) ? 0 : parseInt(customPoints);
        if (customPoints != 0) {
            this.addPointsRubric(customPoints, `(Custom)`)
        }

        this.setAveragePoint(this.getEnergy(), this.technique);

        if (this.points == 0) {
            this.assessmentPercentage = undefined;
            this.setAssessment();
        } else {
            let restTypes = ["Brief", "Short", "Long"];
            if (restTypes.includes(this.technique.action) || this.technique.action == "Passive" || this.technique.action == "Boost") {
                this.assessmentPercentage = 20 + (assessor.points * 2);
            }
            else {
                this.pointDifference = assessor.points - this.averagePoints;
                this.assessmentPercentage = 50 + (this.pointDifference * 100 / this.averagePoints);
            }
            this.setAssessment();
            this.getVarianceCalculation();
        }
    }

    getFakeAttributeHandler() {
        let attributeHandler = new AttributeHandler();
        attributeHandler.addMod(WuxDef.GetVariable("Attr_BOD"));
        attributeHandler.current[WuxDef.GetVariable("Attr_BOD")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("Attr_PRC"));
        attributeHandler.current[WuxDef.GetVariable("Attr_PRC")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("Attr_QCK"));
        attributeHandler.current[WuxDef.GetVariable("Attr_QCK")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("Attr_CNV"));
        attributeHandler.current[WuxDef.GetVariable("Attr_CNV")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("Attr_INT"));
        attributeHandler.current[WuxDef.GetVariable("Attr_INT")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("Attr_RSN"));
        attributeHandler.current[WuxDef.GetVariable("Attr_RSN")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("SB_MAX"));
        attributeHandler.current[WuxDef.GetVariable("SB_MAX")] = 3;
        attributeHandler.addMod(WuxDef.GetVariable("Potency"));
        // Each Potency an effect deals is worth 6 points. Its dice aren't counted separately.
        attributeHandler.current[WuxDef.GetVariable("Potency")] = 6;
        attributeHandler.addMod(WuxDef.GetVariable("PotencyDice"));
        attributeHandler.current[WuxDef.GetVariable("PotencyDice")] = 0;
        // Edge used on its own, without its Potency Dice, is worth 2 (potencyDicePoints has the dice).
        attributeHandler.addMod(WuxDef.GetVariable("Edge"));
        attributeHandler.current[WuxDef.GetVariable("Edge")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("SB_ExcellentDef"));
        attributeHandler.current[WuxDef.GetVariable("SB_ExcellentDef")] = 5;
        attributeHandler.addMod(WuxDef.GetVariable("SB_GreatDef"));
        attributeHandler.current[WuxDef.GetVariable("SB_GreatDef")] = 4;
        attributeHandler.addMod(WuxDef.GetVariable("SB_GoodDef"));
        attributeHandler.current[WuxDef.GetVariable("SB_GoodDef")] = 3;
        attributeHandler.addMod(WuxDef.GetVariable("SB_MedDef"));
        attributeHandler.current[WuxDef.GetVariable("SB_MedDef")] = 2;
        attributeHandler.addMod(WuxDef.GetVariable("SB_LowDef"));
        attributeHandler.current[WuxDef.GetVariable("SB_LowDef")] = 1;
        attributeHandler.addMod(WuxDef.GetVariable("TargetFavor"));
        attributeHandler.current[WuxDef.GetVariable("TargetFavor")] = 5;
        attributeHandler.addMod(WuxDef.GetVariable("Recall"));
        attributeHandler.current[WuxDef.GetVariable("Recall")] = 3;
        attributeHandler.addMod(WuxDef.GetVariable("CR"));
        attributeHandler.current[WuxDef.GetVariable("CR")] = 1;
        attributeHandler.addMod(WuxDef.GetVariable("Cmb_HV"));
        attributeHandler.current[WuxDef.GetVariable("Cmb_HV")] = this.basePoints - 1;
        attributeHandler.addMod(WuxDef.GetVariable("TargetHV"));
        attributeHandler.current[WuxDef.GetVariable("TargetHV")] = 5;
        attributeHandler.addMod(WuxDef.GetVariable("Soc_Favor"));
        attributeHandler.current[WuxDef.GetVariable("Soc_Favor")] = 15;
        attributeHandler.addMod(WuxDef.GetVariable("StrideRoll"));
        attributeHandler.current[WuxDef.GetVariable("StrideRoll")] = 5;
        attributeHandler.addMod(WuxDef.GetVariable("Cmb_Mv"));
        attributeHandler.current[WuxDef.GetVariable("Cmb_Mv")] = 5;
        attributeHandler.addMod(WuxDef.GetVariable("Cmb_MvDash"));
        attributeHandler.current[WuxDef.GetVariable("Cmb_MvDash")] = 4;
        attributeHandler.addMod(WuxDef.GetVariable("MvPotency"));
        attributeHandler.current[WuxDef.GetVariable("MvPotency")] = 7;

        return attributeHandler;
    }

    getEnergy() {
        return isNaN(parseInt(this.technique.en)) ? 0 : parseInt(this.technique.en);
    }
    // The most Qi a technique may cost: 3 at tiers 1-2, 4 at tiers 3-4 and 5 from tier 5 up.
    getEnergyRestriction() {
        let restTypes = ["Brief", "Short", "Long"];
        if (restTypes.includes(this.technique.action)) {
            return 9;
        }
        let tier = parseInt(this.technique.tier);
        if (tier >= 5) {
            return 5;
        }
        return tier >= 3 ? 4 : 3;
    }

    setAveragePoint(energy, technique) {
        let techniquePointsCalc = this.getAveragePoints(energy, technique);

        this.averagePoints = techniquePointsCalc.points;
        this.pointsCalc = `(${techniquePointsCalc.pointCalc.join(",")})`;
    }

    getAveragePoints(energy, technique) {
        let output = {
            points: 0,
            pointCalc: []
        }

        // By Qi cost, a technique is worth 9, 17, 25, 31, 37 or 41 points at 0 to 5 Qi: 8 more for
        // each of the first two Qi, 6 for the third and fourth and 4 for each after. A Full (or
        // Social) action is always worth 10 more than any other action at the same cost.
        let qi = Math.max(0, energy);
        output.points = 9 + (Math.min(qi, 2) * 8) + (Math.min(Math.max(qi - 2, 0), 2) * 6) + (Math.max(qi - 4, 0) * 4);
        if (technique.action == "Full" || technique.action == "Social") {
            output.points += 10;
            output.pointCalc.push(technique.action);
        }

        // Higher tiers are worth a little more: 1.5 points a tier past the first,
        // rounded up (2, 3, 5, 6 and 8 at tiers 2 to 6).
        let tier = parseInt(technique.tier);
        if (!isNaN(tier) && tier > 1) {
            output.points += Math.ceil((tier - 1) * 1.5);
            output.pointCalc.push(`Tier ${tier}`);
        }

        if (technique.action == "Tempo") {
            output.points += 1;
            output.pointCalc.push("Tempo");
        }
        // An Aside action takes the place of a Swift action, so it is assessed as one.
        else if (technique.action == "Swift" || technique.action == "Aside" || technique.action == "TurnStart" || technique.action == "RoundStart") {
            let lookupName = WuxDef.GetAbbreviation("Job") + "_" + technique.techSet.split(";")[0].trim();
            if (WuxDef.GetTitle(lookupName) == "") {
                output.points = Math.ceil(output.points * 0.5);
                output.pointCalc.push("Swift Job");
            }
        }

        if (technique.willPower > 0) {
            // A magic technique also costs Will: worth 2 points, whatever its tier or action.
            output.points += 2;
            output.pointCalc.push("Magic");
        }
        
        // A 1/Turn Reaction can be used again on each character's turn, so it is worth more than it looks.
        if (technique.action == "Reaction" && /^1\s*\/\s*Turn$/i.test(("" + technique.limits).trim())) {
            output.points -= 3;
            output.pointCalc.push("Reaction 1/Turn");
        }

        if (/^1\s*\/\s*Conflict$/i.test(("" + technique.limits).trim())) {
            output.points += 5;
            output.pointCalc.push("1/Conflict");
        }

        if (technique.boon > 0) {
            output.points += 5;
            output.pointCalc.push("Magic");
        }

        return output;
    }

    // A Social action takes the place of a Full action, so it is assessed as one.
    isFullAction() {
        return this.technique.action == "Full" || this.technique.action == "Social";
    }

    getVarianceCalculation() {
        let variance = 0;
        return;
        if (this.dps > 0) {
            variance = this.dps - this.lowDps;
            if (variance / this.dps > 0.5) {
                this.dpsVariance = true;
                this.assessment += "*";
            }
        }
        if (this.will > 0) {
            variance = this.will - this.lowWill;
            if (variance / this.will > 0.5) {
                this.willVariance = true;
                this.assessment += "*";
            }
        }
        if (this.favor > 0) {
            variance = this.favor - this.lowFavor;
            if (variance / this.favor > 0.5) {
                this.favorVariance = true;
                this.assessment += "*";
            }
        }
    }

    assessEffect(effect, attributeHandler) {
        switch (effect.type) {
            case "Boost":
                this.getBoostAssessment(effect, attributeHandler);
                break;
            case "Damage":
                this.getDamageAssessment(effect, attributeHandler);
                break;
            case "Break":
                this.getBreakAssessment(effect, attributeHandler);
                break;
            case "HP":
                this.getHPAssessment(effect, attributeHandler);
                break;
            case "WILL":
                this.getWillAssessment(effect, attributeHandler);
                break;
            case "Vitality":
                this.getVitalityAssessment(effect, attributeHandler);
                break;
            case "Wounds":
                this.getWoundsAssessment(effect, attributeHandler);
                break;
            case "Surge":
                this.getSurgeAssessment(effect, attributeHandler);
                break;
            case "Impatience":
                this.getImpatienceAssessment(effect, attributeHandler);
                break;
            case "Favor":
                this.getFavorAssessment(effect, attributeHandler);
                break;
            case "Influence":
                this.getInfluenceAssessment(effect);
                break;
            case "Request":
                this.getRequestAssessment(effect, attributeHandler);
                break;
            case "Status":
                this.getStatusAssessment(effect, attributeHandler);
                break;
            case "BreakFocus":
                this.getBreakFocusAssessment(effect, attributeHandler);
                break;
            case "CallAssist":
                this.getCallAssistAssessment();
                break;
            case "Terrain":
                this.getTerrainAssessment(effect, attributeHandler);
                break;
            case "Structure":
                this.getStructureAssessmentData(effect, attributeHandler);
                break;
            case "Move":
                this.getMoveAssessment(effect, attributeHandler);
                break;
            case "Qi":
                this.getQiAssessment(effect, attributeHandler);
                break;
            case "FreeFocus":
                this.getFreeFocusAssessment(effect, attributeHandler);
                break;
            default:
                if (effect.subType != "") {
                    this.addImpactTrait(`TechFilterType_${effect.subType}`);
                }
        }
    }

    getBoostAssessment(effect, attributeHandler) {
        attributeHandler.current[WuxDef.GetVariable("CR")] = 2;
        let output = this.getDiceFormula(effect, attributeHandler);
        attributeHandler.current[WuxDef.GetVariable("CR")] = 1;
        let def = WuxDef.Get(effect.effect);
        let message = `(${def.getTitle()})`;
        switch (effect.effect) {
            case "HP":
            case "WILL":
                output.value = Math.ceil(output.value * 0.075);
                break;
            case "Cmb_HV":
                output.value = Math.ceil(output.value * 0.2);
                break;
            case "Def_Brace":
            case "Def_Warding":
            case "Def_Logic":
            case "Def_Resolve":
                // 2 = 2, 3 = 4, 4 = 6, 5 = 8
                output.value = Math.ceil(Math.abs(output.value) + Math.max(Math.ceil(Math.abs(output.value) * 0.75 - 1.5), 0)) * (effect.subType == "Penalty" ? -1 : 1);
                break;
            case "Def_Evasion":
            case "Def_Insight":
                output.value = (effect.subType == "Penalty" ? 0 : 1) + Math.ceil(Math.abs(output.value) + Math.max(Math.ceil(Math.abs(output.value) * 0.75 - 1.5), 0)) * (effect.subType == "Penalty" ? -1 : 1);
                break;
            case "StartQi":
                output.value = Math.ceil(output.value * 2);
                break;
            case "Cmb_Mv":
            case "Cmb_MvDash":
                output.value = Math.ceil(output.value * 2);
                break;
            case "Cmb_Armor":
            case "Cmb_BurnResist":
            case "Cmb_ColdResist":
            case "Cmb_EnergyResist":
            case "Cmb_ForceResist":
            case "Cmb_PiercingResist":
            case "Cmb_PsycheResist":
                break;
            case "ConsumableSlots":
                output.value = Math.ceil(output.value * 2);
                break;
        }

        this.addPointsRubric(output.value, message);
    }

    getDamageAssessment(effect, attributeHandler) {
        this.addCappedDamage(effect, attributeHandler);
        let output = this.getDiceFormula(effect, attributeHandler);
        let subTypeParts = effect.subType.split(":");
        let subType = subTypeParts[0];

        let message;
        if (subType == "Burst Damage") {
            // Dealt again for each rank of Burst, so it is worth half again what the damage is.
            output.value = Math.floor(output.value * 1.5);
            message = `(Burst)`;

            if (effect.defense != "WillBreak") {
                this.addPointsRubric(output.value, message);
            }
            this.addTargetedPointsRubric(effect, output.value);
            this.isCombat = true;
            this.addImpactTrait(effect.effect);
        }
        else if (subType == "Status") {
            message = `(Status)`;

            if (effect.defense != "WillBreak") {
                this.addPointsRubric(output.value, message);
            }
            this.addTargetedPointsRubric(effect, output.value);
            this.isCombat = true;
            this.addImpactTrait(effect.effect);
        }
        else if (subType == "Special") {
            this.isCombat = true;
            this.addImpactTrait(effect.effect);
        }
        else if (subType == "Cond") {
            // Bonus damage while the user has a status. A harmful one is a cost of its own, so the
            // damage costs that many points less, down to nothing.
            let state = WuxDef.Get(Format.GetDefinitionName("Status", subTypeParts[1]));
            message = `(If you have ${state.getTitle()})`;
            if (!state.isBeneficial) {
                let discount = Math.round(this.getStatusPoints({effect: state.name}, state, 1) * this.otherEffectScale);
                message = `(${output.value} - ${discount} if you have ${state.getTitle()})`;
                output.value = Math.max(output.value - discount, 0);
            }

            if (effect.defense != "WillBreak") {
                this.addPointsRubric(output.value, message);
            }
            this.addTargetedPointsRubric(effect, output.value);
            this.isCombat = true;
            this.addImpactTrait(effect.effect);
        }
        else if (effect.effect == "Dmg_Psyche") {
            if (effect.target == "Self") {
                output.value = Math.floor(output.value * -0.5);
            } else {
                this.will += output.value;
                this.lowWill += output.lowValue;
                this.highWill += output.highValue;
                // Will damage is worth the same as HP damage, or half when the technique also deals HP
                // damage. Its cap (getWillCap) is what limits it.
                if (this.dps > 0) {
                    output.value = Math.floor(output.value * 0.5);
                }
            }
            message = `(Psyche)`;
            this.addPointsRubric(output.value, message);
            this.addDefensePointsRubric(effect, output.value, message);
            this.addTargetedPointsRubric(effect, output.value);
            this.isSocial = true;
            this.addImpactTrait(effect.effect);
        }
        else {
            let points = output.value;
            message = `(HP)`;

            if (effect.target == "Self") {
                points = Math.floor(output.value * -0.5);
            } else {
                if (this.dps > 0) {
                    points = Math.floor(output.value * 0.9);
                }
                this.dps += output.value;
                this.lowDps += output.lowValue;
                this.highDps += output.highValue;
            }
            this.addPointsRubric(points, message);
            this.isCombat = true;
            this.addImpactTrait(effect.effect);
            this.addDefensePointsRubric(effect, output.value, message);
            this.addTargetedPointsRubric(effect, output.value);
        }

        let effectPts;
        if (this.technique.impacts.indexOf("Brutal") >= 0) {
            effectPts = Math.floor(output.value * 0.33);
            this.addPointsRubric(effectPts, `(Brutal)`);
        }
        if (this.technique.impacts.indexOf("AP") >= 0) {
            effectPts = Math.floor(output.value * 0.33);
            this.addPointsRubric(effectPts, `(AP)`);
        }
    }

    getBreakAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        let message;

        output.value = Math.floor(output.value * 0.5);
        message = `(Break)`;
        this.addPointsRubric(output.value, message);
        this.addDefensePointsRubric(effect, output.value, message);
        this.addTargetedPointsRubric(effect, output.value);

        this.isCombat = true;
        this.addImpactTrait("Trait_Break");
    }

    getHPAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        let subTypeParts = effect.subType.split(":");
        let subType = subTypeParts[0];

        let message;
        switch (subType) {
            case "Heal":
                output.value = Math.floor(output.value * 2.5);
                message = `(Heal HP)`;

                if (effect.defense != "WillBreak") {
                    this.addPointsRubric(output.value, message);
                }
                this.addTargetedPointsRubric(effect, output.value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Heal");
                break;
            case "Surge":
                message = `(Surge HP)`;


                if (effect.defense != "WillBreak") {
                    this.addPointsRubric(output.value, message);
                }
                this.addTargetedPointsRubric(effect, output.value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Heal");
                break;
            case "Special":
                this.isCombat = true;
                break;
            default:
                if (effect.target == "Self") {
                    output.value = Math.floor(output.value * -0.5);
                } else {
                    this.dps += output.value;
                    this.lowDps += output.lowValue;
                    this.highDps += output.highValue;
                }
                message = `(HP)`;

                if (effect.defense == "WillBreak") {
                }
                else {
                    this.addPointsRubric(output.value, message);
                    this.isCombat = true;
                }
                this.addDefensePointsRubric(effect, output.value, message);
                this.addTargetedPointsRubric(effect, output.value);
                break;
        }

        let effectPts;
        if (this.technique.impacts.indexOf("Brutal") >= 0) {
            effectPts = Math.floor(output.value * 0.33);
            this.addPointsRubric(effectPts, `(Brutal)`);
        }
        if (this.technique.impacts.indexOf("AP") >= 0) {
            effectPts = Math.floor(output.value * 0.33);
            this.addPointsRubric(effectPts, `(AP)`);
        }
    }

    getWillAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);

        let message;
        switch (effect.subType) {
            case "Heal":
                output.value = Math.floor(output.value * 1.5);
                message = `(Heal Will)`;
                break;
            default:
                if (effect.target == "Self") {
                    output.value = Math.floor(output.value * -0.5);
                } else {
                    this.addCappedWill(effect, attributeHandler);
                    this.will += output.value;
                    this.lowWill += output.lowValue;
                    this.highWill += output.highValue;
                    if (this.dps > 0) {
                        output.value = Math.floor(output.value * 0.5);
                    }
                }
                message = `(Will)`;
                break;
        }

        this.addPointsRubric(output.value, message);
        this.addDefensePointsRubric(effect, output.value, message);
        this.addTargetedPointsRubric(effect, output.value);
    }

    getVitalityAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        output.value *= 21;
        if (effect.subType == "Heal") {
            this.addImpactTrait("TechFilterType_Utility");
            this.addImpactTrait("Trait_Heal");
        }
        else {
            output.value = Math.floor(output.value * 1.5);
            this.isCombat = true;
        }
        let message = `(${effect.subType != "" ? `${effect.subType} ` : ""}Vit)`;

        if (effect.defense == "WillBreak") {
            this.addImpactTrait(`Trait_Will:Trait_Atk-Vitality`);
        }
        else {
            this.addPointsRubric(output.value, message);
        }
        this.addTargetedPointsRubric(effect, output.value);
    }

    // Healing a Wound is worth as much as healing Vitality.
    getWoundsAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        output.value *= 21;
        this.addImpactTrait("TechFilterType_Utility");
        this.addImpactTrait("Trait_Heal");
        this.addPointsRubric(output.value, `(Heal Wounds)`);
        this.addTargetedPointsRubric(effect, output.value);
    }

    getSurgeAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        output.value *= 10;
        if (effect.subType == "Heal") {
            this.addImpactTrait("TechFilterType_Utility");
            this.addImpactTrait("Trait_Heal");
        }
        else {
            output.value = Math.floor(output.value * 1.5);
            this.isCombat = true;
        }
        let message = `(${effect.subType != "" ? `${effect.subType} ` : ""}Surge)`;

        if (effect.defense == "WillBreak") {
            this.addImpactTrait(`Trait_Will:Trait_Atk-Surge`);
        }
        else {
            this.addPointsRubric(output.value, message);
        }
        this.addTargetedPointsRubric(effect, output.value);
    }

    // Impatience is a quarter stronger than its count: each point added costs the technique's
    // social effects 1.25 points of patience, and each point removed is worth a quarter more.
    get impatienceStrength() {
        return 1.25;
    }

    getImpatienceAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        switch (effect.subType) {
            case "Heal":
                if (effect.defense == "WillBreak") {
                    output.value = Math.round(output.value * 5 * this.impatienceStrength);
                    this.addPointsRubric(0, `${output.value} (Heal Impatience)`);
                }
                else {
                    output.value = Math.round(output.value * 10 * this.impatienceStrength);
                    this.addPointsRubric(output.value, `(Heal Impatience)`);
                }
                break;
            default:
                this.patience += output.value * this.impatienceStrength;
                break;
        }
        this.isSocial = true;
    }

    getFavorAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        let message;
        switch (effect.subType) {
            case "Heal":
                if (effect.defense != "WillBreak") {
                    output.value *= 6;
                }
                message = `(Heal Favor)`;
                break;
            default:
                this.checkFavorLimit(effect, attributeHandler);
                this.favor += output.value;
                this.lowFavor += output.lowValue;
                this.highFavor += output.highValue;
                if (effect.defense != "WillBreak") {
                    output.value *= (10 - (this.patience * (!this.isFullAction() ? 4 : 2)));
                }
                message = `(Favor)`;
                break;
        }

        if (effect.defense == "WillBreak") {
            message = `${output.value} (Favor)`;
            this.addPointsRubric(0, message);
        }
        else {
            this.addPointsRubric(output.value, message);
        }
        this.isSocial = true;
        this.addImpactTrait("Trait_Favor");
        this.addDefensePointsRubric(effect, output.value, message);
        this.addTargetedPointsRubric(effect, output.value);
    }

    getInfluenceAssessment(effect) {
        let subTypes = effect.subType.split(":");
        let points = 0;
        let message = "";
        switch (subTypes[0]) {
            case "Raise":
            case "Lower":
                if (effect.defense != "WillBreak") {
                    points = 14;
                }
                message = `(${subTypes[0]} Influence)`;
                break;
            case "Adjust":
                if (effect.defense != "WillBreak") {
                    points = 16;
                }
                message = `(${subTypes[0]} Influence)`;
                break;
            case "Add":
                if (subTypes.length > 1) {
                    if (subTypes[1] == "Low") {
                        points = 17;
                    } else if (subTypes[1] == "Moderate") {
                        points = 30;
                    }
                }
                message = `(${subTypes[0]} Influence)`;
                break;
        }

        this.isSocial = true;
        this.addImpactTrait("Trait_Influence");
        if (effect.defense == "WillBreak") {
            message = `${points} ${message}`;
            this.addPointsRubric(0, message);
        }
        else {
            this.addPointsRubric(points, message);
        }
    }

    getRequestAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        output.value = Math.ceil(output.value * (2 - (this.patience * (!this.isFullAction() ? 0.5 : 0.25))));

        this.request += output.value;
        this.lowRequest += output.lowValue;
        this.highRequest += output.highValue;
        let message = `(Request)`;

        // A Bargain has a base of 5 points, whatever the favor or impatience.
        if (effect.subType == "Bargain") {
            output.value = 5;
            message = `(Bargain)`;
        }

        this.addPointsRubric(output.value, message);
        this.addDefensePointsRubric(effect, output.value);
        this.isSocial = true;
        this.addImpactTrait("Trait_Request");
    }

    getTerrainAssessment(effect, attributeHandler) {
        let effectDefinition = WuxDef.Get(effect.effect);
        let value = effectDefinition.formula.getValue(attributeHandler);
        let message = "";
        switch (effect.subType) {
            case "Add":
                message = `(Add ${effectDefinition.getTitle()})`;
                break;
            case "Remove":
                value = Math.floor(value * 0.75);
                message = `(Remove ${effectDefinition.getTitle()})`;
                break;
        }

        this.addPointsRubric(value, message);
        this.addTargetedPointsRubric(effect, value);
        this.addImpactTrait("TechFilterType_Utility");
        this.addImpactTrait("Trait_Terrain");
    }

    getStructureAssessmentData(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        switch (effect.subType) {
            case "Count":
                this.structureCount += output.value;
                break;
            case "HP":
                this.structureHP += output.value;
                break;
            case "Armor":
                this.structureArmor += output.value;
                break;
            case "Dimensions":
                break;
        }
    }

    getStructureAssessment() {
        if (this.structureCount > 0) {
            let value = this.structureCount * this.getStructureValueMod();
            let message = `(Structure)`;
            this.addPointsRubric(value, message);
            this.addImpactTrait("TechFilterType_Utility");
            this.addImpactTrait("Trait_Structure");
        }
    }
    
    getStructureValueMod() {
        return Math.ceil(this.structureHP / 2) + Math.ceil(this.structureArmor / 2);
    }

    getMoveAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);

        let impactTrait = `Trait_Move`;
        switch (effect.subType) {
            case "Teleport":
                output.value = Math.floor(output.value * 2);
                impactTrait = `Trait_Move-Special`;
                break;
            case "Fly":
            case "FreeMove":
                output.value = Math.floor(output.value * 1.5);
                impactTrait = `Trait_Move-Special`;
                break;
            case "Invis":
            case "Sneak":
                output.value = Math.floor(output.value * 2);
                impactTrait = `Trait_Move-Sneak`;
                break;
            case "ForceMove":
            case "Pushed":
            case "Pulled":
                output.value = Math.floor(output.value * (1 + (output.value * 0.5)));
                impactTrait = `Trait_ForceMove`;
                break;
            case "Fall":
                output.value = 2;
                impactTrait = `Trait_ForceMove`;
                break;
            case "Jump": {
                let height = parseInt(effect.effect);
                output.value += (isNaN(height) ? 0 : height) * 2;
                break;
            }
            case "Temporal":
                output.value *= 3;
                break;
        }
        let message = `(${effect.subType == "" ? "Move" : effect.subType})`;

        this.addPointsRubric(output.value, message);
        if (impactTrait != "") {
            this.isCombat = true;
            this.addImpactTrait("TechFilterType_Utility");
            this.addImpactTrait(impactTrait);
        }
        this.addDefensePointsRubric(effect, output.value);
        this.addTargetedPointsRubric(effect, output.value);
    }

    // Each Qi gained (or taken from a target) is worth 6 points, or nothing on a Tempo action.
    getQiAssessment(effect, attributeHandler) {
        let output = this.getDiceFormula(effect, attributeHandler);
        output.value = this.technique.action == "Tempo" ? 0 : Math.abs(output.value) * 6;
        let message = `(Qi)`;
        let scale = this.effectScale;
        this.effectScale = 1;
        this.addPointsRubric(output.value, message);
        this.effectScale = scale;
        this.addImpactTrait("TechFilterType_Utility");
        this.addImpactTrait(`Trait_Qi`);
    }

    getFreeFocusAssessment() {
        this.addImpactTrait("TechFilterType_Utility");
        this.addPointsRubric(10, "(Free Focus)");
    }

    // What a status is worth, at the share of its Value given. Injured, added or removed, ends up as
    // 4 points on a Brief, Short or Long action, and 12 on any other (addPointsRubric scales it back up).
    getStatusPoints(effect, state, share) {
        if (effect.effect == "Stat_Injured") {
            return (["Brief", "Short", "Long"].includes(this.technique.action) ? 4 : 12) / this.otherEffectScale;
        }
        return Math.floor(parseInt(state.points) * share);
    }

    getStatusAssessment(effect, attributeHandler) {
        let state = WuxDef.Get(effect.effect);
        let value = 0;
        let message = "";
        switch (effect.subType) {
            case "Set":
            case "Add":
            case "Enhancing":
            case "Focus":
            case "Self":
                let onlySingleTarget = ["Paralyzed", "Frozen"];
                if (this.technique.target != "Target" && onlySingleTarget.includes(state.getTitle())) {
                    this.isInvalid = true;
                    this.invalidReason = `${state.getTitle()} can only target a single target`;
                    return;
                }

                value = this.getStatusPoints(effect, state, 1);
                let formula = this.getDiceFormula(effect, attributeHandler);
                if (formula.value > 0) {
                    value *= formula.value;
                }
                message = `(Add ${state.getTitle()})`;

                if (effect.defense == "WillBreak") {
                    message = `${Math.round(value)} (Add ${state.getTitle()})`;
                    this.addPointsRubric(0, message);
                }
                else {
                    let onlySingleTargetWillbreak = ["Jolted", "Blinded"];
                    if (this.technique.target != "Target" && onlySingleTargetWillbreak.includes(state.getTitle())) {
                        this.isInvalid = true;
                        this.invalidReason = `${state.getTitle()} can only target a single target`;
                        return;
                    }

                    this.addPointsRubric(value, message);
                    if (!state.isBeneficial) {
                        this.addDefensePointsRubric(effect, value, message);
                    }
                    this.addTargetedPointsRubric(effect, value);

                    // More of a status the same target already gets isn't another status.
                    let addedStatus = `${effect.target}:${effect.effect}`;
                    if (effect.effect != "Stat_Engaged" && !this.addedStatuses.includes(addedStatus)) {
                        this.addedStatuses.push(addedStatus);
                        this.statusCount++;
                        if (this.statusCount > 1) {
                            value = Math.floor(this.statusCount * 4);
                            this.addPointsRubric(value, `(MultiStat)`);
                        }
                    }
                }
                if (state.isBeneficial || !this.isCombat) {
                    this.addImpactTrait("TechFilterType_Utility");
                }
                if (state.type == "Emotion") {
                    this.addImpactTrait("TechFilterType_Emotion");
                }
                if (state.canBeFiltered) {
                    this.addImpactTrait(state.name);
                }
                break;
            case "Trigger":
                value = Math.floor(parseInt(state.points) * 0.5);
                message = `(Trigger ${state.getTitle()})`;

                this.addPointsRubric(value, message);
                this.addDefensePointsRubric(effect, value, message);
                this.addTargetedPointsRubric(effect, value);
                break;
            case "Remove":
                value = this.getStatusPoints(effect, state, 0.75);
                message = `(Remove ${state.getTitle()})`;

                if (effect.defense != "WillBreak") {
                    this.addPointsRubric(value, message);
                    this.addImpactTrait(`Trait_Cleanse:${state.name}`);
                }
                this.addTargetedPointsRubric(effect, value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Cleanse");

                if (effect.effect != "Stat_Engaged") {
                    this.statusCount++;
                    if (this.statusCount > 1) {
                        let subvalue = Math.max(-2, -1 * value);
                        this.addPointsRubric(subvalue, `(MultiStat)`);
                    }
                }
                break;
            case "Choose":
                value = parseInt(state.points) + 2;
                message = `(Choose ${state.getTitle()})`;

                if (effect.defense != "WillBreak") {
                    this.addPointsRubric(value, message);
                    this.addImpactTrait("TechFilterType_Utility");
                }
                this.addTargetedPointsRubric(effect, value);
                break;
            case "Remove Any":
                value = 10;
                message = `(Remove Any)`;

                this.addPointsRubric(value, message);
                this.addTargetedPointsRubric(effect, value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Cleanse");
                break;
            case "Remove All":
                value = 20;
                message = `(Remove All)`;

                this.addPointsRubric(value, message);
                this.addTargetedPointsRubric(effect, value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Cleanse");
                break;
            case "Remove Will":
                value = 14;
                message = `(Remove Will)`;

                this.addPointsRubric(value, message);
                this.addTargetedPointsRubric(effect, value);
                this.addImpactTrait("TechFilterType_Utility");
                this.addImpactTrait("Trait_Cleanse");
                break;
        }
    }

    getBreakFocusAssessment() {
        let message = `(Break Focus)`;
        this.addPointsRubric(28, message);
        this.addImpactTrait("TechFilterType_Utility");
    }

    getCallAssistAssessment() {
        let message = `(Assist)`;
        this.addPointsRubric(5, message);
        this.addImpactTrait("TechFilterType_Utility");
    }

    addDefensePointsRubric(effect, points) {
        if (effect.defense == "Core") {
            let pointTotal = Math.ceil(points * this.defenseModifier);
            if (pointTotal != 0) {
                this.addPointsRubric(pointTotal, `(${this.defenseModName})`);
            }
        } else if (effect.defense == "") {
            // Moving yourself is never something a defense could stop, so it isn't Unavoidable.
            if (effect.type == "Move" && effect.target == "Self") {
                return;
            }
            let pointTotal = Math.ceil(points * 0.65);
            this.addPointsRubric(pointTotal, `(Unavoidable)`);
        }
    }

    addTargetedPointsRubric(effect, points) {
        if (effect.target == "Self") {
            return;
        }
        let output = this.getTargetPointsRubric(effect, points);
        if (output.points == 0) {
            return;
        }
        this.addPointsRubric(output.points, `(${output.name})`);
        this.pointsRubric += "\n";
    }

    getTargetPointsRubric(effect, points) {
        let output = {
            points: 0,
            name: 0
        }

        switch (this.target) {
            case "Targets":
            case "Spaces":
            case "Objects":
                output.points = Math.floor(points * (this.size - 1) * 0.4);
                output.name = `${this.size} ${this.target}`;
                break;
            case "Blast":
            case "Blast(3H)":
            case "Blast(5H)":
                output.points = Math.floor(points * this.getAreaPointMod(0.5, 1));
                output.name = `${this.target} ${this.size}`;
                break;
            case "Radial":
                output.points = Math.floor(points * this.getAreaPointMod(0.4, 1));
                output.name = `${this.target} ${this.size}`;
                break;
            case "Cone":
            case "Line":
                output.points = Math.floor(points * this.getAreaPointMod(0.3, 0.66));
                output.name = `${this.target} ${this.size}`;
                break;
            case "Wide Line":
                output.points = Math.floor(points * this.getAreaPointMod(0.4, 0.66));
                output.name = `${this.target} ${this.size}`;
                break;
        }

        if (this.onEnterEffect && effect.type != "Terrain") {
            output.points += 4;
            output.name += `${output.name != "" ? "; " : ""}On Enter`;
        }

        return output;
    }

    getAreaPointMod(baseMod, incrementMod) {
        let i = this.size;
        let output = 0;
        while (i > 0) {
            output += baseMod;
            baseMod *= incrementMod;
            i--;
        }
        return output;
    }

    get otherEffectScale() {
        return 1.25;
    }

    addPointsRubric(points, message) {
        if (this.effectScale != undefined && this.effectScale != 1) {
            points = Math.round(points * this.effectScale);
        }
        this.points += points;
        this.pointBreakdown[this.pointBreakdown.length - 1].points += points;
        if (this.pointsRubric != "") {
            this.pointsRubric += " + ";
        }
        if (this.pointBreakdown[this.pointBreakdown.length - 1].rubric != "") {
            this.pointBreakdown[this.pointBreakdown.length - 1].rubric += ` + ${points}`;
        }
        this.pointsRubric += `${points}${message}`;
        this.pointBreakdown[this.pointBreakdown.length - 1].rubric += message;
    }

    // Potency Dice rolled without Edge are worth 4 points each. With Edge's 2 that makes the 6 of a
    // full Potency (getFakeAttributeHandler).
    get potencyDicePoints() {
        return 4;
    }

    get potencyPoints() {
        return 6;
    }

    getDiceFormula(effect, attributeHandler) {
        let value = effect.formula.getValue(attributeHandler);
        let lowValue = value + effect.getLowDiceValue();
        let highValue = value + effect.getHighDiceValue();
        value += PotencyRoll.isPotencyDice(effect)
            ? PotencyRoll.getPotencyDiceCount(effect) * this.potencyDicePoints
            : effect.getAverageDiceValue();
        return {value: value, lowValue: lowValue, highValue: highValue};
    }

    addImpactTrait(traitName) {
        let traitParts = traitName.split("-");
        let traitBase = traitParts[0];
        let traitType = "";
        if (traitParts.length > 1) {
            traitType = traitParts[1];
        }
        if (this.impactTraits[traitBase] == undefined || this.impactTraits[traitBase] == "") {
            this.impactTraits[traitBase] = traitType;
        }
    }
}

