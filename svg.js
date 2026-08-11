import { generateId } from "./utils.js";

export class SvgBuilder {
    /** @type SVGSVGElement */
    svg;
    /** @type SVGGElement */
    g;

    /** y-position of 0deg in elevation svg */
    yOffset = 65;

    /** @param {SVGSVGElement?} svg */
    constructor(svg) {
        if (svg != null) {
            this.svg = svg;
            this.g = svg.querySelector("g");
        } else {
            this.svg = this.createElement("svg");
            this.g = this.createElement("g");
            this.g.setAttribute("id", "g_" + generateId());
            this.svg.appendChild(this.g);
        }
    }
    
    createElement(name, attrs) {
        const elem = document.createElementNS("http://www.w3.org/2000/svg", name);
        if (attrs) {
            this.setAttrs(elem, attrs);
        }
        return elem;
    }

    append(name, attrs) {
        const elem = this.createElement(name);
        this.setAttrs(elem, attrs);
        this.g.appendChild(elem);
        return elem;
    }

    setAttrs(elem, attrs) {
        for (let attr in attrs) {
            const value = attrs[attr];
            if (value == null)
                elem.removeAttributeNS(null, attr);
            else
                elem.setAttributeNS(null, attr, value);
        }
    }
    
    /** @returns {SVGSVGElement} */
    createSubViewBox() {
        const subSvg = this.createElement("svg");
        const use = this.createElement("use");
        this.setAttrs(use, { href: "#" + this.g.getAttribute("id") });
        subSvg.appendChild(use);
        return subSvg;
    }

    static generateElevationSvg() {
        const builder = new SvgBuilder();
        builder.generateElevationSvg();
        return builder;
    }

