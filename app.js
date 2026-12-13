"use strict";

/* ==========================================================
   Constants & helpers
   ========================================================== */
const STORAGE_KEY = "habitTrackerData_v1";
const BACKUP_KEY = "habitTrackerData_v1_backup_timestamps";
const THEME_KEY = "habitTrackerTheme";
const VIEW_KEY = "habitTrackerView";
const SETTINGS_KEY = "habitTrackerSettings_v1";
const DAY_MS = 86400000;
const NUDGE_AFTER_DAYS = 7;   // remind to back up after this long without an export
const NUDGE_SNOOZE_DAYS = 3;  // "Later" hides the reminder for this long
const hasPopover = "showPopover" in HTMLElement.prototype;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const VIEWS = ["standard", "compact", "focus"];
const TIERS = [1, 2, 3, 4, 5];
// Flavor text for the tier filter. Edit these to taste.
const TIER_FLAVOR = { 1: "Bad day", 2: "Low energy", 3: "Normal day", 4: "Good day", 5: "Full send" };
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const MAX_TAGS = 10;         // per habit
const MAX_TAG_LEN = 30;

const $ = id => document.getElementById(id);

const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);

const ICONS = {
    shuffle: `<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>`,
    search: `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
    x: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
    check: `<path d="M20 6 9 17l-5-5"/>`,
    "circle-check": `<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>`,
    circle: `<circle cx="12" cy="12" r="10"/>`,
    clock: `<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>`,
    flame: `<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>`,
    "list-todo": `<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><rect x="3" y="4" width="6" height="6" rx="1"/>`,
    "notebook-pen": `<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>`,
    pencil: `<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>`,
    plus: `<path d="M5 12h14"/><path d="M12 5v14"/>`,
    settings: `<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>`,
    skip: `<path d="M12 3a9.75 9.75 0 0 1 6.74 2.74"/><path d="M18.74 5.74 21 8"/><path d="M21 8V3"/><path d="M7.5 19.794c-6-3.464-6-12.124 0-15.588"/><path d="M7.5 4.206A9 9 0 0 1 12 3"/><path d="M12 7v5l4 2"/><path d="M14 20.775A9 9 0 0 1 12 21"/><path d="M19 17.656a9 9 0 0 1-1.5 1.456"/><path d="M21 12a9 9 0 0 1-.228 2"/><path d="M21 8h-5"/>`,
    snowflake: `<path d="m10 20-1.25-2.5L6 18"/><path d="M10 4 8.75 6.5 6 6"/><path d="m14 20 1.25-2.5L18 18"/><path d="m14 4 1.25 2.5L18 6"/><path d="m17 21-3-6h-4"/><path d="m17 3-3 6 1.5 3"/><path d="M2 12h6.5L10 9"/><path d="m20 10-1.5 2 1.5 2"/><path d="M22 12h-6.5L14 15"/><path d="m4 10 1.5 2L4 14"/><path d="m7 21 3-6-1.5-3"/><path d="m7 3 3 6h4"/>`,
    sparkles: `<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>`,
    trash: `<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`,
    "chart-column": `<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>`,
    repeat: `<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>`,
    archive: `<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>`,
    "archive-restore": `<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h2"/><path d="M20 8v11a2 2 0 0 1-2 2h-2"/><path d="m9 15 3-3 3 3"/><path d="M12 12v9"/>`
};

