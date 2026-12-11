// Two readability fixes from a WINGSPAN pilot's report.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

// Signature IDs are stored in lower case. The Signatures panel shows them in
// capitals; the map cards showed "agt" beside the panel's "AGT".
test("map cards show signature IDs in capitals, as the Signatures panel does", async ({ page }) => {
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap && document.querySelector("#chainMap h4.nodeType a"), null, { timeout: 15000 });
	const labels = await page.evaluate(async () => {
		const was = { ref: options.chain["node-reference"], name: options.chain.sigNameLocation };
		try {
			// Label cards by signature, with the hole's name kept off the label (this page only)
			options.chain["node-reference"] = "id"; options.chain.sigNameLocation = "name";
			chain.redraw();
			await new Promise(r => setTimeout(r, 1500));
			return [...document.querySelectorAll("#chainMap h4.nodeType a")].map(a => a.textContent.trim());
		} finally {
			options.chain["node-reference"] = was.ref; options.chain.sigNameLocation = was.name; chain.redraw();
		}
	});
	const ids = labels.filter(l => l !== "???");
	test.skip(!ids.length, "needs a scanned hole on the map");
	expect(ids.filter(l => l !== l.toUpperCase()), "labels with lower case").toEqual([]);
});

// The sort arrow followed the label, but the label is a block, so the arrow
// dropped to a line of its own under it, just where the pointer hangs after
// a click. It now sits on the label's line, and the sorted label stays bright.
test("the sort arrow sits on the column label's line, and the sorted label stands out", async ({ page }) => {
	await login(page, "Perimeter");
	const header = page.locator("#sigTable thead th.sortable").nth(2);	// Age
	const label = header.locator(".tablesorter-header-inner");
	const before = await page.evaluate(() => {
		const th = document.querySelectorAll("#sigTable thead th.sortable")[2];
		return { height: th.getBoundingClientRect().height, color: getComputedStyle(th).color };
	});
	const at = await label.boundingBox();
	await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
	await page.mouse.move(5, 5);	// read the colour without the hover
	await expect(header).toHaveClass(/tablesorter-header(Asc|Desc)/);
	await page.waitForTimeout(400);	// past the arrow's fade-in and the colour change
	const after = await page.evaluate(() => {
		const th = document.querySelectorAll("#sigTable thead th.sortable")[2];
		const inner = th.querySelector(".tablesorter-header-inner"), arrow = getComputedStyle(inner, "::before");
		const line = parseFloat(getComputedStyle(inner).lineHeight) || parseFloat(getComputedStyle(inner).fontSize) * 1.5;
		return {
			height: th.getBoundingClientRect().height, innerHeight: inner.getBoundingClientRect().height, line,
			arrow: { opacity: arrow.opacity, size: Math.max(parseFloat(arrow.borderBottomWidth), parseFloat(arrow.borderTopWidth)) },
			color: getComputedStyle(th).color
		};
	});
	expect(after.arrow.opacity, "an arrow is drawn").toBe("1");
	expect(after.arrow.size).toBeGreaterThanOrEqual(5);
	expect(after.innerHeight, "label and arrow on one line").toBeLessThan(after.line * 1.6);
	expect(after.height, "sorting does not grow the header").toBeLessThanOrEqual(before.height + 0.5);
	expect(after.color, "the sorted label stands out").not.toBe(before.color);
});
