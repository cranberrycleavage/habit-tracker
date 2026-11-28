"use strict";

/* ==========================================================
   To-do list: a second app that lives next to the habit tracker.

   Three screens:
     Today     picks for the day + the next step of each active project
     Unsorted  a pile of loose tasks that belong to no interest
     Library   interests -> projects -> steps

   Projects start as one-line "ideas". Only three can be active at once
   (each from a different interest); only active projects have steps.

   Reuses helpers from app.js ($, esc, icon, ICONS, newId, store,
   dayKey, showToast, applyTheme). Everything here sits inside a
   function so its names can never collide with app.js.
   ========================================================== */
(() => {

const DATA_KEY = "todoListData_v1";   // key kept from v1 so existing data is migrated, not lost
const PREFS_KEY = "todoListPrefs_v1";
const APP_KEY = "activeApp_v1";       // same key the inline script in index.html reads

const SLOT_MAX = 3;        // active project slots
const ESSENTIAL_MAX = 3;   // "must happen today" picks
const NICE_MAX = 2;        // "if I have energy" picks
const TABS = ["today", "unsorted", "library"];

/* ==========================================================
   Icons used only here
   ========================================================== */
Object.assign(ICONS, {
    "arrow-left": `<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>`,
    "chevron-right": `<path d="m9 18 6-6-6-6"/>`,
    "chevron-up": `<path d="m18 15-6-6-6 6"/>`,
    "chevron-down": `<path d="m6 9 6 6 6-6"/>`,
    play: `<polygon points="6 3 20 12 6 21 6 3"/>`,
    x: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
    "corner-down-right": `<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>`
});

document.querySelectorAll("[data-todo-icon]").forEach(el => {
    el.innerHTML = icon(el.dataset.todoIcon);
});

// Buttons that show an icon next to their text
document.querySelectorAll("[data-todo-icon-label]").forEach(el => {
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.todoIconLabel));
});

/* ==========================================================
   App switcher: swipe the header, or tap a dot
   ========================================================== */
const APPS = ["habits", "todo"];
const APP_TITLES = { habits: "Habit Tracker", todo: "To-Do List" };
const SWIPE_MIN = 50; // px of horizontal travel that counts as a swipe

const root = document.documentElement;
const currentApp = () => (root.dataset.app === "todo" ? "todo" : "habits");

function syncPagers() {
    document.querySelectorAll(".pager-dot").forEach(dot => {
        if (dot.dataset.appGo === currentApp()) dot.setAttribute("aria-current", "page");
        else dot.removeAttribute("aria-current");
    });
    document.title = APP_TITLES[currentApp()];
}

function showApp(name, direction = 0) {
    if (!APPS.includes(name) || name === currentApp()) return;

    root.dataset.app = name;
    store.set(APP_KEY, name);
    syncPagers();
    window.scrollTo(0, 0);

    const view = $(name === "todo" ? "todoApp" : "habitsApp");
    if (direction && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        view.classList.remove("slide-from-right", "slide-from-left");
        void view.offsetWidth; // restart the animation
        view.classList.add(direction > 0 ? "slide-from-right" : "slide-from-left");
        view.addEventListener("animationend", () =>
            view.classList.remove("slide-from-right", "slide-from-left"), { once: true });
    }

    if (name === "todo") render(); // pick up a new day if the app was away
}

// Swiping left moves forward (habits -> to-do); swiping right moves back
function stepApp(delta) {
    const next = APPS[APPS.indexOf(currentApp()) + delta];
    if (next) showApp(next, delta);
}

document.querySelectorAll(".swipe-zone").forEach(zone => {
    zone.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse" && e.button !== 0) return;

        const startX = e.clientX;
        const startY = e.clientY;

        const stop = () => {
            document.removeEventListener("pointerup", finish);
            document.removeEventListener("pointercancel", stop);
        };

        function finish(ev) {
            stop();
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.5) {
                stepApp(dx < 0 ? 1 : -1);
            }
        }

        document.addEventListener("pointerup", finish);
        document.addEventListener("pointercancel", stop);
    });
});

document.addEventListener("click", e => {
    const dot = e.target.closest("[data-app-go]");
    if (!dot) return;

    const delta = APPS.indexOf(dot.dataset.appGo) - APPS.indexOf(currentApp());
    showApp(dot.dataset.appGo, Math.sign(delta));
});

/* ==========================================================
   Data model

   db = {
     inbox:     [ { id, name, notes, done } ],                    // Unsorted pile
     interests: [ { id, name, notes, projects: [
                    { id, name, notes, status, activatedAt, steps: [ { id, name, notes, done } ] }
                  ] } ],                                          // status: idea | active | done
     today:     { date, essential: [taskId], nice: [taskId] }
   }
   ========================================================== */
const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const asList = value => (Array.isArray(value) ? value : []);
const asNotes = value => (typeof value === "string" ? value : "");
const STATUSES = ["idea", "active", "done"];

// Rules: at most SLOT_MAX active projects, and never two from the same interest.
// Anything beyond that quietly goes back to being an idea (its steps are kept).
function enforceActive(interests) {
    const used = new Set();
    let count = 0;

    interests
        .flatMap(i => i.projects.filter(p => p.status === "active").map(p => ({ i, p })))
        .sort((a, b) => a.p.activatedAt - b.p.activatedAt)
        .forEach(({ i, p }) => {
            if (count < SLOT_MAX && !used.has(i.id)) {
                used.add(i.id);
                count++;
            } else {
                p.status = "idea";
            }
        });
}