// Inline SVG so strokes inherit the surrounding text color (and therefore the theme)
const icon = name =>
    `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;

const newId = () =>
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + Math.random().toString(36).slice(2);

const store = {
    get(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    },
    set(key, value) {
        try { localStorage.setItem(key, value); return true; }
        catch (err) { console.error(err); return false; }
    }
};

/* ==========================================================
   Dates — completions are stored as local "YYYY-MM-DD" keys,
   so there is no timezone / DST arithmetic anywhere.
   ========================================================== */
const pad = n => String(n).padStart(2, "0");

const dayKey = (d = new Date()) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function shiftDay(key, n) {
    const [y, m, d] = key.split("-").map(Number);
    return dayKey(new Date(y, m - 1, d + n));
}

const prevDay = key => shiftDay(key, -1);

// Accepts a day key (kept as is) or an old ISO timestamp (converted to local day).
function toDayKey(value) {
    if (typeof value === "string" && DAY_RE.test(value)) return value;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : dayKey(d);
}

// Whole days from key a to key b (DST-safe)
function diffDays(a, b) {
    const [ay, am, ad] = a.split("-").map(Number);
    const [by, bm, bd] = b.split("-").map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
}

function* eachDay(from, to) {
    const [y, m, d] = from.split("-").map(Number);
    const dt = new Date(y, m - 1, d);

    for (let k = dayKey(dt); k <= to; dt.setDate(dt.getDate() + 1), k = dayKey(dt)) {
        yield k;
    }
}

// First day of the week containing `key`, honoring the Mon/Sun setting
function weekStartKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const offset = settings.weekStart === "mon" ? (dow + 6) % 7 : dow;
    return dayKey(new Date(y, m - 1, d - offset));
}

/* ==========================================================
   Data model
   ========================================================== */
// Tags are free text. "Social" and "social" count as the same tag; the first spelling wins.
const tagKey = tag => tag.toLocaleLowerCase();

function cleanTags(raw) {
    const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
    const seen = new Set();
    const out = [];

    for (const item of list) {
        const tag = String(item ?? "").replace(/[\s,]+/g, " ").trim().slice(0, MAX_TAG_LEN).trim();
        if (!tag || seen.has(tagKey(tag))) continue;
        seen.add(tagKey(tag));
        out.push(tag);
        if (out.length >= MAX_TAGS) break;
    }
    return out;
}

// [[key, { name, count }], ...] sorted A-Z, for the habits in `list`
function tagCounts(list = activeTasks()) {
    const map = new Map();

    list.forEach(h => h.tags.forEach(tag => {
        const entry = map.get(tagKey(tag));
        if (entry) entry.count++;
        else map.set(tagKey(tag), { name: tag, count: 1 });
    }));

    return [...map.entries()].sort((a, b) =>
        a[1].name.localeCompare(b[1].name, undefined, { sensitivity: "base" }));
}

function normalizeHabit(raw) {
    const tier = Math.round(Number(raw?.tier));
    const rawDays = Array.isArray(raw?.completions) ? raw.completions : [];
    const days = [...new Set(rawDays.map(toDayKey).filter(Boolean))].sort();

    // "created" lets stats ignore days before a habit existed. Older data has none,
    // so fall back to the first completion (or today).
    const today = dayKey();
    let created = DAY_RE.test(raw?.created) ? raw.created : (days[0] ?? today);
    if (days[0] && days[0] < created) created = days[0];
    if (created > today) created = today;

    return {
        id: String(raw?.id ?? newId()),
        name: String(raw?.name ?? "").trim() || "Unnamed Habit",
        tier: TIERS.includes(tier) ? tier : 1,
        scheduled: TIME_RE.test(raw?.scheduled) ? raw.scheduled : "",
        notes: typeof raw?.notes === "string" ? raw.notes : "",
        tags: cleanTags(raw?.tags),
        archived: raw?.archived === true,
        repeat: normalizeSchedule(raw?.repeat),
        created,
        completions: days
    };
}

function normalizeAll(list) {
    const seen = new Set();
    return list.map(raw => {
        const habit = normalizeHabit(raw);
        if (seen.has(habit.id)) habit.id = newId();
        seen.add(habit.id);
        return habit;
    });
}

function loadTasks() {
    const raw = store.get(STORAGE_KEY);
    if (!raw) return [];

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        const habits = normalizeAll(parsed);

        // One-time migrations: ISO-timestamp completions -> day keys, and adding "created".
        const needsDayKeys = parsed.some(h =>
            Array.isArray(h?.completions) &&
            h.completions.some(c => !DAY_RE.test(c))
        );
        const needsCreated = parsed.some(h => !DAY_RE.test(h?.created));

        if (needsDayKeys && !store.get(BACKUP_KEY)) store.set(BACKUP_KEY, raw);
        if (needsDayKeys || needsCreated) store.set(STORAGE_KEY, JSON.stringify(habits));

        return habits;
    } catch (err) {
        console.error("Could not read saved habits:", err);
        return [];
    }
}

function saveTasks() {
    if (!store.set(STORAGE_KEY, JSON.stringify(tasks))) {
        alert("Couldn't save your habits. Browser storage may be full or disabled.");
    }
}

/* ==========================================================
   State
   ========================================================== */
let tasks = [];
let currentView = "standard";
let skipped = [];            // Focus view: ids skipped this session, in skip order
let focusPick = null;        // Focus view: habit chosen by the random button, shown first
let editingId = null;        // Habit being edited in the dialog (null = adding)
let today = dayKey();
const openNotes = new Set(); // Keeps note panels open across re-renders
let searchQuery = "";        // search box text (not saved; starts empty each visit)
const activeTagFilters = new Set(); // selected tag keys (lowercase); a habit matches if it has any
const focusNotes = new Map(); // Focus view: habit id -> notes panel open (true) / closed (false), as the user left it
let scheduleFilter = "all"; // "all" | "daily" | "nondaily"
let tagBarSig = "";          // lets the tag bar skip rebuilding (keeps its scroll position)

let pendingImport = null;    // parsed import waiting for Merge / Replace
let installPrompt = null;
let notTodayOpen = false;
let toastTimer;

let settings = {
    sort: "time",
    weekStart: "mon",
    hideCompleted: false,
    tierFilter: null,        // show only this tier (null = all); auto-expires at midnight
    tierFilterDay: null,     // day key the tier filter was chosen
    lastExport: null,
    nudgeDismissed: 0,
    firstSeen: null
};

const SORTS = {
    time:   (a, b) => a.scheduled.localeCompare(b.scheduled),
    tier:   (a, b) => a.tier - b.tier || a.scheduled.localeCompare(b.scheduled),
    streak: (a, b) => getStreak(b) - getStreak(a) || a.scheduled.localeCompare(b.scheduled),
    name:   (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
};

const byOrder = (a, b) => SORTS[settings.sort](a, b);
const activeTasks = () => tasks.filter(h => !h.archived);
// Like the old "bad day" mode, a tier choice lasts until midnight, then everything shows again
const tierFilter = () => (settings.tierFilterDay === dayKey() ? settings.tierFilter : null);
const baseTasks = () => activeTasks().filter(h => !tierFilter() || h.tier === tierFilter());
const filtersActive = () => searchQuery.trim() !== "" || activeTagFilters.size > 0 || scheduleFilter !== "all";

// Lowercase and strip accents so "cafe" finds "Café"
const fold = text => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

// Search words must all appear in the habit's name or tags; any one selected tag is enough
function matchesFilters(h) {
    const isDaily = h.repeat.type === "daily";
    if (scheduleFilter === "daily" && !isDaily) return false;
    if (scheduleFilter === "nondaily" && isDaily) return false;

    if (activeTagFilters.size && !h.tags.some(t => activeTagFilters.has(tagKey(t)))) return false;

    const words = fold(searchQuery).split(/\s+/).filter(Boolean);
    if (!words.length) return true;

    const haystack = fold(`${h.name} ${h.tags.join(" ")}`);
    return words.every(w => haystack.includes(w));
}

const shownTasks = () => baseTasks().filter(matchesFilters);

function loadSettings() {
    try {
        Object.assign(settings, JSON.parse(store.get(SETTINGS_KEY) ?? "{}"));
    } catch (err) {
        console.error("Could not read settings:", err);
    }

    if (settings.badDay === dayKey() && !settings.tierFilterDay) {
        settings.tierFilter = 1;
        settings.tierFilterDay = settings.badDay;
    }
    delete settings.badDay;
    if (!TIERS.includes(settings.tierFilter)) settings.tierFilter = null;

    if (!SORTS[settings.sort]) settings.sort = "time";
    if (!["mon", "sun"].includes(settings.weekStart)) settings.weekStart = "mon";

    // Backup reminders count from the first completion (existing users) or today (new users)
    if (!settings.firstSeen) {
        const earliest = tasks.flatMap(h => h.completions).sort()[0];
        settings.firstSeen = earliest ? new Date(`${earliest}T00:00:00`).getTime() : Date.now();
        saveSettings();
    }
}

function saveSettings() {
    store.set(SETTINGS_KEY, JSON.stringify(settings));
}

const find = id => tasks.find(h => h.id === id);
const isDoneToday = h => scheduleInfo(h).isDone;

/* ==========================================================
   Schedules: what's due, what's done, and streaks

   Every habit has a "repeat" rule:
     daily     { type: "daily" }
     weekdays  { type: "weekdays", days: [1, 3, 5] }          0 = Sunday
     weekly    { type: "weekly", count: 3 }                    flexible, per week
     interval  { type: "interval", every: 3 }                  rolling, from last completion
     monthly   { type: "monthly", mode: "date", day: 15 }
               { type: "monthly", mode: "first", weekday: 0 }  first Sunday

   Weekday and monthly habits have fixed due dates. A check-off is credited to:
     - the due date it falls on, or
     - the most recent missed due date, if it's before the next one (catch-up), or
     - the next due date if the last one is already done (early).
   ========================================================== */
const ordinal = n => {
    const s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const shortDay = key => fmtDate(key, { weekday: "short" });
const shortDate = key => fmtDate(key, { month: "short", day: "numeric" });

function futureWhen(key, today) {
    const n = diffDays(today, key);
    if (n === 1) return "tomorrow";
    return n < 7 ? shortDay(key) : shortDate(key);
}

function pastWhen(key, today) {
    const n = diffDays(key, today);
    if (n === 1) return "yesterday";
    return n < 7 ? shortDay(key) : shortDate(key);
}

function normalizeSchedule(raw) {
    switch (raw?.type) {
        case "weekdays": {
            const days = [...new Set((Array.isArray(raw.days) ? raw.days : []).map(Number)
                .filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
            return days.length ? { type: "weekdays", days } : { type: "daily" };
        }
        case "weekly": {
            const count = Math.round(Number(raw.count));
            return { type: "weekly", count: count >= 1 && count <= 7 ? count : 1 };
        }
        case "interval": {
            const every = Math.round(Number(raw.every));
            return every >= 2 && every <= 365 ? { type: "interval", every } : { type: "daily" };
        }
        case "monthly": {
            if (raw.mode === "first") {
                const weekday = Number(raw.weekday);
                return {
                    type: "monthly", mode: "first",
                    weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : 0
                };
            }
            const day = Math.round(Number(raw.day));
            return { type: "monthly", mode: "date", day: day >= 1 && day <= 31 ? day : 1 };
        }
        default:
            return { type: "daily" };
    }
}

function repeatSummary(rule) {
    switch (rule.type) {
        case "weekdays": {
            const key = rule.days.join();
            if (key === "1,2,3,4,5") return "Weekdays";
            if (key === "0,6") return "Weekends";
            const order = settings.weekStart === "mon" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
            return order.filter(d => rule.days.includes(d)).map(d => WEEKDAY_SHORT[d]).join(", ");
        }
        case "weekly":
            return rule.count === 1 ? "Once a week" : `${rule.count} times a week`;
        case "interval":
            return `Every ${rule.every} days`;
        case "monthly":
            return rule.mode === "first"
                ? `First ${WEEKDAY_LONG[rule.weekday]} of the month`
                : `Monthly on the ${ordinal(rule.day)}`;
        default:
            return "Every day";
    }
}

// Is `key` one of the fixed due dates for a weekdays / monthly rule?
function ruleDue(rule, key) {
    const [y, m, d] = key.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();

    if (rule.type === "weekdays") return rule.days.includes(dow);
    if (rule.type !== "monthly") return true;
    if (rule.mode === "first") return d <= 7 && dow === rule.weekday;
    return d === Math.min(rule.day, new Date(y, m, 0).getDate()); // short months use their last day
}

function longestRun(days) { // sorted, unique day keys
    let best = 0, run = 0, prev = null;

    for (const k of days) {
        run = prev && shiftDay(prev, 1) === k ? run + 1 : 1;
        best = Math.max(best, run);
        prev = k;
    }
    return best;
}

// ----- daily -----
function dailyInfo(h, today) {
    const done = new Set(h.completions);
    const doneToday = done.has(today);

    let key = doneToday ? today : prevDay(today);
    let streak = 0;
    while (done.has(key)) {
        streak++;
        key = prevDay(key);
    }

    return {
        kind: "daily", state: doneToday ? "done" : "due", inToday: true,
        isDone: doneToday, undoDay: today, label: "", tone: doneToday ? "done" : "due",
        nextKey: today, streak, best: longestRun(h.completions), unit: "day",
        rate(days) {
            let start = shiftDay(today, -(days - 1));
            if (h.created > start) start = h.created;

            let completed = 0, possible = 0;
            for (let k = start; k <= today; k = shiftDay(k, 1)) {
                if (done.has(k)) { completed++; possible++; }
                else if (k !== today) possible++; // today isn't over yet
            }
            return { done: completed, possible };
        },
        core: { created: h.created, required: k => k >= h.created, done: k => done.has(k), pending: doneToday ? null : today }
    };
}

// ----- weekdays / monthly: fixed due dates with catch-up and early -----
function occurrenceModel(h, today) {
    const floor = shiftDay(today, -MAX_LOOKBACK_DAYS);
    const from = h.created > floor ? h.created : floor;
    const dues = [];

    for (const k of eachDay(from, shiftDay(today, 62))) {
        if (ruleDue(h.repeat, k)) dues.push(k);
    }

    // Credit each completion (oldest first): the latest due date if it's still open,
    // otherwise the next one.
    const credit = new Map(); // due date -> day it was completed
    let i = -1;

    for (const c of h.completions) {
        if (c < from) continue;
        while (i + 1 < dues.length && dues[i + 1] <= c) i++;

        const cur = i >= 0 ? dues[i] : null;
        const nxt = i + 1 < dues.length ? dues[i + 1] : null;

        if (cur && !credit.has(cur)) credit.set(cur, c);
        else if (nxt && !credit.has(nxt)) credit.set(nxt, c);
    }

    let ti = -1;
    while (ti + 1 < dues.length && dues[ti + 1] <= today) ti++;

    const cur = ti >= 0 ? dues[ti] : null;
    return {
        dues, credit, duesSet: new Set(dues), ti, cur,
        nxt: ti + 1 < dues.length ? dues[ti + 1] : null,
        pending: cur && !credit.has(cur) ? cur : null // open: not done, but can still be caught up
    };
}

function occurrenceInfo(h, today) {
    const m = occurrenceModel(h, today);
    const { dues, credit, cur, nxt, ti } = m;
    const doneToday = h.completions.includes(today);

    let state, target;
    if (cur === today) { state = credit.has(cur) ? "done" : "due"; target = cur; }
    else if (cur && !credit.has(cur)) { state = "overdue"; target = cur; }
    else if (nxt && credit.has(nxt)) { state = "early"; target = nxt; }
    else { state = "upcoming"; target = nxt; }

    let creditedFor = null; // which due date did today's check-off count for?
    for (const [due, c] of credit) if (c === today) creditedFor = due;

    let label, tone = "done";
    if (creditedFor && creditedFor < today) label = `Caught up for ${pastWhen(creditedFor, today)}`;
    else if (creditedFor && creditedFor > today) label = `Done early for ${futureWhen(creditedFor, today)}`;
    else if (state === "done") {
        const c = credit.get(cur);
        label = c === today ? "Done" : `Done early on ${shortDay(c)}`;
    }
    else if (state === "early") label = `Done early for ${futureWhen(nxt, today)}`;
    else if (state === "due") { label = "Due today"; tone = "due"; }
    else if (state === "overdue") { label = `Overdue, due ${pastWhen(cur, today)}`; tone = "overdue"; }
    else {
        tone = "muted";
        if (!nxt) label = "Nothing scheduled";
        else {
            const n = diffDays(today, nxt);
            label = n === 1 ? "Due tomorrow" : n < 7 ? `Due ${shortDay(nxt)}, in ${n} days` : `Due ${shortDate(nxt)}`;
        }
    }

    const isDone = doneToday || state === "done" || state === "early";
    const undoDay = doneToday ? today : (isDone ? credit.get(target) ?? null : null);

    // Streak = due dates done in a row. A still-open due date doesn't break it yet.
    let j = ti;
    if (j >= 0 && !credit.has(dues[j])) j--;
    let streak = 0;
    while (j >= 0 && credit.has(dues[j])) { streak++; j--; }
    if (nxt && credit.has(nxt)) streak++;

    let best = 0, run = 0;
    for (const d of dues) {
        if (credit.has(d)) { run++; best = Math.max(best, run); } else run = 0;
    }

    return {
        kind: h.repeat.type, state, label, tone, isDone, undoDay,
        inToday: state === "due" || state === "overdue" || state === "done" || doneToday,
        nextKey: (state === "upcoming" || state === "early") ? (nxt ?? today) : (cur ?? today),
        streak, best, unit: h.repeat.type === "monthly" ? "month" : "day", model: m,
        rate(days) {
            const start = shiftDay(today, -(days - 1));
            let completed = 0, possible = 0;

            for (const d of dues) {
                if (d < start || d > today) continue;
                if (credit.has(d)) { completed++; possible++; }
                else if (d !== m.pending) possible++; // the open one isn't a miss yet
            }
            return { done: completed, possible };
        },
        core: { created: h.created, required: k => m.duesSet.has(k), done: k => credit.has(k), pending: m.pending }
    };
}

// ----- X times per week -----
function weeklyInfo(h, today) {
    const X = h.repeat.count;
    const counts = new Map();
    for (const c of h.completions) {
        const w = weekStartKey(c);
        counts.set(w, (counts.get(w) || 0) + 1);
    }

    const wk = weekStartKey(today);
    const createdWeek = weekStartKey(h.created);
    const floorWeek = weekStartKey(shiftDay(today, -MAX_LOOKBACK_DAYS));
    const firstWeek = createdWeek > floorWeek ? createdWeek : floorWeek;
    const count = counts.get(wk) || 0;
    const met = count >= X;
    const doneToday = h.completions.includes(today);

    // Weeks in a row that hit the target. An unfinished current week doesn't break it yet.
    let streak = met ? 1 : 0;
    for (let w = shiftDay(wk, -7); w >= firstWeek && (counts.get(w) || 0) >= X; w = shiftDay(w, -7)) streak++;

    let best = 0, run = 0;
    for (let w = firstWeek; w <= wk; w = shiftDay(w, 7)) {
        if ((counts.get(w) || 0) >= X) { run++; best = Math.max(best, run); } else run = 0;
    }

    return {
        kind: "weekly", state: doneToday ? "done" : met ? "met" : "due",
        inToday: !met || doneToday, isDone: doneToday || met,
        undoDay: doneToday ? today : (met ? h.completions.filter(c => c >= wk).pop() ?? null : null),
        label: met && !doneToday ? `Done for the week, ${count}/${X}` : `${count}/${X} this week`,
        tone: met || doneToday ? "done" : "due",
        nextKey: met ? shiftDay(wk, 7) : today,
        streak, best, unit: "week",
        rate(days) {
            const start = shiftDay(today, -(days - 1));
            const first = weekStartKey(start > h.created ? start : h.created);
            let completed = 0, possible = 0;

            for (let w = first; w <= wk; w = shiftDay(w, 7)) {
                const n = counts.get(w) || 0;
                if (n < X && (w === wk || w === createdWeek)) continue; // still open, or a partial first week
                completed += Math.min(n, X);
                possible += X;
            }
            return { done: completed, possible };
        },
        core: null
    };
}

// ----- every N days (rolling from the last completion) -----
function intervalInfo(h, today) {
    const N = h.repeat.every;
    const events = [];
    let due = h.created;

    for (const c of h.completions) {
        if (c < h.created) continue;
        events.push({ due, ok: events.length === 0 || c <= due }); // the first one starts the chain
        due = shiftDay(c, N);
    }

    const doneToday = h.completions.includes(today);
    const late = diffDays(due, today); // > 0 means overdue by that many days

    let streak = 0;
    if (late <= 0) for (let i = events.length - 1; i >= 0 && events[i].ok; i--) streak++;

    let best = 0, run = 0;
    for (const e of events) {
        if (e.ok) { run++; best = Math.max(best, run); } else run = 0;
    }

    let state, label, tone;
    if (doneToday) { state = "done"; tone = "done"; label = `Next due in ${plural(N, "day")}`; }
    else if (late > 0) { state = "overdue"; tone = "overdue"; label = `Overdue by ${plural(late, "day")}`; }
    else if (late === 0) { state = "due"; tone = "due"; label = "Due today"; }
    else {
        state = "upcoming"; tone = "muted";
        label = late === -1 ? "Due tomorrow" : `Due in ${-late} days`;
    }

    return {
        kind: "interval", state, label, tone,
        inToday: state !== "upcoming", isDone: doneToday, undoDay: today,
        nextKey: due, streak, best, unit: "time",
        rate(days) {
            const start = shiftDay(today, -(days - 1));
            let completed = 0, possible = 0;

            for (const e of events) {
                if (e.due >= start && e.due <= today) { possible++; if (e.ok) completed++; }
            }
            if (due >= start && due < today) possible++; // currently overdue counts as a miss
            return { done: completed, possible };
        },
        core: null
    };
}

// ----- shared entry point (memoized per habit, per day) -----
const infoCache = new WeakMap();

function computeInfo(h, today) {
    switch (h.repeat?.type) {
        case "weekdays":
        case "monthly": return occurrenceInfo(h, today);
        case "weekly": return weeklyInfo(h, today);
        case "interval": return intervalInfo(h, today);
        default: return dailyInfo(h, today);
    }
}

function scheduleInfo(h) {
    const today = dayKey();
    const hit = infoCache.get(h);

    if (hit && hit.completions === h.completions && hit.len === h.completions.length &&
        hit.repeat === h.repeat && hit.created === h.created &&
        hit.today === today && hit.weekStart === settings.weekStart) {
        return hit.info;
    }

    const info = computeInfo(h, today);
    infoCache.set(h, {
        completions: h.completions, len: h.completions.length, repeat: h.repeat,
        created: h.created, today, weekStart: settings.weekStart, info
    });
    return info;
}

function getStreak(habit) {
    return scheduleInfo(habit).streak;
}

function streakText(h) {
    const { streak, unit } = scheduleInfo(h);
    if (!streak) return "No active streak";
    return unit === "time" ? `${streak} in a row` : `${streak} ${unit} streak`;
}

/* ==========================================================
   Stats
   ========================================================== */
const HEATMAP_WEEKS = 26;
const MAX_LOOKBACK_DAYS = 1825;
let statsRange = 30;

const pct = (done, possible) => (possible ? `${Math.round((done / possible) * 100)}%` : "—");

const stat = (value, label) =>
    `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`;

function fmtDate(key, opts = { month: "short", day: "numeric", year: "numeric" }) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

function bestStreak(habit) {
    return scheduleInfo(habit).best;
}

// Completed / possible over the last `days` days (see each schedule's rules above)
function habitRate(habit, days) {
    return scheduleInfo(habit).rate(days);
}

// Consecutive days on which every Tier 1 habit due that day was done. Weekly and
// every-N-days habits have no fixed due day, so they sit out of this one.
function coreStats() {
    const tier1 = activeTasks().filter(h => h.tier === 1);
    if (!tier1.length) return null;

    const parts = tier1.map(h => scheduleInfo(h).core).filter(Boolean);
    const skipped = tier1.length - parts.length;
    if (!parts.length) return { current: 0, best: 0, skipped, empty: true };

    const today = dayKey();
    const floor = shiftDay(today, -MAX_LOOKBACK_DAYS);
    let start = parts.map(p => p.created).sort()[0];
    if (start < floor) start = floor;

    let run = 0, best = 0;
    for (const k of eachDay(start, today)) {
        let anyDue = false, allDone = true, open = false;

        for (const p of parts) {
            if (!p.required(k)) continue;
            anyDue = true;
            if (!p.done(k)) {
                allDone = false;
                if (p.pending === k) open = true; // can still be done / caught up
            }
        }

        if (!anyDue) continue; // nothing due that day: neither breaks nor extends
        if (allDone) { run++; best = Math.max(best, run); }
        else if (!open) run = 0;
    }
    return { current: run, best, skipped, empty: false };
}

// GitHub-style grid: one column per week, one row per weekday
function heatmap(habit) {
    const today = dayKey();
    const [ty, tm, td] = today.split("-").map(Number);
    const now = new Date(ty, tm - 1, td);
    const offset = settings.weekStart === "mon" ? (now.getDay() + 6) % 7 : now.getDay();
    const start = new Date(ty, tm - 1, td - offset - (HEATMAP_WEEKS - 1) * 7);
    const done = new Set(habit.completions);
    const info = scheduleInfo(habit);
    const model = info.model;

    let cells = "", months = "", lastMonth = -1, lastLabel = -10, inRange = 0;

    for (let w = 0; w < HEATMAP_WEEKS; w++) {
        for (let d = 0; d < 7; d++) {
            const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
            const key = dayKey(date);
            const isDone = done.has(key);

            let cls;
            if (key > today) cls = "future";
            else if (isDone) cls = "done";
            else if (key < habit.created) cls = "before";
            else if (info.kind === "daily" || (model && model.duesSet.has(key) && !model.credit.has(key))) cls = "miss";
            else cls = "off"; // nothing was due that day
            if (key === today) cls += " today";
            if (isDone) inRange++;

            const title = isDone ? ` title="${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}"` : "";
            cells += `<i class="${cls}"${title}></i>`;
        }

        const first = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7);
        if (first.getMonth() !== lastMonth) {
            lastMonth = first.getMonth();
            if (w - lastLabel >= 3) {
                months += `<span style="grid-column:${w + 1}">${first.toLocaleDateString(undefined, { month: "short" })}</span>`;
                lastLabel = w;
            }
        }
    }

    return `
        <div class="heat-card">
            <div class="heat-months" aria-hidden="true">${months}</div>
            <div class="heat" role="img"
                aria-label="${inRange} completions in the last ${HEATMAP_WEEKS} weeks">${cells}</div>
            <p class="hint">${inRange} ${inRange === 1 ? "completion" : "completions"} in the last ${HEATMAP_WEEKS} weeks</p>
        </div>`;
}

function renderStats() {
    document.querySelectorAll("[data-range]").forEach(btn =>
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.range) === statsRange))
    );

    const habits = activeTasks().sort(byOrder);
    const core = coreStats();

    let coreHtml;
    if (!core) {
        coreHtml = `<p class="hint">Add a Tier 1 habit to start a core streak.</p>`;
    } else if (core.empty) {
        coreHtml = `<p class="hint">Weekly and every-N-days habits can't be part of the core streak. Add a daily, weekday, or monthly Tier 1 habit.</p>`;
    } else {
        coreHtml = `<div class="stat-grid two">
               ${stat(core.current, "Current core streak")}
               ${stat(core.best, "Best core streak")}
           </div>
           <p class="hint">A day counts when every Tier 1 habit due that day is done.${core.skipped ? " Weekly and every-N-days habits are left out." : ""}</p>`;
    }

    const tierHtml = TIERS.map(t => {
        const group = habits.filter(h => h.tier === t);
        if (!group.length) return "";

        const sum = group.reduce((acc, h) => {
            const r = habitRate(h, statsRange);
            return { done: acc.done + r.done, possible: acc.possible + r.possible };
        }, { done: 0, possible: 0 });

        const width = sum.possible ? (sum.done / sum.possible) * 100 : 0;

        return `
            <div class="rate-row">
                <div class="rate-head"><span>Tier ${t}</span><strong>${pct(sum.done, sum.possible)}</strong></div>
                <div class="tier-progress"><div class="tier-fill" data-tier="${t}" style="width:${width}%"></div></div>
                <span class="hint">${sum.done} of ${sum.possible} check-ins, ${plural(group.length, "habit")}</span>
            </div>`;
    }).join("") || `<p class="hint">No habits yet.</p>`;

    $("statsBody").innerHTML = `
        <section class="stats-section">
            <h3>Core streak</h3>${coreHtml}
        </section>
        <section class="stats-section">
            <h3>Completion by tier, last ${statsRange} days</h3>
            <p class="hint">A tier adds up all of its habits. Each habit contributes one check-in for every day it was due (weekly habits: one per weekly target), so 3 daily habits over 30 days make 90 check-ins, not 30. Days before a habit was created don't count.</p>
            ${tierHtml}
        </section>`;
}

