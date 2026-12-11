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
		// A system on one card only: the All tab can show a system twice.
		const once = n => document.querySelectorAll("#chainMap [data-nodeid='" + n.getAttribute("data-nodeid") + "']").length === 1;
		const node = [...document.querySelectorAll("#chainMap [data-nodeid]")].find(n => {
			const r = n.getBoundingClientRect();
			return once(n) && r.width && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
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

test("a pilots box at the map's right edge opens to the icon's left, whole and on one line a pilot", async ({ page }) => {
	await page.route(/\/occupants\.php/, route => route.fulfill({
		contentType: "application/json",
		body: JSON.stringify({ occupants: [
			{ characterName: "Test Pilot", shipTypeName: "Heron", online: 1, docked: 0 },
			{ characterName: "Another Rather Long Pilot Name", shipTypeName: "Stratios Emergency Responder", online: 1, docked: 0 }
		] })
	}));
	await page.setViewportSize({ width: 900, height: 800 });
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap && document.querySelector("#chainMap [data-nodeid]"), null, { timeout: 15000 });
	// The edge under test is the map's. A saved panel layout wider than the
	// window would put the window's edge first, so widen the window to it.
	const panelRight = await page.evaluate(() => Math.ceil(document.getElementById("chainParent").getBoundingClientRect().right));
	if (panelRight + 20 > 900) await page.setViewportSize({ width: panelRight + 20, height: 800 });

	// Hold the map still, then scroll it sideways until a card's pilot icon
	// sits just inside the right edge of what is visible. The scroll is the
	// case that matters: the box is placed against the map's scrolled view,
	// which jBox's own flip (against the window) does not know about; before
	// #11 the box ended 380px past the edge. Whether the map is wider than its
	// pane depends on the layout and the data (a layout that fits the width
	// wraps its trees into rows and never scrolls), so the whole map is moved
	// right by a margin first, which gives the pane room to scroll.
	const systemID = await page.evaluate(() => {
		chain.redraw = function() {}; chain.draw = function() {};
		const pane = document.getElementById("chainParent");
		document.getElementById("chainMap").style.marginLeft = (pane.clientWidth + 400) + "px";
		const view = pane.getBoundingClientRect();
		const top = Math.max(view.top, 0), bottom = Math.min(view.bottom, innerHeight);
		// A card with room under it for the box, the only one for its system.
		const once = n => document.querySelectorAll("#chainMap [data-nodeid='" + n.getAttribute("data-nodeid") + "']").length === 1;
		const node = [...document.querySelectorAll("#chainMap [data-nodeid]")].find(n => {
			const card = n.getBoundingClientRect();
			return once(n) && card.width && card.top >= top + 10 && card.bottom <= bottom - 160;
		});
		const id = node.getAttribute("data-nodeid");
		chain.occupied([{ systemID: id, online: 1, count: 2 }]);
		return id;
	});
	// Scroll once its pilot icon is showing, so it is measured where it is drawn.
	await expect(page.locator("#chainMap [data-nodeid='" + systemID + "'] [data-icon='user']")).toBeAttached();
	await page.evaluate((id) => {
		const pane = document.getElementById("chainParent");
		const view = pane.getBoundingClientRect(), edge = Math.min(view.right, innerWidth) - 30;
		const at = document.querySelector("#chainMap [data-nodeid='" + id + "'] [data-icon='user']").getBoundingClientRect();
		pane.scrollLeft += at.right - edge;
	}, systemID);
	expect(await page.evaluate(() => document.getElementById("chainParent").scrollLeft), "the map is scrolled").toBeGreaterThan(100);
	const icon = page.locator("#chainMap [data-nodeid='" + systemID + "'] [data-icon='user']");
	const iconBox = await icon.boundingBox();
	const pane = await page.evaluate(() => { const r = document.getElementById("chainParent").getBoundingClientRect(); return { left: r.left, right: Math.min(r.right, innerWidth), top: r.top, bottom: Math.min(r.bottom, innerHeight) }; });
	expect(pane.right - (iconBox.x + iconBox.width), "icon sits near the right edge").toBeLessThan(60);

	await icon.hover();
	const tip = page.locator(".jBox-wrapper", { hasText: "Another Rather Long Pilot Name" });
	await expect(tip).toBeVisible({ timeout: 5000 });
	await page.waitForTimeout(400);	// the box's own move animation
	const fit = await page.evaluate(() => {
		const box = OccupiedToolTips.wrapper[0], r = box.getBoundingClientRect();
		return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
			lines: [...box.querySelectorAll("td")].map(td => { const range = document.createRange(); range.selectNodeContents(td); return new Set([...range.getClientRects()].map(c => Math.round(c.top))).size; }) };
	});
	expect(fit.right, "box ends inside the visible map").toBeLessThanOrEqual(pane.right + 0.5);
	expect(fit.left, "box starts inside the visible map").toBeGreaterThanOrEqual(pane.left - 0.5);
	expect(fit.right, "box opens to the icon's left").toBeLessThanOrEqual(iconBox.x + 0.5);
	expect(fit.lines.every(n => n === 1), "each name and ship on one line: " + fit.lines).toBe(true);
});