// Cleans anything loaded from storage or an imported file into the exact shape the app expects.
// Version 1 data (no statuses, no unsorted pile) is migrated: projects that already had steps
// become active, as far as the slot rules allow.
function normalize(raw) {
    const legacy = !(raw?.version >= 2);
    const seen = new Set();
    let order = 0;

    const uid = value => {
        let id = text(value) || newId();
        if (seen.has(id)) id = newId();
        seen.add(id);
        return id;
    };

    const inbox = asList(raw?.inbox).map(t => ({
        id: uid(t?.id),
        name: text(t?.name, "Untitled task"),
        notes: asNotes(t?.notes),
        done: t?.done === true
    }));

    const interests = asList(raw?.interests).map(i => ({
        id: uid(i?.id),
        name: text(i?.name, "Untitled interest"),
        notes: asNotes(i?.notes),
        projects: asList(i?.projects).map(p => {
            const steps = asList(p?.steps).map(s => ({
                id: uid(s?.id),
                name: text(s?.name, "Untitled step"),
                notes: asNotes(s?.notes),
                done: s?.done === true
            }));

            return {
                id: uid(p?.id),
                name: text(p?.name, "Untitled project"),
                notes: asNotes(p?.notes),
                status: legacy
                    ? (steps.length ? "active" : "idea")
                    : (STATUSES.includes(p?.status) ? p.status : "idea"),
                activatedAt: Number.isFinite(p?.activatedAt) ? p.activatedAt : ++order,
                steps
            };
        })
    }));

    enforceActive(interests);

    // Today's picks: only tasks that still exist, no duplicates, within the limits
    const ids = new Set(inbox.map(t => t.id));
    const taken = new Set();
    const picks = (list, max) => asList(list)
        .filter(id => ids.has(id) && !taken.has(id) && taken.add(id))
        .slice(0, max);

    const today = {
        date: /^\d{4}-\d{2}-\d{2}$/.test(raw?.today?.date) ? raw.today.date : "",
        essential: picks(raw?.today?.essential, ESSENTIAL_MAX),
        nice: picks(raw?.today?.nice, NICE_MAX)
    };

    return { inbox, interests, today };
}

function load() {
    const raw = store.get(DATA_KEY);
    if (!raw) return normalize(null);

    try {
        const parsed = JSON.parse(raw);
        // First launch after the redesign: keep a copy of the old data, just in case
        if (!(parsed?.version >= 2) && !store.get(DATA_KEY + "_v1_backup")) {
            store.set(DATA_KEY + "_v1_backup", raw);
        }
        return normalize(parsed);
    } catch (err) {
        console.error("Could not read saved to-do list:", err);
        store.set(DATA_KEY + "_corrupt", raw); // keep it so nothing is lost if it can be repaired
        return normalize(null);
    }
}

function save() {
    const ok = store.set(DATA_KEY, JSON.stringify({ version: 2, ...db }));
    if (!ok) alert("Couldn't save your to-do list. Browser storage may be full or disabled.");
}

function loadPrefs() {
    try {
        const saved = JSON.parse(store.get(PREFS_KEY) ?? "{}");
        return {
            hideDone: saved?.hideDone === true,
            tab: TABS.includes(saved?.tab) ? saved.tab : "today",
            lastExport: Number.isFinite(saved?.lastExport) ? saved.lastExport : null
        };
    } catch {
        return { hideDone: false, tab: "today", lastExport: null };
    }
}

const savePrefs = () => store.set(PREFS_KEY, JSON.stringify(prefs));

/* ==========================================================
   State + lookups
   ========================================================== */
let db = load();
const prefs = loadPrefs();
let nav = { interestId: null, projectId: null };   // where you are inside the Library
let editing = null;                 // { kind, id } while the edit dialog is open
let sorting = null;                 // task id while the sort dialog is open
let picking = null;                 // { kind, selected } while the picker is open
let pendingImport = null;           // parsed import waiting for Merge / Replace
let doneOpen = false;               // Unsorted "Done" section expanded?

const findIn = (list, id) => list.find(x => x.id === id) ?? null;
const position = (list, id) => {
    const index = list.findIndex(x => x.id === id);
    return index < 0 ? null : { list, index, item: list[index] };
};

// Finds an item anywhere in the data. `parent` is the interest (for a project)
// or the project (for a step).
function locate(kind, id) {
    if (kind === "task") return position(db.inbox, id);
    if (kind === "interest") return position(db.interests, id);

    for (const interest of db.interests) {
        if (kind === "project") {
            const found = position(interest.projects, id);
            if (found) return { ...found, parent: interest };
        } else {
            for (const project of interest.projects) {
                const found = position(project.steps, id);
                if (found) return { ...found, parent: project };
            }
        }
    }
    return null;
}

const interestOf = project => db.interests.find(i => i.projects.includes(project)) ?? null;
const curInterest = () => findIn(db.interests, nav.interestId);
const curProject = () => findIn(curInterest()?.projects ?? [], nav.projectId);

const activeProjects = () =>
    db.interests
        .flatMap(interest => interest.projects
            .filter(p => p.status === "active")
            .map(project => ({ project, interest })))
        .sort((a, b) => a.project.activatedAt - b.project.activatedAt);

// 0 = library root, 1 = inside an interest, 2 = inside an ACTIVE project.
// Also repairs nav if something it pointed at was deleted or deactivated.
function level() {
    if (!curInterest()) nav = { interestId: null, projectId: null };
    else if (curProject()?.status !== "active") nav.projectId = null;
    return nav.interestId ? (nav.projectId ? 2 : 1) : 0;
}

const pl = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const percent = (done, total) => (total ? Math.round((done / total) * 100) : 0);

const stepCounts = project => ({
    total: project.steps.length,
    done: project.steps.filter(s => s.done).length
});

const isComplete = project => project.steps.length > 0 && project.steps.every(s => s.done);
const nextStep = project => project.steps.find(s => !s.done) ?? null;

function totals(data) {
    let projects = 0;
    let steps = 0;
    data.interests.forEach(i => {
        projects += i.projects.length;
        i.projects.forEach(p => { steps += p.steps.length; });
    });
    return { tasks: data.inbox.length, interests: data.interests.length, projects, steps };
}

function interestMeta(interest) {
    if (!interest.projects.length) return "No projects yet";

    const count = status => interest.projects.filter(p => p.status === status).length;
    const parts = [];
    if (count("active")) parts.push("1 active");
    if (count("idea")) parts.push(pl(count("idea"), "idea"));
    if (count("done")) parts.push(`${count("done")} finished`);
    return parts.join(", ");
}

