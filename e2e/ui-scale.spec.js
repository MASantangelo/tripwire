// The UI scale (Settings > UI scale) zooms the body. The desktop layout does
// not scroll, so at any scale the page must fit the window exactly: at 1.15
// it once ran 15% past the bottom, with no way to reach the chain map.
const { test } = require("@playwright/test");
const { login, expect } = require("./helpers");

test("at any UI scale the desktop layout fits the window, and fills it", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await login(page, "Perimeter");
	const was = await page.evaluate(() => options.uiscale);
	try {
		for (const scale of [1.15, 1.5, 0.8, 1]) {
			await page.evaluate((s) => { options.uiscale = s; options.apply(); }, scale);   // not saved
			await expect.poll(() => page.evaluate(() => {
				const panels = [...document.querySelectorAll(".gridWidget")].map(e => e.getBoundingClientRect()).filter(r => r.height);
				const wrapper = document.getElementById("wrapper").getBoundingClientRect();
				return {
					wrapperBottom: Math.round(wrapper.bottom),
					panelsInside: panels.every(r => r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.left >= -0.5),
					// No band of empty page under the panels either.
					gapBelow: innerHeight - Math.round(Math.max(...panels.map(r => r.bottom))) < 60
				};
			}), { message: "UI scale " + scale }).toEqual({ wrapperBottom: 900, panelsInside: true, gapBelow: true });
		}
	} finally {
		await page.evaluate((s) => { options.uiscale = s; options.apply(); }, was);
	}
});
