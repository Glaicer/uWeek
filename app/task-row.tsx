"use client";

import {
  startTransition,
  useContext,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { localDate } from "../src/calendar";
import type { Placement } from "../src/model";
import type { Scope, Task } from "../src/planner";
import { deleteTask, updateTask } from "./actions";
import { startDrag } from "./drag";
import { EditIcon, DetailsIcon, RepeatIcon } from "./icons";
import { dayMonth, useSave, TitleInput, colorName, Mover } from "./shared";
import styles from "./week.module.css";

export interface Draft {
  id: string;
  placement: Placement;
  title: string;
  failed: boolean;
}

export function NewTask({
  onSave,
  onClose,
}: {
  onSave: (title: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  function submit(reopen: boolean) {
    const text = title.trim();
    if (text) {
      onSave(text);
      setTitle("");
    }
    if (!text || !reopen) onClose();
  }
  return (
    <div className={styles.row}>
      <TitleInput
        label="New task"
        value={title}
        onChange={setTitle}
        onSubmit={submit}
        onCancel={onClose}
      />
    </div>
  );
}

export function DraftRow({
  draft,
  onRetry,
  onDiscard,
}: {
  draft: Draft;
  onRetry: (draft: Draft) => void;
  onDiscard: (draft: Draft) => void;
}) {
  return (
    <div className={`${styles.row} ${styles.draft}`}>
      <span className={styles.name}>{draft.title}</span>
      {draft.failed && (
        <span className={styles.error} role="alert">
          Couldn&apos;t save.{" "}
          <button
            className={styles.retry}
            type="button"
            onClick={() => onRetry(draft)}
          >
            Try again
          </button>
        </span>
      )}
      {draft.failed && (
        <button
          className={styles.action}
          type="button"
          aria-label={`Discard ${draft.title}`}
          onClick={() => onDiscard(draft)}
        >
          ×
        </button>
      )}
    </div>
  );
}

export type AskScope = (
  action: "Change" | "Delete",
  title: string,
) => Promise<Scope | null>;

export function useScopeQuestion(): [AskScope, ReactNode] {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<((scope: Scope | null) => void) | null>(null);
  const [question, setQuestion] = useState<{
    action: "Change" | "Delete";
    title: string;
  }>();
  const ask: AskScope = (action, title) =>
    new Promise((resolve) => {
      answer.current = resolve;
      setQuestion({ action, title });
      dialog.current?.showModal();
    });
  function reply(scope: Scope | null) {
    const resolve = answer.current;
    answer.current = null;
    dialog.current?.close();
    resolve?.(scope);
  }
  return [
    ask,
    <dialog
      key="scope"
      className={styles.confirm}
      ref={dialog}
      aria-labelledby={id}
      onClose={() => reply(null)}
    >
      <p id={id}>
        {question?.action} “{question?.title}”: only this task or this and the
        following ones?
      </p>
      <div className={styles.confirmActions}>
        <button
          className={styles.tool}
          type="button"
          onClick={() => reply(null)}
        >
          Cancel
        </button>
        <button
          className={styles.tool}
          type="button"
          autoFocus
          onClick={() => reply("this")}
        >
          This task
        </button>
        <button
          className={`${styles.tool} ${question?.action === "Delete" ? styles.destructive : styles.primary}`}
          type="button"
          onClick={() => reply("following")}
        >
          This and following
        </button>
      </div>
    </dialog>,
  ];
}

export async function removeTask(
  task: Task,
  askScope: AskScope,
  run: (action: () => Promise<void>) => Promise<unknown>,
  {
    onReload,
    onDeleted,
  }: { onReload: () => Promise<void>; onDeleted: (id: string) => void },
) {
  const scope = task.recurrence ? await askScope("Delete", task.title) : "this";
  if (!scope) return;
  await run(async () => {
    await deleteTask(task.id, scope);
    if (scope === "following") await onReload();
    else onDeleted(task.id);
  });
}

function useFocusVisit(
  button: RefObject<HTMLButtonElement | null>,
  focusVisit: number | undefined,
) {
  useEffect(() => {
    if (focusVisit === undefined) return;
    button.current?.focus({ preventScroll: true });
    button.current?.scrollIntoView({ block: "center" });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = button.current?.parentElement?.animate(
      [{ backgroundColor: "#dcefe1" }, { backgroundColor: "transparent" }],
      { duration: 650, easing: "ease-out" },
    );
    return () => animation?.cancel();
  }, [button, focusVisit]);
}

function missedFrom(task: Task): string | undefined {
  return task.recurrence &&
    "date" in task &&
    task.recurrence.occurrence !== task.date
    ? `from ${dayMonth.format(localDate(task.recurrence.occurrence))}`
    : undefined;
}

function descriptionOf(
  task: Task,
  detailed: boolean,
  missed: string | undefined,
): string | undefined {
  return (
    [
      task.color && colorName(task.color),
      detailed && "Has details",
      task.recurrence && "Repeats",
      missed,
    ]
      .filter(Boolean)
      .join(", ") || undefined
  );
}

export function TaskRow({
  task,
  focusVisit,
  onChanged,
  onDeleted,
  onReload,
  onEdit,
  askScope,
}: {
  task: Task;
  focusVisit?: number;
  onChanged: (task: Task) => void;
  onDeleted: (id: string) => void;
  onReload: () => Promise<void>;
  onEdit: () => void;
  askScope: AskScope;
}) {
  const moverRef = useContext(Mover);
  const button = useRef<HTMLButtonElement>(null);
  useFocusVisit(button, focusVisit);
  const [completed, setCompleted] = useOptimistic(task.completed);
  const { save, alert } = useSave();
  const detailed = task.notes !== "" || task.checklist.length > 0;
  const missed = missedFrom(task);
  const remove = () =>
    removeTask(task, askScope, save, { onReload, onDeleted });

  return (
    <div
      className={`${styles.row} ${styles.task} ${styles.tinted} ${completed ? styles.done : ""}`}
      data-color={task.color ?? undefined}
      data-item={task.id}
      onPointerDown={(event) =>
        startDrag(event, {
          zone: "tasks",
          axis: "y",
          ghost: styles.ghost,
          onDrop: (zone, index) =>
            moverRef.current?.(
              task,
              zone.dataset.place!,
              "append" in zone.dataset ? Infinity : index,
            ),
        })
      }
    >
      <button
        ref={button}
        className={styles.name}
        type="button"
        aria-pressed={completed}
        aria-current={focusVisit !== undefined ? "true" : undefined}
        aria-description={descriptionOf(task, detailed, missed)}
        onClick={() =>
          startTransition(async () => {
            setCompleted(!completed);
            await save(async () =>
              onChanged(await updateTask(task.id, { completed: !completed })),
            );
          })
        }
      >
        {detailed && (
          <span className={styles.mark}>
            <DetailsIcon />
          </span>
        )}
        <span className={styles.label}>{task.title}</span>
        {task.recurrence && (
          <span className={`${styles.mark} ${styles.quiet}`} aria-hidden="true">
            <RepeatIcon />
          </span>
        )}
        {missed && (
          <span className={styles.missed} aria-hidden="true">
            ({missed})
          </span>
        )}
      </button>
      {alert}
      <button
        className={styles.action}
        type="button"
        aria-label={`Edit ${task.title}`}
        onClick={onEdit}
      >
        <EditIcon />
      </button>
      <button
        className={styles.action}
        type="button"
        aria-label={`Delete ${task.title}`}
        onClick={remove}
      >
        ×
      </button>
    </div>
  );
}
