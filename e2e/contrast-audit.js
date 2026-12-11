// Contrast audit, run in the page: text below WCAG AA (4.5:1, or 3:1 when
// large) and the edges of controls below 3:1 (WCAG 1.4.11), inside `rootSel`.
// Colours are resolved by painting them on a canvas, so oklch, color-mix and
// alpha all count; backgrounds are composited up the ancestors. Disabled
// controls are exempt, as are text-only buttons and tabs (no edge to see).
module.exports = function contrastAudit(rootSel, skipAccent) {
	const cv = document.createElement("canvas"); cv.width = cv.height = 1;
	const cx = cv.getContext("2d", { willReadFrequently: true });
	const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
	const over = (top, bot) => { const a = top[3] + bot[3] * (1 - top[3]); if (!a) return [0, 0, 0, 0]; return [0, 1, 2].map(i => (top[i] * top[3] + bot[i] * bot[3] * (1 - top[3])) / a).concat(a); };
	const lum = (c) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
	const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
	const opacityOf = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
	// The colour behind `el` (not including its own background unless `self`)
	const bgOf = (el, self) => { const stack = []; let gradient = false; for (let n = self ? el : el.parentElement; n && n.nodeType === 1; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.backgroundImage !== "none" && !/url\(/.test(cs.backgroundImage)) gradient = true; const c = rgba(cs.backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 1) break; } let base = rgba(getComputedStyle(document.documentElement).backgroundColor); if (base[3] < 1) base = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base); return { c: base, gradient }; };
	const visible = (el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.display !== "none" && opacityOf(el) > 0.01; };
	const name = (el) => { let s = el.tagName.toLowerCase(); if (el.id) s += "#" + el.id; else if (typeof el.className === "string" && el.className.trim()) s += "." + el.className.trim().split(/\s+/).slice(0, 2).join("."); return s; };
	const path = (el) => { const p = []; for (let n = el; n && n.nodeType === 1 && p.length < 3; n = n.parentElement) p.unshift(name(n)); return p.join(" > "); };
	const hex = (c) => "#" + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
	const accent = skipAccent ? (() => { const probe = document.createElement("i"); probe.style.color = "var(--primary)"; document.body.appendChild(probe); const c = rgba(getComputedStyle(probe).color); probe.remove(); return c; })() : null;
	const root = document.querySelector(rootSel); const out = { text: [], edges: [] };
	for (const el of root.querySelectorAll("*")) {
		if (!visible(el)) continue;
		const cs = getComputedStyle(el);
		const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(" ");
		const isField = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
		const fieldText = isField ? (el.value || el.placeholder || "") : "";
		const text = own || fieldText;
		const bgSelf = bgOf(el, true);
		if (text && !(el.tagName === "INPUT" && /checkbox|radio|range|hidden/.test(el.type))) {
			let color = rgba(el.tagName === "INPUT" && !el.value && el.placeholder ? getComputedStyle(el, "::placeholder").color : cs.color);
			color[3] *= opacityOf(el);
			const fg = over(color, bgSelf.c);
			const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
			const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
			const r = ratio(fg, bgSelf.c);
			if (r < need && !(accent && ratio(fg, accent) < 1.1) && !el.disabled && el.getAttribute("aria-disabled") !== "true") out.text.push({ r: +r.toFixed(2), need, text: text.slice(0, 30), size, fg: hex(fg), bg: hex(bgSelf.c), at: path(el), placeholder: isField && !el.value, disabled: !!el.disabled || el.getAttribute("aria-disabled") === "true" });
		}
		// Control edges: fields, buttons, chips with a border or a fill of their own
		const isControl = isField || el.tagName === "BUTTON" || /button|chip|toggle|ui-button/.test(String(el.className)) || (el.tagName === "LABEL" && el.htmlFor && /radio|checkbox/.test((document.getElementById(el.htmlFor) || {}).type || ""));
		if (isControl && !(el.tagName === "INPUT" && /checkbox|radio|hidden/.test(el.type))) {
			const outside = bgOf(el, false).c;
			const bw = parseFloat(cs.borderTopWidth) || 0;
			let border = rgba(cs.borderTopColor); border[3] *= opacityOf(el);
			const fill = bgSelf.c;
			const edge = Math.max(bw ? ratio(over(border, outside), outside) : 1, ratio(fill, outside));
			// No edge drawn at all (a text button or tab): nothing to measure
			const textOnly = (!bw || border[3] === 0 || ratio(over(border, outside), outside) < 1.1) && ratio(fill, outside) < 1.1;
			const accentFill = accent && (ratio(fill, accent) < 1.1 || (bw && ratio(over(border, outside), accent) < 1.1));
			if (edge < 3 && !textOnly && !accentFill && !el.disabled && !/buttonpane|buttonset/.test(String(el.className))) out.edges.push({ r: +edge.toFixed(2), text: (text || el.title || el.getAttribute("aria-label") || "").slice(0, 24), border: bw ? hex(over(border, outside)) : "none", fill: hex(fill), outside: hex(outside), at: path(el) });
		}
	}
	return out;
};
