"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import type { WeekStart } from "../src/calendar";
import { taskColorValues } from "../src/model";
import type { ChecklistItem, Task, TaskList } from "../src/planner";
import {
  monthEndChoice,
  type MonthEnd,
  type Repeat,
  type Weekday,
} from "../src/recurrence";
import {
  changesOf,
  monthEndOptions,
  startRepeat,
  toggleWeekday,
  withInterval,
  type TaskDetails,
} from "../src/task-edits";
import { updateTask } from "./actions";
import { Dropdown } from "./go-to";
import { UpIcon, DownIcon, PlusIcon } from "./icons";
import { useSave, colorName } from "./shared";
import { removeTask, type AskScope } from "./task-row";
import styles from "./week.module.css";

const fullWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

const frequencies = [
  { value: "never", label: "Never" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "year", label: "Yearly" },
] as const;

type Frequency = (typeof frequencies)[number]["value"];

function IntervalInput({
  repeat,
  onChange,
}: {
  repeat: Repeat;
  onChange: (repeat: Repeat) => void;
}) {
  return (
    <label className={styles.every}>
      Every
      <input
        className={`${styles.dateInput} ${styles.interval}`}
        type="number"
        aria-label="Interval"
        min={1}
        max={999}
        value={repeat.interval}
        onChange={(event) => {
          const next = withInterval(repeat, Number(event.target.value));
          if (next) onChange(next);
        }}
      />
      {repeat.interval === 1 ? repeat.every : `${repeat.every}s`}
    </label>
  );
}

function WeekdayToggles({
  repeat,
  weekStartsOn,
  onChange,
}: {
  repeat: Repeat & { every: "week" };
  weekStartsOn: WeekStart;
  onChange: (repeat: Repeat) => void;
}) {
  const weekdays = Array.from(
    { length: 7 },
    (_, offset) => ((offset + weekStartsOn) % 7) as Weekday,
  );
  return (
    <div className={styles.weekdays} role="group" aria-label="Weekdays">
      {weekdays.map((day) => {
        const name = fullWeekday.format(new Date(2026, 10, 15 + day));
        return (
          <button
            key={day}
            className={styles.weekdayToggle}
            type="button"
            aria-label={name}
            aria-pressed={repeat.weekdays.includes(day)}
            onClick={() => {
              const next = toggleWeekday(repeat, day);
              if (next) onChange(next);
            }}
          >
            {name.slice(0, 2)}
          </button>
        );
      })}
    </div>
  );
}

function RepeatField({
  date,
  repeat,
  weekStartsOn,
  onChange,
}: {
  date: string;
  repeat: Repeat | null;
  weekStartsOn: WeekStart;
  onChange: (repeat: Repeat | null) => void;
}) {
  const frequencyList = useRef<HTMLDivElement>(null);
  const monthEndList = useRef<HTMLDivElement>(null);
  const shortMonths = monthEndOptions(date);
  const shortMonthsLabel =
    monthEndChoice(date) === "31st" ? "In shorter months" : "Repeat on";

  return (
    <div className={`${styles.cardField} ${styles.repeatField}`}>
      <span className={styles.cardLabel}>Repeat</span>
      <div className={styles.repeatRow}>
        <Dropdown<Frequency>
          label="Repeat"
          list={frequencyList}
          value={repeat?.every ?? "never"}
          options={[...frequencies]}
          onChange={(next) =>
            onChange(next === "never" ? null : startRepeat(next, date, repeat))
          }
        />
        {repeat && <IntervalInput repeat={repeat} onChange={onChange} />}
      </div>
      {repeat?.every === "week" && (
        <WeekdayToggles
          repeat={repeat}
          weekStartsOn={weekStartsOn}
          onChange={onChange}
        />
      )}
      {repeat?.every === "month" && shortMonths.length > 0 && (
        <div className={styles.repeatRow}>
          <span className={styles.every}>{shortMonthsLabel}</span>
          <Dropdown<MonthEnd>
            label={shortMonthsLabel}
            list={monthEndList}
            value={repeat.monthEnd}
            options={shortMonths}
            onChange={(monthEnd) => onChange({ ...repeat, monthEnd })}
          />
        </div>
      )}
      {repeat && (
        <label className={`${styles.repeatRow} ${styles.every}`}>
          Until
          <input
            className={styles.dateInput}
            type="date"
            aria-label="Until"
            min={date}
            value={repeat.until ?? ""}
            onChange={(event) =>
              onChange({ ...repeat, until: event.target.value || null })
            }
          />
        </label>
      )}
    </div>
  );
}

