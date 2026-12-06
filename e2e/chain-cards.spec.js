// What a chain map card holds stays in the card, and a tab's controls read
// as Tripwire has always had them. Nothing here is saved to the account.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

test("a favourite's route wraps inside its card, a group of five at a time", async ({ page }) => {
	await login(page, "Perimeter");
	await page.waitForFunction(() => chain.data.rawMap, null, { timeout: 15000 });
	const cards = await page.evaluate(() => {
		const idOf = n => Number(Object.keys(appData.systems).find(k => appData.systems[k].name === n));
		options.favorites = [idOf("Jita"), idOf("Amarr"), idOf("Dodixie")];
		options.chain.routingLimit = 15;
		document.getElementById("show-favorite").classList.add("active");
		options.buttons.chainWidget.favorites = true;
		chain.redraw();
		return [...document.querySelectorAll("#chainMap div.node")].filter(n => n.querySelector(".path")).map(n => {
			const card = n.getBoundingClientRect();
			const squares = [...n.querySelectorAll(".path [data-tooltip]")].map(s => s.getBoundingClientRect());
			const rows = new Set(squares.map(s => Math.round(s.top))).size;
			return {
				inside: squares.every(s => s.left >= card.left - 0.5 && s.right <= card.right + 0.5 && s.bottom <= card.bottom + 0.5),
				// A row holds whole groups: never more rows than groups, never a group split.
				rowsAtMostGroups: rows <= Math.ceil(squares.length / 5),
				squares: squares.length
			};
		});
	});
	test.skip(!cards.length, "no favourite is a short route from this chain");
	expect(cards.filter(c => c.squares > 5).length, "a route long enough to wrap").toBeGreaterThan(0);
	for (const c of cards) { expect(c).toEqual({ inside: true, rowsAtMostGroups: true, squares: c.squares }); }
});

test("a chain tab's controls are edit, then delete", async ({ page }) => {
	await login(page, "Perimeter");
	const order = await page.evaluate(() => {
		const tab = document.querySelector("#chainTabs .tab.current") || document.querySelector("#chainTabs .tab");
		return [...tab.querySelectorAll(".editTab, .closeTab")].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(i => i.className.split(" ")[0]);
	});
	expect(order).toEqual(["editTab", "closeTab"]);
});
