var controller,
	query,
	diff,
	path,
	commentHref,
	commentFrame,
	leftSVG,
	rightSVG,
	leftVersion,
	rightVersion,
	chartWidth,
	chartHeight,
	error,
	mode,
	sample,
	skipTest,
	isManual,
	rightcommit,
	isUnitTest,
	previewSVG,
	diffString,
	canvg;

function setReport(html, pass) {
	const reportDiv = document.getElementById('report');
	if (reportDiv) {
		reportDiv.innerHTML = html;
		if (pass) {
			reportDiv.classList.remove('fail');
			reportDiv.classList.add('pass');
		} else if (pass === false) {
			reportDiv.classList.remove('pass');
			reportDiv.classList.add('fail');
		} else {
			reportDiv.classList.remove('pass');
			reportDiv.classList.remove('fail');
		}
	}
}

function assign(win) {
	controller = win.controller;
	query = controller.getQueryParameters(window);
	path = query.path;
	commentHref = '/samples/compare-comment?browser=' + controller.getBrowser() +
		'&path=' + path;
	mode = query.mode;
	sample = controller.samples[path];
	skipTest = sample.options.details.skipTest;
	isManual = sample.options.details.requiresManualTesting;
	rightcommit = query.rightcommit || false;
	isUnitTest = sample.isUnitTest();
	diffString = win.diffString;
	canvg = win.canvg;
}

function prettifyXml(sourceXml) {
	var xmlDoc = new DOMParser().parseFromString(sourceXml, 'application/xml');
    var xsltDoc = new DOMParser().parseFromString([
        // describes how we want to modify the XML - indent everything
        '<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform">',
        '  <xsl:strip-space elements="*"/>',
        '  <xsl:template match="para[content-style][not(text())]">', // change to just text() to strip space in text nodes
        '    <xsl:value-of select="normalize-space(.)"/>',
        '  </xsl:template>',
        '  <xsl:template match="node()|@*">',
        '    <xsl:copy><xsl:apply-templates select="node()|@*"/></xsl:copy>',
        '  </xsl:template>',
        '  <xsl:output indent="yes"/>',
        '</xsl:stylesheet>',

    ].join('\n'), 'application/xml');

    var xsltProcessor = new XSLTProcessor();
    xsltProcessor.importStylesheet(xsltDoc);
    var resultDoc = xsltProcessor.transformToDocument(xmlDoc);
    var resultXml = new XMLSerializer().serializeToString(resultDoc)
		.replace(/    /g, '  ');
	//return resultXml;

	//*
	var lines = resultXml.split('\n');

	var maxLen = 120;
	var indent = '';
	var cap = 500;
	for (var i = 0; i < lines.length; i++) {
		var startMatch = lines[i].match(/^([ ]+)</);
		if (startMatch) {
			indent = startMatch[1];
		}
		if (lines[i].length > maxLen) {
			var space = lines[i].lastIndexOf(' ', 80),
				shortLine = lines[i].substring(0, space),
				rest = lines[i].substring(space);

			lines[i] = shortLine;
			lines.splice(i + 1, 0, indent + '  ' + rest);
		}
		if (i > cap) {
			break;
		}
	}
    return lines.join('\n');
	// */
};

function showCommentBox(diff) {

	if (!commentFrame) {
		const src = commentHref+ '&diff=' + diff; // + '&focus=false'
		commentFrame = document.createElement('iframe');
		commentFrame.setAttribute('id', 'comment-iframe');
		commentFrame.setAttribute('src', src);
		document.getElementById('comment-placeholder').appendChild(commentFrame);
	}
}

function updateHash() {
	var parent = window.parent, history = parent.history;
	if (parent && parent.frames[0] && history.pushState) {
		if (controller.continueBatch) {
			var hash = '#batch/' + path;
			if (parent.location.hash.indexOf('#batch') === -1) {
				// browsers ignore history replacements for security reasons,
				// so only create one entry for each batch cycle
				history.pushState(null, null, hash);
			}
		} else {
			var hash = '#test/' + path;
			if (hash !== parent.location.hash) {
				history.pushState(null, null, hash);
			}
		}
	}
}