function projectMeta(project) {
    const c = stepCounts(project);
    return c.total ? `${c.done} of ${pl(c.total, "step")} done` : "No steps yet";
}

// Why a project can't be activated right now (or null if it can), with a shortcut to help
function blockReason(interest) {
    const open = interest.projects.find(p => p.status === "active");
    if (open) {
        return {
            message: `${interest.name} already has an active project. Each one needs a different interest.`,
            action: { label: "Open it", run: () => navigate(interest.id, open.id, "library") }
        };
    }
    if (activeProjects().length >= SLOT_MAX) {
        return {
            message: "All three slots are full. Finish a project or move one back to ideas first.",
            action: { label: "View slots", run: () => navigate(null, null, "library") }
        };
    }
    return null;
}

/* ==========================================================
   Today bookkeeping
   ========================================================== */
// A new day starts with empty picks; whatever wasn't finished is still in the Unsorted pile
function ensureToday() {
    let changed = false;
    const key = dayKey();

    if (db.today.date !== key) {
        db.today = { date: key, essential: [], nice: [] };
        changed = true;
    }

    ["essential", "nice"].forEach(kind => {
        const kept = db.today[kind].filter(id => findIn(db.inbox, id));
        if (kept.length !== db.today[kind].length) {
            db.today[kind] = kept;
            changed = true;
        }
    });

    if (changed) save();
}

// Takes a task off Today's lists; returns which list it was on
function removePicks(id) {
    for (const kind of ["essential", "nice"]) {
        const i = db.today[kind].indexOf(id);
        if (i >= 0) {
            db.today[kind].splice(i, 1);
            return kind;
        }
    }
    return null;
}

const roomFor = kind =>
    (kind === "essential" ? ESSENTIAL_MAX : NICE_MAX) - db.today[kind].length;

/* ==========================================================
   Rendering helpers
   ========================================================== */
const progressBar = (done, total) =>
    `<span class="tier-progress" aria-hidden="true"><span class="tier-fill" style="width:${percent(done, total)}%"></span></span>`;

const emptyCard = message => `<div class="card todo-empty">${message}</div>`;

const secHead = (title, count) =>
    `<div class="sec-head"><h2>${esc(title)}</h2><span class="todo-count">${esc(count)}</span></div>`;

// Card for an interest or an active project (opens a level down)
function itemCard(item, kind, meta, counts, pill) {
    return `
        <div class="card todo-card" data-kind="${kind}" data-id="${esc(item.id)}">
            <button type="button" class="todo-open" data-action="open">
                <span class="todo-title-row">
                    <span class="todo-title">${esc(item.name)}</span>
                    ${pill ? `<span class="status-pill" data-tone="due">${pill}</span>` : ""}
                    <span class="todo-go" aria-hidden="true">${icon("chevron-right")}</span>
                </span>
                <span class="todo-meta">${esc(meta)}</span>
                ${counts ? progressBar(counts.done, counts.total) : ""}
            </button>
            <button type="button" class="edit-btn" data-action="edit" title="Edit"
                aria-label="Edit ${esc(item.name)}">${icon("pencil")}</button>
        </div>`;
}

const rowText = (item, extra = "") => `
    <button type="button" class="step-text" data-action="edit" aria-label="Edit ${esc(item.name)}">
        <span>${esc(item.name)}</span>
        ${extra}
        ${item.notes ? `<small>${esc(item.notes)}</small>` : ""}
    </button>`;

const checkButton = (action, item) => `
    <button type="button" class="step-check" data-action="${action}"
        aria-pressed="${item.done}" aria-label="${esc(item.name)}">
        <span class="box">${icon("check")}</span>
    </button>`;

function pickTag(id) {
    if (db.today.essential.includes(id)) return "Essential today";
    if (db.today.nice.includes(id)) return "Nice to have today";
    return "";
}

// A loose task. `sort` adds the sort button (Unsorted), `unpick` the remove-from-Today button.
function taskRow(task, { sort = false, unpick = false, tag = false } = {}) {
    const label = tag ? pickTag(task.id) : "";
    return `
        <div class="step-row${task.done ? " is-done" : ""}" data-kind="task" data-id="${esc(task.id)}">
            ${checkButton("toggle-task", task)}
            ${rowText(task, label ? `<small class="pick-tag">${label}</small>` : "")}
            ${sort ? `<button type="button" class="edit-btn" data-action="sort"
                title="Sort into an interest or project"
                aria-label="Sort ${esc(task.name)}">${icon("corner-down-right")}</button>` : ""}
            ${unpick ? `<button type="button" class="edit-btn" data-action="unpick"
                title="Remove from Today"
                aria-label="Remove ${esc(task.name)} from Today">${icon("x")}</button>` : ""}
        </div>`;
}

function stepRow(step) {
    return `
        <div class="step-row${step.done ? " is-done" : ""}" data-kind="step" data-id="${esc(step.id)}">
            ${checkButton("toggle-step", step)}
            ${rowText(step)}
        </div>`;
}

// A project that is only an idea: one line, with an Activate button instead of a checkbox
function ideaRow(project, interest) {
    const blocked = blockReason(interest) !== null;
    return `
        <div class="step-row" data-kind="project" data-id="${esc(project.id)}">
            <button type="button" class="activate-btn${blocked ? " is-blocked" : ""}" data-action="activate"
                title="Activate" aria-label="Activate ${esc(project.name)}">
                <span class="box">${icon("play")}</span>
            </button>
            ${rowText(project)}
        </div>`;
}

const finishedRow = project => `
    <div class="step-row is-done" data-kind="project" data-id="${esc(project.id)}">
        <span class="row-lead" title="Finished"><span class="box is-on">${icon("check")}</span></span>
        ${rowText(project)}
    </div>`;

/* ==========================================================
   Screens
   ========================================================== */