    generateElevationSvg() {
        const yOffset = this.yOffset;

        const rect = (mid) => {
            this.append("rect", {
                height: 8,
                width: 16,
                x: 2,
                y: yOffset - (mid + 4),
                rx: 1,
                fill: "rgba(255,255,255,0.4)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2
            });

            this.append("text", {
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
                fill: "rgba(184,145,83,0.5)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2
            };
            this.append("circle", screw);
            this.append("circle", {
                ...screw,
                cx: 17
            });
        }
        const hex = (mid) => {
            const cy = yOffset - (mid + 7.5);
            const hex = {
                d: "M0,1.5 L1.3,.75 L1.3,-.75 L0,-1.5 L-1.3,-.75 L-1.3,0.75 z",
                fill: "rgba(255,255,255,0.4)",
                stroke: "rgba(0,0,0,0.6)",
                "stroke-width": 0.2,
                transform: `translate(5, ${cy})`,
            }
            this.append("path", hex);
            this.append("path", {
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
        this.append("line", line);
        this.append("line", {
            ...line,
            x1: 13,
            x2: 19
        });

        const cursor = {
            class: "elevation-cursor-left hidden",
            d: "M0,-1 h1.75 l1.5,.5 v.4 l-1.5,.5 h-1.75",
            fill: "#eb3",
            stroke: "rgba(0,0,0,0.6)",
            "stroke-width": 0.2,
            "data-transform-template": "translate(0, $)"
        }
        this.append("path", cursor);
        this.append("path", {
            ...cursor,
            class: "elevation-cursor-right hidden",
            "data-transform-template": "translate(20, $) scale(-1, 1)"
        });
        
        const defs = this.createElement("defs");
        this.svg.appendChild(defs);
        defs.appendChild(this.g);
        
        const viewBox = this.createSubViewBox();
        this.setAttrs(viewBox, {
            class: "main-view-box",
            overflow: "hidden",
            x: 0,
            y: 0,
            width: 20,
            height: 25
        });
        this.svg.appendChild(viewBox);
        
        return this.svg;
    }

    /**
     * @param {SVGSVGElement} svg
     * @param {number?} leftDegs
     * @param {number?} rightDegs
     */
    static updateElevationCursors(svg, leftDegs, rightDegs) {
        return new SvgBuilder(svg).updateElevationCursors(leftDegs, rightDegs);
    }

    /**
     * @param {number?} leftDegs
     * @param {number?} rightDegs
     */
    updateElevationCursors(leftDegs, rightDegs) {
        const minVbHeight = 25;
        const yOffset = this.yOffset;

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
        
        let vbHeight = vbTop - vbBottom;
        const maxVbHeight = 38;
        
        let mainViewBox = this.svg.querySelector("svg.main-view-box");
        if (vbHeight > maxVbHeight) {
            /*
             * Indicator is split when >maxVbHeight:
             * <svg>
             *  <defs><g id="g_...">...</g></defs>
             *  <svg class="main-view-box" viewBox="..."><use href="#g_..." /></svg>
             *  <svg class="alt-view-box" viewBox="..."><use href="#g_..." /></svg>
             *  <g class="view-box-splitter"><line ... /><line ... /></g>
             * </svg>
             */
            const subVbHeight = maxVbHeight / 2;
            this.setAttrs(mainViewBox, {
                viewBox: `0 ${yOffset - vbTop} 20 ${subVbHeight}`,
                y: 0,
                height: subVbHeight
            });

            // split into 2 <use>s, one for each cursor, both minVbHeight tall
            let altViewBox = this.svg.querySelector("svg.alt-view-box");
            if (altViewBox == null) {
                altViewBox = mainViewBox.cloneNode(true);
                altViewBox.classList.replace("main-view-box", "alt-view-box");
                this.svg.appendChild(altViewBox);
            }

            let splitterG = this.svg.querySelector("g.view-box-splitter");
            if (splitterG == null)
            {
                // splitter
                splitterG = this.createElement("g", { class: "view-box-splitter" });
                const splitterWidth = 1.5;
                let splitterAttrs = {
                    x1: 0,
                    y1: subVbHeight - splitterWidth/2,
                    x2: 20,
                    y2: subVbHeight + splitterWidth/2,
                    stroke: "light-dark(#ccc, #666)",
                    "stroke-width": splitterWidth,
                    class: "alt-view-box-splitter"
                };
                let splitter = this.createElement("line", splitterAttrs);
                let splitter2 = this.createElement("line", {
                    ...splitterAttrs,
                    stroke: "light-dark(#aaa, #333)",
                    "stroke-dasharray": ".75 2"
                });
                splitterG.appendChild(splitter);
                splitterG.appendChild(splitter2);
                this.svg.appendChild(splitterG);
            }
            
            // swap splitter angle to give more space to side with cursor
            this.setAttrs(splitterG, {
                transform: leftDegs > rightDegs ? "scale(-1 1) translate(-20 0)" : null
            });
            
            this.setAttrs(altViewBox, {
                viewBox: `0 ${yOffset - vbBottom - subVbHeight} 20 ${subVbHeight}`,
                y: maxVbHeight - subVbHeight
            });
            vbHeight = maxVbHeight;
        } else {
            // single <use>, remove alt viewBox and splitter
            this.svg.querySelectorAll(":scope > .alt-view-box, :scope > .view-box-splitter")
                .forEach(s => this.svg.removeChild(s));
            
            this.setAttrs(mainViewBox, {
                viewBox: `0 ${yOffset - vbTop} 20 ${vbHeight}`,
                y: 0,
                height: vbHeight
            });
        }
        
        this.setAttrs(this.svg, { viewBox: `0 0 20 ${vbHeight}` });
        const applyCursor = (selector, degs) => {
            const elem = this.svg.querySelector(selector);
            elem.classList.toggle("hidden", degs == null);
            if (degs != null) {
                const template = elem.dataset.transformTemplate;
                this.setAttrs(elem, {
                    transform: template.replace("$", yOffset - degs)
                });
            }
        }
        applyCursor(".elevation-cursor-left", leftDegs);
        applyCursor(".elevation-cursor-right", rightDegs);
        this.svg.parentElement.style.height = vbHeight * 5 + "px";
    }

    /** @param {number} bearing */
    static generateCompassSvg(bearing) {
        return new SvgBuilder().generateCompassSvg(bearing);
    }
    
    /** @param {number} bearing */
    generateCompassSvg(bearing) {
        const svg = this.svg;
        this.setAttrs(svg, { viewBox: "0 0 100 100" });
        
        this.append("circle", {
            cx: 50,
            cy: 50,
            r: 50,
            fill: "rgba(128,192,166,0.3)",
            stroke: "rgba(0,0,0,0.6)",
            "stroke-width": 0.2
        });

        const drawTick = (angle, length, stroke, strokeWidth) => {
            this.append("line", {
                x1: 50,
                y1: length,
                x2: 50,
                y2: 0,
                stroke: stroke,
                "stroke-width": strokeWidth,
                transform: `rotate(${angle} 50 50)`
            })
        }
        for (let i = 0; i < 40; i++) {
            if (i%5)
                drawTick(i * 9, 5, "rgba(0,0,0,0.5)", 1);
        }
        for (let i = 0; i < 8; i++) {
            drawTick(i * 45, 10, "rgba(128,128,128,0.7)", 2);
        }
        
        const barrel = {
            x1: 53,
            y1: 40,
            x2: 53,
            y2: 0,
            stroke: "rgba(0,0,0,0.5)",
            "stroke-width": 2,
            transform: `rotate(${bearing} 50 50)`
        };
        this.append("line", barrel);
        this.append("line", {
            ...barrel,
            x1: 47,
            x2: 47
        });
        
        return svg;
    }
}