function setUpElements() {
	var querystring = window.location.search.replace(/^\?/, '');

	// The body class
	if (isUnitTest) {
		document.body.className += ' single-col unit';
	} else if (isManual) {
		document.body.className += ' single-col manual';
	} else {
		document.body.className += ' visual';
	}

	// The body elements
	if (skipTest) {
		onIdentical('skip');
		document.getElementById('skip-test-info').style
			.display = 'block';
	} else {
		if (!isUnitTest && !isManual) {
			var leftIframe = document.createElement('iframe');
			leftIframe.id = 'iframe-left';
			leftIframe.src = "compare-iframe?which=left&" +
				querystring + "&dummy=" + Date.now();
			document.getElementById('frame-row')
				.appendChild(leftIframe);
		}
		var rightIFrame = document.createElement('iframe');
		rightIFrame.id = 'iframe-right';
		rightIFrame.src = "compare-iframe?which=right&" +
				querystring + "&dummy=" + Date.now();
		document.getElementById('frame-row')
			.appendChild(rightIFrame);
	}
}

function main () {
	updateHash();
	setUpElements();

	// the reload button
	const reloadBtn = document.getElementById('reload');
	if (reloadBtn) {
		reloadBtn.addEventListener('click', function() {
			location.reload();
		});
	}

	// the comment button
	const commentBtn = document.getElementById('comment');
	if (commentBtn) {
		commentBtn.addEventListener('click', function () {
			location.href = commentHref;
		});
	}

	window.addEventListener('keydown', parent.keyDown);

	// view frame row button
	const viewFrameRowBtn = document.getElementById('view-frame-row');
	if (viewFrameRowBtn) {
		viewFrameRowBtn.addEventListener('click', function () {
			const frameRow = document.getElementById('frame-row');
			if (frameRow) {
				frameRow.style.visibility = 'visible';
				frameRow.style.position = 'static';
				frameRow.style.height = '400px';
			}
		});
	}

	// view svg button
	const viewSvgBtn = document.getElementById('view-svg');
	if (viewSvgBtn) {
		viewSvgBtn.addEventListener('click', function () {
			const svgDiv = document.getElementById('svg');
			if (svgDiv) {
				svgDiv.style.display = 'block';
				svgDiv.style.height = 'auto';
			}
		});
	}

	if (window !== window.parent) {
		controller.samples[path].setCurrent();
	}

	if (isManual) {
		showCommentBox(diff);
	}

	if ((isUnitTest || isManual) && rightcommit) {
		report += 'Testing commit <a href="http://github.com/highcharts/highcharts/commit/' + rightcommit + '" target="_blank">' + rightcommit + '</a>';
		setReport(report, undefined);
	}
};

window.addEventListener('load', function () {

	// Running inside the frameset
	if (window.parent !== window) {
		assign(window.parent);
		main();

	// Running in a separate window
	} else {
		var scripts = [
			'/javascripts/controller.js',
			'/javascripts/sample.js'
		];

		function loadScriptSequencial(callback) {
			var script = document.createElement('script');
			document.getElementsByTagName('head')[0].appendChild(script);
			script.onload = function () {
				if (scripts.length) {
					loadScriptSequencial(callback);
				} else {
					callback();
				}
			}
			if (scripts[0]) {
				script.src = scripts.shift();
			}
		}

		loadScriptSequencial(function () {
			controller.loadSamples(function () {
				assign(window);
				main();
			});
		});
	}
});



/**
 * Pad a string to a given length
 * @param {String} s
 * @param {Number} length
 */
/*
function pad(s, length, left) {
	var padding;

	if (s.length > length) {
		s = s.substring(0, length);
	}

	padding = new Array((length || 2) + 1 - s.length).join(' ');

	return left ? padding + s : s + padding;
}
*/


function proceed() {
	updateHash(); // Batch may be stopped
	controller.proceedBatch();
}

function onIdentical(diff) {
	return onDifferent(diff || 0);
}

function onDifferent(diff, advance = true) {
	if (window !== window.parent) {
		const saved = sample.setDiff(diff);
		if (advance) {
			proceed();
		}
		return saved;
	}
}

