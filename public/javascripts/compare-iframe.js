/* global Highcharts */
var controller = window.parent && window.parent.controller,
	query = controller && controller.getQueryParameters(window),
	path = query && query.path,
	sample = controller?.controller?.samples[path];

var chart,
	randomValues = [0.14102989272214472, 0.0351817375048995, 0.10094573209062219, 0.35990892769768834, 0.7690574480220675, 0.16634021210484207, 0.3944594960194081, 0.7656398438848555, 0.27706647920422256, 0.5681763959582895, 0.513730650767684, 0.26344996923580766, 0.09001278411597013, 0.2977627406362444, 0.6982127586379647, 0.9593012358527631, 0.8456065070349723, 0.26248381356708705, 0.12872424302622676, 0.25530692492611706, 0.9969052199739963, 0.09259856841526926, 0.9022860133554786, 0.3393681487068534, 0.41671016393229365, 0.10582929337397218, 0.1322793234139681, 0.595869708340615, 0.050670077092945576, 0.8613549116998911, 0.17356411134824157, 0.16447093593887985, 0.44514468451961875, 0.15736589767038822, 0.8677479331381619, 0.30932203005068004, 0.6120233973488212, 0.001859797164797783, 0.7689258102327585, 0.7421043077483773, 0.7548440918326378, 0.9667320610024035, 0.13654314493760467, 0.6277681242208928, 0.002858637133613229, 0.6877673089038581, 0.44036358245648444, 0.3101970909629017, 0.013212101766839623, 0.7115063068922609, 0.2931885647121817, 0.5031651991885155, 0.8921459852717817, 0.547999506117776, 0.010382920736446977, 0.9862914837431163, 0.9629317701328546, 0.07685352209955454, 0.2859949553385377, 0.5578324059024453, 0.7765828191768378, 0.1696563793811947, 0.34366130153648555, 0.11959927808493376, 0.8898638435639441, 0.8963573810178787, 0.332408863119781, 0.27137733018025756, 0.3066735703032464, 0.2789501305669546, 0.4567076754756272, 0.09539463231340051, 0.9158625246491283, 0.2145260546822101, 0.8913846455980092, 0.22340057184919715, 0.09033847553655505, 0.49042539740912616, 0.4070818084292114, 0.5827512110117823, 0.1993762720376253, 0.9264022477436811, 0.3290765874553472, 0.07792594563215971, 0.7663758248090744, 0.4329648329876363, 0.10257583996281028, 0.8170149670913815, 0.41387700103223324, 0.7504217880778015, 0.08603733032941818, 0.17256441875360906, 0.4064991301856935, 0.829071992309764, 0.6997416105587035, 0.2686419754754752, 0.36025605257600546, 0.6014082923065871, 0.9787689209915698, 0.016065671807155013],
	randomCursor = 0,
	which = query && query.which;

Math.random = function () {
	var ret = randomValues[randomCursor];
	randomCursor++;
	if (randomCursor >= randomValues.length) {
		randomCursor = 0;
	}
	return ret;
};

function isFilteredQUnitRun() {
	const { filter, module, moduleId, testId } = window.QUnit?.config || {};
	return !!(filter || module || moduleId?.length || testId?.length);
}

function reportSetupError(error) {
	if (window.QUnit?.onUncaughtException) {
		window.QUnit.onUncaughtException(error);
	} else if (!isFilteredQUnitRun()) {
		window.parent.onDifferent?.('Err');
	}
}

