// Contrast. A pilot on dark mode could barely read Settings and the signature
// dialog: labels at 3.9:1, field edges at 1.1-1.7:1, unchosen chips at 1.5:1.
// Brand packs set these colours, so both the packs and the screens are checked.
const fs = require("fs"), path = require("path");
const { test } = require("@playwright/test");
const { login, chooseType, expect } = require("./helpers");
const contrastAudit = require("./contrast-audit");

test.use({ serviceWorkers: "block" });

const BRANDS = path.join(__dirname, "..", "public", "brands");
const packs = fs.readdirSync(BRANDS).filter(d => fs.existsSync(path.join(BRANDS, d, "brand.json")));

const hexLum = (h) => { const c = h.replace("#", "").match(/../g).map(v => parseInt(v, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = hexLum(a), y = hexLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// The minimums the packs README asks for, on every pack on disk (private
// packs too, where they have been synced in)
for (const pack of packs) {
	test(`the ${pack} pack keeps its labels, control edges and accent text readable`, () => {
		const brand = JSON.parse(fs.readFileSync(path.join(BRANDS, pack, "brand.json"), "utf8"));
		const short = [];
		for (const room of ["dark", "light"]) {
			const t = brand.palette[room];
			for (const s of ["background", "card", "popover", "muted", "input", "accent-surface"]) {
				if (ratio(t["muted-foreground"], t[s]) < 4.5) short.push(`${room} muted-foreground on ${s}: ${ratio(t["muted-foreground"], t[s]).toFixed(2)}`);
			}
			expect(t["control-edge"], `${room} control-edge is set`).toMatch(/^#[0-9a-f]{6}$/i);
			for (const s of ["background", "card", "popover", "muted"]) {
				if (ratio(t["control-edge"], t[s]) < 3) short.push(`${room} control-edge on ${s}: ${ratio(t["control-edge"], t[s]).toFixed(2)}`);
			}
			const on = brand.accent["on-" + room], accent = brand.accent[room];
			if (ratio(on, accent) < 4.5) short.push(`${room} text on the accent: ${ratio(on, accent).toFixed(2)}`);
		}
		expect(short).toEqual([]);
	});
}

// What the screens actually draw, with each pack the server can switch to.
// Left out on purpose: the accent used as text ("Show all", the "Active"
// character badge), as a fill (Save, the chosen segment) or as an edge (a
// selected filter chip), which some packs' accents cannot carry on their own
// ground. That is the brand colour itself, a call for each pack. Text on the
// accent is checked, in the pack test above.
for (const pack of packs.filter(p => p !== "example")) {
	for (const scheme of ["dark", "light"]) {
		test(`Settings and the signature dialog are readable: ${pack}, ${scheme}`, async ({ page, context }) => {
			await context.addCookies([{ name: "tripwire_brand", value: pack, url: test.info().project.use.baseURL || "http://localhost:8080" }]);
			await page.emulateMedia({ colorScheme: scheme });
			await login(page, "Perimeter");
			test.skip(!(await page.evaluate((p) => [...document.querySelectorAll("link, img")].some(e => (e.href || e.src || "").includes("/brands/" + p + "/")) || document.getElementById("brand-tokens"), pack)), "this server does not switch packs");
			const failures = [];
			const audit = async (where, root) => {
				await page.waitForTimeout(250);	// past the .12s colour transitions
				const r = await page.evaluate(`(${contrastAudit.toString()})(${JSON.stringify(root)}, true)`);
				r.text.forEach(t => failures.push(`${where}: text "${t.text}" ${t.fg} on ${t.bg} = ${t.r} (needs ${t.need}) at ${t.at}`));
				r.edges.forEach(e => failures.push(`${where}: edge of "${e.text}" ${e.border}/${e.fill} on ${e.outside} = ${e.r} at ${e.at}`));
			};
			await page.addInitScript(() => { try { localStorage.removeItem("tripwire:signatures:filter"); } catch (e) {} });
			await page.locator('#sigFilterBar [data-group-chip="wormhole"]').click();	// one chip selected, the rest plain
			await page.mouse.move(1, 1);
			await audit("Signature filter", "#sigFilterBar");
			await page.locator("#sigFilterBar [data-reset-chip]").click();
			await page.click("#settings");
			for (const tab of ["account", "map", "signatures", "display", "voice", "bookmarks"]) {
				await page.click(`#optionsAccordion [role=tab][data-tab=${tab}]`);
				await page.locator(".ui-dialog:has(#dialog-options) .ui-dialog-title").click();	// nothing focused
				await audit("Settings " + tab, ".ui-dialog:has(#dialog-options)");
			}
			await page.locator(".ui-dialog:visible").getByRole("button", { name: "Close", exact: true }).click();
			await page.click("#add-signature");
			await chooseType(page, "Wormhole");
			await expect(page.locator("#dialog-signature #wormhole")).toBeVisible();
			await page.waitForFunction(() => !$("#dialog-signature #wormhole").is(":animated"));
			await page.locator(".ui-dialog:has(#dialog-signature) .ui-dialog-title").click();
			await audit("Signature dialog", ".ui-dialog:has(#dialog-signature)");
			await page.locator(".ui-dialog:visible").getByRole("button", { name: "Cancel", exact: true }).click();
			expect(failures).toEqual([]);
		});
	}
}

// A signature that never expires shows its age in grey. It was 1.3:1 (a dark
// grey, then the general .disabled rule's 40% opacity on top), so hard to read
// that it looked broken. It stays quieter than the other ages, and readable.
for (const pack of packs.filter(p => p !== "example")) {
	for (const scheme of ["dark", "light"]) {
		test(`the age of a signature that never expires is readable: ${pack}, ${scheme}`, async ({ page, context }) => {
			await context.addCookies([{ name: "tripwire_brand", value: pack, url: test.info().project.use.baseURL || "http://localhost:8080" }]);
			await page.emulateMedia({ colorScheme: scheme });
			await login(page, "J124830");	// the Corp mask's test system, its signatures loaded never to expire
			test.skip(!(await page.evaluate((p) => [...document.querySelectorAll("link, img")].some(e => (e.href || e.src || "").includes("/brands/" + p + "/")) || document.getElementById("brand-tokens"), pack)), "this server does not switch packs");
			const cell = "#sigTable tbody td.age-tooltip.disabled";
			await expect(page.locator(cell).first(), "the test data has a signature that never expires").toBeVisible();
			await page.mouse.move(1, 1);
			await page.waitForTimeout(250);
			const r = await page.evaluate(`(${contrastAudit.toString()})(${JSON.stringify(cell)}, false)`);
			expect(r.text.map(t => `"${t.text}" ${t.fg} on ${t.bg} = ${t.r}`)).toEqual([]);
		});
	}
}

test("the age box says when a signature never expires", async ({ page }) => {
	await login(page, "J124830");	// the Corp mask's test system, its signatures loaded never to expire
	const cell = page.locator("#sigTable tbody td.age-tooltip.disabled").first();
	await expect(cell).toBeVisible();
	expect(await cell.getAttribute("data-tooltip")).toMatch(/Expires:<\/th><td[^>]*>Never</);
	await cell.hover();
	await expect(page.locator(".jBox-wrapper .age-tooltip-table", { hasText: "Never" })).toBeVisible({ timeout: 5000 });
	// One that does expire says nothing of the kind
	const expiring = await page.evaluate(() => [...document.querySelectorAll("#sigTable tbody td.age-tooltip:not(.disabled)")].map(td => td.getAttribute("data-tooltip")));
	expect(expiring.filter(t => /Expires/.test(t))).toEqual([]);
});