function onLoadTest(which, svg) { // eslint-disable-line no-unused-vars

	chartWidth = parseInt(svg.match(/width=\"([0-9]+)\"/)[1]);
	chartHeight = parseInt(svg.match(/height=\"([0-9]+)\"/)[1]);

	if (which == 'left') {
		leftSVG = svg;
	} else {
		rightSVG = svg;
	}
	if (leftSVG && rightSVG) {
		onBothLoad();
	}
}

function wash(svg) {
	if (typeof svg === "string") {
		return svg
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/&lt;del&gt;/g, '<del>')
			.replace(/&lt;\/del&gt;/g, '</del>')
			.replace(/&lt;ins&gt;/g, '<ins>')
			.replace(/&lt;\/ins&gt;/g, '</ins>');
	} else {
		return "";
	}
}

function activateOverlayCompare(isCanvas) {
	isCanvas = isCanvas || false;
	const previewWhatSpan = document.querySelector('span#preview-what');
	const leftImageEl = isCanvas ? document.getElementById('cnvLeft') : document.getElementById('left-image');
	const rightImageEl = isCanvas ? document.getElementById('cnvRight') : document.getElementById('right-image');
	let showingRight;
	const toggle = function () {

		// Show left
		if (showingRight) {
			rightImageEl.style.display = 'none';
			leftImageEl.style.display = 'block';
			document.getElementById('preview-candidate').classList.remove('active');
			document.getElementById('preview-reference').classList.add('active');
			showingRight = false;
		} else {
			rightImageEl.style.display = 'block';
			leftImageEl.style.display = 'none';

			document.getElementById('preview-reference').classList.remove('active');
			document.getElementById('preview-candidate').classList.add('active');
			showingRight = true;
		}
	};
	const previewDiv = document.getElementById('preview');
	if (previewDiv) {
		previewDiv.style.width = chartWidth + 'px';
	}

	rightImageEl.style.left = '0';
	rightImageEl.style.position = 'absolute';

	leftImageEl.style.display = 'none';
	leftImageEl.style.position = 'absolute';

	if (previewWhatSpan) {
		previewWhatSpan.textContent = 'Candidate';
	}
	showingRight = true;

	let interval = setInterval(toggle, 1000);
	function manualToggle() {
		clearInterval(interval);
		toggle();
	}
	leftImageEl.addEventListener('click', manualToggle);
	rightImageEl.addEventListener('click', manualToggle);
	const previewTabs = document.querySelector('.preview-tabs');
	if (previewTabs) {
		previewTabs.addEventListener('click', manualToggle);
	}
}

var report = '';
function onBothLoad() {

	var FORCE_VISUAL_COMPARE = false;

	var out,
		identical;

	if (error) {
		report += "<br/>" + error;
		setReport(report, false);
		onDifferent('Err');
		return;
	}

	// remove identifier for each iframe
	if (leftSVG && rightSVG) {
		leftSVG = leftSVG
			.replace(/which=left/g, "")
			.replace(/Created with [a-zA-Z0-9\.@\- ]+/, "Created with ___"),

		rightSVG = rightSVG
			.replace(/which=right/g, "")
			.replace(/Created with [a-zA-Z0-9\.@\- ]+/, "Created with ___");
	}

	if (leftSVG === rightSVG && !FORCE_VISUAL_COMPARE) {
		identical = true;
		onIdentical();
	}

	if (mode === 'images') {
		var regNaN = /[^a-zA-Z]NaN[^a-zA-Z]/;
		if (regNaN.test(rightSVG)) {
			report += "<div>Right: The generated SVG contains NaN</div>";
			var index = rightSVG.indexOf('NaN');
			report += '<pre>' + rightSVG.substr(index - 100, 200)
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;\n') + '</pre>';
			setReport(report, false);

			onDifferent('Err');
			previewSVG = rightSVG
					.replace(/</g, '&lt;')
					.replace(/>/g, '&gt;\n');

		} else if (identical && !FORCE_VISUAL_COMPARE) {
			report += "<br/>The generated SVG is identical";
			setReport(report, true);

		} else {
			report += "<div>The generated SVG is different, checking exported images...</div>";

			setReport(report, undefined);

			/***
				CANVAS BASED COMPARISON
			***/
			function canvasCompare(source1, canvas1, source2, canvas2) {
				var converted = [],
					canvasWidth = chartWidth || 400,
					canvasHeight = chartHeight || 300,
					domurl = window.URL || window.webkitURL || window;

				// Copied from the offline-exporting module
				function svgToDataUrl(svg) {
					// Webkit and not chrome
					const userAgent = window.navigator.userAgent;
					const webKit = (
						userAgent.indexOf('WebKit') > -1 &&
						userAgent.indexOf('Chrome') < 0
					);

					try {
						// Safari requires data URI since it doesn't allow
						// navigation to blob URLs. Foreign objects also don't
						// work well in Blobs in Chrome (#14780).
						if (!webKit && svg.indexOf('<foreignObject') === -1) {
							return domurl.createObjectURL(new window.Blob([svg], {
								type: 'image/svg+xml;charset-utf-16'
							}));
						}
					} catch (e) {
						// Ignore
					}
					return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
				}

				// converts the svg into canvas
				//		- source: the svg string
				//		- target: the id of the canvas element to render to
				//		- callback: function to call after conversion
				//
				function convert(source, target, callback, which) {
					var canvas = document.getElementById(target),
						context = canvas.getContext('2d'),
						image = new Image(),
						data;

					// This is fired after the image has been created
					image.onload = function() {
						try {
							canvas.width = canvasWidth;
							canvas.height = canvasHeight;
							context.drawImage(image, 0, 0, canvasWidth, canvasHeight);
							data = context.getImageData(0, 0, canvasWidth, canvasHeight);
							callback(data);
						} catch (e) {
							console.error(e);
							onDifferent('Err');
						}
					}
					image.onerror = function (e) {
						report += '<div>Failed painting SVG to canvas on ' + which + ' side.</div>';
						setReport(report, false);
						console.error(e);
						onDifferent('Err');
					}

					image.src = svgToDataUrl(source);
				};

				// compares 2 canvas images
				/*
				function compare(data1, data2) {
					var	i = data1.length,
						diff = 0,
						// Tune the diff so that identical = 0 and max difference is 100. The max
						// diff can be tested by comparing a rectangle of fill rgba(0, 0, 0, 0) against
						// a rectange of fill rgba(255, 255, 255, 1).
						dividend = 4 * 255 * canvasWidth * canvasHeight / 100;
					while (i--) {
						diff += Math.abs(data1[i] - data2[i]); // loops over all reds, greens, blues and alphas
					}
					diff /= dividend;

					if (diff > 0 && diff < 0.005) {
						diff = 0;
					}
					diff = Math.round(diff * 100) / 100;
					return diff;
				}
				*/

				// compares 2 canvas images
				// var diffData = [];

				function compare(data1, data2) {
					var i = data1.data.length,
						diff = 0,
						pixels = [],
						pixel;


					// loops over all reds, greens, blues and alphas
					while (i--) {
						pixel = Math.floor(i / 4);
						if (Math.abs(data1.data[i] - data2.data[i]) !== 0 && !pixels[pixel]) {
							pixels[pixel] = true;
							diff++;

						}
						// A paler version of the new image
						data2.data[i] = Math.round(
							255 - 0.2 * (255 - data2.data[i])
						);
					}

					// Mark the changed pixels red
					i = pixels.length;
					while (i--) {
						if (pixels[i]) {
							data2.data[4 * i + 1] = 0;
							data2.data[4 * i + 2] = 0;
						}
					}

					// Render diff
					const cnvDiff = document.getElementById('cnvDiff');
					cnvDiff.width = canvasWidth;
					cnvDiff.height = canvasHeight;
					cnvDiff.getContext('2d').putImageData(data2, 0, 0);

					return diff;
				}

				// called after converting svgs to canvases
				function startCompare(data) {
					var nightly = controller.nightly;
					converted.push(data);
					// only compare if both have been converted
					if (converted.length == 2) {
						var diff = compare(converted[0], converted[1]);

						if (diff === 0) {
							identical = true;
							report += '<div>The exported images are identical</div>';
							onIdentical();
						} else if (diff === undefined) {
							report += '<div>Canvas Comparison Failed</div>';
							onDifferent('Err');
						} else {
							report += '<div>The rasterized images are different - ' +
								'<b id="computed-diff">' + diff + '</b> changed pixels</div>';

							if (nightly[path]) {
								report +=
									'<div>Nightly: <b>' + nightly[path].diff + '</b> changed pixels. ' +
									(nightly[path].comment ?
										nightly[path].comment.title :
										nightly[path].diff !== '0' ?
											'(No comment filed)' :
											''
									) +
									'</div>';
							} else {
								report += '<div>Nightly: No difference found</div>';
							}

							if (sample.isTolerated()) {
								report += '<div><i class="fa fa-check"></i> ' +
									'Sample is tolerated and marked green, diff is close to nightly diff</div>'
							}

							onDifferent(diff);
							showCommentBox(diff);


						}

						// lower section to overlay images to visually compare the differences
						activateOverlayCompare(true);

						setReport(report, Boolean(identical));
					}
				}

				const previewCanvas = document.querySelector('#preview canvas');
				if (previewCanvas) {
					previewCanvas.width = chartWidth;
					previewCanvas.height = chartHeight;
					previewCanvas.style.width = chartWidth + 'px';
					previewCanvas.style.height = chartHeight + 'px';
					previewCanvas.style.display = '';
				}

				// start converting
				if (/Trident\/|MSIE /.test(navigator.userAgent)) {
					try {
						canvg(canvas1, source1, {
							scaleWidth: canvasWidth,
							scaleHeight: canvasHeight
						});
						startCompare(document.getElementById(canvas1).getContext('2d').getImageData(0, 0, canvasWidth, canvasHeight));
						canvg(canvas2, source2, {
							scaleWidth: canvasWidth,
							scaleHeight: canvasHeight
						});
						startCompare(document.getElementById(canvas2).getContext('2d').getImageData(0, 0, canvasWidth, canvasHeight));
					} catch (e) {
						onDifferent('Err');
						report += '<div>Error in canvg, try Chrome or Safari.</div>';
						setReport(report, false);
					}

				} else {
					convert(source1, canvas1, startCompare, 'left');
					convert(source2, canvas2, startCompare, 'right');
				}
			}

			// Browser sniffing for compare capabilities
			canvasCompare(leftSVG, 'cnvLeft', rightSVG, 'cnvRight', 400, 300);

		}
	} else {
		if (rightVersion.indexOf(leftVersion) !== 0) {
			report += '<div style="color: red; font-weight: bold">Warning: Left and right versions mismatch.</div>';
		}

		report += '<div>Left version: '+ leftVersion +'; right version: '+
			(rightcommit ? '<a href="http://github.com/highcharts/highcharts/commit/' + rightcommit + '" target="_blank">' +
				rightcommit + '</a>' : rightVersion) +
			'</div>';

		// When running in batch, first check the HTML. When running one by one,
		// do a deeper check.
		if (controller.continueBatch) {
			if (identical) {
				report += '<div>The innerHTML is identical</div>';
				if (leftVersion === rightVersion) {
					report += "<div style='color: red; font-weight: bold'>Warning: Left and right versions are identical.</div>";
				}
			} else {
				report += '<div>The innerHTML is different, testing generated SVG...</div>';
			}
		}

		setReport(report, Boolean(identical));

		if (!identical || !controller.continueBatch) {
			// switch to image mode
			leftSVG = rightSVG = undefined;
			mode = 'images';
			document.getElementById("iframe-left").contentWindow.compareSVG();
			document.getElementById("iframe-right").contentWindow.compareSVG();
		}
	}

	// Show the diff
	if (!identical) {
		//out = diffString(wash(leftSVG), wash(rightSVG)).replace(/&gt;/g, '&gt;\n');
		try {
			out = diffString(
				prettifyXml(leftSVG),
				prettifyXml(rightSVG)
			);
			const svgDiv = document.getElementById('svg');
			if (svgDiv) {
				svgDiv.innerHTML = '<h4 style="margin:0 auto 1em 0">Generated SVG</h4>' + wash(out);
			}
		} catch (e) {
			const svgDiv = document.getElementById('svg');
			if (svgDiv) {
				svgDiv.innerHTML = previewSVG || 'Error diffing SVG';
			}
		}
	}

	/*report +=  '<br/>Left length: '+ leftSVG.length + '; right length: '+ rightSVG.length +
		'; Left version: '+ leftVersion +'; right version: '+ rightVersion;*/

}