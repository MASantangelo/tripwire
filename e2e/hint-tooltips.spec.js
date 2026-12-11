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