function pickCard(kind) {
    const cfg = kind === "essential"
        ? { title: "Essential", max: ESSENTIAL_MAX, prompt: "Pick 1 to 3 things that have to happen today.", button: "Pick essential tasks" }
        : { title: "Nice to have", max: NICE_MAX, prompt: "Pick 1 or 2 extras for if you have the energy.", button: "Pick nice-to-have tasks" };

    const tasks = db.today[kind].map(id => findIn(db.inbox, id)).filter(Boolean);
    const left = cfg.max - tasks.length;

    return `
        <section class="card today-card">
            ${secHead(cfg.title, `${tasks.length} of ${cfg.max}`)}
            ${tasks.length
                ? tasks.map(t => taskRow(t, { unpick: true })).join("")
                : `<p class="hint">${cfg.prompt}</p>`}
            ${left > 0
                ? `<button type="button" class="secondary pick-btn" data-action="pick" data-pick="${kind}">
                       ${tasks.length ? `Add more (${left} left)` : cfg.button}
                   </button>`
                : ""}
        </section>`;
}

function nextUpRow({ project, interest }) {
    const where = `${esc(project.name)}, in ${esc(interest.name)}`;
    const step = nextStep(project);

    if (step) {
        return `
            <div class="step-row" data-kind="step" data-id="${esc(step.id)}" data-project="${esc(project.id)}">
                ${checkButton("toggle-step", step)}
                <button type="button" class="step-text" data-action="open-project">
                    <span>${esc(step.name)}</span>
                    <small>${where}</small>
                </button>
            </div>`;
    }

    const allDone = project.steps.length > 0;
    return `
        <div class="step-row" data-project="${esc(project.id)}">
            <span class="row-lead"><span class="box${allDone ? " is-on" : ""}">${allDone ? icon("check") : ""}</span></span>
            <button type="button" class="step-text" data-action="${allDone ? "finish" : "open-project"}">
                <span>${allDone ? "All steps done. Finish this project?" : "Add the first step"}</span>
                <small>${where}</small>
            </button>
        </div>`;
}

function nextUpCard() {
    const active = activeProjects();
    const open = SLOT_MAX - active.length;

    return `
        <section class="card today-card">
            ${secHead("Next up", `${active.length} of ${SLOT_MAX} slots`)}
            ${active.map(nextUpRow).join("")}
            ${active.length === 0
                ? `<p class="hint">Activate up to three projects in your Library and the next step of each will show up here.</p>`
                : ""}
            ${open > 0
                ? `<button type="button" class="secondary pick-btn" data-action="goto-library">
                       ${active.length ? `${pl(open, "open slot")}: choose a project` : "Choose a project"}
                   </button>`
                : ""}
        </section>`;
}

function renderToday() {
    const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    return `<p class="today-date">${esc(date)}</p>` +
        pickCard("essential") + pickCard("nice") + nextUpCard();
}

function renderUnsorted() {
    const open = db.inbox.filter(t => !t.done);
    const done = db.inbox.filter(t => t.done);

    let html = open.length
        ? `<div class="card step-list">${open.map(t => taskRow(t, { sort: true, tag: true })).join("")}</div>`
        : emptyCard("Nothing in the pile. Add anything that doesn't belong to an interest, like a doctor's appointment or laundry.");

    if (done.length) {
        html += `
            <details class="not-today" id="todoDoneBox"${doneOpen ? " open" : ""}>
                <summary><span>Done</span><span class="count">${done.length}</span></summary>
                <div class="card step-list">${done.map(t => taskRow(t)).join("")}</div>
                <button type="button" class="secondary clear-btn" data-action="clear-done">Clear done tasks</button>
            </details>`;
    }

    return html;
}

function slotsCard() {
    const active = activeProjects();
    const slots = [];

    for (let i = 0; i < SLOT_MAX; i++) {
        const entry = active[i];
        slots.push(entry
            ? `<button type="button" class="slot" data-action="open-project" data-project="${esc(entry.project.id)}">
                   <span class="todo-title-row">
                       <span class="todo-title">${esc(entry.project.name)}</span>
                       <span class="todo-go" aria-hidden="true">${icon("chevron-right")}</span>
                   </span>
                   <span class="todo-meta">${esc(entry.interest.name)}, ${esc(projectMeta(entry.project))}</span>
                   ${progressBar(stepCounts(entry.project).done, stepCounts(entry.project).total)}
               </button>`
            : `<div class="slot empty">Open slot. Activate a project from an interest that has none active.</div>`);
    }

    return `<section class="card">${secHead("Active projects", `${active.length} of ${SLOT_MAX}`)}${slots.join("")}</section>`;
}

function renderLibrary(lv, interest, project) {
    if (lv === 0) {
        return slotsCard() + (db.interests.length
            ? db.interests.map(i => {
                const active = i.projects.find(p => p.status === "active");
                return itemCard(i, "interest", interestMeta(i), active ? stepCounts(active) : null, active ? "Active" : "");
            }).join("")
            : emptyCard("Your library is empty. Add the things you're interested in or want to work on, like Art or Computer Science."));
    }

    if (lv === 1) {
        if (!interest.projects.length) {
            return emptyCard("No projects here yet. Add ideas for things you might want to work on. Only the ones you activate get planned out.");
        }

        const by = status => interest.projects.filter(p => p.status === status);
        let html = by("active").map(p => itemCard(p, "project", projectMeta(p), stepCounts(p), "Active")).join("");

        const bullets = [
            ...by("idea").map(p => ideaRow(p, interest)),
            ...by("done").map(finishedRow)
        ];
        if (bullets.length) html += `<div class="card step-list">${bullets.join("")}</div>`;
        return html;
    }

    if (!project.steps.length) return emptyCard("No steps yet. Add the first concrete thing to do.");

    const shown = project.steps.filter(s => !(prefs.hideDone && s.done));
    return shown.length
        ? `<div class="card step-list">${shown.map(stepRow).join("")}</div>`
        : emptyCard("Every step is done 🎉 Turn off Hide done to see them.");
}

