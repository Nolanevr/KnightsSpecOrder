/*
 * Finds the boss bar's "Phase: N" box as it looks since RuneScape's 2 December 2026
 * interface scaling update (the old look is in phasemarker.js), and reads N.
 *
 * "Phase:" is found by its shape: pixels that must be bright (the letters) and dark
 * (their shadow), cut from an in-game screenshot at 100% interface scaling, relative to
 * the top-left of the text. The number is drawn like the chat's timestamp digits, so
 * it's read with those (newchat-data.js). Works on raw image data, so it can be tested
 * in node.
 */
(function (root) {
	var DIGITS = (typeof module !== "undefined" ? require("./newchat-data.js") : root.NEW_CHAT_DATA);
	var BRIGHT = [7, 0, 0, 1, 1, 1, 2, 1, 3, 1, 4, 1, 7, 1, 0, 2, 5, 2, 7, 2, 0, 3, 5, 3, 7, 3, 9, 3, 10, 3, 11, 3, 16, 3, 17, 3, 18, 3, 23, 3, 24, 3, 25, 3, 29, 3, 30, 3, 31, 3, 35, 3, 36, 3, 0, 4, 5, 4, 7, 4, 8, 4, 12, 4, 19, 4, 22, 4, 28, 4, 32, 4, 0, 5, 1, 5, 3, 5, 4, 5, 7, 5, 12, 5, 19, 5, 22, 5, 28, 5, 32, 5, 0, 6, 7, 6, 12, 6, 16, 6, 17, 6, 19, 6, 23, 6, 24, 6, 28, 6, 29, 6, 30, 6, 31, 6, 32, 6, 0, 7, 7, 7, 12, 7, 15, 7, 19, 7, 25, 7, 28, 7, 0, 8, 7, 8, 12, 8, 15, 8, 19, 8, 28, 8, 0, 9, 7, 9, 12, 9, 15, 9, 16, 9, 17, 9, 19, 9, 22, 9, 23, 9, 24, 9, 25, 9, 29, 9, 30, 9, 31, 9, 32, 9, 35, 9];
	var DARK = [2, 2, 3, 2, 2, 3, 21, 3, 2, 4, 6, 4, 10, 4, 13, 4, 17, 4, 23, 4, 24, 4, 26, 4, 27, 4, 30, 4, 37, 4, 6, 5, 9, 5, 13, 5, 34, 5, 36, 5, 37, 5, 4, 6, 5, 6, 6, 6, 9, 6, 13, 6, 21, 6, 34, 6, 2, 7, 4, 7, 13, 7, 17, 7, 18, 7, 21, 7, 22, 7, 29, 7, 30, 7, 31, 7, 32, 7, 33, 7, 34, 7, 2, 8, 13, 8, 16, 8, 23, 8, 27, 8, 2, 9, 13, 9, 27, 9, 37, 9, 1, 10, 2, 10, 8, 10, 13, 10, 17, 10, 18, 10, 19, 10, 20, 10, 21, 10, 24, 10, 25, 10, 26, 10, 32, 10, 33, 10, 36, 10, 37, 10];
	var DIGIT_DX = 40, DIGIT_DY = 0; // the digit's cell, from the top-left of "Phase:"
	var MAX_MISSES = Math.floor((BRIGHT.length + DARK.length) / 2 / 12);

	var maxDx = 0, maxDy = 0, minDy = 0;
	BRIGHT.concat(DARK).forEach(function (v, i) {
		if (i % 2) { maxDy = Math.max(maxDy, v); minDy = Math.min(minDy, v); } else { maxDx = Math.max(maxDx, v); }
	});

	function matchesAt(img, x, y) {
		var d = img.data, w = img.width, misses = 0, i, idx;
		for (i = 0; i < BRIGHT.length; i += 2) {
			idx = ((y + BRIGHT[i + 1]) * w + x + BRIGHT[i]) * 4;
			if (Math.min(d[idx], d[idx + 1], d[idx + 2]) < 140 && ++misses > MAX_MISSES) { return false; }
		}
		for (i = 0; i < DARK.length; i += 2) {
			idx = ((y + DARK[i + 1]) * w + x + DARK[i]) * 4;
			if (Math.max(d[idx], d[idx + 1], d[idx + 2]) > 90 && ++misses > MAX_MISSES) { return false; }
		}
		return true;
	}

	// Top-left {x, y} of the "Phase:" text in img, or null.
	function find(img) {
		for (var y = Math.max(0, -minDy); y < img.height - maxDy - DIGITS.digitH; y++) {
			for (var x = 0; x < img.width - maxDx - DIGIT_DX - DIGITS.digitW - 3; x++) {
				if (matchesAt(img, x, y)) { return { x: x, y: y }; }
			}
		}
		return null;
	}

	// The phase number (1-9) at a position find() returned, or null if it can't be read.
	// Looks a pixel or two around the expected spot for the best-matching digit.
	function read(img, x, y) {
		if (!matchesAt(img, x, y)) { return null; }
		var d = img.data, w = img.width, best = null, bestScore = Infinity;
		for (var oy = -1; oy <= 1; oy++) {
			for (var ox = -2; ox <= 2; ox++) {
				var cx = x + DIGIT_DX + ox, cy = y + DIGIT_DY + oy;
				if (cx < 0 || cy < 0 || cx + DIGITS.digitW > img.width || cy + DIGITS.digitH > img.height) { continue; }
				for (var digit in DIGITS.digits) {
					if (digit == "0") { continue; }
					var ref = DIGITS.digits[digit], score = 0, i = 0;
					for (var dy = 0; dy < DIGITS.digitH && score < bestScore; dy++) {
						for (var dx = 0; dx < DIGITS.digitW; dx++, i++) {
							var idx = ((cy + dy) * w + cx + dx) * 4;
							score += Math.abs(Math.max(d[idx], d[idx + 1], d[idx + 2]) - ref[i]);
						}
					}
					if (score < bestScore) { bestScore = score; best = +digit; }
				}
			}
		}
		return bestScore <= 1500 ? best : null;
	}

	// The area to capture around a position find() returned, to read it again.
	function area(pos) {
		return { x: pos.x - 4, y: pos.y + minDy - 2, w: DIGIT_DX + DIGITS.digitW + 10, h: maxDy - minDy + DIGITS.digitH + 4 };
	}

	var NewPhaseMarker = { find: find, read: read, area: area };
	if (typeof module !== "undefined") { module.exports = NewPhaseMarker; }
	else { root.NewPhaseMarker = NewPhaseMarker; }
})(this);
