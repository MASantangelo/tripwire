// Signature row spacing (Settings -> Signatures -> Row spacing). Pilots asked
// for vanilla Tripwire's tight rows back; others like the room. Auto goes
// compact only when the signatures shown would scroll.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

// The app's service worker would answer options.php itself, past page.route,
// and the test's save would land on the shared test account.
test.use({ serviceWorkers: "block" });

const SYSTEM = "J124830";	// a system on the test mask with several signatures

async function rowHeights(page) {
	return page.evaluate(() => [...document.querySelectorAll("#sigTable tbody tr[data-id]")]
		.filter(tr => tr.offsetParent).map(tr => tr.getBoundingClientRect().height));
}

// Would every signature shown fit at the comfortable height? Asked of the page
// itself: drop compact for a frame and see whether the panel scrolls.
async function comfortableWouldScroll(page) {
	return page.evaluate(async () => {
		const panel = $("#signaturesWidget"), content = document.querySelector("#signaturesWidget > .content");
		const was = panel.hasClass("sig-compact");
		panel.removeClass("sig-compact");
		const scrolls = content.scrollHeight > content.clientHeight + 1;
		panel.toggleClass("sig-compact", was);
		return scrolls;
	});
}

test("Settings: Compact and Comfortable set the row height, saved with the account", async ({ page }) => {
	// Answer the save here: the test account itself is never written
	const posted = [];
	await page.route("**/options.php", (route, req) => {
		if (req.method() !== "POST") { return route.continue(); }
		posted.push(decodeURIComponent(req.postData() || ""));
		return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
	});
	await login(page, SYSTEM);
	await expect(page.locator("#sigTable tbody tr[data-id]").nth(3)).toBeVisible();

	const choose = async (value) => {
		await page.click("#settings");
		await page.click("#optionsAccordion [role=tab][data-tab=signatures]");
		await page.selectOption("#sigDensity", value);
		await page.locator(".ui-dialog:visible").getByRole("button", { name: "Save", exact: true }).click();
		await expect.poll(() => posted.length).toBeGreaterThan(0);
		expect(posted.pop()).toContain(`"density":"${value}"`);
	};

	await choose("compact");
	await expect(page.locator("#signaturesWidget")).toHaveClass(/sig-compact/);
	for (const h of await rowHeights(page)) { expect(h, "a compact row").toBeLessThanOrEqual(20); }

	await choose("comfortable");
	await expect(page.locator("#signaturesWidget")).not.toHaveClass(/sig-compact/);
	for (const h of await rowHeights(page)) { expect(h, "a comfortable row").toBeGreaterThanOrEqual(30); }

	// The dialog shows what is set
	await page.click("#settings");
	await page.click("#optionsAccordion [role=tab][data-tab=signatures]");
	await expect(page.locator("#sigDensity")).toHaveValue("comfortable");
});

test("Auto goes compact only while the signatures shown would scroll", async ({ page }) => {
	await page.setViewportSize({ width: 1600, height: 1000 });
	await login(page, SYSTEM);
	await expect(page.locator("#sigTable tbody tr[data-id]").nth(3)).toBeVisible();
	await page.evaluate(() => { options.signatures.density = "auto"; tripwire.sigDensity.apply(); });	// this page only

	const panel = page.locator("#signaturesWidget");
	const agrees = async (label) => {
		await page.waitForTimeout(200);	// one frame for the observers
		const scrolls = await comfortableWouldScroll(page);
		if (scrolls) { await expect(panel, label).toHaveClass(/sig-compact/); }
		else { await expect(panel, label).not.toHaveClass(/sig-compact/); }
		return scrolls;
	};

	const all = await agrees("every signature");
	// Filter down to one group: fewer rows, and Auto follows
	const groups = ["Combat", "Relic", "Data", "Gas", "Ore", "Unknown"];
	for (const g of groups) { await page.locator("#sigFilterBar").getByText(g, { exact: true }).click(); }
	const few = await agrees("wormholes only");
	for (const g of groups) { await page.locator("#sigFilterBar").getByText(g, { exact: true }).click(); }
	await agrees("every signature again");
	test.skip(all === few, "this window did not put the full list and the filtered list on either side of fitting");
});

test("Auto stays comfortable on a phone, where rows are what you tap", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await login(page, SYSTEM);
	await expect(page.locator("#sigTable tbody tr[data-id]").nth(3)).toBeAttached();
	await page.evaluate(() => { options.signatures.density = "auto"; tripwire.sigDensity.apply(); });
	await expect(page.locator("#signaturesWidget")).not.toHaveClass(/sig-compact/);
});

// The account's options are applied while the scripts are still loading,
// before this module exists; it applies the setting itself once the page is
// ready. The page is served with the setting changed: the account is not.
test("a saved Compact takes effect when the page loads", async ({ page }) => {
	await page.route(/\/\?system=/, async (route) => {
		const response = await route.fetch();
		const html = (await response.text()).replace(/(\n\s*init\.masks = )/,
			'\ninit.options = init.options || {}; init.options.signatures = Object.assign(init.options.signatures || {}, {density: "compact"});$1');
		await route.fulfill({ response, body: html });
	});
	await login(page, SYSTEM);
	expect(await page.evaluate(() => options.signatures.density)).toBe("compact");
	await expect(page.locator("#signaturesWidget")).toHaveClass(/sig-compact/);
});