const RATE_HINTS = {
    daily: "Rates only count days since the habit was created.",
    weekly: "Rates compare completions with your weekly target. Streaks count weeks in a row that hit it.",
    interval: "Rates count due dates since the habit was created. Streaks count on-time completions in a row.",
    fixed: "Rates count due dates since the habit was created. Streaks count due dates in a row, so days with nothing due don't break them."
};

const HISTORY_PREVIEW = 10;   // completions listed before "Show all"
let detailId = null;           // habit shown in the detail sheet
let historyAll = false;

// Past completions: add a missed day or remove a wrong one. A day earlier than the habit's
// start date moves the start date back, so stats count it.
function addPastCompletion(habit, day) {
    if (!DAY_RE.test(day)) return showToast("Pick a date first");
    if (day > dayKey()) return showToast("You can't log a future day");
    if (habit.completions.includes(day)) return showToast(`Already logged for ${fmtDate(day)}`);

    habit.completions = [...habit.completions, day].sort();
    if (day < habit.created) habit.created = day;
    commit();
    renderDetail();
    showToast(`Added ${fmtDate(day)}`);
}

function removeCompletion(habit, day) {
    if (!confirm(`Remove the completion on ${fmtDate(day)}?`)) return;

    habit.completions = habit.completions.filter(d => d !== day);
    commit();
    renderDetail();
}

