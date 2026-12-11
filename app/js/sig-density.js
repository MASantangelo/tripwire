// Signature row spacing: Comfortable, Compact, or Auto.
//
// Comfortable rows are 33px. Some pilots like the room; others want every
// signature in view without scrolling, which vanilla Tripwire's rows (about
// half the height) gave them. So it is a setting (Settings -> Signatures ->
// Row spacing), saved with the account like the Interface scale:
//   comfortable  always the roomy rows
//   compact      always the tight rows
//   auto         comfortable while every signature shown fits in the
//                panel, compact once they would scroll. On a phone the
//                panel grows with its rows and the rows are what you tap,
//                so Auto stays comfortable there.
//
// Auto asks whether the rows would fit at the comfortable height, whatever
// they are now, measured from the layout rather than where the panel is
// scrolled to (the filter bar scrolls away); the header row keeps its size
// in both. So going compact cannot change the answer and flip it back.
tripwire.sigDensity = (function() {
	var COMFORTABLE_ROW = 33;	// px, a comfortable row (padding 6px, 13px text on a 19.5px line)
	var PHONE = "(max-width: 767px)";
	var pending = false;

	function setting() {
		var value = options.signatures && options.signatures.density;
		return value === "compact" || value === "comfortable" ? value : "auto";
	}

	// Height left for rows between the table header and the panel's bottom
	// padding, in the page's own pixels.
	function room() {
		var content = document.querySelector("#signaturesWidget > .content");
		var table = document.getElementById("sigTable");
		var head = table && table.tHead;
		if (!content || !head || !content.clientHeight) { return Infinity; }
		var zoom = effectiveZoom(content);
		// Where the table sits with the panel scrolled to the top
		var tableTop = (table.getBoundingClientRect().top - content.getBoundingClientRect().top) / zoom + content.scrollTop;
		var below = parseFloat(getComputedStyle(content).paddingBottom) || 0;
		return content.clientHeight - tableTop - head.offsetHeight - below;
	}

	// Rows on show: the filter hides the rest with .sig-filtered
	function rows() {
		return $("#sigTable tbody tr[data-id]").not(".sig-filtered").length;
	}

	function compact() {
		var chosen = setting();
		if (chosen !== "auto") { return chosen === "compact"; }
		if (window.matchMedia && matchMedia(PHONE).matches) { return false; }
		return rows() * COMFORTABLE_ROW > room();
	}

	function apply() {
		$("#signaturesWidget").toggleClass("sig-compact", compact()).attr("data-row-spacing", setting());
	}

	// Once per frame, however many resizes arrive in it
	function soon() {
		if (pending) { return; }
		pending = true;
		requestAnimationFrame(function() { pending = false; apply(); });
	}

	$(function() {
		apply();
		$(window).on("resize", soon);
		// Rows added or removed, or a row's class changed (the filter hides
		// rows with a class). Not the ages, which redraw every second.
		var body = document.querySelector("#sigTable tbody");
		if (body && window.MutationObserver) {
			new MutationObserver(function(changes) {
				for (var i = 0; i < changes.length; i++) {
					var change = changes[i];
					if (change.type === "childList" ? change.target === body : change.target.parentNode === body) { soon(); return; }
				}
			}).observe(body, {childList: true, subtree: true, attributes: true, attributeFilter: ["class"]});
		}
		if (window.ResizeObserver) {
			var watch = new ResizeObserver(soon);
			["#signaturesWidget > .content", "#sigFilterBar"].forEach(function(sel) {
				var el = document.querySelector(sel);
				if (el) { watch.observe(el); }
			});
		}
	});

	return {apply: apply, compact: compact, room: room, rows: rows};
})();
