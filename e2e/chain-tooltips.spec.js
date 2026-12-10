// The chain map's hovers open on the page after the map has been drawn again,
// not into a box the redraw threw away. Nothing here is saved to the account.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

// The PWA service worker would carry the occupants request past page.route.
test.use({ serviceWorkers: "block" });

test("hovering a card's pilot icon shows who is there, after the map is redrawn", async ({ page }) => {
	await page.route(/\/occupants\.php/, route => route.fulfill({
		contentType: "application/json",
		body: JSON.stringify({ occupants: [{ characterName: "Test Pilot", shipTypeName: "Heron", online: 1, docked: 0 }] })
	}));
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap && document.querySelector("#chainMap [data-nodeid]"), null, { timeout: 15000 });

	// Draw twice, as the map does on any refresh, then put a pilot on the
	// first card on screen.
	const systemID = await page.evaluate(() => {
		chain.redraw(); chain.redraw();
		const node = [...document.querySelectorAll("#chainMap [data-nodeid]")].find(n => {
			const r = n.getBoundingClientRect();
			return r.width && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
		});
		const id = node.getAttribute("data-nodeid");
		chain.occupied([{ systemID: id, online: 1, count: 1 }]);
		return id;
	});

	await page.locator("#chainMap [data-nodeid='" + systemID + "'] [data-icon='user']").hover();
	const tip = page.locator(".jBox-wrapper", { hasText: "Test Pilot" });
	await expect(tip).toBeVisible({ timeout: 5000 });
	await expect(tip).toContainText("Heron");

	// The other chain tooltips have the same box problem; each one that has
	// been created is on the page once it opens.
	const detached = await page.evaluate(() => {
		const el = document.querySelector("#chainMap [data-icon='user']:not(.invisible)");
		return [SystemActivityToolTips, WormholeRouteToolTips, WormholeTypeToolTips].filter(t => {
			t.source = $(el); t.target = $(el); // as jBox sets them on a hover
			t.open();
			const on = !t.wrapper || document.documentElement.contains(t.wrapper[0]);
			t.close({ ignoreDelay: true });
			return !on;
		}).length;
	});
	expect(detached, "chain tooltips opened off the page").toBe(0);
});