function historyHtml(h) {
    const t = dayKey();
    const days = [...h.completions].reverse();
    const shown = historyAll ? days : days.slice(0, HISTORY_PREVIEW);

    const rows = shown.map(d => `
        <li>
            <span>${esc(fmtDate(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}</span>
            <button type="button" class="history-del" data-history="delete" data-day="${d}"
                title="Remove this completion" aria-label="Remove completion on ${esc(fmtDate(d))}">${icon("trash")}</button>
        </li>`).join("");

    return `
        <h3>Completion history</h3>
        <div class="history-add">
            <label for="historyDate" class="sr-only">Date to add</label>
            <input id="historyDate" type="date" value="${t}" max="${t}">
            <button type="button" data-history="add">Add day</button>
        </div>
        ${days.length ? `<ul class="history-list">${rows}</ul>` : `<p class="hint">No completions yet.</p>`}
        ${days.length > HISTORY_PREVIEW ? `<button type="button" class="secondary history-more" data-history="more">${historyAll ? "Show fewer" : `Show all ${days.length}`}</button>` : ""}`;
}

function renderDetail() {
    const habit = find(detailId);
    if (!habit) return;

    const info = scheduleInfo(habit);
    const unitSuffix = { week: " (weeks)", month: " (months)" }[info.unit] ?? "";
    const hint = RATE_HINTS[info.kind] ?? RATE_HINTS.fixed;

    const rates = [7, 30, 90].map(days => {
        const r = habitRate(habit, days);
        return stat(pct(r.done, r.possible), `${days} days (${r.done}/${r.possible})`);
    }).join("");

    $("detailTitle").textContent = habit.name;
    $("detailMeta").textContent =
        `Tier ${habit.tier}, ${repeatSummary(habit.repeat)}${habit.scheduled ? `, ${habit.scheduled}` : ""}. ` +
        `Tracking since ${fmtDate(habit.created)}.` +
        (habit.tags.length ? ` Tags: ${habit.tags.join(", ")}.` : "");

    $("detailBody").innerHTML = `
        ${info.kind === "daily" ? "" : `<p class="detail-status"><span class="status-pill" data-tone="${info.tone}">${esc(info.label)}</span></p>`}
        <div class="stat-grid">
            ${stat(info.streak, "Current streak" + unitSuffix)}
            ${stat(info.best, "Best streak" + unitSuffix)}
            ${stat(habit.completions.length, "Completions")}
        </div>
        <h3>Completion rate</h3>
        <div class="stat-grid">${rates}</div>
        <p class="hint">${hint}</p>
        <h3>Heatmap</h3>
        ${heatmap(habit)}
        ${historyHtml(habit)}`;
}

function openDetail(id) {
    detailId = id;
    historyAll = false;
    renderDetail();
    $("detailDialog").showModal();
}

/* ==========================================================
   Actions
   ========================================================== */
// Draw first, save a moment later (writing the whole history to storage is slow on phones).
// The pending save is flushed when the app is hidden or closed, so nothing is lost.
let saveTimer = null;

function flushSave() {
    if (saveTimer === null) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    saveTasks();
}

function commit() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; saveTasks(); }, 400);
    render();
}

// Tier progress only counts habits that are due today (or overdue and still catch-up-able),
// plus any habit already checked off today.
function tierStats(tier) {
    const group = activeTasks().filter(h => h.tier === tier && scheduleInfo(h).inToday);
    return { total: group.length, done: group.filter(h => scheduleInfo(h).isDone).length };
}

function toggleToday(id) {
    const habit = find(id);
    if (!habit) return;

    const info = scheduleInfo(habit);
    const before = tierStats(habit.tier);
    const t = dayKey();
    let notice = null;

    if (info.isDone) {
        // Undo: remove the completion that counted (may be an earlier "do early" day)
        const day = info.undoDay ?? t;
        habit.completions = habit.completions.filter(d => d !== day);
    } else {
        if (!habit.completions.includes(t)) habit.completions = [...habit.completions, t].sort();

        if (info.state === "overdue" && info.kind !== "interval") notice = `Caught up on “${habit.name}”`;
        else if (!info.inToday) notice = `Done early: “${habit.name}”`;
    }

    const after = tierStats(habit.tier);
    commit();

    if (notice) {
        showToast(notice, {
            label: "Undo",
            run: () => {
                habit.completions = habit.completions.filter(d => d !== t);
                commit();
            }
        });
    }

    if (after.total > 0 && after.done === after.total && before.done < before.total) {
        celebrate(habit.tier);
    }
}

function skipHabit(id) {
    if (focusPick === id) focusPick = null;
    skipped = skipped.filter(s => s !== id);
    skipped.push(id);
    render();
}

function archiveHabit(id) {
    const habit = find(id);
    if (!habit) return;

    habit.archived = true;
    skipped = skipped.filter(s => s !== id);
    commit();

    showToast(`Archived “${habit.name}”`, { label: "Undo", run: () => restoreHabit(id, false) });
}

