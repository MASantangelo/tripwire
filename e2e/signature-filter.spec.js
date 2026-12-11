// The signature filter chips work as Material's filter chips do: with none
// selected nothing is filtered; a click selects a chip, ticked and filled,
// and the table shows only the selected groups; more chips add groups; a
// second click deselects; "Show all" clears everything. Uses rows made in
// the page; filter state lives in this browser only.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => { try { localStorage.removeItem("tripwire:signatures:filter"); } catch (e) {} });
});

// The client holds only wormholes for the whole mask; other kinds load per
// system. So each test gives the viewed system its own rows, one of each kind,
// in this page only (nothing goes to the server), with the sync paused so they
// stay put: two wormholes (one still unscanned), a combat site, a relic site.
async function withRows(page) {
	await login(page, "Perimeter");
	await page.evaluate(() => {
		clearTimeout(tripwire.timer); tripwire.refresh = () => {};
		const rows = [
			{ id: 990001, type: "wormhole", signatureID: "zzq001", name: "" },
			{ id: 990002, type: "wormhole", signatureID: "zzq002", name: "" },
			{ id: 990003, type: "combat", signatureID: "zzq003", name: "Guristas Hideaway" },
			{ id: 990004, type: "relic", signatureID: "zzq004", name: "" }
		];
		const sigs = tripwire.client.signatures = tripwire.client.signatures || {};
		tripwire.client.wormholes = tripwire.client.wormholes || {};
		tripwire.client.wormholes[990001] = { id: 990001, initialID: 990001, secondaryID: 0, type: "B274" };   // scanned: its type is known
		document.querySelectorAll("#sigTable tbody tr").forEach(tr => tr.remove());
		const body = document.querySelector("#sigTable tbody");
		rows.forEach(r => {
			sigs[r.id] = Object.assign({ systemID: viewingSystemID }, r);
			const tr = document.createElement("tr");
			tr.setAttribute("data-id", r.id);
			tr.innerHTML = "<td>" + r.signatureID + "</td><td>" + r.type + "</td>";
			body.appendChild(tr);
		});
		tripwire.sigFilter.apply();
	});
}
const shownGroups = page => page.evaluate(() => [...document.querySelectorAll("#sigTable tbody tr[data-id]")].filter(r => r.offsetHeight).map(r => r.getAttribute("data-group")));

test("a chip shows only its group, more chips add groups, and Show all clears them", async ({ page }) => {
	await withRows(page);

	const all = await shownGroups(page);
	expect(all).toEqual(["wormhole", "wormhole", "combat", "relic"]);
	const wormhole = page.locator('[data-group-chip="wormhole"]'), combat = page.locator('[data-group-chip="combat"]');
	const reset = page.locator("[data-reset-chip]");

	// None selected, nothing filtered.
	await expect(page.locator("[data-group-chip]")).toHaveCount(7);
	for (const c of await page.locator("[data-group-chip]").all()) { await expect(c).toHaveAttribute("aria-pressed", "false"); }
	await expect(reset).toBeHidden();

	// One click: only that group, and the chip looks selected, ticked, without moving.
	const look = (chip) => chip.evaluate(e => { const s = getComputedStyle(e), t = getComputedStyle(e, "::before"); return [s.backgroundColor, s.borderTopColor, t.color].join(" "); });
	await page.mouse.move(1, 1);
	const plain = await look(wormhole), box = await wormhole.boundingBox();
	await wormhole.click();
	await page.mouse.move(1, 1);
	await page.waitForTimeout(200);	// past the colour transition
	await expect(wormhole).toHaveAttribute("aria-pressed", "true");
	expect(await look(wormhole)).not.toBe(plain);
	expect(await wormhole.boundingBox()).toEqual(box);
	expect(await shownGroups(page)).toEqual(["wormhole", "wormhole"]);
	await expect(reset).toBeVisible();
	await expect(page.locator("#sigFilterBar .sig-stats")).toContainText("2 of " + all.length);

	// A second chip adds its group.
	await combat.click();
	expect(await shownGroups(page)).toEqual(["wormhole", "wormhole", "combat"]);

	// Deselecting both: back to everything.
	await wormhole.click();
	expect(await shownGroups(page)).toEqual(["combat"]);
	await combat.click();
	expect(await shownGroups(page)).toEqual(all);
	await expect(reset).toBeHidden();

	// A group and Unscanned only together; one click on Show all clears both.
	await wormhole.click();
	await page.locator("[data-unscanned-chip]").click();
	expect(await shownGroups(page)).toEqual(["wormhole"]);	// the unscanned one
	await reset.click();
	expect(await shownGroups(page)).toEqual(all);
	await expect(reset).toBeHidden();
	await expect(wormhole).toHaveAttribute("aria-pressed", "false");
	await expect(page.locator("[data-unscanned-chip]")).toHaveAttribute("aria-pressed", "false");
});

test("Unscanned only keeps to the rows still to scan, and its chip does not move when clicked", async ({ page }) => {
	await withRows(page);
	const chip = page.locator("[data-unscanned-chip]");
	const before = await chip.boundingBox();
	await chip.click();
	expect(await chip.boundingBox()).toEqual(before);
	// The unscanned wormhole and the unnamed relic site; not the typed wormhole or the named combat site.
	expect(await shownGroups(page)).toEqual(["wormhole", "relic"]);
	await chip.click();
	await expect(chip).toHaveAttribute("aria-pressed", "false");
});

// Filters saved by the two earlier bars open as the same view.
for (const [saved, expected, label] of [
	[{ groups: ["wormhole"], scan: "unscanned" }, { selected: ["wormhole"], unscannedOnly: true }, "the first bar (groups picked to show)"],
	[{ hidden: ["combat", "relic", "data", "gas", "ore", "unknown"], unscannedOnly: false }, { selected: ["wormhole"], unscannedOnly: false }, "the on/off bar (groups hidden)"],
	[{ hidden: [], unscannedOnly: true }, { selected: [], unscannedOnly: true }, "the on/off bar with nothing hidden"]
]) {
	test(`a filter saved by ${label} opens as the same view`, async ({ page }) => {
		await page.addInitScript((s) => { localStorage.setItem("tripwire:signatures:filter", JSON.stringify(s)); }, saved);
		await login(page, "Perimeter");
		expect(await page.evaluate(() => tripwire.sigFilter.state())).toEqual(expected);
		for (const key of expected.selected) { await expect(page.locator(`[data-group-chip="${key}"]`)).toHaveAttribute("aria-pressed", "true"); }
		await expect(page.locator('[data-group-chip="combat"]')).toHaveAttribute("aria-pressed", "false");
	});
}
