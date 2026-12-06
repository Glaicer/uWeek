"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import type { SearchPage } from "../src/planner";
import { searchTasks } from "./actions";
import { SearchIcon } from "./icons";
import styles from "./week.module.css";

export function Search({ onSelect }: { onSelect: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const version = useRef(0);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchPage | null>(null);
  const [cursors, setCursors] = useState([0]);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function search(cursors: number[]) {
    const request = ++version.current;
    startTransition(async () => {
      try {
        const found = await searchTasks(query, cursors[cursors.length - 1]);
        if (request !== version.current) return;
        setResult(found);
        setCursors(cursors);
        setError(false);
      } catch {
        if (request === version.current) setError(true);
      }
    });
  }

  function open(id: string) {
    dialog.current?.close();
    if (new URL(window.location.href).searchParams.get("focus") === id)
      onSelect(id);
  }

  return (
    <>
      <button
        className={`${styles.tool} ${styles.searchButton}`}
        type="button"
        aria-label="Search tasks"
        title="Search tasks"
        onClick={() => dialog.current?.showModal()}
      >
        <SearchIcon />
      </button>
      <dialog
        className={`${styles.card} ${styles.search}`}
        ref={dialog}
        aria-label="Search tasks"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.searchHead}>
          <h2>Search tasks</h2>
          <button
            className={styles.tool}
            type="button"
            aria-label="Close search"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <form
          className={styles.searchForm}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (query.trim() && !pending) search([0]);
          }}
        >
          <input
            className={styles.searchInput}
            type="search"
            aria-label="Search tasks"
            placeholder="Title or notes"
            maxLength={500}
            autoFocus
            value={query}
            onChange={(event) => {
              version.current++;
              setQuery(event.target.value);
              setResult(null);
              setError(false);
            }}
          />
          <button
            className={`${styles.tool} ${styles.primary}`}
            disabled={pending || !query.trim()}
          >
            Search
          </button>
        </form>
        {error && <p role="alert">Couldn&apos;t search. Try again.</p>}
        <div aria-live="polite" aria-busy={pending}>
          {pending && <p className={styles.searchStatus}>Searching…</p>}
          {result && (
            <SearchResults
              result={result}
              cursors={cursors}
              pending={pending}
              onPage={search}
              onOpen={open}
            />
          )}
        </div>
      </dialog>
    </>
  );
}

function SearchResults({
  result,
  cursors,
  pending,
  onPage,
  onOpen,
}: {
  result: SearchPage;
  cursors: number[];
  pending: boolean;
  onPage: (cursors: number[]) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {!pending && result.items.length === 0 && (
        <p className={styles.searchStatus}>No tasks found.</p>
      )}
      <ul className={styles.searchResults}>
        {result.items.map((item) => (
          <li key={item.id}>
            <Link
              className={styles.searchResult}
              href={`/?focus=${item.id}`}
              prefetch={false}
              aria-label={item.title}
              onClick={() => onOpen(item.id)}
            >
              <span className={styles.searchResultTitle}>
                {item.title}
                {item.repeats && (
                  <span className={styles.searchStatus}> · Repeats</span>
                )}
              </span>
              {item.notes && (
                <span className={styles.searchNotes}>{item.notes}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {(cursors.length > 1 || result.nextCursor !== null) && (
        <div className={styles.searchPages}>
          <button
            className={styles.tool}
            type="button"
            disabled={pending || cursors.length === 1}
            onClick={() => onPage(cursors.slice(0, -1))}
          >
            Previous results
          </button>
          <span>Page {cursors.length}</span>
          <button
            className={styles.tool}
            type="button"
            disabled={pending || result.nextCursor === null}
            onClick={() => onPage([...cursors, result.nextCursor!])}
          >
            Next results
          </button>
        </div>
      )}
    </>
  );
}
