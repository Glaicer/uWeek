import { weekOf } from "../../src/calendar";
import type { TaskColor } from "../../src/model";
import type { Task, TaskList } from "../../src/planner";

const inbox: TaskList = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "Inbox",
};
const ideas: TaskList = {
  id: "00000000-0000-4000-8000-000000000002",
  title: "Ideas",
};

const sample: [place: number | TaskList, title: string, color?: TaskColor][] = [
  [0, "Plan the week"],
  [0, "Morning run", "green"],
  [1, "Dentist at 10:30", "red"],
  [1, "Send the invoice"],
  [2, "Review the budget", "blue"],
  [2, "Call mum"],
  [3, "Morning run", "green"],
  [3, "Team retro"],
  [4, "Ship the release", "purple"],
  [4, "Dinner with friends", "orange"],
  [5, "Farmers market"],
  [5, "Long bike ride", "green"],
  [6, "Meal prep"],
  [6, "Read 30 pages"],
  [inbox, "Book flights for spring"],
  [inbox, "Fix the bike light"],
  [inbox, "Renew passport"],
];

export function demoWeek(today: string) {
  const dates = weekOf(today, 1);
  const tasks = sample.map(([place, title, color], index): Task => {
    const fields = {
      id: `00000000-0000-4000-8000-${String(index + 100).padStart(12, "0")}`,
      title,
      notes: "",
      color: color ?? null,
      checklist: [],
    };
    return typeof place === "number"
      ? { ...fields, completed: dates[place] < today, date: dates[place] }
      : { ...fields, completed: false, listId: place.id };
  });
  return { dates, lists: [inbox, ideas], tasks };
}