function renderCrumbs(interest, project) {
    const parts = [{ label: "Library", to: 0 }];
    if (interest) parts.push({ label: interest.name, to: 1 });
    if (project) parts.push({ label: project.name, to: 2 });

    $("todoCrumbs").innerHTML = parts.map((part, i) =>
        i === parts.length - 1
            ? `<span class="crumb current" aria-current="page">${esc(part.label)}</span>`
            : `<button type="button" class="crumb" data-crumb="${part.to}">${esc(part.label)}</button>
               <span class="crumb-sep" aria-hidden="true">${icon("chevron-right")}</span>`
    ).join("");
}

function renderHead(show, interest, project) {
    const head = $("todoHead");
    head.hidden = !show;
    if (!show) return;

    const target = project ?? interest;
    const counts = project ? stepCounts(project) : null;
    const meta = project ? projectMeta(project) : interestMeta(interest);

    head.innerHTML = `
        <div class="todo-head-text">
            <h2>${esc(target.name)}</h2>
            ${target.notes ? `<p class="hint todo-notes">${esc(target.notes)}</p>` : ""}
            <p class="hint">${esc(meta)}</p>
            ${counts ? progressBar(counts.done, counts.total) : ""}
            ${project && isComplete(project)
                ? `<button type="button" class="finish-btn" data-action="finish">Finish project and free the slot</button>`
                : ""}
        </div>
        <button type="button" class="edit-btn" data-action="edit-self" title="Edit"
            aria-label="Edit ${esc(target.name)}">${icon("pencil")}</button>`;
}

const ADD_LABELS = {
    unsorted: "Add a task",
    0: "Add an interest",
    1: "Add a project idea",
    2: "Add a step"
};

function render() {
    ensureToday();

    const tab = prefs.tab;
    const lib = tab === "library";
    const lv = lib ? level() : 0;
    const interest = lib ? curInterest() : null;
    const project = lib ? curProject() : null;

    document.querySelectorAll("#todoTabs [data-tab]").forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.tab === tab))
    );

    const back = $("todoBackBtn");
    back.hidden = !(lib && lv > 0);
    if (!back.hidden) {
        back.setAttribute("aria-label", lv === 2 ? `Back to ${interest.name}` : "Back to library");
        back.title = back.getAttribute("aria-label");
    }

    $("todoCrumbs").hidden = !lib;
    if (lib) renderCrumbs(interest, project);
    renderHead(lib && lv > 0, interest, project);

    const addLabel = tab === "today" ? "" : ADD_LABELS[lib ? lv : tab];
    $("todoQuickAdd").hidden = tab === "today";
    $("todoQuickInput").placeholder = addLabel;
    $("todoQuickLabel").textContent = addLabel;

    $("todoToolbar").hidden = !(lib && lv === 2 && project.steps.length);
    $("todoHideDoneBtn").setAttribute("aria-pressed", String(prefs.hideDone));

    $("todoList").innerHTML =
        tab === "today" ? renderToday() :
        tab === "unsorted" ? renderUnsorted() :
        renderLibrary(lv, interest, project);
}

/* ==========================================================
   Navigation
   ========================================================== */
function setTab(tab) {
    prefs.tab = tab;
    savePrefs();
    $("todoQuickInput").value = "";
    render();
    window.scrollTo(0, 0);
}

function navigate(interestId, projectId, tab = "library") {
    nav = { interestId, projectId };
    prefs.tab = tab;
    savePrefs();
    $("todoQuickInput").value = "";
    render();
    window.scrollTo(0, 0);
}

function openProject(projectId) {
    const found = locate("project", projectId);
    if (found) navigate(found.parent.id, projectId);
}

/* ==========================================================
   Actions
   ========================================================== */
function addItem(name) {
    const base = { id: newId(), name, notes: "" };

    if (prefs.tab === "unsorted") {
        db.inbox.push({ ...base, done: false });
    } else {
        const lv = level();
        if (lv === 0) db.interests.push({ ...base, projects: [] });
        else if (lv === 1) curInterest().projects.push({ ...base, status: "idea", activatedAt: 0, steps: [] });
        else curProject().steps.push({ ...base, done: false });
    }

    save();
    render();
}

function toggleTask(id) {
    const found = locate("task", id);
    if (!found) return;

    found.item.done = !found.item.done;
    save();
    render();

    const essentials = db.today.essential.map(x => findIn(db.inbox, x)).filter(Boolean);
    if (found.item.done && db.today.essential.includes(id) && essentials.every(t => t.done)) {
        showToast("All essentials done 🎉");
    }
}

function toggleStep(id, fromToday) {
    const found = locate("step", id);
    if (!found) return;

    const { item, parent: project } = found;
    item.done = !item.done;
    save();
    render();

    if (!item.done) return;

    if (isComplete(project) && project.status === "active") {
        showToast(`Every step in “${project.name}” is done`, {
            label: "Finish project",
            run: () => finishProject(project.id)
        });
    } else if (fromToday) {
        showToast(`Done: “${item.name}”`, {
            label: "Undo",
            run: () => { item.done = false; save(); render(); }
        });
    }
}

function activate(id) {
    const found = locate("project", id);
    if (!found) return;

    const block = blockReason(found.parent);
    if (block) {
        showToast(block.message, block.action);
        return;
    }

    found.item.status = "active";
    found.item.activatedAt = Date.now();
    save();
    navigate(found.parent.id, id); // straight into the project so you can write its steps
}

function setStatus(id, status, message, undoable) {
    const found = locate("project", id);
    if (!found) return;

    const project = found.item;
    const before = { status: project.status, activatedAt: project.activatedAt };
    project.status = status;
    save();
    render();

    showToast(message, undoable ? {
        label: "Undo",
        run: () => {
            Object.assign(project, before);
            enforceActive(db.interests);
            save();
            render();
        }
    } : undefined);
}