function restoreHabit(id, notify = true) {
    const habit = find(id);
    if (!habit) return;

    habit.archived = false;
    commit();
    renderArchive();

    if (notify) showToast(`Restored “${habit.name}”`);
}

// Permanent. Only reachable from the Archived habits dialog.
function deleteHabit(id) {
    const habit = find(id);
    if (!habit) return;
    if (!confirm(`Permanently delete “${habit.name}” and its history? This can't be undone.`)) return;

    tasks = tasks.filter(h => h.id !== id);
    skipped = skipped.filter(s => s !== id);
    openNotes.delete(id);
    commit();
    renderArchive();
}

function resetAll() {
    if (!confirm("Remove all completion history and restart every habit's statistics from today?")) return;
    const t = dayKey();
    tasks.forEach(h => {
        h.completions = [];
        h.created = t; // stats only count days since a habit was created
    });
    $("settingsDialog").close();
    commit();
}

/* ==========================================================
   Import / export
   ========================================================== */
function exportJson() {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), {
        href: url,
        download: `habit-tracker-${dayKey()}.json`
    });

    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    settings.lastExport = Date.now();
    saveSettings();
    render();
    showToast("Backup exported");
}

async function importJson(file) {
    try {
        const data = JSON.parse(await file.text());

        if (!Array.isArray(data)) {
            throw new Error("JSON must contain an array of habits.");
        }

        pendingImport = normalizeAll(data);
        $("importSummary").textContent =
            `This file has ${pendingImport.length} habits. You currently have ${tasks.length}.`;

        $("settingsDialog").close();
        $("importDialog").showModal();
    } catch (err) {
        console.error(err);
        alert("Import failed:\n" + err.message);
    }
}

// Merge: habits are matched by id (then by name). Matches keep your current
// settings and gain any completions from the file; everything else is added.
function applyImport(mode) {
    if (!pendingImport) return;
    let message;

    if (mode === "replace") {
        tasks = pendingImport;
        skipped = [];
        message = `Replaced with ${tasks.length} habits`;
    } else {
        let added = 0;
        let updated = 0;

        pendingImport.forEach(incoming => {
            const match =
                tasks.find(h => h.id === incoming.id) ??
                tasks.find(h => h.name.toLowerCase() === incoming.name.toLowerCase());

            if (match) {
                match.completions = [...new Set([...match.completions, ...incoming.completions])].sort();
                if (!match.notes && incoming.notes) match.notes = incoming.notes;
                match.tags = cleanTags([...match.tags, ...incoming.tags]);
                match.created = [match.created, incoming.created].sort()[0];
                updated++;
            } else {
                tasks.push(incoming);
                added++;
            }
        });

        message = `Merged: ${added} added, ${updated} updated`;
    }

    pendingImport = null;
    $("importDialog").close();
    commit();
    showToast(message);
}

/* ==========================================================
   Rendering
   ========================================================== */
function buildTierSummary() {
    $("tierRows").innerHTML = TIERS.map(t => `
        <div class="tier-row">
            <div class="tier-label" id="tier${t}Label"></div>
            <div class="tier-progress">
                <div class="tier-fill" id="tier${t}Bar" data-tier="${t}"></div>
            </div>
        </div>`).join("");
}

function renderTiers() {
    const only = tierFilter();

    TIERS.forEach(t => {
        const { total, done } = tierStats(t);
        const label = $(`tier${t}Label`);

        label.textContent = `Tier ${t} - ${done}/${total}`;
        $(`tier${t}Bar`).style.width = total ? `${(done / total) * 100}%` : "0%";
        label.closest(".tier-row").hidden = only !== null && t !== only;
    });
}

function scheduleLine(h, info) {
    if (info.kind === "daily") return "";

    return `
        <div class="schedule-line">
            <span class="info">${icon("repeat")} ${esc(repeatSummary(h.repeat))}</span>
            <span class="status-pill" data-tone="${info.tone}">${esc(info.label)}</span>
        </div>`;
}

// Tapping a tag on a card filters the list by it
const tagPills = h => h.tags.length ? `
    <div class="tag-list">${h.tags.map(t => `
        <button type="button" class="tag-pill${activeTagFilters.has(tagKey(t)) ? " on" : ""}"
            data-action="tag" data-tag="${esc(tagKey(t))}" title="Filter by ${esc(t)}">${esc(t)}</button>`).join("")}
    </div>` : "";

function details(h) {
    const info = scheduleInfo(h);

    return `
        <div class="habit-details">
            <div class="info">${icon("sparkles")} Tier ${h.tier}</div>
            <div class="info">${icon(info.streak ? "flame" : "snowflake")} ${streakText(h)}</div>
            <div class="info">${icon("clock")} ${esc(h.scheduled || "No time set")}</div>
            <div class="info">${icon("list-todo")} ${h.completions.length} completions</div>
        </div>
        ${scheduleLine(h, info)}
        ${tagPills(h)}`;
}

const nameButton = h =>
    `<button class="habit-name" data-action="detail" title="Show stats">${esc(h.name)}</button>`;

const completeButton = info => {
    const label = info.isDone ? "Mark incomplete"
        : info.state === "overdue" ? "Complete (catch up)"
        : info.inToday ? "Mark complete"
        : "Do early";

    return `
    <button class="complete-btn" data-action="toggle" title="${label}" aria-label="${label}">
        ${icon(info.isDone ? "circle-check" : "circle")}
    </button>`;
};

const editArchiveButtons = () => `
    <button class="edit-btn" data-action="edit" title="Edit habit" aria-label="Edit habit">
        ${icon("pencil")}
    </button>
    <button class="archive-btn" data-action="archive" title="Archive habit" aria-label="Archive habit">
        ${icon("archive")}
    </button>`;

const actions = info => `
    <div class="habit-buttons">${completeButton(info)}${editArchiveButtons()}</div>`;

// Editable notes, shared by Standard and Focus views
// In Focus view a panel that has notes in it starts open (until you close it yourself)
function notesPanel(h, inFocus = false) {
    const open = inFocus
        ? (focusNotes.has(h.id) ? focusNotes.get(h.id) : h.notes.trim() !== "")
        : openNotes.has(h.id);

    return `
        <details class="notes"${open ? " open" : ""}>
            <summary>${icon("notebook-pen")} Notes</summary>
            <textarea class="notes-editor" rows="4"
                aria-label="Notes for ${esc(h.name)}"
                placeholder="Write your notes here...">${esc(h.notes)}</textarea>
        </details>`;
}

// The 7 days of the current week, starting on the user's chosen weekday
function weekDays() {
    const now = new Date();
    const offset = settings.weekStart === "mon" ? (now.getDay() + 6) % 7 : now.getDay();

    return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset + i);
        return {
            key: dayKey(d),
            label: d.toLocaleDateString(undefined, { weekday: "narrow" }),
            full: d.toLocaleDateString(undefined, { weekday: "long" })
        };
    });
}

function weekStrip(h, week) {
    const t = dayKey();

    return `<div class="week-strip">${week.map(d => {
        const done = h.completions.includes(d.key);
        const cls = ["dot", done && "done", d.key === t && "today", d.key > t && "future"]
            .filter(Boolean).join(" ");
        return `<span class="${cls}" role="img" aria-label="${d.full}${done ? ", done" : ""}">${d.label}</span>`;
    }).join("")}</div>`;
}

function standardCard(h, week) {
    const info = scheduleInfo(h);

    return `
        <div class="habit${info.isDone ? " completed" : ""}" data-id="${esc(h.id)}">
            <h3>${nameButton(h)}</h3>
            ${details(h)}
            ${weekStrip(h, week)}
            ${notesPanel(h)}
            ${actions(info)}
        </div>`;
}

function compactCard(h) {
    const info = scheduleInfo(h);
    const pill = info.kind === "daily"
        ? ""
        : `<span class="status-pill" data-tone="${info.tone}">${esc(info.label)}</span>`;

    return `
        <div class="habit compact-habit${info.isDone ? " completed" : ""}" data-id="${esc(h.id)}">
            ${completeButton(info)}
            <div class="compact-main">
                <h3>${nameButton(h)}</h3>
                ${pill}
            </div>
            <div class="habit-buttons">${editArchiveButtons()}</div>
        </div>`;
}

function focusOrder() {
    const active = shownTasks()
        .filter(h => {
            const info = scheduleInfo(h);
            return info.inToday && !info.isDone;
        })
        .sort(byOrder);
    const activeIds = new Set(active.map(h => h.id));

    skipped = skipped.filter(id => activeIds.has(id));

    const order = [
        ...active.filter(h => !skipped.includes(h.id)),
        ...skipped.map(find)
    ];

    // The random pick jumps to the front until it's done, skipped, or filtered out
    const pick = order.find(h => h.id === focusPick);
    if (!pick) focusPick = null;
    return pick ? [pick, ...order.filter(h => h !== pick)] : order;
}

function pickRandomHabit() {
    const others = focusOrder().slice(1);
    if (!others.length) return;

    focusPick = others[Math.floor(Math.random() * others.length)].id;
    render();
}

const randomButton = () => `
    <button type="button" class="secondary random-btn" data-random>
        ${icon("shuffle")} Pick a random habit
    </button>`;

function focusCard(h) {
    return `
        <div class="habit focus-card" data-id="${esc(h.id)}">
            <h2>${nameButton(h)}</h2>
            ${details(h)}
            ${notesPanel(h, true)}
            <div class="focus-buttons">
                <button class="skip-btn" data-action="skip" aria-label="Skip">${icon("skip")}</button>
                <button class="complete-btn" data-action="toggle" aria-label="Complete">${icon("check")}</button>
            </div>
        </div>`;
}

const empty = html => `<div class="habit empty">${html}</div>`;

