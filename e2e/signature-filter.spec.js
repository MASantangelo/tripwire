// The signature filter chips are on/off per group: lit means shown, a click
// hides that group and says so, a second click brings it back, and "Show all"
// undoes everything. Uses the rows already on the map; filter state lives in
// this browser only.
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

test("a group chip hides its group and shows it, and Show all undoes it", async ({ page }) => {
	await withRows(page);

	const all = await shownGroups(page);
	expect(all).toEqual(["wormhole", "wormhole", "combat", "relic"]);
	const group = "wormhole", others = ["combat", "relic"];
	const chip = page.locator(`[data-group-chip="${group}"]`), reset = page.locator("[data-reset-chip]");

	// Every chip starts on, and nothing is hidden.
	await expect(page.locator("[data-group-chip]")).toHaveCount(7);
	for (const c of await page.locator("[data-group-chip]").all()) { await expect(c).toHaveAttribute("aria-pressed", "true"); }
	await expect(reset).toBeHidden();

	// Off: that group goes, the others stay, and the chip says it is off.
	const look = () => chip.evaluate(e => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderStyle, s.textDecorationLine].join(" "); });
	await page.mouse.move(1, 1);
	const onLook = await look();
	await chip.click();
	await page.mouse.move(1, 1);
	await expect(chip).toHaveAttribute("aria-pressed", "false");
	expect(await look()).not.toBe(onLook);
	expect(await shownGroups(page)).toEqual(others);
	await expect(reset).toBeVisible();
	await expect(page.locator("#sigFilterBar .sig-stats")).toContainText(others.length + " of " + all.length);

	// On again: back as it was.
	await chip.click();
	expect(await shownGroups(page)).toEqual(all);
	await expect(reset).toBeHidden();

	// Two groups off and Unscanned only on: one click on Show all restores everything.
	await chip.click();
	await page.locator('[data-group-chip="combat"]').click();
	await page.locator("[data-unscanned-chip]").click();
	await expect(page.locator("[data-unscanned-chip]")).toHaveAttribute("aria-pressed", "true");
	await reset.click();
	expect(await shownGroups(page)).toEqual(all);
	await expect(reset).toBeHidden();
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

test("a filter saved by the old bar opens as the same view", async ({ page }) => {
	// The old bar saved the groups picked to show, and a scan cycle.
	await page.addInitScript(() => { localStorage.setItem("tripwire:signatures:filter", JSON.stringify({ groups: ["wormhole"], scan: "unscanned" })); });
	await login(page, "Perimeter");
	const state = await page.evaluate(() => tripwire.sigFilter.state());
	expect(state).toEqual({ hidden: ["combat", "relic", "data", "gas", "ore", "unknown"], unscannedOnly: true });
	await expect(page.locator('[data-group-chip="wormhole"]')).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator('[data-group-chip="combat"]')).toHaveAttribute("aria-pressed", "false");
	await page.locator("[data-reset-chip]").click();
});
