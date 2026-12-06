// What a chain map card holds stays in the card, and a tab's controls read
// as Tripwire has always had them. Nothing here is saved to the account.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

// The eye's cards: the system being viewed, from each exit within the
// routing limit, its route to the exit as squares or a jump count.
test("a route on a card is a few small squares or a jump count, and every card is one size", async ({ page }) => {
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap, null, { timeout: 15000 });
	const seen = await page.evaluate(() => {
		document.getElementById("show-viewing").classList.add("active");
		options.buttons.chainWidget.viewing = true;
		options.chain.routingLimit = 15;
		const was = viewingSystemID, cards = [];
		// Systems a gate or two from the k-space systems on the chain drawn now:
		// short routes, and longer ones to the other exits.
		const gates = id => guidance.connections((tripwire.map || appData.map).shortest, id).map(c => Number(c.systemID));
		const exits = [...new Set([...document.querySelectorAll("#chainMap [data-nodeid]")].map(n => Number(n.getAttribute("data-nodeid"))).filter(id => tripwire.systems[id] && !tripwire.systems[id].class))];
		const one = [...new Set(exits.flatMap(gates))], two = [...new Set(one.flatMap(gates))];
		const near = [...new Set(one.concat(two))].filter(id => exits.indexOf(id) < 0).slice(0, 40);
		for (const id of near) {
			viewingSystemID = id; chain.redraw();
			document.querySelectorAll("#chainMap div.node.calc").forEach(n => {
				const card = n.getBoundingClientRect(), squares = [...n.querySelectorAll(".path [data-tooltip]")].map(s => s.getBoundingClientRect());
				cards.push({
					squares: squares.length, count: squares.length ? null : parseInt(n.querySelector(".nodeType").textContent, 10),
					inside: squares.every(s => s.left >= card.left - 0.5 && s.right <= card.right + 0.5),
					oneLine: new Set(squares.map(s => Math.round(s.top))).size <= 1,
					height: Math.round(card.height)
				});
			});
		}
		viewingSystemID = was; chain.redraw();
		const plain = [...document.querySelectorAll("#chainMap div.node:not(.calc)")].map(n => Math.round(n.getBoundingClientRect().height)).filter(Boolean);
		return { cards, plainHeight: plain.length ? Math.max(...plain) : null };
	});
	test.skip(!seen.cards.length, "no exit on this map leads anywhere by gates");
	expect(seen.cards.some(c => c.squares > 0), "some route drawn as squares").toBe(true);
	expect(seen.cards.some(c => c.count > 6), "some route shown as its count").toBe(true);
	for (const c of seen.cards) {
		expect(c.squares, "at most six squares").toBeLessThanOrEqual(6);
		expect(c.inside && c.oneLine, "squares inside the card, on one line").toBe(true);
		if (c.squares === 0) { expect(c.count, "a long route is its jump count").toBeGreaterThan(6); }
	}
	// One size: no route card is taller than a card with a signature on it.
	expect(Math.max(...seen.cards.map(c => c.height))).toBeLessThanOrEqual(seen.plainHeight);
});

test("a chain tab's controls are edit, then delete", async ({ page }) => {
	await login(page, "Perimeter");
	const order = await page.evaluate(() => {
		const tab = document.querySelector("#chainTabs .tab.current") || document.querySelector("#chainTabs .tab");
		return [...tab.querySelectorAll(".editTab, .closeTab")].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(i => i.className.split(" ")[0]);
	});
	expect(order).toEqual(["editTab", "closeTab"]);
});
