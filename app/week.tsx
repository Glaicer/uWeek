"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type TouchEvent,
} from "react";
import {
  addDays,
  localDate,
  weekNumber,
  type WeekStart,
} from "../src/calendar";
import type { Placement } from "../src/model";
import type { Task, TaskList } from "../src/planner";
import { placeOf, placed } from "../src/task-edits";
import { createTask, listTasks, saveTimeZone, updateTask } from "./actions";
import { DayStrip, someday } from "./day-strip";
import { GoTo } from "./go-to";
import { tabId, ListTabs } from "./list-tabs";
import { Search } from "./search";
import {
  weekday,
  weekRange,
  useSave,
  useShortcut,
  SelectedList,
  type Move,
  Mover,
  type Landing,
  LandingDay,
} from "./shared";
import { TaskCard } from "./task-card";
import {
  type Draft,
  NewTask,
  DraftRow,
  useScopeQuestion,
  TaskRow,
} from "./task-row";
import styles from "./week.module.css";

const shortcutHints: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
};

const minRows = 4;
const narrow = "(max-width: 600px)";
const swipeDistance = 60;
// why: today's bottom rule overhangs the band by 1px, and 8px of desk below it shows where the day ends
const todayClearance = 9;

function Band({
  ref,
  heading,
  aside,
  place,
  panelOf,
  rows,
  className,
  current,
  children,
  onEmptyClick,
}: {
  ref?: Ref<HTMLElement>;
  heading: ReactNode;
  aside?: ReactNode;
  place: string;
  panelOf?: string;
  rows: number;
  className?: string;
  current?: boolean;
  children?: ReactNode[];
  onEmptyClick?: () => void;
}) {
  const id = useId();
  const filled = children?.length ?? 0;
  return (
    <section
      ref={ref}
      className={[styles.band, className, current && styles.today]
        .filter(Boolean)
        .join(" ")}
      aria-labelledby={id}
    >
      <div className={styles.gutter}>
        <h2
          className={styles.heading}
          id={id}
          aria-current={current ? "date" : undefined}
        >
          {heading}
        </h2>
      </div>
      {aside}
      <div
        className={styles.rows}
        data-zone="tasks"
        data-place={place}
        role={panelOf ? "tabpanel" : undefined}
        aria-labelledby={panelOf}
        onClick={(event) => {
          if (event.target === event.currentTarget) onEmptyClick?.();
        }}
      >
        {children}
        {Array.from({ length: rows - filled }, (_, row) =>
          row === 0 && onEmptyClick ? (
            <button
              className={`${styles.row} ${styles.empty}`}
              key={row}
              type="button"
              aria-label="Add task"
              onClick={onEmptyClick}
            />
          ) : (
            <div
              className={`${styles.row} ${onEmptyClick ? styles.empty : ""}`}
              key={row}
              aria-hidden="true"
              onClick={onEmptyClick}
            />
          ),
        )}
      </div>
    </section>
  );
}

// why: a task holds exactly one placement key, so a move rebuilds it rather than blanking the old key
const movedTo = (task: Task, placement: Placement): Task => {
  const { id, title, completed, notes, color, checklist, recurrence } = task;
  const fields = { id, title, completed, notes, color, checklist, recurrence };
  return placement.date !== undefined
    ? { ...fields, date: placement.date }
    : { ...fields, listId: placement.listId };
};