function renderFilters() {
    const tags = tagCounts();
    const known = new Set(tags.map(([key]) => key));
    activeTagFilters.forEach(key => { if (!known.has(key)) activeTagFilters.delete(key); });

    const bar = $("tagBar");
    bar.hidden = tags.length === 0;

    // Rebuild only when the tags themselves change, so scroll position and focus survive taps
    const sig = JSON.stringify(tags.map(([key, t]) => [key, t.name, t.count]));
    if (sig !== tagBarSig) {
        tagBarSig = sig;
        bar.innerHTML =
            `<button type="button" class="tag-chip" data-tag-all>All</button>` +
            tags.map(([key, t]) => `
                <button type="button" class="tag-chip" data-tag="${esc(key)}">${esc(t.name)} <span class="tag-count">${t.count}</span></button>`
            ).join("");
    }

    bar.querySelectorAll(".tag-chip").forEach(btn => {
        const on = btn.hasAttribute("data-tag-all")
            ? activeTagFilters.size === 0
            : activeTagFilters.has(btn.dataset.tag);
        btn.setAttribute("aria-pressed", String(on));
    });

    document.querySelectorAll("[data-schedule]").forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.schedule === scheduleFilter))
    );

    $("searchClear").hidden = searchQuery === "";

    const status = $("filterStatus");
    status.hidden = !filtersActive();
    status.textContent = `Showing ${shownTasks().length} of ${plural(baseTasks().length, "habit")}`;
}

function setTierFilter(tier) {
    settings.tierFilter = tier;
    settings.tierFilterDay = tier ? dayKey() : null;
    saveSettings();
    skipped = [];
    render();
}

function setSearch(value) {
    searchQuery = value;
    $("habitSearch").value = value;
    render();
}

function clearFilters() {
    activeTagFilters.clear();
    scheduleFilter = "all";
    setSearch("");
}

function toggleTagFilter(key) {
    if (activeTagFilters.has(key)) activeTagFilters.delete(key);
    else activeTagFilters.add(key);
    render();
}

let paintedLayout = "";   // what the list currently shows, minus the card contents
let paintedCards = [];

function paintCards(list, skeleton, cards) {
    const layout = skeleton + "\u0001" + cards.map(c => c.id).join("\u0001");
    const full = () => {
        list.innerHTML = skeleton.replace(/<!--c(\d+)-->/g, (_, i) => cards[i].html);
    };

    if (layout !== paintedLayout || !list.firstElementChild) {
        full();
    } else {
        let nodes = null, ok = true;

        for (let i = 0; i < cards.length && ok; i++) {
            if (paintedCards[i].html === cards[i].html) continue; // unchanged: leave it alone

            nodes ??= new Map([...list.querySelectorAll(".habit[data-id]")].map(el => [el.dataset.id, el]));
            const el = nodes.get(cards[i].id);
            if (el) el.outerHTML = cards[i].html;
            else ok = false;
        }
        if (!ok) full();
    }

    paintedLayout = layout;
    paintedCards = cards;
}

function render() {
    renderTiers();
    renderNudge();
    renderFilters();

    $("lastExportText").textContent = lastExportText();
    $("hideCompletedBtn").setAttribute("aria-pressed", String(settings.hideCompleted));
    $("tierFilterSelect").value = String(tierFilter() ?? "");

    document.querySelectorAll("[data-view]").forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.view === currentView))
    );

    const list = $("habitList");
    const shown = shownTasks();

    if (activeTasks().length === 0) {
        paintedLayout = ""; list.innerHTML = empty(tasks.length
            ? "Every habit is archived. Restore one from Settings."
            : "No habits yet. Tap + to add your first one.");
        return;
    }

    if (shown.length === 0) {
        paintedLayout = ""; list.innerHTML = baseTasks().length && filtersActive()
            ? empty(`No habits match.<br><button type="button" class="secondary" data-clear-filters>Clear search and filters</button>`)
            : empty(`You don't have any Tier ${tierFilter()} habits.<br><button type="button" class="secondary" data-clear-tier>Show all tiers</button>`);
        return;
    }

    const searching = searchQuery.trim() !== "";

    const todays = shown.filter(h => scheduleInfo(h).inToday);

    if (currentView === "focus") {
        const order = focusOrder();
        const [next] = order;
        paintedLayout = ""; list.innerHTML = next
            ? (order.length > 1 ? randomButton() : "") + focusCard(next)
            : filtersActive()
                ? empty(todays.length
                    ? "<h2>🎉 All matching habits complete!</h2>"
                    : "<h2>No matching habits due today</h2><p class=\"hint\">Focus view only shows habits due today. Switch to Standard or Compact to see the rest.</p>")
                : empty(todays.length ? "<h2>🎉 All habits complete!</h2>" : "<h2>Nothing due today 🎉</h2>");
        return;
    }

    const later = shown
        .filter(h => !scheduleInfo(h).inToday)
        .sort((a, b) => scheduleInfo(a).nextKey.localeCompare(scheduleInfo(b).nextKey) || byOrder(a, b));

    // While searching, finished habits stay visible so a search never "loses" one
    const visible = todays
        .filter(h => !(settings.hideCompleted && !searching && scheduleInfo(h).isDone))
        .sort(byOrder);

    const week = weekDays();
    // Cards are collected as numbered slots so an unchanged list can be left alone and just the
    // tapped card swapped (rebuilding 100+ cards on every tap is what made taps feel slow)
    const cards = [];
    const card = h => {
        cards.push({
            id: h.id,
            html: (currentView === "compact" ? compactCard(h) : standardCard(h, week)).trim()
        });
        return `<!--c${cards.length - 1}-->`;
    };

    let html = visible.length
        ? visible.map(card).join("")
        : empty(!filtersActive()
            ? (todays.length ? "🎉 All done for today!" : "Nothing due today 🎉")
            : todays.length
                ? "🎉 All matching habits are done for today!"
                : "None of the matching habits are due today. Check “Not today” below.");

    // Habits that aren't due today live in a collapsed section. Each still has a check
    // button: tapping it does the next one early.
    if (later.length) {
        html += `
            <details class="not-today"${notTodayOpen || filtersActive() ? " open" : ""}>
                <summary><span>Not today</span><span class="count">${later.length}</span></summary>
                ${later.map(card).join("")}
            </details>`;
    }

    paintCards(list, html, cards);
}

/* ==========================================================
   Backup nudge, archive list, toast, celebration
   ========================================================== */
function renderNudge() {
    const base = settings.lastExport ?? settings.firstSeen;
    const due =
        tasks.length > 0 &&
        Date.now() - base > NUDGE_AFTER_DAYS * DAY_MS &&
        Date.now() - settings.nudgeDismissed > NUDGE_SNOOZE_DAYS * DAY_MS;

    $("backupNudge").hidden = !due;
    if (!due) return;

    const days = Math.floor((Date.now() - base) / DAY_MS);
    $("nudgeText").textContent = settings.lastExport
        ? `Your last backup was ${days} days ago. Export a fresh copy so you don't lose progress.`
        : "Your habits only live in this browser, and you haven't exported a backup yet. Export a copy to keep them safe.";
}

function lastExportText() {
    if (!settings.lastExport) return "Never exported";

    const days = Math.floor((Date.now() - settings.lastExport) / DAY_MS);
    if (days < 1) return "Last export: today";
    return days === 1 ? "Last export: yesterday" : `Last export: ${days} days ago`;
}

function renderArchive() {
    const archived = tasks
        .filter(h => h.archived)
        .sort((a, b) => a.name.localeCompare(b.name));

    $("archiveList").innerHTML = archived.length
        ? archived.map(h => `
            <div class="archive-row" data-id="${esc(h.id)}">
                <div class="archive-name">
                    <strong>${esc(h.name)}</strong>
                    <span>Tier ${h.tier}, ${h.completions.length} completions</span>
                </div>
                <button class="restore-btn" data-action="restore" title="Restore habit"
                    aria-label="Restore ${esc(h.name)}">${icon("archive-restore")}</button>
                <button class="delete-btn" data-action="delete" title="Delete permanently"
                    aria-label="Delete ${esc(h.name)} permanently">${icon("trash")}</button>
            </div>`).join("")
        : `<p class="hint">Nothing archived. Archiving hides a habit without losing its history.</p>`;
}

// The toast is a popover so it shows above open dialogs too
function setToastOpen(open) {
    const el = $("toast");

    if (!hasPopover) {
        el.hidden = !open;
        return;
    }

    const isOpen = el.matches(":popover-open");
    if (open && !isOpen) el.showPopover();
    if (!open && isOpen) el.hidePopover();
}

function showToast(message, action) {
    const btn = $("toastAction");

    $("toastMsg").textContent = message;
    btn.hidden = !action;

    if (action) {
        btn.textContent = action.label;
        btn.onclick = () => {
            setToastOpen(false);
            action.run();
        };
    }

    setToastOpen(true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToastOpen(false), action ? 6000 : 2800);
}

const TIER_COLORS = ["#22c55e", "#3b82f6", "#a855f7", "#f59e0b", "#ef4444"];

function celebrate(tier) {
    showToast(`Tier ${tier} complete! 🎉`);

    const row = $(`tier${tier}Label`).closest(".tier-row");
    row.classList.remove("celebrate");
    void row.offsetWidth; // restart the animation if it's already running
    row.classList.add("celebrate");

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const colors = [TIER_COLORS[tier - 1], "var(--primary)", "var(--success)", "var(--warning)"];
    const layer = document.createElement("div");
    layer.className = "confetti";
    layer.setAttribute("aria-hidden", "true");

    for (let i = 0; i < 36; i++) {
        const piece = document.createElement("i");
        piece.style.cssText =
            `--x:${Math.random() * 100}vw;--dx:${(Math.random() - .5) * 160}px;` +
            `--r:${Math.random() * 720 - 360}deg;--d:${1.4 + Math.random() * 1.2}s;` +
            `--delay:${Math.random() * .25}s;background:${colors[i % colors.length]}`;
        layer.append(piece);
    }

    document.body.append(layer);
    setTimeout(() => layer.remove(), 3200);
}

