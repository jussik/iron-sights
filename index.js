import { SvgBuilder } from "./svg.js";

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

export class Page {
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
        document.getElementById("clear-all").addEventListener("click",
            () => this.removeAll());
        
        this.#registerFooterDropTargets();
        
        const themeForm = document.getElementById("theme-form");
        const themeMeta = document.getElementById("theme-meta");
        themeMeta.content = themeForm.elements.theme.value;
        document.getElementById("themeset").addEventListener("change",
            ev => themeMeta.content = ev.target.value);
    }
    
    /** @param {CardData} inputs */
    #getMinCharges(inputs) {
        return this.#getChargesAtElevation(inputs.distance, "60");
    }

    /**
     * @param {string} distance
     * @param {string} maxElevation
     * @returns {number|null}
     */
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

    #registerFooterDropTargets() {
        document.querySelectorAll("#cards-table > tfoot td.footer-drop-target").forEach(td => {
            const cellIndex = [...td.parentElement.children].indexOf(td);
            td.addEventListener("dragover", ev => {
                if (this.#getDraggedCell(ev)) {
                    ev.preventDefault();
                }
            });
            td.addEventListener("drop", ev => {
                const draggedCell = this.#getDraggedCell(ev);
                if (draggedCell) {
                    ev.preventDefault();
                    const tr = this.addRow();
                    const targetCell = tr.children[cellIndex];
                    this.#moveCardToCell(draggedCell, targetCell);
                }
            });
        });
        
        document.addEventListener("dragstart", (ev) => {
            if(ev.dataTransfer.getData(Page.cellIdMimeType)) {
                document.body.classList.add("dragging");
            }
        });
        document.addEventListener("dragend", (ev) => {
            if(ev.dataTransfer.getData(Page.cellIdMimeType)) {
                document.body.classList.remove("dragging");
            }
        });
    }
    
    /** @param {DragEvent} ev */
    #getDraggedCell(ev) {
        const draggedCellId = ev.dataTransfer.getData(Page.cellIdMimeType);
        if (draggedCellId) {
            return this.cardsTable.querySelector(`.cell-id-${draggedCellId}`);
        }
        return null;
    }
    
    #updateTableFooter() {
        const hasRows = this.cardsTable.childElementCount > 0;
        document.getElementById("cards-table").tFoot.classList.toggle("hidden", !hasRows);
    }

    static cellIdMimeType = "application/x-iron-sights-cell-id";
    addRow() {
        const tr = this.rowTemplate.cloneNode(true);
        
        const svgBuilder = SvgBuilder.generateElevationSvg();
        tr.querySelector(".svg-container").appendChild(svgBuilder.svg);
        svgBuilder.updateElevationCursors();
        
        const confirmInput = tr.querySelector("input");
        confirmInput.addEventListener("change", () => tr
            .querySelectorAll(".confirmed_chk")
            .forEach(chk => chk.checked = confirmInput.checked));
        
        tr.querySelectorAll(".card-column").forEach(td => {
            const cellId = Math.random().toString(36).slice(2);
            td.dataset.cellId = cellId;
            td.classList.add("cell-id-" + cellId);
            
            td.addEventListener("dragover", ev => {
                const draggedCell = this.#getDraggedCell(ev);
                if (draggedCell && draggedCell !== td) {
                    ev.preventDefault();
                }
            });
            
            td.addEventListener("drop", ev => {
                const draggedCell = this.#getDraggedCell(ev);
                if (draggedCell) {
                    ev.preventDefault();
                    this.#moveCardToCell(draggedCell, td);
                }
            });
        });
        
        this.cardsTable.appendChild(tr);
        return tr;
    }
    
    /**
     * @param {HTMLTableCellElement} srcTd
     * @param {HTMLTableCellElement} targetTd
     */
    #moveCardToCell(srcTd, targetTd) {
        const srcCard = srcTd.querySelector(".card");
        const targetCard = targetTd.querySelector(".card");

        targetTd.appendChild(srcCard);
        if (targetCard != null) {
            srcTd.appendChild(targetCard); // swap
        }

        this.updateRowCursors(targetTd.closest("tr"));
        const srcTr = srcTd.closest("tr");
        if (!this.removeRowIfEmpty(srcTr)) {
            this.updateRowCursors(srcTr);
        }
    }
    
    /** @param {CardData?} cardData */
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
        
        if (cardData.bearing && !isNaN(cardData.bearing)) {
            const compassSvg = SvgBuilder.generateCompassSvg(+cardData.bearing);
            cardElement.querySelector(".card-background > .card-compass").appendChild(compassSvg);
        }
        
        cardElement.addEventListener("dragstart", ev => {
            const cellId = ev.target.closest("td").dataset.cellId;
            ev.dataTransfer.setData(Page.cellIdMimeType, cellId);
        });
        
        return cardElement;
    }
    
    /** @param {HTMLTableRowElement} tr */
    removeRowIfEmpty(tr) {
        if (!tr.querySelector(":scope > td.card-column:not(:empty)")) {
            tr.remove();
            return true;
        }
        return false;
    }
    
    /** @param {HTMLElement} element */
    removeCard(element) {
        const tr = element.closest("tr");
        element.remove();
        this.removeRowIfEmpty(tr);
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

    removeAll() {
        for (let card of this.cardsTable.querySelectorAll(".card")) {
            this.removeCard(card);
        }
    }

    /** @param {HTMLTableRowElement} tr */
    updateRowCursors(tr) {
        function getElevation(index) {
           const val = tr.querySelector(`:scope > td:nth-child(${index}) .card`)
               ?.dataset.elevation;
           return val ? parseFloat(val) : null;
        }
        SvgBuilder.updateElevationCursors(
            tr.querySelector(":scope > td.elevation-column svg"),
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
}

globalThis.page = new Page();
