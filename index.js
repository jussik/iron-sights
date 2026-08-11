import { SvgBuilder } from "./svg.js";
import { generateId } from "./utils.js";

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

/**
 * @typedef PageState
 * @prop {CardData} inputs
 * @prop {Record<string, CardData>} cards
 * @prop {string[]} confirmed
 * @prop {(string|null)[][]} rows
 * @prop {string} theme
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

/**
 * @param {string|number|null} str
 * @param {boolean} [allowNaN]
 */
function parseDecimal(str, allowNaN = false) {
    if (str == null || str === "") return null;
    if (typeof str === "number") return str;
    if (typeof str !== "string") return null;
    
    const val = parseFloat(str.replaceAll(",", "."));
    if (allowNaN)
        return val;
    return isNaN(val) ? null : val;
}

/**
 * @param {number|null} value
 * @param {number} min
 * @param {number} max
 * @returns {number|null}
 */
function clamp(value, min, max) {
    return value == null ? null : Math.min(Math.max(value, min), max);
}

export class Page {
    /** @type {HTMLFormElement} */
    inputsForm = document.getElementById("inputs");
    /** @type {HTMLTableSectionElement} */
    cardsTable = document.getElementById("cards-table").tBodies[0];
    /** @type {HTMLElement} */
    cardTemplate = document.getElementById("card-template").content.firstElementChild;
    /** @type {HTMLElement} */
    rowTemplate = document.getElementById("row-template").content.firstElementChild;
    
    loading = true;
    minCharges = 1;
    
    /** @type {Record<string, CardData>} */
    cards = {};
    
    /** @param {PageState|null} savedState */
    constructor(savedState) {
        this.#loadState(savedState);
        
        const inputs = this.#getInputData();
        this.#setMinCharges(this.#getMinCharges(inputs));
        this.#updateElevation(inputs);
        
        this.inputsForm.elements.distance.addEventListener("input",
            () => {
                this.#updateDistanceValidity();
                this.#distanceChanged(this.#getInputData());
            });
        this.inputsForm.elements.maxElevation.addEventListener("input",
            () => this.#distanceChanged(this.#getInputData()));
        this.inputsForm.elements.chargeset.addEventListener("change",
            () => this.#updateElevation(this.#getInputData()));
        this.inputsForm.elements.bearing.addEventListener("input",
            () => this.#updateBearingValidity());
        this.inputsForm.addEventListener("submit",
            ev => this.submit(ev));
        document.getElementById("clear-confirmed").addEventListener("click",
            () => this.removeConfirmed());
        document.getElementById("clear-all").addEventListener("click",
            () => this.removeAll());
        document.addEventListener("change", () => this.saveState());

        this.#updateDistanceValidity();
        this.#updateBearingValidity();
        
        this.#registerFooterDropTargets();
        
        const themeForm = document.getElementById("theme-form");
        const themeMeta = document.getElementById("theme-meta");
        themeMeta.content = themeForm.elements.theme.value;
        document.getElementById("themeset").addEventListener("change",
            ev => themeMeta.content = ev.target.value);
        
        this.loading = false;
    }

    static persistedFields = ["target", "ammo", "bearing", "distance", "maxElevation", "charges", "barrel"];
    #loadState(savedState) {
        if (!savedState)
            return;

        for (const fieldName of Page.persistedFields) {
            const value = savedState.inputs?.[fieldName];
            if (value != null) {
                this.inputsForm.elements[fieldName].value = value;
            }
        }
        
        for (const row of savedState.rows || []) {
            const tr = this.addRow();
            const tds = tr.querySelectorAll(".card-column");
            for (let i = 0; i < row.length; i++) {
                const cardId = row[i];
                const cardData = cardId && savedState.cards?.[cardId];
                if (cardData) {
                    const cardElem = this.createCard(cardData);
                    tds[i].appendChild(cardElem);
                    if (savedState.confirmed?.includes(cardId)) {
                        cardElem.elements.confirmed.checked = true;
                    }
                }
            }
            this.updateRowCursors(tr);
        }
        
        if (savedState.theme)
            document.getElementById("theme-form").elements.theme.value = savedState.theme;
    }
    
    /** @param {CardData} inputs */
    #getMinCharges(inputs) {
        return this.#getChargesAtElevation(inputs.distance, 60);
    }

    /**
     * @param {number|string} distance
     * @param {number|string} maxElevation
     * @returns {number|null}
     */
    #getChargesAtElevation(distance, maxElevation) {
        maxElevation = clamp(parseDecimal(maxElevation), 0, 60);
        if (maxElevation === null)
            return null;
        const ratio = 60 / maxElevation;
        return clamp(Math.ceil(ratio * (parseDecimal(distance) ?? 0) / 5), 1, 6);
    }