export function TaskCard({
  task,
  lists,
  today,
  weekStartsOn,
  askScope,
  onSaved,
  onDeleted,
  onReload,
  onClose,
}: {
  task: Task;
  lists: TaskList[];
  today: string;
  weekStartsOn: WeekStart;
  askScope: AskScope;
  onSaved: (task: Task) => void;
  onDeleted: (id: string) => void;
  onReload: () => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [details, setDetails] = useState<TaskDetails>(() => ({
    title: task.title,
    notes: task.notes,
    color: task.color,
    checklist: task.checklist,
    placement: "date" in task ? { date: task.date } : { listId: task.listId },
    repeat: task.recurrence?.repeat ?? null,
  }));
  const [newItem, setNewItem] = useState("");
  const [busy, setBusy] = useState(false);
  const { save, alert } = useSave();
  const dirty = newItem.trim() !== "" || changesOf(task, details) !== null;
  const withNewItem = (): TaskDetails =>
    newItem.trim()
      ? {
          ...details,
          checklist: [
            ...details.checklist,
            { id: crypto.randomUUID(), text: newItem, completed: false },
          ],
        }
      : details;

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (change: Partial<TaskDetails>) =>
    setDetails((details) => ({ ...details, ...change }));
  const setItems = (change: (items: ChecklistItem[]) => ChecklistItem[]) =>
    setDetails((details) => ({
      ...details,
      checklist: change(details.checklist),
    }));
  function finish() {
    dialog.current?.close();
    onClose();
  }

  async function work(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    const done = await save(action);
    setBusy(false);
    if (done) finish();
  }

  async function close() {
    const change = changesOf(task, withNewItem());
    if (!change) return finish();
    const { edits } = change;
    const scope =
      task.recurrence && edits.repeat === undefined && change.seriesChanged
        ? await askScope("Change", task.title)
        : "this";
    if (!scope) return;
    work(async () => {
      const saved = await updateTask(task.id, edits, scope);
      if (scope === "following" || edits.repeat !== undefined) await onReload();
      else onSaved(saved);
    });
  }

  const remove = () =>
    removeTask(task, askScope, work, { onReload, onDeleted });

  function addItem() {
    if (!newItem.trim()) return;
    setDetails(withNewItem());
    setNewItem("");
  }

  function onKeyDown(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      document.querySelector(":popover-open")
    )
      return;
    event.preventDefault();
    close();
  }

  function onBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget) close();
  }

  return (
    <dialog
      className={styles.card}
      ref={dialog}
      aria-label={task.title}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={onBackdropClick}
    >
      <div className={styles.cardBody}>
        <input
          className={styles.cardTitle}
          aria-label="Title"
          value={details.title}
          onChange={(event) => set({ title: event.target.value })}
        />
        <PlaceField
          task={task}
          lists={lists}
          today={today}
          placement={details.placement}
          onChange={(placement) => set({ placement })}
        />
        {details.placement.date && (
          <RepeatField
            date={details.placement.date}
            repeat={details.repeat}
            weekStartsOn={weekStartsOn}
            onChange={(repeat) => set({ repeat })}
          />
        )}
        <fieldset className={styles.cardField}>
          <legend className={styles.cardLabel}>Color</legend>
          <div className={styles.colors}>
            {[null, ...taskColorValues].map((color) => (
              <input
                key={color ?? "none"}
                className={`${styles.swatch} ${styles.tinted}`}
                data-color={color ?? "none"}
                type="radio"
                name={`color-${task.id}`}
                aria-label={color ? colorName(color) : "No color"}
                checked={details.color === color}
                onChange={() => set({ color })}
              />
            ))}
          </div>
        </fieldset>
        <label className={styles.cardField}>
          <span className={styles.cardLabel}>Notes</span>
          <textarea
            className={styles.notes}
            value={details.notes}
            rows={3}
            onChange={(event) => set({ notes: event.target.value })}
          />
        </label>
        <Checklist
          items={details.checklist}
          newItem={newItem}
          onItemsChange={setItems}
          onNewItemChange={setNewItem}
          onAdd={addItem}
        />
        <div className={styles.cardFooter}>
          <button
            className={`${styles.tool} ${styles.deleteTask}`}
            type="button"
            disabled={busy}
            onClick={remove}
          >
            Delete task
          </button>
          {alert}
          <button
            className={`${styles.tool} ${styles.primary}`}
            type="button"
            disabled={busy}
            onClick={close}
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

function PlaceField({
  task,
  lists,
  today,
  placement,
  onChange,
}: {
  task: Task;
  lists: TaskList[];
  today: string;
  placement: TaskDetails["placement"];
  onChange: (placement: TaskDetails["placement"]) => void;
}) {
  const placeList = useRef<HTMLDivElement>(null);
  const place = placement.date !== undefined ? "date" : placement.listId;
  return (
    <div className={styles.cardField}>
      <span className={styles.cardLabel}>Move to</span>
      <div className={styles.cardPlace}>
        <Dropdown
          label="Move to"
          list={placeList}
          value={place}
          options={[
            { value: "date", label: "Date" },
            ...lists.map((list) => ({ value: list.id, label: list.title })),
          ]}
          onChange={(next) =>
            onChange(
              next === "date"
                ? { date: "date" in task ? task.date : today }
                : { listId: next },
            )
          }
        />
        {placement.date && (
          <input
            className={styles.dateInput}
            type="date"
            aria-label="Date"
            required
            value={placement.date}
            onChange={(event) =>
              event.target.value && onChange({ date: event.target.value })
            }
          />
        )}
      </div>
    </div>
  );
}

function Checklist({
  items,
  newItem,
  onItemsChange,
  onNewItemChange,
  onAdd,
}: {
  items: ChecklistItem[];
  newItem: string;
  onItemsChange: (change: (items: ChecklistItem[]) => ChecklistItem[]) => void;
  onNewItemChange: (text: string) => void;
  onAdd: () => void;
}) {
  const changeItem = (id: string, change: Partial<ChecklistItem>) =>
    onItemsChange((items) =>
      items.map((item) => (item.id === id ? { ...item, ...change } : item)),
    );
  function moveItem(from: number, step: number) {
    onItemsChange((items) => {
      const next = [...items];
      next.splice(from + step, 0, ...next.splice(from, 1));
      return next;
    });
  }

  return (
    <div className={styles.cardField} role="group" aria-label="Checklist">
      <span className={styles.cardLabel} aria-hidden="true">
        Checklist
      </span>
      <ul className={styles.checklist}>
        {items.map((item, index) => (
          <li
            key={item.id}
            className={`${styles.checkItem} ${item.completed ? styles.done : ""}`}
          >
            <input
              type="checkbox"
              aria-labelledby={`item-${item.id}`}
              checked={item.completed}
              onChange={(event) =>
                changeItem(item.id, { completed: event.target.checked })
              }
            />
            <input
              className={styles.checkText}
              id={`item-${item.id}`}
              aria-label="Checklist item"
              value={item.text}
              onChange={(event) =>
                changeItem(item.id, { text: event.target.value })
              }
            />
            <button
              className={styles.action}
              type="button"
              aria-label={`Move ${item.text} up`}
              disabled={index === 0}
              onClick={() => moveItem(index, -1)}
            >
              <UpIcon />
            </button>
            <button
              className={styles.action}
              type="button"
              aria-label={`Move ${item.text} down`}
              disabled={index === items.length - 1}
              onClick={() => moveItem(index, 1)}
            >
              <DownIcon />
            </button>
            <button
              className={`${styles.action} ${styles.remove}`}
              type="button"
              aria-label={`Delete ${item.text}`}
              onClick={() =>
                onItemsChange((items) => items.filter((i) => i.id !== item.id))
              }
            >
              ×
            </button>
          </li>
        ))}
        <li className={styles.checkItem}>
          <PlusIcon />
          <input
            className={styles.checkText}
            aria-label="New item"
            placeholder="Add item"
            value={newItem}
            onChange={(event) => onNewItemChange(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && onAdd()}
          />
        </li>
      </ul>
    </div>
  );
}
