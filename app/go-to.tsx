"use client";

import Link from "next/link";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  localDate,
  monthWeeks,
  weekNumber,
  type WeekStart,
} from "../src/calendar";
import { CalendarIcon, ChevronIcon } from "./icons";
import { weekday, weekRange, useShortcut } from "./shared";
import styles from "./week.module.css";

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long" });

const pickerYears = 10;

function focusSelected(list: HTMLElement) {
  const selected = list.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!selected) return;
  selected.focus({ preventScroll: true });
  list.scrollTop =
    selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
}

export function Dropdown<Value extends string | number>({
  label,
  shortcut,
  value,
  options,
  list,
  onChange,
}: {
  label: string;
  shortcut?: string;
  value: Value;
  options: { value: Value; label: string }[];
  list: RefObject<HTMLDivElement | null>;
  onChange: (value: Value) => void;
}) {
  const id = useId();
  const anchor = `--dropdown${id}`;
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function choose(next: Value) {
    list.current?.hidePopover();
    button.current?.focus();
    onChange(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    const items = Array.from(
      list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [],
    );
    const index = items.findIndex((item) => item === document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      items[Math.min(Math.max(index + step, 0), items.length - 1)].focus();
    }
    if ((event.key === "Enter" || event.key === " ") && index >= 0) {
      event.preventDefault();
      choose(options[index].value);
    }
  }

  return (
    <>
      <button
        ref={button}
        className={styles.dropdown}
        style={{ anchorName: anchor }}
        type="button"
        role="combobox"
        aria-label={label}
        aria-keyshortcuts={shortcut}
        title={shortcut ? `${label} (${shortcut})` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
      >
        {options.find((option) => option.value === value)?.label}
        <ChevronIcon />
      </button>
      <div
        ref={list}
        className={styles.options}
        style={{ positionAnchor: anchor }}
        id={id}
        popover="auto"
        role="listbox"
        aria-label={label}
        onKeyDown={onKeyDown}
        onToggle={(event) => {
          setOpen(event.newState === "open");
          // why: a list opened by its letter has no invoker to hand focus back to on Escape
          if (
            event.newState === "closed" &&
            document.activeElement === document.body
          )
            button.current?.focus();
          if (
            event.newState === "open" &&
            !event.currentTarget.contains(document.activeElement)
          )
            focusSelected(event.currentTarget);
        }}
      >
        {options.map((option) => (
          <div
            key={option.value}
            className={styles.option}
            role="option"
            tabIndex={-1}
            aria-selected={option.value === value}
            onClick={() => choose(option.value)}
          >
            {option.label}
          </div>
        ))}
      </div>
    </>
  );
}

export function GoTo({
  today,
  dates,
  weekStartsOn,
}: {
  today: string;
  dates: string[];
  weekStartsOn: WeekStart;
}) {
  const popover = useRef<HTMLDivElement>(null);
  const monthList = useRef<HTMLDivElement>(null);
  const yearList = useRef<HTMLDivElement>(null);
  const opening = useShortcut("KeyG", () => {
    popover.current?.showPopover();
    enterGrid();
  });
  const [year, setYear] = useState(Number(dates[3].slice(0, 4)));
  const [month, setMonth] = useState(Number(dates[3].slice(5, 7)));
  const thisYear = Number(today.slice(0, 4));
  const firstYear = Math.min(year, thisYear - pickerYears);
  const weeks = monthWeeks(year, month, weekStartsOn);
  const inMonth = (day: string) => Number(day.slice(5, 7)) === month;

  function weekRows(): HTMLElement[] {
    return Array.from(popover.current?.querySelectorAll("a") ?? []);
  }

  function enterGrid() {
    const rows = weekRows();
    (rows.find((row) => row.ariaCurrent === "true") ?? rows[0])?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const list = { KeyM: monthList, KeyY: yearList }[event.code]?.current;
    if (list) {
      event.preventDefault();
      if (!list.matches(":popover-open")) list.showPopover();
      focusSelected(list);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const rows = weekRows();
    const index = rows.findIndex((row) => row === document.activeElement);
    if (index < 0) enterGrid();
    else rows[Math.min(Math.max(index + step, 0), rows.length - 1)].focus();
  }

  return (
    <>
      <button
        className={`${styles.tool} ${styles.goToButton}`}
        aria-label="Go to week"
        aria-keyshortcuts="G"
        title="Go to week (G)"
        popoverTarget="go-to"
        type="button"
        data-pressed={opening || undefined}
      >
        <CalendarIcon />
      </button>
      <div
        className={styles.picker}
        id="go-to"
        popover="auto"
        ref={popover}
        role="dialog"
        aria-label="Go to week"
        onKeyDown={onKeyDown}
        onToggle={(event) => {
          if (
            event.target === event.currentTarget &&
            event.newState === "open" &&
            !event.currentTarget.contains(document.activeElement)
          )
            enterGrid();
        }}
      >
        <div className={styles.pickerHead}>
          <Dropdown
            label="Month"
            shortcut="M"
            list={monthList}
            value={month}
            options={Array.from({ length: 12 }, (_, index) => ({
              value: index + 1,
              label: monthName.format(new Date(2000, index, 1)),
            }))}
            onChange={setMonth}
          />
          <Dropdown
            label="Year"
            shortcut="Y"
            list={yearList}
            value={year}
            options={Array.from(
              {
                length: Math.max(year, thisYear + pickerYears) - firstYear + 1,
              },
              (_, index) => ({
                value: firstYear + index,
                label: String(firstYear + index),
              }),
            )}
            onChange={setYear}
          />
        </div>
        <div className={styles.calendarRow} aria-hidden="true">
          {weeks[0].map((day) => (
            <span className={styles.calendarWeekday} key={day}>
              {weekday.format(localDate(day)).slice(0, 2)}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <Link
            key={week[0]}
            className={styles.calendarRow}
            href={`/?week=${week[0]}`}
            aria-label={`Week ${weekNumber(week)}, ${weekRange(week)}`}
            aria-current={week[0] === dates[0] ? "true" : undefined}
            onClick={() => popover.current?.hidePopover()}
          >
            {week.map((day) => (
              <span
                key={day}
                className={[
                  styles.calendarDay,
                  !inMonth(day) && styles.outside,
                  day === today && styles.calendarToday,
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {Number(day.slice(8))}
              </span>
            ))}
          </Link>
        ))}
      </div>
    </>
  );
}