function Tool({
  label,
  primary,
  onClick,
  children,
}: {
  label?: string;
  primary?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className={primary ? `${styles.tool} ${styles.primary}` : styles.tool}
      aria-label={label}
      type="button"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function WeekLink({
  label,
  href,
  shortcut,
  pressed,
  children,
}: {
  label?: string;
  href: string;
  shortcut: string;
  pressed: boolean;
  children: ReactNode;
}) {
  const arrow = shortcut === "ArrowLeft" || shortcut === "ArrowRight";
  return (
    <Link
      className={arrow ? `${styles.tool} ${styles.weekArrow}` : styles.tool}
      aria-label={label}
      href={href}
      aria-keyshortcuts={shortcut}
      title={`${label ?? children} (${shortcutHints[shortcut] ?? shortcut})`}
      data-pressed={pressed || undefined}
    >
      {children}
    </Link>
  );
}

export function KeepAcrossWeeks({ children }: { children: ReactNode }) {
  const selected = useState<string>();
  const landing = useState<Landing>();
  const moverRef = useRef<Move>(null);
  return (
    <SelectedList value={selected}>
      <LandingDay value={landing}>
        <Mover value={moverRef}>{children}</Mover>
      </LandingDay>
    </SelectedList>
  );
}

export function DetectTimeZone() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    saveTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone).catch(() =>
      setFailed(true),
    );
  }, []);
  return failed ? (
    <p className={styles.loadError} role="alert">
      Couldn&apos;t load your week. Reload the page.
    </p>
  ) : null;
}