/* ==========================================================
   Themes
   ========================================================== */
const THEMES = {
    default:  { bg: "#102a13", g: "radial-gradient(circle at top left,#14532d,#102a13 40%)", card: "rgba(31,77,41,.75)",   text: "#f0fdf4", t2: "#bbf7d0", p: "#22c55e", ph: "#16a34a", s: "#84cc16", sh: "#65a30d", w: "#eab308", wh: "#ca8a04", done: "rgba(20,45,24,.85)" },
    ocean:    { bg: "#082f49", g: "radial-gradient(circle at top left,#0ea5e9,#082f49 45%)", card: "rgba(15,76,117,.72)",  text: "#ecfeff", t2: "#a5f3fc", p: "#06b6d4", ph: "#0891b2", s: "#14b8a6", sh: "#0f766e", w: "#38bdf8", wh: "#0284c7", done: "rgba(8,35,55,.88)" },
    sunset:   { bg: "#431407", g: "radial-gradient(circle at top left,#f97316,#431407 40%)", card: "rgba(124,45,18,.75)",  text: "#fff7ed", t2: "#fdba74", p: "#f97316", ph: "#ea580c", s: "#fb7185", sh: "#e11d48", w: "#fbbf24", wh: "#d97706", done: "rgba(80,25,12,.88)" },
    lavender: { bg: "#2e1065", g: "radial-gradient(circle at top left,#8b5cf6,#2e1065 40%)", card: "rgba(91,33,182,.70)",  text: "#faf5ff", t2: "#d8b4fe", p: "#a855f7", ph: "#9333ea", s: "#c084fc", sh: "#a855f7", w: "#f472b6", wh: "#db2777", done: "rgba(55,20,120,.85)" },
    terminal: { bg: "#001100", g: "linear-gradient(#001100,#000000)",                        card: "rgba(0,34,0,.85)",     text: "#00ff66", t2: "#66ff99", p: "#00ff66", ph: "#00cc52", s: "#00ff99", sh: "#00cc77", w: "#99ff00", wh: "#77cc00", done: "rgba(0,18,0,.95)" },
    coffee:   { bg: "#2b1d16", g: "radial-gradient(circle at top left,#6f4e37,#2b1d16 50%)", card: "rgba(78,52,46,.85)",   text: "#f5ebe0", t2: "#d5bdaf", p: "#a98467", ph: "#8c6d54", s: "#7f5539", sh: "#5e412f", w: "#ddb892", wh: "#c79a72", done: "rgba(55,35,30,.92)" },
    matcha:   { bg: "#e8f5e9", g: "linear-gradient(#d8f3dc,#f4fff7)",                        card: "rgba(255,255,255,.90)", text: "#1b4332", t2: "#40916c", p: "#52b788", ph: "#40916c", s: "#2d6a4f", sh: "#1b4332", w: "#95d5b2", wh: "#74c69d", done: "rgba(220,235,223,.95)", light: true },
    rosegold: { bg: "#fff1f2", g: "linear-gradient(#fff1f2,#ffe4e6)",                        card: "rgba(255,255,255,.92)", text: "#6b2737", t2: "#9d4e61", p: "#d17b88", ph: "#bb6372", s: "#c06c84", sh: "#a65470", w: "#f4a261", wh: "#e76f51", done: "rgba(245,225,230,.96)", light: true },
    sakura:   { bg: "#fff0f6", g: "linear-gradient(#fff0f6,#ffd6e7)",                        card: "rgba(255,255,255,.92)", text: "#742f57", t2: "#b56576", p: "#ff70a6", ph: "#ff4d8d", s: "#ff85a1", sh: "#ff5c8a", w: "#ffc8dd", wh: "#ffafcc", done: "rgba(255,225,235,.96)", light: true }
};

// Picks black or white text, whichever contrasts better with a hex background
function readableOn(hex) {
    const [r, g, b] = [1, 3, 5]
        .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111" : "#fff";
}

function applyTheme(name) {
    const key = THEMES[name] ? name : "default";
    const t = THEMES[key];
    const ink = t.light ? "0,0,0" : "255,255,255"; // border/field/track must contrast with the theme

    const vars = {
        "--bg": t.bg,
        "--body-gradient": t.g,
        "--card": t.card,
        "--text": t.text,
        "--text-secondary": t.t2,
        "--primary": t.p,
        "--primary-hover": t.ph,
        "--success": t.s,
        "--success-hover": t.sh,
        "--warning": t.w,
        "--warning-hover": t.wh,
        "--completed-card": t.done,
        "--on-primary": readableOn(t.p),
        "--on-success": readableOn(t.s),
        "--on-warning": readableOn(t.w),
        "--border": `rgba(${ink},${t.light ? .12 : .08})`,
        "--field": `rgba(${ink},.06)`,
        "--track": `rgba(${ink},${t.light ? .12 : .10})`
    };

    Object.entries(vars).forEach(([k, v]) =>
        document.documentElement.style.setProperty(k, v)
    );

    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.bg);

    store.set(THEME_KEY, key);
    return key;
}

/* ==========================================================
   Dialogs
   ========================================================== */
function syncRepeatFields() {
    const type = $("habitRepeat").value;
    const mode = $("monthlyMode").value;

    $("repeatWeekdays").hidden = type !== "weekdays";
    $("repeatWeekly").hidden = type !== "weekly";
    $("repeatInterval").hidden = type !== "interval";
    $("repeatMonthly").hidden = type !== "monthly";
    $("monthlyDayField").hidden = mode !== "date";
    $("monthlyWeekdayField").hidden = mode !== "first";

    // Disabled fields are skipped by form validation, so hidden ones never block saving
    $("repeatCount").disabled = type !== "weekly";
    $("repeatEvery").disabled = type !== "interval";
    $("monthlyDay").disabled = type !== "monthly" || mode !== "date";
    $("monthlyWeekday").disabled = type !== "monthly" || mode !== "first";
    $("repeatError").textContent = "";
}

function readRepeat() {
    switch ($("habitRepeat").value) {
        case "weekdays":
            return {
                type: "weekdays",
                days: [...document.querySelectorAll("#weekdayChips input:checked")].map(cb => Number(cb.value))
            };
        case "weekly":
            return { type: "weekly", count: Number($("repeatCount").value) };
        case "interval":
            return { type: "interval", every: Number($("repeatEvery").value) };
        case "monthly":
            return $("monthlyMode").value === "first"
                ? { type: "monthly", mode: "first", weekday: Number($("monthlyWeekday").value) }
                : { type: "monthly", mode: "date", day: Number($("monthlyDay").value) };
        default:
            return { type: "daily" };
    }
}

// Existing tags (from every habit, archived too) as tick-boxes; new ones are typed in
function renderTagPicker(selected) {
    const chosen = new Set(selected.map(tagKey));
    const all = tagCounts(tasks);

    $("tagPicker").hidden = all.length === 0;
    $("tagPicker").innerHTML = all.map(([key, t]) => `
        <label class="chip">
            <input type="checkbox" value="${esc(t.name)}"${chosen.has(key) ? " checked" : ""}>
            <span>${esc(t.name)}</span>
        </label>`).join("");
}

function openHabitDialog(id = null) {
    editingId = id;
    const habit = id ? find(id) : null;
    const rule = habit?.repeat ?? { type: "daily" };

    $("habitDialogTitle").textContent = habit ? "Edit Habit" : "Add Habit";
    $("habitSubmitBtn").textContent = habit ? "Save changes" : "Add habit";
    $("habitName").value = habit?.name ?? "";
    $("habitTier").value = habit?.tier ?? "";
    $("habitTime").value = habit?.scheduled ?? "";
    renderTagPicker(habit?.tags ?? []);
    $("habitTags").value = "";

    $("habitRepeat").value = rule.type;
    $("repeatCount").value = rule.type === "weekly" ? rule.count : 3;
    $("repeatEvery").value = rule.type === "interval" ? rule.every : 3;
    $("monthlyMode").value = rule.type === "monthly" ? rule.mode : "date";
    $("monthlyDay").value = rule.type === "monthly" && rule.mode === "date" ? rule.day : 1;
    $("monthlyWeekday").value = rule.type === "monthly" && rule.mode === "first" ? rule.weekday : 0;

    const order = settings.weekStart === "mon" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
    $("weekdayChips").innerHTML = order.map(d => `
        <label class="chip">
            <input type="checkbox" value="${d}"${rule.type === "weekdays" && rule.days.includes(d) ? " checked" : ""}>
            <span>${WEEKDAY_SHORT[d]}</span>
        </label>`).join("");

    syncRepeatFields();
    $("habitDialog").showModal();
}

function submitHabitForm(event) {
    event.preventDefault();

    const name = $("habitName").value.trim();
    if (!name) {
        $("habitName").focus();
        return;
    }

    const repeat = readRepeat();
    if (repeat.type === "weekdays" && repeat.days.length === 0) {
        $("repeatError").textContent = "Pick at least one day.";
        return;
    }

    // Typed tags reuse the spelling of an existing tag ("social" -> "Social")
    const known = new Map(tagCounts(tasks).map(([key, t]) => [key, t.name]));
    const picked = [...$("tagPicker").querySelectorAll("input:checked")].map(i => i.value);
    const tags = cleanTags([...picked, ...$("habitTags").value.split(",")])
        .map(t => known.get(tagKey(t)) ?? t);

    const data = {
        name,
        tags,
        tier: Number($("habitTier").value),
        scheduled: $("habitTime").value,
        repeat: normalizeSchedule(repeat)
    };

    if (editingId && find(editingId)) {
        Object.assign(find(editingId), data);
    } else {
        tasks.push(normalizeHabit(data));
    }

    commit();
    $("habitDialog").close();
}

