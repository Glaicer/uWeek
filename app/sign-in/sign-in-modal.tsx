import { Chewy } from "next/font/google";
import type { ReactNode } from "react";
import { todayIn } from "../../src/calendar";
import { requestTime } from "../clock";
import { KeepAcrossWeeks, Week } from "../week";
import weekStyles from "../week.module.css";
import { demoWeek } from "./demo-week";
import styles from "./sign-in.module.css";

const chewy = Chewy({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-chewy",
});

export async function SignInModal({
  lead,
  delayed = false,
  children,
}: {
  lead: string;
  delayed?: boolean;
  children: ReactNode;
}) {
  const today = todayIn("UTC", await requestTime());
  const demo = demoWeek(today);
  const motion = delayed ? styles.delayed : "";
  return (
    <>
      <div className={`${styles.demo} ${motion}`} inert aria-hidden="true">
        <KeepAcrossWeeks>
          <Week
            today={today}
            dates={demo.dates}
            weekStartsOn={1}
            lists={demo.lists}
            tasks={demo.tasks}
            menu={
              <button className={weekStyles.tool} type="button">
                ⋯
              </button>
            }
          />
        </KeepAcrossWeeks>
      </div>
      <main>
        <dialog
          className={`${styles.dialog} ${motion}`}
          open
          aria-labelledby="sign-in-title"
        >
          <h1
            className={`${styles.title} ${chewy.variable}`}
            id="sign-in-title"
          >
            uWeek
          </h1>
          <p className={styles.lead}>{lead}</p>
          {children}
        </dialog>
      </main>
    </>
  );
}