function compareHTML() {
	var start = + new Date(),
		interval,
		QUnit = window.QUnit;

	window.parent[which + 'Version'] = Highcharts.version;

	// If running QUnit, use the built-in callback
	if (QUnit) {

		if (navigator.userAgent.indexOf('PhantomJS') !== -1) {
			QUnit.log(function( details ) {
				if (!details.result ) {
					var loc = details.module + ": " + details.name + ": ",
					output = "FAILED: " + loc + ( details.message ? details.message + ". " : "" );

					if (details.actual) {
						output += "Expected: " + details.expected + ", actual: " + details.actual;
					}
					if (details.source) {
						output += "\n     " + details.source;
					}
					console.log( output );
				}
			});
		}

		const { onDifferent, onIdentical } = window.parent;
		const schedule = window.setTimeout.bind(window);
		let ended = false;
		let lateError = false;
		let savedResult;
		const logSaveError = error => console.error('Could not save the sample comparison', error);

		// QUnit 3 emits errors after runEnd without calling done again.
		if (QUnit.onUncaughtException) {
			QUnit.on('runEnd', () => { ended = true; });
			QUnit.on('error', () => {
				if (ended && !lateError) {
					lateError = true;
					if (savedResult) {
						// Correct this sample after its previous save, without advancing twice.
						const correct = () => onDifferent?.('Err', false);
						savedResult.then(correct).catch(logSaveError);
					}
				}
			});
		}

		QUnit.done(function (e) {
			const qunitBox = document.getElementById('qunit');
			if (qunitBox) {
				qunitBox.style.display = 'block';
			}
			if (!controller || isFilteredQUnitRun()) {
				return;
			}

			function report() {
				let save;
				if (lateError) {
					save = onDifferent?.('Err');
				} else if (e.passed === e.total) {
					save = onIdentical?.();
				} else {
					save = onDifferent?.(e.passed + '/' + e.total);
				}
				savedResult = Promise.resolve(save).catch(logSaveError);
			}

			if (QUnit.onUncaughtException) {
				// Let queued browser errors arrive before the batch navigates away.
				schedule(report, 0);
			} else {
				report();
			}
		});

	// Else, prepare for async
	} else {

		// To give Ajax some time to load, look for the chart every 50 ms for two seconds
		interval = setInterval(function() {
			chart = window.Highcharts && window.Highcharts.charts[0],
			QUnit = window.QUnit;

			// Compare chart objects
			if (chart) {
				clearInterval(interval);

				// Automatically click buttons with classname "autocompare"
				tryToRun(function () {
					const buttons = document.querySelectorAll('.autocompare');
					for (let btn of buttons) {
						btn.click();
					}
				});
				window.parent.onLoadTest(which, getSVG(chart));

			// Compare renderers
			} else if (document.querySelector('svg')) {
				clearInterval(interval);

				// Automatically click buttons with classname "autocompare"
				tryToRun(function () {
					const buttons = document.querySelectorAll('.autocompare');
					for (let btn of buttons) {
						btn.click();
					}
				});
				window.parent.onLoadTest(which, getSVG(chart));

			} else if (new Date() - start > 2000) {
				clearInterval(interval);
				window.parent.proceed();

			}

		}, 50);
	}

}

/*
 * Display the tooltip so it gets part of the comparison
 */
function prepareShot (chart) {
	try {
		if (chart && chart.renderer) {
			// Causes paint canvas failure when < and > in title content
			chart.renderer.boxWrapper.element.removeAttribute('aria-label');
		}

		// Breaks inside foreign objects are considered tainted canvas
		// ¯\_(ツ)_/¯
        [].forEach.call(
			chart.container.querySelectorAll('foreignObject br'),
			function (br) {
				br.parentNode.replaceChild(document.createElement('div'), br);
			}
		);

        // Replace images in foreign objects
        [].forEach.call(
			chart.container.querySelectorAll('foreignObject img'),
			function (img) {
				const div = document.createElement('div');
                div.style.width = '16px';
                div.style.height = '16px';
                div.style.position = 'inline-block';
                div.style.backgroundColor = '#ddd';
                img.parentNode.replaceChild(div, img);
			}
		);

		if (
			chart &&
			!chart.preparedForShot &&
			chart.series &&
			chart.series[0]
		) {
			var points = chart.series[0].nodes || // Network graphs, sankey etc
				chart.series[0].points;

			if (points) {
				var i = points.length;
				while (i--) {
					if (
						points[i] &&
						!points[i].isNull &&
						!( // Map point with no extent, like Aruba
							points[i].shapeArgs &&
							points[i].shapeArgs.d &&
							points[i].shapeArgs.d.length === 0
						) &&
						typeof points[i].onMouseOver === 'function'
					) {
						points[i].onMouseOver();
						chart.preparedForShot = true;
						break;
					}
				}
			}
		}

		// Adapted from the exporting module's resolveCSSVariables function
	    const svgElements = chart.container.querySelectorAll('*'),
            colorAttributes = ['color', 'fill', 'stop-color', 'stroke'];

        Array.from(svgElements).forEach((element) => {
            colorAttributes.forEach((prop) => {
                const attrValue = element.getAttribute(prop);
                if (attrValue?.includes('var(')) {
                    element.setAttribute(
                        prop,
                        getComputedStyle(element).getPropertyValue(prop)
                    );
                }

                const styleValue = element.style?.[prop];
                if (styleValue?.includes('var(')) {
                    element.style[prop] =
                        getComputedStyle(element).getPropertyValue(prop);
                }
            });
        });

	} catch(e) {
		if (which === 'right') {
			parent.window.error = e;
			parent.window.onDifferent('Err');
		}
	}
};


