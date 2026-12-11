// Interface scale zooms <body>, and jBox measured on screen but placed its
// boxes in the body's pixels, so at any scale but 100% every hint tooltip
// landed off by the zoom. At 90% the voice button's tooltip opened on the
// button itself, took the pointer, closed, and opened again, a few times a
// second (a WINGSPAN pilot's report, Firefox on Windows).
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

for (const scale of [0.9, 0.8, 1.25]) {
	test(`at ${scale * 100}% scale the voice tooltip opens beside its button and stays open`, async ({ page }) => {
		await login(page, "Perimeter");
		await page.evaluate((s) => applyUiScale(s), scale);	// this page only: nothing is saved
		await page.waitForTimeout(500);
		const btn = await page.locator("#voice-toggle").boundingBox();
		await page.mouse.move(btn.x + btn.width - 1, btn.y + btn.height / 2);
		const tip = page.locator(".jBox-wrapper.jBox-Tooltip").filter({ hasText: /voice/i });
		await expect(tip).toBeVisible();
		const box = await tip.boundingBox();
		expect(box.x, "the tooltip starts at the button's right edge").toBeGreaterThanOrEqual(btn.x + btn.width - 1);
		expect(box.x, "and not off along the header").toBeLessThan(btn.x + btn.width + 12);
		expect(Math.abs((box.y + box.height / 2) - (btn.y + btn.height / 2)), "level with the button").toBeLessThan(4);
		expect(await tip.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
		// The pointer stays put: the tooltip must not close and reopen.
		let changes = 0, last = true;
		for (let i = 0; i < 15; i++) {
			await page.waitForTimeout(100);
			const open = await tip.isVisible();
			if (open !== last) { changes++; last = open; }
		}
		expect(changes, "open/close changes with the pointer still").toBe(0);
	});
}

// The chain map's own tooltips place themselves with positionRelativeTo,
// which divided by the map's zoom but not the Interface scale's above it: at
// 90% the pilots box opened on top of the pilot count, at 125% 200px past it.
for (const scale of [0.9, 1.25]) {
	test(`at ${scale * 100}% scale the pilots box opens beside the pilot count`, async ({ page }) => {
		await page.route(/\/occupants\.php/, route => route.fulfill({
			contentType: "application/json",
			body: JSON.stringify({ occupants: [{ characterName: "Test Pilot", shipTypeName: "Heron", online: 1, docked: 0 }] })
		}));
		await login(page, "Perimeter");
		await page.waitForFunction(() => chain.data.rawMap && document.querySelector("#chainMap [data-nodeid]"), null, { timeout: 15000 });
		await page.evaluate((s) => applyUiScale(s), scale);	// this page only: nothing is saved
		await page.waitForTimeout(800);
		// Who is where arrives with a refresh after the map itself.
		const icon = page.locator("#chainMap [data-icon='user']:not(.invisible)").filter({ visible: true }).first();
		const present = await icon.waitFor({ timeout: 15000 }).then(() => true, () => false);
		test.skip(!present, "needs a pilot on the map");
		await icon.scrollIntoViewIfNeeded();
		const at = await icon.boundingBox();
		await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
		// Whoever is listed (the stub above can be bypassed): the box that opened on the map.
		const tip = page.locator("#chainMap .jBox-wrapper.jBox-Tooltip").filter({ visible: true }).last();
		await expect(tip).toBeVisible();
		const box = await tip.boundingBox();
		expect(box.x, "the box starts at the count's right edge").toBeGreaterThanOrEqual(at.x + at.width - 1);
		expect(box.x, "and not off across the map").toBeLessThan(at.x + at.width + 12);
		expect(Math.abs(box.y - at.y), "level with the count").toBeLessThan(at.height + 8);
	});
}

test("positionRelativeTo gives the map's own pixels under the Interface scale and the map's zoom", async ({ page }) => {
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap && document.querySelector("#chainMap [data-nodeid]"), null, { timeout: 15000 });
	const seen = await page.evaluate(async () => {
		const cp = document.getElementById("chainParent"), was = cp.style.zoom, out = [];
		try {
			for (const [scale, zoom] of [[1, 1], [0.9, 1], [0.9, 1.2], [1.25, 1]]) {
				applyUiScale(scale); cp.style.zoom = zoom;
				await new Promise(r => setTimeout(r, 100));
				const node = document.querySelector("#chainMap [data-nodeid]");
				// Ground truth: the offsets, which are in the map's own pixels.
				let x = 0, el = node;
				while (el && el !== cp && cp.contains(el)) { x += el.offsetLeft; el = el.offsetParent; }
				if (el !== cp) { x -= cp.offsetLeft; }
				const got = positionRelativeTo(node, cp).left;
				out.push({ scale, zoom, off: Math.round(got - x - cp.scrollLeft) });
			}
		} finally { applyUiScale(1); cp.style.zoom = was; }
		return out;
	});
	// Same small constant at every scale and zoom (borders), not one that grows with them.
	const offs = seen.map(s => s.off);
	expect(Math.max(...offs) - Math.min(...offs), JSON.stringify(seen)).toBeLessThanOrEqual(1);
});