/* ==========================================================
   Events
   ========================================================== */
function bindEvents() {
    const list = $("habitList");

    // One delegated listener for every card button
    list.addEventListener("click", e => {
        // Focus view: remember whether *you* opened or closed the notes (the click happens before the toggle)
        const summary = e.target.closest("details.notes > summary");
        if (summary && currentView === "focus") {
            const panel = summary.parentElement;
            const habitId = panel.closest("[data-id]")?.dataset.id;
            if (habitId) focusNotes.set(habitId, !panel.open);
        }

        if (e.target.closest("[data-random]")) {
            pickRandomHabit();
            return;
        }

        if (e.target.closest("[data-clear-filters]")) {
            clearFilters();
            return;
        }
        if (e.target.closest("[data-clear-tier]")) {
            setTierFilter(null);
            return;
        }

        const btn = e.target.closest("[data-action]");
        const id = btn?.closest("[data-id]")?.dataset.id;
        if (!id) return;

        ({
            toggle: () => toggleToday(id),
            edit: () => openHabitDialog(id),
            archive: () => archiveHabit(id),
            detail: () => openDetail(id),
            skip: () => skipHabit(id),
            tag: () => toggleTagFilter(btn.dataset.tag)
        })[btn.dataset.action]?.();
    });

    // Notes autosave when the textarea loses focus (no re-render, so no lost typing)
    list.addEventListener("change", e => {
        if (!e.target.matches(".notes-editor")) return;
        const habit = find(e.target.closest("[data-id]")?.dataset.id);
        if (habit) {
            habit.notes = e.target.value;
            saveTasks();
        }
    });

    // Remember which notes panels are open ("toggle" doesn't bubble, so capture)
    list.addEventListener("toggle", e => {
        if (e.target.matches("details.not-today")) {
            // Filtering force-opens this section; don't remember that as the user's choice
            if (!filtersActive()) notTodayOpen = e.target.open;
            return;
        }
        if (currentView === "focus" || !e.target.matches("details.notes")) return;
        const id = e.target.closest("[data-id]")?.dataset.id;
        if (!id) return;
        e.target.open ? openNotes.add(id) : openNotes.delete(id);
    }, true);

    // Search box + tag filter bar
    const search = $("habitSearch");
    let searchTimer;
    search.addEventListener("input", () => {
        searchQuery = search.value;
        $("searchClear").hidden = searchQuery === "";
        clearTimeout(searchTimer);
        searchTimer = setTimeout(render, 120);
    });
    search.addEventListener("keydown", e => {
        if (e.key === "Escape" && search.value) {
            e.preventDefault();
            setSearch("");
        }
    });
    $("searchClear").addEventListener("click", () => {
        setSearch("");
        search.focus();
    });
    $("tagBar").addEventListener("click", e => {
        const btn = e.target.closest(".tag-chip");
        if (!btn) return;

        if (btn.hasAttribute("data-tag-all")) {
            activeTagFilters.clear();
            render();
        } else {
            toggleTagFilter(btn.dataset.tag);
        }
    });

    // Completion history inside the detail sheet
    $("detailBody").addEventListener("click", e => {
        const btn = e.target.closest("[data-history]");
        const habit = find(detailId);
        if (!btn || !habit) return;

        if (btn.dataset.history === "add") {
            addPastCompletion(habit, $("historyDate").value);
        } else if (btn.dataset.history === "delete") {
            removeCompletion(habit, btn.dataset.day);
        } else if (btn.dataset.history === "more") {
            const draft = $("historyDate").value;
            historyAll = !historyAll;
            renderDetail();
            $("historyDate").value = draft;
        }
    });

    // Daily / non-daily filter
    document.querySelectorAll("[data-schedule]").forEach(btn =>
        btn.addEventListener("click", () => {
            scheduleFilter = btn.dataset.schedule;
            render();
        })
    );

    // View switcher
    document.querySelectorAll("[data-view]").forEach(btn =>
        btn.addEventListener("click", () => {
            currentView = btn.dataset.view;
            skipped = [];
            focusPick = null;
            store.set(VIEW_KEY, currentView);
            render();
        })
    );

    // Dialogs: close on backdrop click or any [data-close] button
    document.querySelectorAll("dialog").forEach(dialog =>
        dialog.addEventListener("click", e => {
            if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
        })
    );

    $("addHabitMenuBtn").addEventListener("click", () => openHabitDialog());
    $("habitForm").addEventListener("submit", submitHabitForm);
    $("settingsBtn").addEventListener("click", () => $("settingsDialog").showModal());

    $("exportBtn").addEventListener("click", exportJson);
    $("resetBtn").addEventListener("click", resetAll);

    $("importFile").addEventListener("change", e => {
        const file = e.target.files[0];
        e.target.value = ""; // allow re-importing the same file
        if (file) importJson(file);
    });

    $("themeSelector").addEventListener("change", e => applyTheme(e.target.value));

    // Quick toggles
    $("hideCompletedBtn").addEventListener("click", () => {
        settings.hideCompleted = !settings.hideCompleted;
        saveSettings();
        render();
    });

    $("tierFilterSelect").addEventListener("change", e => setTierFilter(Number(e.target.value) || null));

    // Preferences
    $("sortSelect").addEventListener("change", e => {
        settings.sort = e.target.value;
        saveSettings();
        render();
    });

    $("weekStartSelect").addEventListener("change", e => {
        settings.weekStart = e.target.value;
        saveSettings();
        render();
    });

    // Backup reminder
    $("nudgeExportBtn").addEventListener("click", exportJson);
    $("nudgeLaterBtn").addEventListener("click", () => {
        settings.nudgeDismissed = Date.now();
        saveSettings();
        render();
    });

    // Archive
    $("archiveBtn").addEventListener("click", () => {
        $("settingsDialog").close();
        renderArchive();
        $("archiveDialog").showModal();
    });

    $("archiveList").addEventListener("click", e => {
        const btn = e.target.closest("[data-action]");
        const id = btn?.closest("[data-id]")?.dataset.id;
        if (!id) return;

        if (btn.dataset.action === "restore") restoreHabit(id);
        if (btn.dataset.action === "delete") deleteHabit(id);
    });

    // Import: merge or replace
    $("importMergeBtn").addEventListener("click", () => applyImport("merge"));
    $("importReplaceBtn").addEventListener("click", () => applyImport("replace"));
    $("importDialog").addEventListener("close", () => { pendingImport = null; });

    // Install as an app
    window.addEventListener("beforeinstallprompt", e => {
        e.preventDefault();
        installPrompt = e;
    });

    window.addEventListener("appinstalled", () => {
        installPrompt = null;
        $("installBtn").hidden = true;
    });

    $("installBtn").addEventListener("click", async () => {
        if (installPrompt) {
            installPrompt.prompt();
            await installPrompt.userChoice;
            installPrompt = null;
            return;
        }
        alert("To install: on iPhone or iPad, tap Share, then Add to Home Screen. " +
              "On Android or desktop Chrome, open the browser menu and choose Install app.");
    });

    // Repeat options in the add/edit dialog
    $("habitRepeat").addEventListener("change", syncRepeatFields);
    $("monthlyMode").addEventListener("change", syncRepeatFields);

    // Stats dialog + per-habit detail sheet
    $("statsBtn").addEventListener("click", () => {
        renderStats();
        $("statsDialog").showModal();
    });

    document.querySelectorAll("[data-range]").forEach(btn =>
        btn.addEventListener("click", () => {
            statsRange = Number(btn.dataset.range);
            renderStats();
        })
    );

    // Re-render if the app is left open past midnight
    const checkRollover = () => {
        if (dayKey() !== today) {
            today = dayKey();
            render();
        }
    };
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) flushSave();
        else checkRollover();
    });
    window.addEventListener("pagehide", flushSave);
    setInterval(checkRollover, 60000);
}

/* ==========================================================
   Init
   ========================================================== */
// iOS Safari ignores user-scalable=no, so also cancel pinch gestures ourselves.
// (Double-tap zoom is turned off with touch-action in style.css.)
function blockPinchZoom() {
    ["gesturestart", "gesturechange", "gestureend"].forEach(type =>
        document.addEventListener(type, e => e.preventDefault())
    );
}

function init() {
    blockPinchZoom();
    $("habitTier").innerHTML =
        `<option value="" disabled selected>Tier</option>` +
        TIERS.map(t => `<option value="${t}">Tier ${t}</option>`).join("");

    document.querySelectorAll("[data-icon]").forEach(el => {
        el.innerHTML = icon(el.dataset.icon);
    });

    const savedView = store.get(VIEW_KEY);
    currentView = VIEWS.includes(savedView) ? savedView : "standard";

    $("themeSelector").value = applyTheme(store.get(THEME_KEY) || "default");

    tasks = loadTasks();
    loadSettings();
    $("tierFilterSelect").innerHTML =
        `<option value="">All tiers</option>` +
        TIERS.map(t => `<option value="${t}">Tier ${t} - ${TIER_FLAVOR[t]}</option>`).join("");
    $("sortSelect").value = settings.sort;
    $("weekStartSelect").value = settings.weekStart;

    if (!hasPopover) {
        $("toast").removeAttribute("popover");
        $("toast").hidden = true;
    }
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) {
        $("installBtn").hidden = true;
    }

    buildTierSummary();
    bindEvents();
    render();

    // Offline support + installability (needs http(s); skipped on file://)
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
        navigator.serviceWorker.register("sw.js").catch(console.error);
    }
}

init();