    /** @param {CardData} inputs */
    #distanceChanged(inputs) {
        const newMinCharges = this.#getMinCharges(inputs);
        if (newMinCharges !== this.minCharges) {
            this.#setMinCharges(newMinCharges);
            inputs = this.#getInputData();
        }
        
        const maxElevation = parseDecimal(inputs.maxElevation);
        const recommendedCharges = maxElevation != null
            ? this.#getChargesAtElevation(inputs.distance, maxElevation)
            : this.minCharges;
        if (+inputs.charges !== recommendedCharges) {
            this.inputsForm.elements.charges.value = recommendedCharges;
            inputs = this.#getInputData();
        }
        
        this.#updateElevation(inputs);
    }
    
    /** @param {number} newMinCharges */
    #setMinCharges(newMinCharges) {
        this.minCharges = newMinCharges;
        const chargeInputs = this.inputsForm.elements.charges;
        for (/** @type HTMLInputElement */ const chargeInput of chargeInputs) {
            let disabled = chargeInput.value < newMinCharges;
            chargeInput.disabled = disabled;
            chargeInput.parentElement.classList.toggle("disabled", disabled);
        }
        chargeInputs.value = clamp(+chargeInputs.value, newMinCharges, 6);
    }

    /** @param {CardData} inputs */
    #updateElevation(inputs) {
        /** @type {number | null} */
        let elevationValue = null;
        let elevation = "";
        let time = "";
        let invalidElevation = false;
        if (this.inputsForm.elements.distance.validity.valid) {
            const charges = inputs.charges;
            elevationValue = parseDecimal(inputs.distance) * 12 / charges;
            elevation = elevationValue.toFixed(2);
            if (elevationValue > 60) {
                elevation = "MAX";
                time = "MAX";
                invalidElevation = true;
            } else {
                const maxTime = maxFlightTimes[inputs.charges - 1];
                time = Math.round(maxTime * elevationValue / 60);
            }
        }
        this.inputsForm.elements.elevation.value = elevation;
        this.inputsForm.elements.time.value = time;
        
        if (invalidElevation) {
            this.inputsForm.elements.distance.dataset.invalidElevation = "true";
        } else {
            delete this.inputsForm.elements.distance.dataset.invalidElevation;
        }
        this.#updateDistanceValidity();
    }

    #updateDistanceValidity() {
        const distanceInput = this.inputsForm.elements.distance;
        
        const numericValue = parseDecimal(distanceInput.value, true);
        if (numericValue != null && (isNaN(numericValue) || numericValue <= 0 || numericValue > 30)) {
            distanceInput.setCustomValidity("Must be a number >0 and ≤30");
            return;
        }
        
        if (distanceInput.dataset.invalidElevation === "true") {
            distanceInput.setCustomValidity("Invalid elevation result");
        } else {
            distanceInput.setCustomValidity("");
        }
    }

    #updateBearingValidity() {
        const bearingInput = this.inputsForm.elements.bearing;
        
        const numericValue = parseDecimal(bearingInput.value, true);
        if (numericValue != null && (isNaN(numericValue) || numericValue < 0 || numericValue >= 360)) {
            bearingInput.setCustomValidity("Must be a number ≥0 and <360");
        } else {
            bearingInput.setCustomValidity("");
        }
    }

    /** @returns {CardData} */
    #getInputData() {
        const data = Object.fromEntries(new FormData(this.inputsForm));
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
            const cellId = generateId();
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
        this.#updateTableFooter();
        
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
        
        this.saveState();
    }
    
    /** @param {CardData?} cardData */
    createCard(cardData) {
        function formatNumber(number, fractionDigits, unit) {
            const value = parseDecimal(number);
            return value == null ? "" : value.toFixed(fractionDigits) + (unit || "");
        }
        
        /** @type HTMLFormElement */
        const cardElement = this.cardTemplate.cloneNode(true);
        cardElement.elements.ammo.value = cardData.ammo;
        cardElement.elements.charges.value = `[${cardData.charges}x]`;
        cardElement.elements.target.value = cardData.target;
        cardElement.elements.bearing.value = formatNumber(cardData.bearing, 1, "°");
        cardElement.elements.distance.value = formatNumber(cardData.distance, 2, "km");
        cardElement.elements.elevation.value = cardData.elevation ? cardData.elevation + "°" : "";
        cardElement.elements.time.value = cardData.time ? cardData.time + "s" : "";
        cardElement.elements.remove_btn.addEventListener("click", () => this.removeCards([cardElement]));
        cardElement.dataset.elevation = cardData.elevation;
        
        const bearing = parseDecimal(cardData.bearing);
        if (bearing != null) {
            const compassSvg = SvgBuilder.generateCompassSvg(bearing);
            cardElement.querySelector(".card-background > .card-compass").appendChild(compassSvg);
        }
        
        cardElement.addEventListener("dragstart", ev => {
            const cellId = ev.target.closest("td").dataset.cellId;
            ev.dataTransfer.setData(Page.cellIdMimeType, cellId);
        });
        
        const cardId = generateId();
        cardElement.dataset.cardId = cardId;
        this.cards[cardId] = cardData;
        this.saveState();
        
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
    
    /** @param {HTMLElement[]} cardElems */
    removeCards(cardElems) {
        for (const cardElem of cardElems) {
            const tr = cardElem.closest("tr");
            delete this.cards[cardElem.dataset.cardId];
            cardElem.remove();
            if (!this.removeRowIfEmpty(tr)) {
                this.updateRowCursors(tr);
            }
        }
        this.#updateTableFooter();
        this.saveState();

    }
    
    removeConfirmed() {
        this.removeCards([...this.cardsTable.querySelectorAll(".card")]
            .filter(card => card.elements.confirmed.checked));
    }

    removeAll() {
        this.removeCards([...this.cardsTable.querySelectorAll(".card")]);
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
        this.saveState();
    }
    
    #debounce(fn, delay) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }
    
    saveState() {
        if (!this.loading)
            this.#saveStateDebounced();
    }
    #saveStateDebounced = this.#debounce(() => {
        /** @type {PageState} */
        const state = {
            inputs: this.#getInputData(),
            cards: this.cards,
            confirmed: [...this.cardsTable.querySelectorAll(".card")]
                .filter(card => card.elements.confirmed.checked)
                .map(card => card.dataset.cardId),
            rows: [...this.cardsTable.querySelectorAll("tr")]
                .map(tr => [...tr.querySelectorAll(".card-column")]
                    .map(td => td.querySelector(".card")?.dataset.cardId || null)),
            theme: document.getElementById("theme-form").elements.theme.value
        };
        localStorage.setItem("ironSightsState", JSON.stringify(state));
    }, 300);
}

const savedState = localStorage.getItem("ironSightsState");
globalThis.page = new Page(savedState ? JSON.parse(savedState) : null);