/**
 * Get the SVG of a chart, or the first SVG in the page
 * @param  {Object} chart The chart
 * @return {String}       The SVG
 */
function getSVG(chart) {
	var svg;
	if (chart) {
        var container = chart.container;
        prepareShot(chart);
        svg = container.querySelector('svg')
            .outerHTML
            .replace(
                /<svg /,
                '<svg xmlns:xlink="http://www.w3.org/1999/xlink" '
            );

		if (chart.styledMode) {
			var cssRule;
			[].some.call(document.styleSheets, function (sheet) {
				cssRule = [].find.call(sheet.cssRules, function (rule) {
					return /highcharts.css$/.test(rule.href);
				});
				if (cssRule) {
					return true;
				}
			});
			var cssText = '* { fill: #90ed7d; stroke: #90ed7d; stroke-width: 1px; fill-opacity: 0.1 } ' +
				'rect { fill: #7cb5ec; stroke: #7cb5ec } ' +
				'path { fill: #434348; stroke: #434348 } ' +
				'text, tspan { fill: black; fill-opacity: 1; stroke: none; } ';

			if (cssRule) {
				const rules = [].map.call(
					cssRule.styleSheet.cssRules, (innerCSSRule) =>
						// Remove ampersands as they cause failure when painting
						// to canvas
						innerCSSRule.cssText.replace(/&/g, '')
				);

				cssText = rules
					.join('\n\n')
					.replace('.highcharts-container', '.highcharts-root');
			}

            svg = svg.replace(
                '</defs>',
                '<style>' +
				cssText +
				'</style>' +
				'</defs>'
            );
        }

    // Renderer samples
    } else {
        if (document.getElementsByTagName('svg').length) {
            svg = document.getElementsByTagName('svg')[0].outerHTML;
        }
    }
    return svg;
}

window.compareSVG = function () {
	window.parent.onLoadTest(which, getSVG(chart));
}

function error(e) {
	if (which === 'right') {
		throw e;
		e = 'ERROR (' + which + ' frame): ' + (e.message || e);
		console.error(e, sample.path);
		parent.window.error = e;
		parent.window.onDifferent('Err');
	}
}

function tryToRun(proceed) {
	if (typeof QUnit !== 'undefined' && proceed) { // Let QUnit catch the error
		return proceed.apply(this, Array.prototype.slice.call(arguments, 1));
	}
	try {
		if (proceed) {
			return proceed.apply(this, Array.prototype.slice.call(arguments, 1));
		}
	} catch (e) {
		error(e);

	}
}

/**
 * Do the required overrides and options for the charts to compare
 * nicely.
 */
