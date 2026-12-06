/** Functions for rendering things relating to systems or parts of the chain */
const systemRendering = new function() { 
	/** Render a path, as returned from guidance.findShortestPath */
	this.renderPath = function(path) {
		if(path.length <= 1 || path.length > options.chain.routingLimit) { return '' + path.length - 1; }
		else {
			var systemMarkup = path
			.slice(0, path.length - 1).reverse()
			.map(function(s) {
				const systemID = 30000000 + 1 * s;
				const system = systemAnalysis.analyse(systemID);
				const securityClass = system.systemTypeClass;
				return '<span class="' + securityClass + '" data-tooltip="' + system.name + ' (' + system.security.toFixed(2) + ')" onclick="tripwire.systemChange(' + systemID + ')">' + system.pathSymbol + '</span>';
			});
			// In groups of five, so a route too long for a chain map card wraps
			// between groups and not through one. The bar ends the group
			// before it, so a wrap never leaves it on a line of its own.
			var groups = [];
			for(var i = 0; i < systemMarkup.length; i += 5) {
				groups.push('<span class="path-group">' + systemMarkup.slice(i, i + 5).join('') + (i + 5 < systemMarkup.length ? '|' : '') + '</span>');
			}
			return '<span class="path">' + groups.join('') + '</span>';
		}
	}
	
	this.renderEffect = function(system, tag) {
		return system.effectClass ? "<" + tag + " class='whEffect' data-icon='"+system.effectClass+"' data-tooltip='"+system.effect+"'></" + tag + ">" : '';
	}
	
	this.renderSystem = function(systemInfo, tag) {
		tag = tag || 'a';
		const text = systemInfo.name || systemInfo.genericSystemType;
		return '<' + tag + (tag === 'a' ? ' href=".?system=' + systemInfo.name + '"' : '') + '>' + text + '</' + tag + '> (' + this.renderEffect(systemInfo, 'span') + '<span class="' + systemInfo.systemTypeClass + '">' + systemInfo.systemTypeName + '</span>)';
	}
};