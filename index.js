(() => {
"use strict";
/**
 * @typedef CardData
 * @prop {string} target
 * @prop {string} ammo
 * @prop {string} bearing
 * @prop {string} distance
 * @prop {string} maxElevation
 * @prop {string} charges
 * @prop {string} elevation
 * @prop {string} time
 * @prop {string} barrel
 */

/** Flight times in seconds at 60deg, indexed by charges - 1 */
const maxFlightTimes = [
    23.9,
    38.2,
    39.2,
    37.9,
    38.7,
    42.9
];

/** set svg attributes */
function setAttrs(elem, attrs) {
    for (let attr in attrs) {
        elem.setAttributeNS(null, attr, attrs[attr]);
    }
}
/** y-position of 0deg */
const yOffset = 65;

class Page {
    /** @type {HTMLFormElement} */
    inputsForm = document.getElementById("inputs");
    /** @type {HTMLTableSectionElement} */
    cardsTable = document.getElementById("cards-table").tBodies[0];
    /** @type {HTMLElement} */
    cardTemplate = document.getElementById("card-template").content.firstElementChild;
    /** @type {HTMLElement} */
    rowTemplate = document.getElementById("row-template").content.firstElementChild;
    
    minCharges = 1;
    chargeOffset = 0;
    
    constructor() {
        const inputs = this.#getInputData();
        this.minCharges = this.#getMinCharges(inputs);
        this.chargeOffset = inputs.charges - this.minCharges;
        this.#minChargesChanged(inputs, this.minCharges);
        this.#updateElevation(inputs);
        
        this.inputsForm.elements.distance.addEventListener("input",
            () => this.#distanceChanged(this.#getInputData()));
        this.inputsForm.elements.maxElevation.addEventListener("input",
            () => this.#distanceChanged(this.#getInputData()));
        this.inputsForm.elements.chargeset.addEventListener("change",
            () => this.#chargesChanged(this.#getInputData()));
        this.inputsForm.addEventListener("submit",
            ev => this.submit(ev));
        document.getElementById("clear-confirmed").addEventListener("click",
            () => this.removeConfirmed());
        
        const themeForm = document.getElementById("theme-form");
        const themeMeta = document.getElementById("theme-meta");
        themeMeta.content = themeForm.elements.theme.value;
        document.getElementById("themeset").addEventListener("change",
            ev => themeMeta.content = ev.target.value);
    }
    
    /** @param {CardData} inputs */
    #getMinCharges(inputs) {
        return this.#getChargesAtElevation(inputs.distance, 60);
    }
    
    #getChargesAtElevation(distance, maxElevation) {
        if (!maxElevation)
            return null;
        const ratio = 60 / maxElevation;
        return Math.min(Math.max(Math.ceil(ratio * (distance || 0) / 5), 1), 6);
    }

    /** @param {CardData} inputs */
    #distanceChanged(inputs) {
        const newMinCharges = this.#getMinCharges(inputs);
        if (newMinCharges !== this.minCharges) {
            this.#minChargesChanged(inputs, newMinCharges);
            inputs = this.#getInputData();
        }
        const recommendedCharges = this.#getChargesAtElevation(inputs.distance, inputs.maxElevation);
        if (recommendedCharges != null && +inputs.charges !== recommendedCharges) {
            this.inputsForm.elements.charges.value = recommendedCharges;
            inputs = this.#getInputData();
        }
        this.#updateElevation(inputs);
    }

    /** @param {CardData} inputs */
    #chargesChanged(inputs) {
        this.chargeOffset = inputs.charges - this.minCharges;
        this.#updateElevation(inputs);
    }

    /**
     * @param {CardData} inputs
     * @param {number} newMinCharges
     */
    #minChargesChanged(inputs, newMinCharges) {
        this.minCharges = newMinCharges;
        const chargeInputs = this.inputsForm.elements.charges;
        for (/** @type HTMLInputElement */ const chargeInput of chargeInputs) {
            let disabled = chargeInput.value < newMinCharges;
            chargeInput.disabled = disabled;
            chargeInput.parentElement.classList.toggle("disabled", disabled);
        }
        chargeInputs.value = Math.min(newMinCharges + this.chargeOffset, 6);
    }

    /** @param {CardData} inputs */
    #updateElevation(inputs) {
        const distance = inputs.distance;
        
        /** @type {number | null} */
        let elevationValue = null;
        let elevation = "";
        let time = "";
        if (distance !== "" && !isNaN(distance)) {
            const charges = inputs.charges;
            elevationValue = distance * 12 / charges;
            elevation = elevationValue.toFixed(2);
            if (elevation > 60) {
                elevation = "MAX";
                time = "MAX";
            } else {
                const maxTime = maxFlightTimes[inputs.charges - 1];
                time = Math.round(maxTime * elevationValue / 60);
            }
        }
        this.inputsForm.elements.elevation.value = elevation;
        this.inputsForm.elements.time.value = time;
    }

    /** @returns {CardData} */
    #getInputData() {
        const data = Object.fromEntries(new FormData(this.inputsForm));
        // support commas as decimals
        data.bearing = data.bearing.replaceAll(",", ".");
        data.distance = data.distance.replaceAll(",", ".");
        data.maxElevation = data.maxElevation.replaceAll(",", ".");
        // outputs not included in FormData
        data.elevation = this.inputsForm.elements.elevation.value;
        data.time = this.inputsForm.elements.time.value;
        return data;
    }
    
    #updateTableFooter() {
        const hasRows = this.cardsTable.childElementCount > 0;
        document.getElementById("cards-table").tFoot.classList.toggle("hidden", !hasRows);
    }

    addRow() {
        const tr = this.rowTemplate.cloneNode(true);
        
        const svg = this.generateSvg();
        tr.querySelector(".svg-container").appendChild(svg);
        this.setSvgCursors(svg);
        
        const confirmInput = tr.querySelector("input");
        confirmInput.addEventListener("change", () => tr
            .querySelectorAll(".confirmed_chk")
            .forEach(chk => chk.checked = confirmInput.checked));
        
        this.cardsTable.appendChild(tr);
        return tr;
    }
    
    /**
     * @param {CardData?} cardData
     */
    createCard(cardData) {
        function formatNumber(number, fractionDigits, unit) {
            const value = parseFloat(number);
            return isNaN(value)
                ? ""
                : value.toFixed(fractionDigits) + (unit || "");
        }
        
        /** @type HTMLFormElement */
        const cardElement = this.cardTemplate.cloneNode(true);
        cardElement.elements.ammo.value = cardData.ammo;
        cardElement.elements.charges.value = cardData.charges;
        cardElement.elements.target.value = cardData.target;
        cardElement.elements.bearing.value = formatNumber(cardData.bearing, 1, "°");
        cardElement.elements.distance.value = formatNumber(cardData.distance, 2, "km");
        cardElement.elements.elevation.value = cardData.elevation ? cardData.elevation + "°" : "";
        cardElement.elements.time.value = cardData.time ? cardData.time + "s" : "";
        cardElement.elements.remove_btn.addEventListener("click", () => this.removeCard(cardElement));
        cardElement.dataset.elevation = cardData.elevation;
        return cardElement;
    }
    
    /** @param {HTMLElement} element */
    removeCard(element) {
        const tr = element.closest("tr");
        element.remove();
        if (!tr.querySelector(":scope > td.card-column:not(:empty)")) {
            tr.remove();
        }
        this.#updateTableFooter();
        this.updateRowCursors(tr);
    }
    
    removeConfirmed() {
        for (let card of this.cardsTable.querySelectorAll(".card")) {
            if (card.elements.confirmed.checked) {
                this.removeCard(card);
            }
        }
    }

    /** @param {HTMLTableRowElement} tr */
    updateRowCursors(tr) {
        function getElevation(index) {
           const val = tr.querySelector(`:scope > td:nth-child(${index}) .card`)?.dataset.elevation;
           return val ? parseFloat(val) : null;
        }
        this.setSvgCursors(tr.querySelector(":scope > td.elevation-column svg"),
            getElevation(1), getElevation(3));
    }
    
    /** @param {SubmitEvent?} ev */
    submit(ev) {
        ev?.preventDefault();
        let cardData = this.#getInputData();
        const card = this.createCard(cardData);
        if (cardData.barrel === "auto") {
            // last right td of the last row, if empty
            const emptyCell = this.cardsTable
                .querySelector(":scope > tr:last-child > td:nth-child(3):empty");
            if (emptyCell) {
                emptyCell.appendChild(card);
                this.updateRowCursors(emptyCell.parentElement);
            } else {
                const tr = this.addRow();
                tr.children[0].appendChild(card);
                this.updateRowCursors(tr);
            }
        } else {
            const column = cardData.barrel === "left" ? 0 : 2;
            if (this.cardsTable.childElementCount === 0) {
                // empty table
                const tr = this.addRow();
                tr.children[column].appendChild(card);
                this.updateRowCursors(tr);
            } else {
                // fill the cell below the last occupied one in the correct column
                /** @type {HTMLTableCellElement[]} */
                const cellsInColumn = [...this.cardsTable
                    .querySelectorAll(`:scope > tr > td:nth-child(${column + 1})`)];
                const targetRow = cellsInColumn
                    .findLastIndex(td => td.childElementCount > 0) + 1;
                
                if (targetRow < cellsInColumn.length) {
                    const targetCell = cellsInColumn[targetRow];
                    targetCell.appendChild(card);
                    this.updateRowCursors(targetCell.parentElement);
                } else {
                    const tr = this.addRow();
                    tr.children[column].appendChild(card);
                    this.updateRowCursors(tr);
                }
            }
        }
        this.#updateTableFooter();
    }
    
    generateSvg() {
        const xmlns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(xmlns, "svg");
        setAttrs(svg, { viewBox: "0 0 20 70" });
        
        function append(name, attrs) {
            const elem = document.createElementNS(xmlns, name);
            setAttrs(elem, attrs);
            svg.appendChild(elem);
            return elem;
        }
        function rect(mid) {
            append("rect", {
                height: 8,
                width: 16,
                x: 2,
                y: yOffset - (mid + 4),
                rx: 1,
                fill: "rgba(255,255,255,0.4)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2
            });
            
            append("text", {
                x: 11,
                y: yOffset - mid,
                "font-family": "monospace",
                "font-size": "32%",
                "text-anchor": "middle",
                "dominant-baseline": "central"
            }).textContent = mid + "°";
            
            const screw = {
                cx: 3,
                cy: yOffset - mid,
                r: 0.7,
                fill: "rgba(255,128,0,0.6)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2
            };
            append("circle", screw);
            append("circle", {
                ...screw,
                cx: 17
            });
        }
        function hex(mid) {
            const cy = yOffset - (mid + 7.5);
            const hex = {
                d: "M0,1.5 L1.3,.75 L1.3,-.75 L0,-1.5 L-1.3,-.75 L-1.3,0.75 z",
                fill: "rgba(255,255,255,0.4)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2,
                transform: `translate(5, ${cy})`,
            }
            append("path", hex);
            append("path", {
                ...hex,
                transform: `translate(15, ${cy})`,
            });
        }
        for (let i = 0; i < 5 ; i++) {
            rect(i * 15);
        }
        for (let i = 1; i < 4; i++) {
            hex(i * 15);
        }
        
        const line = {
            x1: 1,
            y1: yOffset - 7.5,
            x2: 7,
            y2: yOffset - 7.5,
            stroke: "rgba(0,0,0,0.6)",
            "stroke-width": 0.2
        };
        append("line", line);
        append("line", {
            ...line,
            x1: 13,
            x2: 19
        });
        
        const cursor = {
            class: "elevation-cursor-left hidden",
            d: "M0,-1 h1.75 l1.5,.5 v.4 l-1.5,.5 h-1.75",
            fill: "red",
            stroke: "rgba(0,0,0,0.6)",
            "stroke-width": 0.2,
            "data-transform-template": "translate(0, $)"
        }
        append("path", cursor);
        append("path", {
            ...cursor,
            class: "elevation-cursor-right hidden",
            "data-transform-template": "translate(20, $) scale(-1, 1)"
        });
        return svg;
    }
    
    setSvgCursors(svg, leftDegs, rightDegs) {
        const minVbHeight = 25;
        
        /** @type number */
        let minY, maxY;
        if (leftDegs != null) {
           if (rightDegs != null) {
               minY = Math.min(leftDegs, rightDegs);
               maxY = Math.max(rightDegs, leftDegs);
           }  else {
               minY = maxY = leftDegs;
           }
        } else if (rightDegs != null) {
            minY = maxY = rightDegs
        } else {
            minY = maxY = 0;
        }
        
        // ensure both cursors visible with >=5deg padding
        /** @type {number} */
        let vbTop, vbBottom;
        if (maxY - minY + 10 > minVbHeight) {
            // bigger span than the default viewport can see, stretch it
            vbTop = maxY + 5;
            vbBottom = minY - 5;
        } else if (minY < minVbHeight/2 - 5) {
            // bottom of viewport, shift so -5deg is at the bottom
            vbTop = minVbHeight - 5;
            vbBottom = -5;
        } else if (maxY > 65 - minVbHeight/2) {
            // top of viewport, shift so 65deg is at the top
            vbTop = 65;
            vbBottom = 65 - minVbHeight;
        } else {
            // cursors fit into default viewport
            const avgY = (maxY + minY) / 2;
            vbTop = avgY + minVbHeight/2;
            vbBottom = avgY - minVbHeight/2;
        }
        
        setAttrs(svg, { viewBox: `0 ${yOffset - vbTop} 20 ${vbTop - vbBottom}` });
        function applyCursor(selector, degs) {
            const elem = svg.querySelector(selector);
            elem.classList.toggle("hidden", degs == null);
            if (degs != null) {
                const template = elem.dataset.transformTemplate;
                setAttrs(elem, {
                    transform: template.replace("$", yOffset - degs)
                });
            }
        }
        applyCursor(".elevation-cursor-left", leftDegs);
        applyCursor(".elevation-cursor-right", rightDegs);
        svg.parentElement.style.height = (vbTop - vbBottom) * 5 + "px";
    }
}

globalThis.page = new Page();
})();
