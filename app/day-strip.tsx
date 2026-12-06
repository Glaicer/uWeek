import { localDate } from "../src/calendar";
import { ListIcon } from "./icons";
import { weekday } from "./shared";
import styles from "./week.module.css";

export const someday = "someday";

export function DayStrip({
  dates,
  today,
  day,
  listId,
  filled,
  onSelect,
}: {
  dates: string[];
  today: string;
  day: string;
  listId: string;
  filled: boolean[];
  onSelect: (day: string) => void;
}) {
  return (
    <div className={styles.strip} role="group" aria-label="Days">
      {[...dates, someday].map((place, index) => {
        const date = place === someday ? undefined : localDate(place);
        return (
          <button
            key={place}
            className={styles.chip}
            type="button"
            aria-label={
              date ? `${weekday.format(date)} ${date.getDate()}` : "Someday"
            }
            aria-pressed={place === day}
            data-today={place === today || undefined}
            data-zone="tasks"
            data-place={date ? place : listId}
            data-append
            onClick={() => onSelect(place)}
          >
            {date ? (
              <>
                <span className={styles.chipDay}>{weekday.format(date)}</span>
                <span className={styles.chipNumber}>{date.getDate()}</span>
              </>
            ) : (
              <span className={styles.chipNumber}>
                <ListIcon />
              </span>
            )}
            <span
              className={styles.dot}
              data-filled={filled[index] || undefined}
            />
          </button>
        );
      })}
    </div>
  );
}