function finishProject(id) {
    const found = locate("project", id);
    if (!found) return;

    const interestId = found.parent.id;
    const wasOpen = nav.projectId === id;
    setStatus(id, "done", `Finished “${found.item.name}” 🎉 Its slot is free.`, true);
    if (wasOpen) navigate(interestId, null);
}

/* ---------- Edit dialog ---------- */
const KIND_LABELS = { task: "task", interest: "interest", project: "project", step: "step" };

function openEdit(kind, id) {
    const found = locate(kind, id);
    if (!found) return;

    editing = { kind, id };
    $("todoEditTitle").textContent = `Edit ${KIND_LABELS[kind]}`;
    $("todoEditNameLabel").textContent = kind === "task" ? "Task" : kind === "step" ? "Step" : "Name";
    $("todoEditName").value = found.item.name;
    $("todoEditNotes").value = found.item.notes;

    // Projects that aren't active can be moved to another interest
    const movable = kind === "project" && found.item.status !== "active";
    $("todoParentField").hidden = !movable;
    if (movable) {
        $("todoEditParent").innerHTML = db.interests
            .map(i => `<option value="${esc(i.id)}">${esc(i.name)}</option>`)
            .join("");
        $("todoEditParent").value = found.parent.id;
    }

    // Project status actions
    const row = $("todoStatusRow");
    const primary = $("todoStatusPrimary");
    const secondary = $("todoStatusSecondary");
    row.hidden = true;
    secondary.hidden = true;

    if (kind === "project" && found.item.status === "active") {
        row.hidden = false;
        secondary.hidden = false;
        primary.textContent = "Finish project";
        primary.dataset.act = "finish";
        secondary.textContent = "Back to ideas";
        secondary.dataset.act = "deactivate";
    } else if (kind === "project" && found.item.status === "done") {
        row.hidden = false;
        primary.textContent = "Reopen as an idea";
        primary.dataset.act = "reopen";
    }

    syncMoveButtons();
    $("todoEditDialog").showModal();
}

function syncMoveButtons() {
    const found = editing && locate(editing.kind, editing.id);
    $("todoMoveUp").disabled = !found || found.index === 0;
    $("todoMoveDown").disabled = !found || found.index === found.list.length - 1;
}

function moveEdited(delta) {
    const found = editing && locate(editing.kind, editing.id);
    if (!found) return;

    const to = found.index + delta;
    if (to < 0 || to >= found.list.length) return;

    [found.list[found.index], found.list[to]] = [found.list[to], found.list[found.index]];
    save();
    render();
    syncMoveButtons();
}

function submitEdit(event) {
    const name = $("todoEditName").value.trim();
    const found = editing && locate(editing.kind, editing.id);

    if (!name) {
        event.preventDefault();
        $("todoEditName").focus();
        return;
    }
    if (!found) return; // item vanished; the dialog just closes

    found.item.name = name;
    found.item.notes = $("todoEditNotes").value.trim();

    let movedTo = null;
    if (editing.kind === "project" && !$("todoParentField").hidden) {
        const target = findIn(db.interests, $("todoEditParent").value);
        if (target && target.id !== found.parent.id) {
            found.list.splice(found.index, 1);
            target.projects.push(found.item);
            movedTo = target.name;
        }
    }

    save();
    render();
    if (movedTo) showToast(`Moved to “${movedTo}”`);
}

function statusFromDialog(act) {
    const id = editing?.id;
    if (!id) return;

    const found = locate("project", id);
    $("todoEditDialog").close();
    if (!found) return;

    if (act === "finish") finishProject(id);
    if (act === "deactivate") setStatus(id, "idea", `Moved “${found.item.name}” back to ideas. Its steps are kept.`, true);
    if (act === "reopen") setStatus(id, "idea", `Reopened “${found.item.name}” as an idea`, true);
}

function deleteEdited() {
    const found = editing && locate(editing.kind, editing.id);
    if (!found) return;

    const { list, index, item } = found;
    const pickKind = editing.kind === "task" ? removePicks(item.id) : null;

    list.splice(index, 1);
    save();
    $("todoEditDialog").close();
    render();

    showToast(`Deleted “${item.name}”`, {
        label: "Undo",
        run: () => {
            list.splice(Math.min(index, list.length), 0, item);
            if (pickKind && roomFor(pickKind) > 0) db.today[pickKind].push(item.id);
            enforceActive(db.interests);
            save();
            render();
        }
    });
}

/* ---------- Sort dialog: Unsorted task -> step or project idea ---------- */
function syncSortHint() {
    const [type] = $("todoSortTarget").value.split(":");
    $("todoSortHint").textContent =
        type === "step" ? "It becomes the last step of that project." :
        type === "idea" ? "It becomes a project idea. Activate it when you have an open slot." :
        "You don't have any interests yet. Add one in the Library, then you can sort tasks into it.";
}

function openSort(id) {
    const found = locate("task", id);
    if (!found) return;

    sorting = id;
    $("todoSortTask").textContent = found.item.name;

    const steps = activeProjects()
        .map(({ project, interest }) =>
            `<option value="step:${esc(project.id)}">${esc(project.name)} (${esc(interest.name)})</option>`)
        .join("");
    const ideas = db.interests
        .map(i => `<option value="idea:${esc(i.id)}">${esc(i.name)}</option>`)
        .join("");

    $("todoSortTarget").innerHTML =
        (steps ? `<optgroup label="Add as a step to an active project">${steps}</optgroup>` : "") +
        (ideas ? `<optgroup label="Save as a project idea in an interest">${ideas}</optgroup>` : "");

    const none = !steps && !ideas;
    $("todoSortFields").hidden = none;
    $("todoSortGo").hidden = none;
    syncSortHint();
    $("todoSortDialog").showModal();
}

