const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const zlib = require("zlib");
const path = require("path");
const NewChat = require("../newchat.js");
const SpecTracker = require("../tracker.js");
const config = require("../config.js");

// Chatboxes from in-game screenshots taken after the 2 December 2026 update (RGBA).
function fixture(name, width, height) {
	const data = new Uint8ClampedArray(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "fixtures", name + ".rgba.gz"))));
	return { width, height, data };
}
const chatA = () => fixture("chat-dec2026-a", 443, 305);
const chatB = () => fixture("chat-dec2026-b", 449, 343);

const chatC = () => fixture("chat-dec2026-c", 441, 360);
const chatD = () => fixture("chat-dec2026-d", 450, 325);
const chatE = () => fixture("chat-dec2026-e", 440, 336);
const chatF = () => fixture("chat-dec2026-f", 480, 374);

const lines = (img, x) => NewChat.read(img, x).map(l => l.time + " " + (l.text || "-"));

test("finds the chat's timestamp column", () => {
	assert.strictEqual(NewChat.findColumn(chatA()), 5);
	assert.strictEqual(NewChat.findColumn(chatB()), 5);
});

test("reads every timestamp and recognises the boss lines", () => {
	assert.deepStrictEqual(lines(chatA(), 5), [
		"00:48:34 FALL IN LINE!",
		"00:48:50 Nowhere is beyond our reach!",
		"00:48:54 Drown in Blood!",
		"00:49:04 -", // Barricade blocks all damage!
		"00:49:07 Your blood becomes tribute!",
		"00:49:07 -",
		"00:49:11 LET THE SANGUINE ENGULF YOU",
		"00:49:18 -",
		"00:49:18 -", // wraps onto a line with no timestamp, which is skipped
		"00:49:24 SUFFER UNTO ME!",
		"00:49:24 FALL IN LINE!",
		"00:49:24 -",
		"00:49:24 -",
		"00:49:28 -",
		"00:49:32 -",
		"00:56:30 -",
	]);
});

test("works on a second screenshot the shapes weren't taken from", () => {
	const read = lines(chatB(), 5);
	assert.strictEqual(read.length, 16);
	assert.deepStrictEqual(read.filter(l => !l.endsWith(" -")), [
		"00:48:34 SUFFER UNTO ME!",
		"00:48:34 FALL IN LINE!",
		"00:48:50 Nowhere is beyond our reach!",
		"00:48:54 Drown in Blood!",
		"00:49:07 Your blood becomes tribute!",
		"00:49:11 LET THE SANGUINE ENGULF YOU",
		"00:49:24 SUFFER UNTO ME!",
		"00:49:24 FALL IN LINE!",
	]);
});

test("recognises every boss line in three more screenshots", () => {
	const boss = img => lines(img, NewChat.findColumn(img)).filter(l => !l.endsWith(" -"));
	assert.deepStrictEqual(boss(chatC()), [
		"00:44:21 Nowhere is beyond our reach!", "00:44:25 Your mind betrays you!", "00:44:38 Your blood becomes tribute!",
		"00:44:41 Drown in Blood!", "00:44:55 SUFFER UNTO ME!", "00:44:55 FALL IN LINE!",
		"00:45:19 Nowhere is beyond our reach!", "00:45:23 Drown in Blood!", "00:45:36 Your blood becomes tribute!",
	]);
	assert.deepStrictEqual(boss(chatD()), [
		"00:45:49 SKLORCH! SKLORCH!", "00:46:01 This world will belong to the SANGUINE!", "00:46:15 SUFFER UNTO ME!",
		"00:46:15 FALL IN LINE!", "00:46:31 Nowhere is beyond our reach!", "00:46:35 Drown in Blood!",
		"00:46:58 SKLORCH! SKLORCH!", "00:47:10 This world will belong to the SANGUINE!", "00:47:14 Your blood becomes tribute!",
		"00:47:17 LET THE SANGUINE ENGULF YOU", "00:47:31 SUFFER UNTO ME!", "00:47:31 FALL IN LINE!",
	]);
	assert.deepStrictEqual(boss(chatE()), [
		"00:40:35 SUFFER UNTO ME!", "00:40:35 FALL IN LINE!", "00:40:52 Nowhere is beyond our reach!", "00:40:55 Drown in Blood!",
		"00:41:08 Your blood becomes tribute!", "00:41:12 BEAR THE CRIMSON MARK!", "00:41:25 SUFFER UNTO ME!", "00:41:25 FALL IN LINE!",
		"00:41:41 Nowhere is beyond our reach!", "00:41:45 Drown in Blood!", "00:41:58 Your blood becomes tribute!",
		"00:42:02 BEAR THE CRIMSON MARK!",
		"00:42:10 PRAISE THE SANGUINE", "00:42:10 PRAISE THE SANGUINE", // the last line is cut off at the bottom of the chat
	]);
});

test("a whole phase 1 read from chat moves into phase 2", () => {
	const t = new SpecTracker(config);
	for (const l of NewChat.read(chatE(), 5)) {
		if (l.time && l.text) { t.handleLine("[" + l.time + "] " + l.text); }
	}
	assert.strictEqual(t.phase, 1);
	assert.strictEqual(t.nextSpecial, 0); // phase 1 ended on step 3, so phase 2 starts at step 1
});

test("the new-kill line starts the fight over", () => {
	const t = new SpecTracker(config);
	t.setPhase(3); // left over from an earlier kill
	const read = NewChat.read(chatF(), 5).filter(l => l.time && l.text);
	assert.deepStrictEqual(read.map(l => l.time + " " + l.text).slice(0, 3), [
		"00:39:36 Just give in. Join us.", "00:39:46 SUFFER UNTO ME!", "00:39:46 FALL IN LINE!",
	]);
	assert.match(t.handleLine("[" + read[0].time + "] " + read[0].text), /Fight started/);
	read.slice(1).forEach(l => t.handleLine("[" + l.time + "] " + l.text));
	assert.strictEqual(t.phase, 0);
	assert.strictEqual(t.nextSpecial, 0); // 3 Prayers, Dash + Blood Waves, then Magic Bleed: back to step 1
});

test("the lines it reads drive the special order", () => {
	const t = new SpecTracker(config);
	for (const l of NewChat.read(chatB(), 5)) {
		if (l.time && l.text) { t.handleLine("[" + l.time + "] " + l.text); }
	}
	// Phase 3 rotation not reached by chat alone; in phase 1 the order wraps back to step 1
	// after Magic Bleed + Meatball and SUFFER UNTO ME moves it to step 2.
	assert.strictEqual(t.nextSpecial, 1);
});
