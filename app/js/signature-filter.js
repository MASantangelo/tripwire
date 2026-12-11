// Signature filter bar, after Aperture's SignatureModule.
//
// One chip per scan group, an "Unscanned only" chip, and live counts above
// the signature table. Everything is derived from data Tripwire already
// holds -- signature type, name, and the linked wormhole -- so this adds no
// schema and no requests.
//
// Filter chips, as Material's filter chips (and Gmail, GitHub, Linear) work:
// with none selected nothing is filtered, and the chips are plain outlines.
// Click one and it is selected, ticked and filled, and the table shows only
// that group; select more to show any of them; click again to deselect.
// "Unscanned only" applies on top. "Show all" appears while anything is
// filtering and clears it at once.
//
// (Pilots asked to show only wormholes; hiding the other six took six
// clicks. An earlier "show only" bar confused pilots because a selected
// chip looked like a hovered one and an "All" chip cycled three states.
// Selected is now unmistakable, and there is no "All" chip.)
//
// Additive: the table markup in addSignature.js is untouched. Rows are tagged
// after render and filtered by visibility, which survives the five-second
// refresh re-rendering them.

tripwire.sigFilter = (function() {
	var STORE = "tripwire:signatures:filter";

	// Order matches the probe scanner's own grouping.
	var GROUPS = [
		{key: "wormhole", label: "Wormhole", plural: "wormholes"},
		{key: "combat",   label: "Combat",   plural: "combat sites"},
		{key: "relic",    label: "Relic",    plural: "relic sites"},
		{key: "data",     label: "Data",     plural: "data sites"},
		{key: "gas",      label: "Gas",      plural: "gas sites"},
		{key: "ore",      label: "Ore",      plural: "ore sites"},
		{key: "unknown",  label: "Unknown",  plural: "unknown signatures"}
	];
	var KEYS = GROUPS.map(function(g) { return g.key; });

	// Aperture's site-safety split: a combat site is somewhere you can be
	// shot by rats, an exploration site is not. A wormhole is neither.
	var ACTIVITY = {combat: "combat", relic: "explore", data: "explore", gas: "explore", ore: "explore"};

	var state = load();
	var $bar, $stats;

	// {selected: [group keys], unscannedOnly: bool}; no group selected means
	// every group. Filters saved by the earlier bars open as the same view:
	// {hidden: [...]} (groups switched off) and {groups: [...], scan}.
	function load() {
		var fresh = {selected: [], unscannedOnly: false};
		var known = function(list) { return list.filter(function(k) { return KEYS.indexOf(k) > -1; }); };
		try {
			var raw = JSON.parse(localStorage.getItem(STORE));
			if (!raw) { return fresh; }
			if (Array.isArray(raw.selected)) {
				return {selected: known(raw.selected), unscannedOnly: !!raw.unscannedOnly};
			}
			if (Array.isArray(raw.hidden)) {
				var hidden = known(raw.hidden);
				// Everything hidden showed nothing at all; that is no view worth keeping
				var shown = hidden.length && hidden.length < KEYS.length ? KEYS.filter(function(k) { return hidden.indexOf(k) < 0; }) : [];
				return {selected: shown, unscannedOnly: !!raw.unscannedOnly};
			}
			if (Array.isArray(raw.groups)) {
				return {selected: known(raw.groups), unscannedOnly: raw.scan === "unscanned"};
			}
		} catch (e) { /* absent or corrupt -- fall through to defaults */ }
		return fresh;
	}

	function save() {
		try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
	}

	function filtering() { return state.selected.length > 0 || state.unscannedOnly; }

	function signatures() {
		return (tripwire.client && tripwire.client.signatures) || {};
	}

	function wormholeFor(sigId) {
		var holes = (tripwire.client && tripwire.client.wormholes) || {};
		for (var w in holes) {
			if (holes[w].initialID == sigId || holes[w].secondaryID == sigId) { return holes[w]; }
		}
		return null;
	}

	// "Scanned" means the row is actually useful: it has a group, and the thing
	// that identifies it. For a wormhole that is its type; for a cosmic site,
	// its name. Mirrors Aperture's definition.
	function isScanned(sig) {
		if (!sig || !sig.type || sig.type === "unknown") { return false; }
		if (sig.type === "wormhole") {
			var w = wormholeFor(sig.id);
			return !!(w && w.type && w.type !== "????");
		}
		return !!sig.name;
	}

	function visibleRows() {
		return $("#sigTable tbody tr[data-id]");
	}

	function apply() {
		var sigs = signatures();
		var total = 0, unscanned = 0, wormholes = 0, shown = 0;

		visibleRows().each(function() {
			var sig = sigs[$(this).data("id")];
			if (!sig) { return; }

			var group = KEYS.indexOf(sig.type) > -1 ? sig.type : "unknown";
			var scanned = isScanned(sig);

			total++;
			if (!scanned) { unscanned++; }
			if (group === "wormhole") { wormholes++; }

			// Tag for styling (activity glyph, unscanned emphasis) regardless
			// of whether the row is filtered out.
			$(this).attr("data-group", group)
			       .attr("data-activity", ACTIVITY[group] || "")
			       .toggleClass("sig-unscanned", !scanned);

			var hidden = (state.selected.length > 0 && state.selected.indexOf(group) < 0) || (state.unscannedOnly && scanned);
			if (!hidden) { shown++; }
			$(this).toggleClass("sig-filtered", hidden);
		});

		if ($stats) {
			var parts = [total + (total === 1 ? " signature" : " signatures")];
			if (unscanned) { parts.push(unscanned + " unscanned"); }
			if (wormholes) { parts.push(wormholes + (wormholes === 1 ? " wormhole" : " wormholes")); }
			// While filtering, say how many of them the table is showing.
			if (filtering() && total) { parts[0] = shown + " of " + parts[0]; }
			$stats.text(parts.join(" · "));
		}

		if ($bar) {
			$bar.find("[data-group-chip]").each(function() {
				var key = $(this).attr("data-group-chip"), on = state.selected.indexOf(key) > -1;
				var g = GROUPS[KEYS.indexOf(key)];
				$(this).toggleClass("on", on)
				       .attr("aria-pressed", on ? "true" : "false")
				       .attr("title", on ? "Stop filtering to " + g.plural :
				                     (state.selected.length ? "Also show " : "Show only ") + g.plural);
			});
			$bar.find("[data-unscanned-chip]")
				.toggleClass("on", state.unscannedOnly)
				.attr("aria-pressed", state.unscannedOnly ? "true" : "false");
			$bar.find("[data-reset-chip]").prop("hidden", !filtering());
		}
	}

	function toggleGroup(key) {
		var i = state.selected.indexOf(key);
		if (i > -1) { state.selected.splice(i, 1); } else { state.selected.push(key); }
		save(); apply();
	}

	function toggleUnscanned() {
		state.unscannedOnly = !state.unscannedOnly;
		save(); apply();
	}

	function showAll() {
		state.selected = []; state.unscannedOnly = false;
		save(); apply();
	}

	function build() {
		var $wrapper = $("#sigTableWrapper");
		if (!$wrapper.length || $("#sigFilterBar").length) { return; }

		$bar = $('<div id="sigFilterBar" class="sig-filter" role="toolbar" aria-label="Filter signatures"></div>');

		var $chips = $('<div class="sig-filter-groups"></div>').appendTo($bar);
		GROUPS.forEach(function(g) {
			$('<button type="button" class="sig-chip"></button>')
				.attr("data-group-chip", g.key)
				.text(g.label)
				.on("click", function() { toggleGroup(g.key); })
				.appendTo($chips);
		});

		$('<button type="button" class="sig-chip sig-unscanned-chip"></button>')
			.attr("data-unscanned-chip", "1")
			.attr("title", "Show only signatures still to scan")
			.text("Unscanned only")
			.on("click", toggleUnscanned)
			.appendTo($bar);

		$('<button type="button" class="sig-reset"></button>')
			.attr("data-reset-chip", "1")
			.text("Show all")
			.on("click", showAll)
			.appendTo($bar);

		$stats = $('<span class="sig-stats" aria-live="polite"></span>').appendTo($bar);

		$wrapper.before($bar);
	}

	$(function() {
		build();
		apply();

		// The table is re-rendered by the refresh cycle; re-tag when it changes.
		var target = document.getElementById("sigTable");
		if (target && window.MutationObserver) {
			var pending = null;
			new MutationObserver(function() {
				clearTimeout(pending);
				pending = setTimeout(apply, 60);
			}).observe(target, {childList: true, subtree: true});
		}
	});

	return {apply: apply, state: function() { return state; }, showAll: showAll};
})();