export function Week({
  today,
  dates,
  weekStartsOn,
  lists: initialLists,
  tasks: initialTasks,
  focusId,
  menu,
}: {
  today: string;
  dates: string[];
  weekStartsOn: WeekStart;
  lists: TaskList[];
  tasks: Task[];
  focusId?: string;
  menu: ReactNode;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [lists, setLists] = useState(initialLists);
  const [focus, setFocus] = useState({ id: focusId, visit: 0 });
  const [rememberedId, rememberId] = useContext(SelectedList);
  const focused = initialTasks.find((task) => task.id === focusId);
  const [selectedId, setSelectedId] = useState(
    (focused && "listId" in focused ? focused.listId : undefined) ??
      rememberedId,
  );
  const selected = lists.find((list) => list.id === selectedId) ?? lists[0];
  useEffect(() => rememberId(selected.id), [rememberId, selected.id]);
  const [landing, setLanding] = useContext(LandingDay);
  const [day, setDay] = useState(() => {
    if (focused) return "date" in focused ? focused.date : someday;
    if (landing) return landing === "first" ? dates[0] : dates[6];
    return dates.includes(today) ? today : dates[0];
  });
  useEffect(() => setLanding(undefined), [setLanding]);
  const headerRef = useRef<HTMLElement>(null);
  const todayRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focusId || !todayRef.current || !headerRef.current) return;
    const band = todayRef.current.getBoundingClientRect();
    const below = band.bottom + todayClearance - innerHeight;
    const room = band.top - headerRef.current.getBoundingClientRect().bottom;
    if (below > 0 && room > 0) scrollBy(0, Math.min(below, room));
  }, [focusId]);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = tasks.find((task) => task.id === openId);
  const previousWeek = `/?week=${addDays(dates[0], -7)}`;
  const nextWeek = `/?week=${addDays(dates[0], 7)}`;
  const router = useRouter();
  const back = useShortcut("ArrowLeft", () => router.push(previousWeek));
  const forward = useShortcut("ArrowRight", () => router.push(nextWeek));
  const toToday = useShortcut("KeyT", () => router.push("/"));

  const days = dates.map(localDate);
  const places = [...dates, selected.id];
  const byPlace = places.map((place) =>
    tasks.filter((task) => placeOf(task) === place),
  );
  const draftsByPlace = places.map((place) =>
    drafts.filter((draft) => placeOf(draft.placement) === place),
  );
  const filled = byPlace.map(
    (place, index) => place.length + draftsByPlace[index].length,
  );
  // why: the tab bar takes the Someday band's first row
  const counts = filled.with(7, filled[7] + 1);
  // why: band i faces band i+4 across the spine (Mon↔Fri … Thu↔Someday, or Sun↔Thu … Wed↔Someday) and keeps the same rows so the rules line up
  const rows = counts.map((count, band) =>
    Math.max(minRows, Math.max(count, counts[(band + 4) % 8]) + 1),
  );

  const open = (place: string) =>
    setEditing((places) =>
      places.includes(place) ? places : [...places, place],
    );
  const close = (place: string) =>
    setEditing((places) => places.filter((open) => open !== place));
  const replace = (task: Task) =>
    setTasks((tasks) => tasks.map((t) => (t.id === task.id ? task : t)));
  const remove = (id: string) =>
    setTasks((tasks) => tasks.filter((t) => t.id !== id));
  const { save, alert } = useSave();
  const [askScope, scopeQuestion] = useScopeQuestion();
  async function reload() {
    const fresh = await listTasks(dates[0], dates[6]);
    setTasks((tasks) => [
      ...tasks.filter((task) => !("date" in task)),
      ...fresh,
    ]);
  }
  const moverRef = useContext(Mover);
  function move(task: Task, place: string, index: number) {
    const placement: Placement = dates.includes(place)
      ? { date: place }
      : { listId: place };
    const home = tasks
      .filter((other) => placeOf(other) === placeOf(task))
      .indexOf(task);
    index = Math.min(
      index,
      tasks.filter((other) => other !== task && placeOf(other) === place)
        .length,
    );
    setTasks((tasks) => placed(tasks, movedTo(task, placement), index));
    save(async () => {
      try {
        await updateTask(task.id, { placement: { ...placement, index } });
      } catch (error) {
        setTasks((tasks) => placed(tasks, task, home));
        throw error;
      }
    });
  }
  useEffect(() => {
    moverRef.current = move;
  });
  const discard = (draft: Draft) =>
    setDrafts((drafts) => drafts.filter((d) => d.id !== draft.id));
  async function saveDraft(draft: Draft) {
    setDrafts((drafts) => [
      ...drafts.filter((d) => d.id !== draft.id),
      { ...draft, failed: false },
    ]);
    try {
      const task = await createTask(draft.title, draft.placement);
      setTasks((tasks) => [...tasks, task]);
      setDrafts((drafts) => drafts.filter((d) => d.id !== draft.id));
    } catch {
      setDrafts((drafts) =>
        drafts.map((d) => (d.id === draft.id ? { ...d, failed: true } : d)),
      );
    }
  }

  function rowsOf(index: number, placement: Placement): ReactNode[] {
    const key = placeOf(placement);
    const children = [
      ...byPlace[index].map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          focusVisit={task.id === focus.id ? focus.visit : undefined}
          onChanged={replace}
          onDeleted={remove}
          onReload={reload}
          onEdit={() => setOpenId(task.id)}
          askScope={askScope}
        />
      )),
      ...draftsByPlace[index].map((draft) => (
        <DraftRow
          key={draft.id}
          draft={draft}
          onRetry={saveDraft}
          onDiscard={discard}
        />
      )),
    ];
    if (editing.includes(key))
      children.push(
        <NewTask
          key="new"
          onSave={(title) =>
            saveDraft({
              id: crypto.randomUUID(),
              placement,
              title,
              failed: false,
            })
          }
          onClose={() => close(key)}
        />,
      );
    return children;
  }

  function step(by: number) {
    const index = dates.indexOf(day);
    if (index < 0) return;
    const next = index + by;
    if (next < 0 || next > 6) {
      setLanding(next < 0 ? "last" : "first");
      router.push(next < 0 ? previousWeek : nextWeek);
    } else setDay(dates[next]);
  }
  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    swipe.current =
      event.touches.length === 1 &&
      !(event.target as Element).closest('[role="tablist"], input, textarea')
        ? { x: touch.clientX, y: touch.clientY }
        : null;
  }
  function onTouchMove() {
    if (document.documentElement.dataset.dragging) swipe.current = null;
  }
  function onTouchEnd(event: TouchEvent) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || !matchMedia(narrow).matches) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= swipeDistance && Math.abs(dx) > 2 * Math.abs(dy))
      step(dx < 0 ? 1 : -1);
  }

  function deleted(list: TaskList) {
    const rest = lists.filter((l) => l !== list);
    setLists(rest);
    setTasks((tasks) =>
      tasks.filter((task) => !("listId" in task) || task.listId !== list.id),
    );
    if (list === selected)
      setSelectedId(rest[Math.max(lists.indexOf(list) - 1, 0)].id);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header} ref={headerRef}>
        <div className={styles.title}>
          <h1 className={styles.week}>Week {weekNumber(dates)}</h1>
          <span className={styles.range}>{weekRange(dates)}</span>
          {alert}
        </div>
        <nav className={styles.tools} aria-label="Planner">
          <WeekLink
            label="Previous week"
            href={previousWeek}
            shortcut="ArrowLeft"
            pressed={back}
          >
            ‹
          </WeekLink>
          <GoTo today={today} dates={dates} weekStartsOn={weekStartsOn} />
          <WeekLink href="/" shortcut="T" pressed={toToday}>
            Today
          </WeekLink>
          <WeekLink
            label="Next week"
            href={nextWeek}
            shortcut="ArrowRight"
            pressed={forward}
          >
            ›
          </WeekLink>
          <Search
            onSelect={(id) => {
              const target = tasks.find(
                (task) => task.id === id || task.recurrence?.seriesId === id,
              );
              if (!target) return;
              if ("listId" in target) setSelectedId(target.listId);
              setDay("date" in target ? target.date : someday);
              setFocus((focus) => ({ id: target.id, visit: focus.visit + 1 }));
            }}
          />
          {menu}
          <Tool
            primary
            onClick={() => open(day === someday ? selected.id : day)}
          >
            New task
          </Tool>
        </nav>
        <DayStrip
          dates={dates}
          today={today}
          day={day}
          listId={selected.id}
          filled={filled.map(Boolean)}
          onSelect={setDay}
        />
      </header>
      <div
        className={`${styles.flip} ${styles.previous}`}
        data-drag-press
        aria-hidden="true"
        onClick={() => router.push(previousWeek, { scroll: false })}
      >
        ‹
      </div>
      <div
        className={`${styles.flip} ${styles.next}`}
        data-drag-press
        aria-hidden="true"
        onClick={() => router.push(nextWeek, { scroll: false })}
      >
        ›
      </div>
      <div
        className={styles.spread}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {days.map((date, index) => {
          const key = dates[index];
          const isToday = key === today;
          return (
            <Band
              key={key}
              ref={isToday ? todayRef : undefined}
              className={key === day ? undefined : styles.away}
              place={key}
              current={isToday}
              rows={rows[index]}
              onEmptyClick={() => open(key)}
              heading={
                <>
                  <span className={styles.number}>
                    {String(date.getDate()).padStart(2, "0")}
                  </span>{" "}
                  <span className={styles.weekday}>
                    {isToday ? "Today" : weekday.format(date)}
                  </span>
                </>
              }
            >
              {rowsOf(index, { date: key })}
            </Band>
          );
        })}
        <Band
          className={`${styles.someday} ${day === someday ? "" : styles.away}`}
          place={selected.id}
          rows={rows[7] - 1}
          panelOf={tabId(selected)}
          onEmptyClick={() => open(selected.id)}
          heading={<span className={styles.weekday}>Someday</span>}
          aside={
            <ListTabs
              lists={lists}
              selected={selected}
              countOf={(list) =>
                tasks.filter(
                  (task) => "listId" in task && task.listId === list.id,
                ).length +
                drafts.filter((draft) => draft.placement.listId === list.id)
                  .length
              }
              onSelect={(list) => setSelectedId(list.id)}
              onListsChange={setLists}
              onDeleted={deleted}
            />
          }
        >
          {rowsOf(7, { listId: selected.id })}
        </Band>
      </div>
      {opened && (
        <TaskCard
          key={opened.id}
          task={opened}
          lists={lists}
          today={today}
          weekStartsOn={weekStartsOn}
          askScope={askScope}
          onSaved={replace}
          onDeleted={remove}
          onReload={reload}
          onClose={() => setOpenId(null)}
        />
      )}
      {scopeQuestion}
    </main>
  );
}
