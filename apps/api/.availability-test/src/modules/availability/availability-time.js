"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.overlaps = void 0;
exports.dateValue = dateValue;
exports.addDays = addDays;
exports.formatLocal = formatLocal;
exports.wallTime = wallTime;
exports.mergedAvailability = mergedAvailability;
exports.covers = covers;
exports.availableSlots = availableSlots;
const common_1 = require("@nestjs/common");
function dateValue(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw new common_1.BadRequestException('Use a YYYY-MM-DD date.');
    const n = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== value || value < '2000-01-01' || value > '2100-12-31')
        throw new common_1.BadRequestException('Invalid calendar date (supported years 2000–2100).');
    return n;
}
function addDays(value, days) { return new Date(dateValue(value) + days * 86400000).toISOString().slice(0, 10); }
function formatLocal(instant, zone) {
    let formatter;
    try {
        formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    }
    catch {
        throw new common_1.BadRequestException('Facility timezone is invalid. Correct the facility settings.');
    }
    const p = Object.fromEntries(formatter.formatToParts(instant).map(v => [v.type, v.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
// Use facility wall-clock time, never the API host timezone. Reject ambiguous and missing DST times.
function wallTime(date, time, zone) {
    dateValue(date);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
        throw new common_1.BadRequestException('Time must be HH:mm (00:00–23:59).');
    const target = `${date}T${time}:00`, utc = Date.parse(target + 'Z');
    const offsets = new Set();
    for (let h = -48; h <= 48; h += 6) {
        const sample = utc + h * 3600000;
        offsets.add(Date.parse(formatLocal(new Date(sample), zone) + 'Z') - sample);
    }
    const choices = [...offsets].map(offset => new Date(utc - offset)).filter(d => formatLocal(d, zone) === target);
    if (choices.length !== 1)
        throw new common_1.BadRequestException(`Time ${date} ${time} is ${choices.length ? 'ambiguous' : 'nonexistent'} in ${zone}. Choose a time outside the daylight-saving transition.`);
    return choices[0];
}
const overlaps = (a, b) => a.startsAt < b.endsAt && a.endsAt > b.startsAt;
exports.overlaps = overlaps;
function mergedAvailability(rows) {
    const sorted = rows.filter(r => r.kind === 'AVAILABLE').map(r => ({ startsAt: new Date(r.startsAt), endsAt: new Date(r.endsAt) })).sort((a, b) => +a.startsAt - +b.startsAt);
    const result = [];
    for (const r of sorted) {
        const last = result.at(-1);
        if (last && r.startsAt <= last.endsAt) {
            if (r.endsAt > last.endsAt)
                last.endsAt = r.endsAt;
        }
        else
            result.push(r);
    }
    return result;
}
function covers(rows, times) {
    return times.startsAt < times.endsAt && !rows.some(r => r.kind === 'UNAVAILABLE' && (0, exports.overlaps)(r, times)) && mergedAvailability(rows).some(r => r.startsAt <= times.startsAt && r.endsAt >= times.endsAt);
}
function availableSlots(rows, busy, range, duration, now = new Date()) {
    const result = [];
    const seen = new Set();
    for (const window of mergedAvailability(rows)) {
        // Five-minute increments anchored to each published session; the full visit must fit.
        const start = Math.max(+window.startsAt, +range.startsAt);
        for (let n = start; n < +range.endsAt && n + duration * 60000 <= +window.endsAt; n += 300000) {
            const slot = { startsAt: new Date(n), endsAt: new Date(n + duration * 60000) };
            if (n <= +now || seen.has(n) || !covers(rows, slot) || busy.some(b => (0, exports.overlaps)(b, slot)))
                continue;
            seen.add(n);
            result.push(slot);
        }
    }
    return result.sort((a, b) => +a.startsAt - +b.startsAt);
}
