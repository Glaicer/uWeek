"use client";

import {
  createContext,
  useEffect,
  useEffectEvent,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { localDate } from "../src/calendar";
import type { TaskColor } from "../src/model";
import type { Task } from "../src/planner";
import styles from "./week.module.css";

const dateRange = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });

export const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
});

export function weekRange(week: string[]): string {
  const first = localDate(week[0]);
  const last = localDate(week[6]);
  // why: formatRange spaces the dash differently in Node and browser ICU, which breaks hydration
  if (first.getMonth() === last.getMonth())
    return `${first.getDate()}–${dateRange.format(last)}`;
  if (first.getFullYear() === last.getFullYear())
    return `${dayMonth.format(first)} – ${dateRange.format(last)}`;
  return `${dateRange.format(first)} – ${dateRange.format(last)}`;
}

const saveFailed = "Couldn't save. Try again.";

export function useSave() {
  const [error, setError] = useState(false);
  async function save(work: () => Promise<void>): Promise<boolean> {
    try {
      await work();
      setError(false);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }
  const alert = error ? (
    <span className={styles.error} role="alert">
      {saveFailed}
    </span>
  ) : null;
  return { save, alert };
}

export function TitleInput({
  label,
  className = styles.input,
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  label: string;
  className?: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (reopen: boolean) => void;
  onCancel: () => void;
}) {
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter") onSubmit(true);
    if (event.key === "Escape") onCancel();
  }
  return (
    <input
      className={className}
      aria-label={label}
      value={value}
      autoFocus
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => onSubmit(false)}
    />
  );
}

export const colorName = (color: TaskColor) =>
  color[0].toUpperCase() + color.slice(1);

function shortcutAllowed(event: globalThis.KeyboardEvent): boolean {
  const target = event.target;
  return !(
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    (target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.closest("input, textarea, select"))) ||
    document.querySelector(":popover-open, dialog[open]")
  );
}

// why: like a button, a shortcut shows its control pressed while held and acts on release; event.code keeps letters working in any keyboard layout
export function useShortcut(code: string, action: () => void): boolean {
  const [pressed, setPressed] = useState(false);
  const act = useEffectEvent(action);
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.code !== code || !shortcutAllowed(event)) return;
      event.preventDefault();
      setPressed(true);
    }
    function onKeyUp(event: globalThis.KeyboardEvent) {
      if (event.code !== code || !pressed) return;
      setPressed(false);
      act();
    }
    const release = () => setPressed(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", release);
    };
  }, [code, pressed]);
  return pressed;
}

export const SelectedList = createContext<
  [string | undefined, (id: string) => void]
>([undefined, () => {}]);

export type Move = (task: Task, place: string, index: number) => void;

export const Mover = createContext<RefObject<Move | null>>({ current: null });

export type Landing = "first" | "last" | undefined;

export const LandingDay = createContext<[Landing, (side: Landing) => void]>([
  undefined,
  () => {},
]);
