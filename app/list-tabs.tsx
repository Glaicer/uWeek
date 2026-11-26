"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { TaskList } from "../src/planner";
import { createList, deleteList, moveList, renameList } from "./actions";
import { startDrag } from "./drag";
import { EditIcon, CogIcon, PlusIcon } from "./icons";
import { useSave, TitleInput } from "./shared";
import styles from "./week.module.css";

export const tabId = (list: TaskList) => `list-${list.id}`;

export function ListTabs({
  lists,
  selected,
  countOf,
  onSelect,
  onListsChange,
  onDeleted,
}: {
  lists: TaskList[];
  selected: TaskList;
  countOf: (list: TaskList) => number;
  onSelect: (list: TaskList) => void;
  onListsChange: (lists: TaskList[]) => void;
  onDeleted: (list: TaskList) => void;
}) {
  const tablist = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const [managing, setManaging] = useState(false);
  const [editing, setEditing] = useState<TaskList | "new" | null>(null);
  const [deleting, setDeleting] = useState<TaskList | null>(null);
  const [title, setTitle] = useState("");
  const [refocus, setRefocus] = useState(0);
  const [busy, setBusy] = useState(false);
  const { save, alert } = useSave();
  const refocusTab = () => setRefocus((n) => n + 1);
  const index = lists.indexOf(selected);
  const count = deleting ? countOf(deleting) : 0;

  useEffect(() => {
    if (refocus)
      tablist.current
        ?.querySelector<HTMLElement>('[aria-selected="true"]')
        ?.focus();
  }, [refocus]);

  async function change(work: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    const saved = await save(work);
    setBusy(false);
    return saved;
  }

  function startEditing(target: TaskList | "new") {
    setTitle(target === "new" ? "" : target.title);
    setEditing(target);
  }

  function stopEditing() {
    setEditing(null);
    refocusTab();
  }

  async function submit() {
    if (!editing || busy) return;
    const text = title.trim();
    if (!text || (editing !== "new" && text === editing.title))
      return stopEditing();
    const saved = await change(async () => {
      if (editing === "new") {
        const list = await createList(text);
        onListsChange([...lists, list]);
        onSelect(list);
      } else {
        const list = await renameList(editing.id, text);
        onListsChange(lists.map((l) => (l.id === list.id ? list : l)));
      }
    });
    if (saved) stopEditing();
  }

  function askToDelete(list: TaskList) {
    setDeleting(list);
    confirm.current?.showModal();
  }

  function reorder(list: TaskList, index: number) {
    const rest = lists.filter((l) => l !== list);
    onListsChange([...rest.slice(0, index), list, ...rest.slice(index)]);
    change(async () => {
      try {
        await moveList(list.id, index);
      } catch (error) {
        onListsChange(lists);
        throw error;
      }
    });
  }

  async function remove() {
    confirm.current?.close();
    if (!deleting) return;
    await change(async () => {
      await deleteList(deleting.id);
      onDeleted(deleting);
    });
    refocusTab();
  }

  function onTabKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = lists[Math.min(Math.max(index + step, 0), lists.length - 1)];
    onSelect(next);
    document.getElementById(tabId(next))?.focus();
  }

  const input = (label: string) => (
    <TitleInput
      key={label}
      label={label}
      className={`${styles.tab} ${styles.tabInput}`}
      value={title}
      onChange={setTitle}
      onSubmit={submit}
      onCancel={stopEditing}
    />
  );

  return (
    <div className={styles.tabBar}>
      <div
        className={`${styles.tabs} ${managing ? styles.managing : ""}`}
        ref={tablist}
        data-zone="lists"
        role="tablist"
        aria-label="Lists"
      >
        {lists.map((list) =>
          editing === list ? (
            input("List name")
          ) : (
            <span
              key={list.id}
              className={styles.tabItem}
              role="presentation"
              data-item={list.id}
              onPointerDown={(event) =>
                !busy &&
                startDrag(event, {
                  zone: "lists",
                  axis: "x",
                  ghost: styles.ghost,
                  onDrop: (_, index) => reorder(list, index),
                })
              }
            >
              <button
                className={styles.tab}
                id={tabId(list)}
                type="button"
                role="tab"
                title={list.title}
                aria-selected={list === selected}
                tabIndex={list === selected ? 0 : -1}
                disabled={busy}
                onClick={() => onSelect(list)}
                onKeyDown={onTabKeyDown}
              >
                {list.title}
              </button>
              {managing && (
                <>
                  <button
                    className={styles.action}
                    type="button"
                    aria-label={`Rename ${list.title}`}
                    disabled={busy}
                    onClick={() => startEditing(list)}
                  >
                    <EditIcon />
                  </button>
                  {lists.length > 1 && (
                    <button
                      className={`${styles.action} ${styles.remove}`}
                      type="button"
                      aria-label={`Delete ${list.title}`}
                      disabled={busy}
                      onClick={() => askToDelete(list)}
                    >
                      ×
                    </button>
                  )}
                </>
              )}
            </span>
          ),
        )}
        {editing === "new" && input("New list")}
      </div>
      <button
        className={styles.listTool}
        type="button"
        aria-label="New list"
        title="New list"
        disabled={busy}
        onClick={() => startEditing("new")}
      >
        <PlusIcon />
      </button>
      {alert}
      <button
        className={`${styles.listTool} ${styles.manage}`}
        type="button"
        aria-label="Edit lists"
        title="Edit lists"
        aria-pressed={managing}
        onClick={() => setManaging(!managing)}
      >
        <CogIcon />
      </button>
      <dialog
        className={styles.confirm}
        ref={confirm}
        aria-labelledby="delete-list"
        onClose={refocusTab}
      >
        <p id="delete-list">
          Delete “{deleting?.title}”
          {count > 0 && ` and its ${count} ${count === 1 ? "task" : "tasks"}`}?
        </p>
        <div className={styles.confirmActions}>
          <button
            className={styles.tool}
            type="button"
            autoFocus
            onClick={() => confirm.current?.close()}
          >
            Cancel
          </button>
          <button
            className={`${styles.tool} ${styles.destructive}`}
            type="button"
            onClick={remove}
          >
            Delete
          </button>
        </div>
      </dialog>
    </div>
  );
}
