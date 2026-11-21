const test = require("node:test");
const assert = require("node:assert");
const GmTimer = require("../gmtimer.js");
const config = require("../config.js");

function makeTimer() {
	let time = 0;
	const t = new GmTimer(config, () => time);
	t.wait = ms => { time += ms; };
	t.atTick = tick => { time = t.anchor.time + tick * 600; };
	return t;
}

const ticks = (t, n) => t.anchor.autos.slice(0, n).map(a => a.tick + ":" + a.style);

test("fight start: melee 1, magic 7, melee 9, magic 15, then the same spacing", () => {
	const t = makeTimer();
	assert.strictEqual(t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us."), "Fight start");
	assert.deepStrictEqual(ticks(t, 6), ["1:melee", "7:magic", "9:melee", "15:magic", "17:melee", "23:magic"]);
});

test("SUFFER UNTO ME: first melee 10 ticks later, then the same spacing", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us.");
	t.wait(20000);
	assert.strictEqual(t.handleLine("[22:00:20] Lady Karmina Ghrazi: SUFFER UNTO ME!"), "3 Prayers");
	assert.deepStrictEqual(ticks(t, 4), ["10:melee", "16:magic", "18:melee", "24:magic"]);
});

test("Nowhere is beyond: first melee 13 ticks later", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Nowhere is beyond our reach!");
	assert.deepStrictEqual(ticks(t, 3), ["13:melee", "19:magic", "21:melee"]);
});

test("Your blood becomes tribute: the fixed sequence, then nothing", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Your blood becomes tribute!");
	assert.deepStrictEqual(ticks(t, 20), ["2:melee", "4:magic", "6:magic", "8:magic", "10:magic", "12:magic", "13:melee", "14:magic", "16:magic"]);
	t.atTick(17);
	assert.strictEqual(t.state(0), null);
});

test("an auto shows 2 ticks before it hits and flashes on the hit tick", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us.");
	// melee at 1: already within 2 ticks at tick 0
	t.atTick(0); assert.deepStrictEqual([t.state(0).style, t.state(0).phase, t.state(0).ticksLeft], ["melee", "show", 1]);
	t.atTick(1.5); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["melee", "flash"]);
	// magic at 7: waiting until tick 5, shown from 5, flashing during tick 7
	t.atTick(3); assert.deepStrictEqual([t.state(0).style, t.state(0).phase, t.state(0).ticksLeft], ["magic", "wait", 4]);
	t.atTick(5.1); assert.strictEqual(t.state(0).phase, "show");
	t.atTick(7.2); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["magic", "flash"]);
	t.atTick(8.1); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["melee", "show"]);
});

test("each of the 5 magic hits flashes on its own tick, with the next one shown in the gap", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Your blood becomes tribute!");
	for (const tick of [4, 6, 8, 10, 12]) {
		t.atTick(tick + 0.5);
		assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["magic", "flash"], "tick " + tick);
		if (tick < 12) {
			t.atTick(tick + 1.5);
			assert.strictEqual(t.state(0).phase, "show", "gap after tick " + tick);
		}
	}
	t.atTick(13.5); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["melee", "flash"]);
	t.atTick(14.5); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["magic", "flash"]);
	t.atTick(16.5); assert.deepStrictEqual([t.state(0).style, t.state(0).phase], ["magic", "flash"]);
});

test("the timing offset shifts the schedule", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us.");
	t.atTick(1.1);
	assert.strictEqual(t.state(0).phase, "flash");
	assert.strictEqual(t.state(-300).phase, "flash"); // earlier: still in the hit tick
	assert.strictEqual(t.state(120).phase, "show"); // 120ms later: the hit hasn't come yet
});

test("an old line read again doesn't restart the schedule", () => {
	const t = makeTimer();
	t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us.");
	const anchor = t.anchor;
	t.wait(5000);
	assert.strictEqual(t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us."), null);
	assert.strictEqual(t.anchor, anchor);
	t.wait(20000);
	assert.ok(t.handleLine("[22:00:25] Lady Karmina Ghrazi: SUFFER UNTO ME!"));
	assert.strictEqual(t.handleLine("[22:00:00] Lady Karmina Ghrazi: Just give in. Join us."), null);
});