window.setUpHighcharts = function () {
	if (!window.Highcharts) {
		console.warn('Highcharts is undefined');
		window.parent.proceed();

	} else if (window.parent) {
		compareHTML();
	}

	if (window.parent && window.parent.parent) {
		window.addEventListener('keydown', window.parent.parent.keyDown);
	}

	// Make sure getJSON content is not cached
	/*
	if (window.fetch && !window.fetchInit) {
		window.fetchInit = true;
		window.originalFetch = window.fetch;
		window.fetch = function(url, options = {}) {
			options.headers = options.headers || {};
			options.headers['cache-control'] = 'no-cache';
			options.method = options.method || 'POST';
			return window.originalFetch.call(window, url, options);
		};
	}
	*/

	if (window.Highcharts) {
		if (window.demoError) {
			parent.window.error = window.demoError;
			reportSetupError(window.demoError);
		}

		Highcharts.setOptions({
			exporting: {
				libURL: 'https://code.highcharts.com/lib' // Avoid the '../x.y.z-modified/lib' issue to allow for testing
			}
		});

		var requiresManualTesting = (
			sample &&
			sample.details &&
			sample.details.requiresManualTesting
		);

		if (!requiresManualTesting) {

			/*
			Experimental plugin to replace fonts for pixel-perfect comparison
			between browsers
			*/
			/*
			(function (H) {
				H.wrap(H.SVGElement.prototype, 'init', function (proceed, renderer, nodeName) {

					if (nodeName === 'text') {
						nodeName = 'rect';
					}

					proceed.call(this, renderer, nodeName);

				});

				H.SVGRenderer.prototype.buildText = function (wrapper) {
					let fontSize = wrapper.element.style.fontSize,
						height,
						width;

					const lines = wrapper.textStr.split(/<br.*?>/g);
					const maxLen = lines.reduce(function(maxLen, s) {
						return Math.max(maxLen, s.length);
					}, 0);

					// The font size and lineHeight is based on empirical values, copied from
					// the SVGRenderer.fontMetrics function in Highcharts.
					if (/px/.test(fontSize)) {
						fontSize = parseInt(fontSize, 10);
					} else {
						fontSize = /em/.test(fontSize) ? parseFloat(fontSize) * 12 : 12;
					}
					height = fontSize < 24 ? fontSize + 3 : Math.round(fontSize * 1.2);
					height *= lines.length;

					width = Math.round(maxLen * fontSize * 0.55);

					wrapper.element.setAttribute('width', width);
					wrapper.element.setAttribute('height', height);
				}
			}(Highcharts));
			// */

			if (window.QUnit) {
				Highcharts.setOptions({
					lang: {
						locale: 'en-GB'
					}
				});
			}

			// Disable animation over all (same as in karma-setup.js)
			Highcharts.setOptions({
				chart: {
					animation: false,
					style: {
						//fontFamily: "'Arial', sans-serif"
					}
				},
				drilldown: {
					animation: false
				},
				plotOptions: {
					series: {
						animation: false,
						kdNow: true,
						dataLabels: {
							defer: false,
							animation: {
								defer: 0
							}
						},
						states: {
							hover: {
								animation: false
							},
							select: {
								animation: false
							},
							inactive: {
								animation: false
							},
							normal: {
								animation: false
							}
						}
					},
					column: {
						animation: {
							defer: 0,
							duration: 0
						}
					},
					// We cannot use it in plotOptions.series because treemap
					// has the same layout option: layoutAlgorithm.
					networkgraph: {
						layoutAlgorithm: {
							enableSimulation: false,
							maxIterations: 10
						}
					},
					packedbubble: {
						layoutAlgorithm: {
							enableSimulation: false,
							maxIterations: 10
						}
					}

				},
				// Stock's Toolbar decreases width of the chart. At the same time, some
				// tests have hardcoded x/y positions for events which cuases them to fail.
				// For these tests, let's disable stockTools.gui globally.
				stockTools: {
					gui: {
						enabled: false
					}
				},
				tooltip: {
					animation: false
				},
				yAxis: {
					stackLabels: {
						animation: {
							defer: 0,
							duration: 0
						}
					}
				},
				navigator: {
					series: {
						animation: false
					}
				}
			});
		}


		// Wrap constructors in order to catch JS errors
		//Highcharts.wrap(Highcharts, 'Chart', tryToRun);
		//Highcharts.wrap(Highcharts, 'StockChart', tryToRun);
		//Highcharts.wrap(Highcharts, 'Map', tryToRun);
		Highcharts.wrap(Highcharts.Chart.prototype, 'init', tryToRun);

		if (sample && sample.options.details.compareTooltips) {
			// Start with tooltip open
			Highcharts.Chart.prototype.callbacks.push(function (chart) {
				var series = chart.series,
					hoverPoint = series[0] &&
						series[0].points &&
						series[0].points[series[0].points.length - 1];

				if (hoverPoint) {
					/*
					if  (chart.tooltip.options.shared) {
						pointOrPoints = [];
						Highcharts.each(series, function (s) {
							if (s.options.enableMouseTracking !== false && s.points[x]) {
								pointOrPoints.push(s.points[x]);
							}
						});
						if (pointOrPoints.length === 0) {
							pointOrPoints.push(hoverPoint);
						}
					} else {
						pointOrPoints = hoverPoint;
					}
					*/
					hoverPoint.onMouseOver();
					// Note: As of 5.0.8 onMouseOver takes care of refresh.
					//chart.tooltip.refresh(pointOrPoints);
				}
			});
		}

		/*
		if (
			sample.options.details.exportInnerHTML ||
			sample.options.details.compareTooltips
		) {
			// Bypass the export module
			Highcharts.Chart.prototype.getSVG = function () {
				return this.container.innerHTML
					.replace(/<\/svg>.*?$/, '</svg>'); // strip useHTML
			};
		}
		*/

	}

}

// Make sure deferred errors are captured by the test runner.
if (typeof window.fetch === 'function') {
	window.fetchException = undefined; // Placeholder for any fetch errors
}


window.isComparing = true;
window.alert = function () {};
window.onbeforeunload = function(){
	// Cleanup event listeners
	document.removeEventListener('click', null, true);
	document.removeEventListener('change', null, true);
	document.removeEventListener('input', null, true);
	const allElements = document.querySelectorAll('*');
	allElements.forEach(el => {
		el.replaceWith(el.cloneNode(true)); // Remove all event listeners by replacing with clone
	});
}