function submitSort() {
    const value = $("todoSortTarget").value;
    const found = sorting && locate("task", sorting);
    if (!value || !found) return;

    const cut = value.indexOf(":");
    const type = value.slice(0, cut);
    const targetId = value.slice(cut + 1);
    const target = locate(type === "step" ? "project" : "interest", targetId);
    if (!target) return;

    const { list, index, item } = found;
    const pickKind = removePicks(item.id);
    list.splice(index, 1);

    let destination;
    let created;
    let message;

    if (type === "step") {
        destination = target.item.steps;
        created = { id: item.id, name: item.name, notes: item.notes, done: item.done };
        message = `Added to “${target.item.name}”`;
    } else {
        destination = target.item.projects;
        created = { id: item.id, name: item.name, notes: item.notes, status: "idea", activatedAt: 0, steps: [] };
        message = `Saved as an idea in “${target.item.name}”`;
    }

    destination.push(created);
    save();
    render();

    showToast(message, {
        label: "Undo",
        run: () => {
            const at = destination.indexOf(created);
            if (at >= 0) destination.splice(at, 1);
            list.splice(Math.min(index, list.length), 0, item);
            if (pickKind && roomFor(pickKind) > 0) db.today[pickKind].push(item.id);
            save();
            render();
        }
    });
}

/* ---------- Picker dialog: choose tasks for Today ---------- */
function syncPicker() {
    const left = roomFor(picking.kind);
    const count = picking.selected.size;

    document.querySelectorAll("#todoPickList input").forEach(box => {
        box.disabled = !box.checked && count >= left;
    });

    const btn = $("todoPickDone");
    btn.disabled = count === 0;
    btn.textContent = count ? `Add ${count} to Today` : "Add to Today";
}

function renderPicker() {
    const left = roomFor(picking.kind);
    const taken = new Set([...db.today.essential, ...db.today.nice]);
    const options = db.inbox.filter(t => !t.done && !taken.has(t.id));

    $("todoPickTitle").textContent =
        picking.kind === "essential" ? "Pick essential tasks" : "Pick nice-to-have tasks";
    $("todoPickHint").textContent = `Choose up to ${left} from your Unsorted tasks.`;

    $("todoPickList").innerHTML = options.length
        ? options.map(t => `
            <label class="pick-row">
                <input type="checkbox" value="${esc(t.id)}"${picking.selected.has(t.id) ? " checked" : ""}>
                <span>${esc(t.name)}</span>
            </label>`).join("")
        : `<p class="hint">Nothing waiting in your Unsorted pile. Add a task below.</p>`;

    syncPicker();
}

function openPicker(kind) {
    if (roomFor(kind) <= 0) return;
    picking = { kind, selected: new Set() };
    $("todoPickInput").value = "";
    renderPicker();
    $("todoPickDialog").showModal();
}

function confirmPicker() {
    if (!picking || !picking.selected.size) return;

    const chosen = db.inbox.filter(t => picking.selected.has(t.id)).map(t => t.id);
    db.today[picking.kind].push(...chosen.slice(0, roomFor(picking.kind)));
    save();
    $("todoPickDialog").close();
    render();
}

/* ---------- Unsorted housekeeping ---------- */
function clearDone() {
    const removed = db.inbox.filter(t => t.done);
    if (!removed.length) return;

    removed.forEach(t => removePicks(t.id));
    db.inbox = db.inbox.filter(t => !t.done);
    save();
    render();

    showToast(`Cleared ${pl(removed.length, "task")}`, {
        label: "Undo",
        run: () => { db.inbox.push(...removed); save(); render(); }
    });
}

/* ==========================================================
   Export / import
   ========================================================== */
function renderSettingsText() {
    $("todoExportText").textContent = prefs.lastExport
        ? `Last export: ${new Date(prefs.lastExport).toLocaleDateString()}. Your list is stored only in this browser.`
        : "Never exported. Your list is stored only in this browser, so export a copy now and then.";
}

function exportJson() {
    const payload = { app: "todo-list", version: 2, exportedAt: new Date().toISOString(), ...db };
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    );
    const a = Object.assign(document.createElement("a"), {
        href: url,
        download: `todo-list-${dayKey()}.json`
    });

    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    prefs.lastExport = Date.now();
    savePrefs();
    renderSettingsText();
    showToast("Backup exported");
}

async function importFile(file) {
    try {
        const parsed = JSON.parse(await file.text());
        if (!Array.isArray(parsed?.interests) && !Array.isArray(parsed?.inbox)) {
            throw new Error("Not a to-do backup");
        }
        pendingImport = normalize(parsed);
    } catch (err) {
        console.error(err);
        showToast("That file isn't a to-do list backup");
        return;
    }

    const t = totals(pendingImport);
    $("todoImportSummary").textContent =
        `The file has ${pl(t.tasks, "unsorted task")}, ${pl(t.interests, "interest")}, ` +
        `${pl(t.projects, "project")} and ${pl(t.steps, "step")}.`;

    $("todoSettingsDialog").close();
    $("todoImportDialog").showModal();
}

// Adds anything missing, matching on ids; never changes or removes what you already have
function mergeInto(target, incoming) {
    incoming.inbox.forEach(t => {
        if (!findIn(target.inbox, t.id)) target.inbox.push(t);
    });

    incoming.interests.forEach(i => {
        const mine = findIn(target.interests, i.id);
        if (!mine) return target.interests.push(i);

        i.projects.forEach(p => {
            const myProject = findIn(mine.projects, p.id);
            if (!myProject) return mine.projects.push(p);

            p.steps.forEach(s => {
                if (!findIn(myProject.steps, s.id)) myProject.steps.push(s);
            });
        });
    });

    enforceActive(target.interests);
}

function applyImport(mode) {
    if (!pendingImport) return;

    const incoming = pendingImport;
    pendingImport = null;
    const old = db;
    let added = 0;

    if (mode === "replace") {
        db = incoming;
        nav = { interestId: null, projectId: null };
    } else {
        const count = data => Object.values(totals(data)).reduce((a, b) => a + b, 0);
        const before = count(db);
        mergeInto(db, incoming);
        added = count(db) - before;
    }

    save();
    render();
    $("todoImportDialog").close();

    if (mode === "replace") {
        showToast("Replaced your to-do list", {
            label: "Undo",
            run: () => { db = old; save(); render(); }
        });
    } else {
        showToast(added ? `Added ${pl(added, "new item")}` : "Nothing new to add");
    }
}

