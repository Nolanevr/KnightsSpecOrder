/*
 * GM speed (solo) auto attack timer for prayer flicking. Has no Alt1 or DOM
 * dependencies so it can be tested in node.
 *
 * Certain chat lines (the fight start and some specials) start a schedule of auto
 * attacks, counted in game ticks from the tick the line appeared. Each new line
 * replaces the schedule from that point on.
 */
(function (root) {
	var normalize = (typeof module !== "undefined" ? require("./tracker.js") : root.SpecTracker).normalize;

	function matchesAny(normLine, patterns) {
		for (var i = 0; i < (patterns || []).length; i++) {
			var p = normalize(patterns[i]);
			if (p && normLine.indexOf(p) != -1) { return true; }
		}
		return false;
	}

	function chatTime(text) {
		var m = String(text).match(/^\s*\[(\d{1,2}):(\d{2}):(\d{2})\]/);
		return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : null;
	}

	function GmTimer(config, now) {
		this.cfg = config.gmSpeed;
		this.now = now || function () { return Date.now(); };
		this.anchor = null;
		this.seen = {};
		this.newestTime = null;
		this.lastTrigger = {};
	}

	// The autos a trigger starts, as [{ tick, style }] in ticks after its chat line.
	GmTimer.prototype.buildAutos = function (trigger) {
		var gaps = this.cfg.alternateGaps;
		var autos = trigger.autos.map(function (a) { return { tick: a[0], style: a[1] }; });
		if (trigger.alternate && autos.length) {
			// Melee and magic take turns until the next trigger replaces the schedule.
			var last = autos[autos.length - 1];
			while (autos.length < 500) {
				last = { tick: last.tick + gaps[last.style], style: last.style == "melee" ? "magic" : "melee" };
				autos.push(last);
			}
		}
		return autos;
	};

	// Whether a trigger line is new: the chat reader can report old lines again, which
	// must not restart the schedule.
	GmTimer.prototype.isNew = function (time, key) {
		if (time == null) {
			var t = this.now();
			if (this.lastTrigger[key] != null && t - this.lastTrigger[key] < 3000) { return false; }
			this.lastTrigger[key] = t;
			return true;
		}
		if (this.newestTime != null) {
			var diff = time - this.newestTime;
			if (diff < -12 * 3600) { diff += 24 * 3600; }
			if (diff < 0) { return false; }
		}
		if (this.seen[time + "|" + key]) { return false; }
		this.seen[time + "|" + key] = true;
		this.newestTime = time;
		return true;
	};

	// Feed a chat line. Returns the trigger's name when it starts a new schedule.
	GmTimer.prototype.handleLine = function (text) {
		var line = normalize(text);
		if (!line) { return null; }
		var triggers = this.cfg.triggers;
		for (var i = 0; i < triggers.length; i++) {
			if (matchesAny(line, triggers[i].lines)) {
				if (!this.isNew(chatTime(text), triggers[i].name)) { return null; }
				this.anchor = { time: this.now(), trigger: triggers[i], autos: this.buildAutos(triggers[i]) };
				return triggers[i].name;
			}
		}
		return null;
	};

	GmTimer.prototype.reset = function () {
		this.anchor = null;
	};

	// What to show now, or null when no schedule is running or it has finished:
	//  { style, phase: "flash" (the hit tick) | "show" (up to leadTicks before) | "wait",
	//    hitTick: the auto's tick in the schedule, ticksLeft: whole ticks until the hit,
	//    tickProgress: how far into the current tick (0-1) }
	// offsetMs shifts the schedule (positive = later) to line it up with the game.
	GmTimer.prototype.state = function (offsetMs) {
		if (!this.anchor) { return null; }
		var tick = (this.now() - this.anchor.time - (offsetMs || 0)) / this.cfg.tickMs;
		var autos = this.anchor.autos;
		for (var i = 0; i < autos.length; i++) {
			var a = autos[i];
			if (tick >= a.tick + 1) { continue; }
			var phase = tick >= a.tick ? "flash" : a.tick - tick <= this.cfg.leadTicks ? "show" : "wait";
			return { style: a.style, phase: phase, hitTick: a.tick, ticksLeft: Math.max(0, Math.ceil(a.tick - tick)), tickProgress: tick - Math.floor(tick) };
		}
		return null;
	};

	if (typeof module !== "undefined") { module.exports = GmTimer; }
	else { root.GmTimer = GmTimer; }
})(this);
