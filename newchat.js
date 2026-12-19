/*
 * Reads the boss lines from RuneScape's chat as it has looked since the 2 December 2026
 * interface scaling update, which changed the chat font and the chatbox so that Alt1's
 * own chat reader can no longer find or read them. Works on raw image data (width,
 * height, data), so it can be tested in node.
 *
 * Lines are found by their timestamp's "[", the timestamp is read digit by digit, and
 * the message is matched against the known boss lines (shapes in newchat-data.js).
 * Only lines with a timestamp are read; lines that aren't boss lines are skipped.
 */
(function (root) {
	var DATA = typeof module !== "undefined" ? require("./newchat-data.js") : root.NEW_CHAT_DATA;
	var LINE_HEIGHT = 16;
	var MAX_LINE_WIDTH = 520; // search this far right of the "[" for a boss line

	function bracketAt(img, x, y) {
		var d = img.data, w = img.width, b = DATA.bracket, misses = 0, i, idx;
		for (i = 0; i < b.bright.length; i += 2) {
			idx = ((y + b.bright[i + 1]) * w + x + b.bright[i]) * 4;
			if (Math.min(d[idx], d[idx + 1], d[idx + 2]) <= 110 && ++misses > 1) { return false; }
		}
		for (i = 0; i < b.dark.length; i += 2) {
			idx = ((y + b.dark[i + 1]) * w + x + b.dark[i]) * 4;
			if (Math.max(d[idx], d[idx + 1], d[idx + 2]) >= 90 && ++misses > 1) { return false; }
		}
		return true;
	}

	// The "[" positions in one column (x), top to bottom.
	function rowsAt(img, x) {
		var ys = [];
		for (var y = 1; y < img.height - 14; y++) {
			if (bracketAt(img, x, y)) { ys.push(y); y += LINE_HEIGHT - 2; }
		}
		return ys;
	}

	// The chat's timestamp column: the x with the most "[" in it (at least 2), or null.
	function findColumn(img) {
		var counts = {}, best = null;
		for (var y = 1; y < img.height - 14; y++) {
			for (var x = 1; x < img.width - 4; x++) {
				if (bracketAt(img, x, y)) {
					counts[x] = (counts[x] || 0) + 1;
					if (counts[x] >= 2 && (best == null || counts[x] > counts[best])) { best = x; }
				}
			}
		}
		return best;
	}

	// The timestamp of the line whose "[" is at (bx, by), as "hh:mm:ss", or null.
	function readTime(img, bx, by) {
		var d = img.data, w = img.width, out = "";
		for (var c = 0; c < DATA.digitCells.length; c++) {
			var best = null, bestScore = Infinity;
			for (var digit in DATA.digits) {
				var ref = DATA.digits[digit], score = 0, i = 0;
				for (var dy = 0; dy < DATA.digitH && score < bestScore; dy++) {
					for (var dx = 0; dx < DATA.digitW; dx++, i++) {
						var idx = ((by + DATA.digitY + dy) * w + bx + DATA.digitCells[c] + dx) * 4;
						score += Math.abs(Math.max(d[idx], d[idx + 1], d[idx + 2]) - ref[i]);
					}
				}
				if (score < bestScore) { bestScore = score; best = digit; }
			}
			if (bestScore > 1500) { return null; }
			out += best + (c == 1 || c == 3 ? ":" : "");
		}
		return out;
	}

	function phraseAt(img, p, x, by) {
		var d = img.data, w = img.width, limit = Math.max(2, Math.floor(p.bright.length / 20) + Math.floor(p.dark.length / 20));
		var misses = 0, i, idx, r, g, b;
		for (i = 0; i < p.bright.length; i += 2) {
			idx = ((by + p.bright[i + 1]) * w + x + p.bright[i]) * 4;
			r = d[idx]; g = d[idx + 1]; b = d[idx + 2];
			if (!(g >= 140 && g - r >= 40 && g - b >= 40) && ++misses > limit) { return false; }
		}
		for (i = 0; i < p.dark.length; i += 2) {
			idx = ((by + p.dark[i + 1]) * w + x + p.dark[i]) * 4;
			if (Math.max(d[idx], d[idx + 1], d[idx + 2]) > 80 && ++misses > limit) { return false; }
		}
		return true;
	}

	// Which boss line is on the line whose "[" is at (bx, by), or null.
	function readPhrase(img, bx, by) {
		if (by < 2 || by + 16 > img.height) { return null; }
		var xEnd = Math.min(img.width, bx + MAX_LINE_WIDTH);
		for (var x = bx + 40; x < xEnd; x++) {
			for (var i = 0; i < DATA.phrases.length; i++) {
				var p = DATA.phrases[i];
				if (x + p.w <= img.width && phraseAt(img, p, x, by)) { return p.text; }
			}
		}
		return null;
	}

	// The timestamped boss lines in the column at x, oldest first, as
	// [{ time: "hh:mm:ss", text, y }] with text null for lines that aren't boss lines.
	function read(img, x) {
		return rowsAt(img, x).map(function (y) {
			return { time: readTime(img, x, y), text: readPhrase(img, x, y), y: y };
		});
	}

	var NewChat = { findColumn: findColumn, rowsAt: rowsAt, readTime: readTime, readPhrase: readPhrase, read: read };
	if (typeof module !== "undefined") { module.exports = NewChat; }
	else { root.NewChat = NewChat; }
})(this);