/* ==========================================================
   Events
   ========================================================== */
function bindEvents() {
    // Tabs: tapping Library while already in it goes back to its top
    document.querySelectorAll("#todoTabs [data-tab]").forEach(btn =>
        btn.addEventListener("click", () => {
            if (btn.dataset.tab === "library" && prefs.tab === "library") navigate(null, null);
            else setTab(btn.dataset.tab);
        })
    );

    // Quick add: the form stays in place so the keyboard stays open for fast entry
    $("todoQuickAdd").addEventListener("submit", e => {
        e.preventDefault();
        const input = $("todoQuickInput");
        const name = input.value.trim();

        if (!name) {
            input.focus();
            return;
        }

        addItem(name);
        input.value = "";
        input.focus();
        input.scrollIntoView({ block: "nearest" });
    });

    // Everything clickable inside the lists
    $("todoList").addEventListener("click", e => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;

        const row = btn.closest("[data-id]");
        const id = row?.dataset.id;
        const kind = row?.dataset.kind;
        const projectId = btn.closest("[data-project]")?.dataset.project;

        switch (btn.dataset.action) {
            case "open":
                if (kind === "interest") navigate(id, null);
                else if (kind === "project") openProject(id);
                break;
            case "edit": openEdit(kind, id); break;
            case "toggle-task": toggleTask(id); break;
            case "toggle-step": toggleStep(id, prefs.tab === "today"); break;
            case "activate": activate(id); break;
            case "sort": openSort(id); break;
            case "unpick": removePicks(id); save(); render(); break;
            case "pick": openPicker(btn.dataset.pick); break;
            case "open-project": openProject(projectId); break;
            case "finish": finishProject(projectId); break;
            case "goto-library": navigate(null, null); break;
            case "clear-done": clearDone(); break;
        }
    });

    // <details> doesn't bubble "toggle", so listen in the capture phase
    $("todoList").addEventListener("toggle", e => {
        if (e.target.id === "todoDoneBox") doneOpen = e.target.open;
    }, true);

    // The interest / project you're currently inside
    $("todoHead").addEventListener("click", e => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;

        if (btn.dataset.action === "finish") finishProject(nav.projectId);
        if (btn.dataset.action === "edit-self") {
            if (level() === 1) openEdit("interest", nav.interestId);
            else openEdit("project", nav.projectId);
        }
    });

    $("todoCrumbs").addEventListener("click", e => {
        const crumb = e.target.closest("[data-crumb]");
        if (!crumb) return;
        const to = Number(crumb.dataset.crumb);
        navigate(to >= 1 ? nav.interestId : null, to >= 2 ? nav.projectId : null);
    });

    $("todoBackBtn").addEventListener("click", () => {
        if (level() === 2) navigate(nav.interestId, null);
        else navigate(null, null);
    });

    $("todoHideDoneBtn").addEventListener("click", () => {
        prefs.hideDone = !prefs.hideDone;
        savePrefs();
        render();
    });

    // Edit dialog
    $("todoEditForm").addEventListener("submit", submitEdit);
    $("todoMoveUp").addEventListener("click", () => moveEdited(-1));
    $("todoMoveDown").addEventListener("click", () => moveEdited(1));
    $("todoDeleteBtn").addEventListener("click", deleteEdited);
    $("todoEditDialog").addEventListener("close", () => { editing = null; });
    [$("todoStatusPrimary"), $("todoStatusSecondary")].forEach(btn =>
        btn.addEventListener("click", () => statusFromDialog(btn.dataset.act))
    );

    // Sort dialog
    $("todoSortTarget").addEventListener("change", syncSortHint);
    $("todoSortForm").addEventListener("submit", submitSort);
    $("todoSortDialog").addEventListener("close", () => { sorting = null; });

    // Picker dialog
    $("todoPickList").addEventListener("change", e => {
        if (!picking || !e.target.matches("input")) return;
        if (e.target.checked) picking.selected.add(e.target.value);
        else picking.selected.delete(e.target.value);
        syncPicker();
    });

    $("todoPickAdd").addEventListener("submit", e => {
        e.preventDefault();
        const input = $("todoPickInput");
        const name = input.value.trim();

        if (!name || !picking) {
            input.focus();
            return;
        }

        const task = { id: newId(), name, notes: "", done: false };
        db.inbox.push(task);
        if (picking.selected.size < roomFor(picking.kind)) picking.selected.add(task.id);
        save();
        input.value = "";
        renderPicker();
        input.focus();
    });

    $("todoPickDone").addEventListener("click", confirmPicker);
    $("todoPickDialog").addEventListener("close", () => { picking = null; render(); });

    // Settings, export, import
    $("todoSettingsBtn").addEventListener("click", () => {
        $("todoThemeSelector").value = $("themeSelector").value;
        renderSettingsText();
        $("todoSettingsDialog").showModal();
    });

    $("todoThemeSelector").addEventListener("change", e => {
        $("themeSelector").value = applyTheme(e.target.value);
    });

    $("todoExportBtn").addEventListener("click", exportJson);

    $("todoImportFile").addEventListener("change", e => {
        const file = e.target.files[0];
        e.target.value = ""; // allow re-importing the same file
        if (file) importFile(file);
    });

    $("todoImportMergeBtn").addEventListener("click", () => applyImport("merge"));
    $("todoImportReplaceBtn").addEventListener("click", () => applyImport("replace"));
    $("todoImportDialog").addEventListener("close", () => { pendingImport = null; });

    // Pick up a new day if the app was left open or in the background overnight
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && currentApp() === "todo") render();
    });
}

/* ==========================================================
   Init
   ========================================================== */
$("todoThemeSelector").innerHTML = $("themeSelector").innerHTML;
bindEvents();
syncPagers();
render();

})();
