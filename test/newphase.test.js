const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const zlib = require("zlib");
const path = require("path");
const NewPhaseMarker = require("../newphase.js");
const D = require("../newchat-data.js");

function fixture(name, width, height) {
	const data = new Uint8ClampedArray(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "fixtures", name + ".rgba.gz"))));
	return { width, height, data };
}
// The boss bar's "Phase: 1" box since the 2 December 2026 update (200x80, from a WebP screenshot).
const bossBar = () => fixture("bossbar-dec2026", 200, 80);

test("finds the new Phase box and reads 1", () => {
	const img = bossBar();
	const pos = NewPhaseMarker.find(img);
	assert.deepStrictEqual(pos, { x: 58, y: 41 });
	assert.strictEqual(NewPhaseMarker.read(img, pos.x, pos.y), 1);
});

test("reads 2 to 5, drawn like the chat's timestamp digits", () => {
	// Copy a timestamp digit from a chat screenshot over the "1".
	const chat = fixture("chat-dec2026-a", 443, 305);
	// [00:49:24] at bracket (5, 265 - 140): digits 2 and 4; [00:49:32]: 3; [00:48:50]: 5
	const sources = { 2: [5, 313 - 140, 4], 3: [5, 409 - 140, 4], 4: [5, 313 - 140, 5], 5: [5, 169 - 140, 4] };
	for (const [digit, [bx, by, cell]] of Object.entries(sources)) {
		const img = bossBar();
		const pos = NewPhaseMarker.find(img);
		for (let dy = 0; dy < D.digitH; dy++) {
			for (let dx = 0; dx < D.digitW; dx++) {
				const from = ((by + D.digitY + dy) * chat.width + bx + D.digitCells[cell] + dx) * 4;
				const to = ((pos.y + dy) * img.width + pos.x + 40 + dx) * 4;
				img.data.set(chat.data.subarray(from, from + 4), to);
			}
		}
		assert.strictEqual(NewPhaseMarker.read(img, pos.x, pos.y), +digit, "digit " + digit);
	}
});

test("finds nothing in the chat screenshots", () => {
	assert.strictEqual(NewPhaseMarker.find(fixture("chat-dec2026-a", 443, 305)), null);
	assert.strictEqual(NewPhaseMarker.find(fixture("chat-dec2026-e", 440, 336)), null);
});
