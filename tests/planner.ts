import { expect, type CDPSession, type Locator } from "./fixtures";

export async function addTasks(place: Locator, names: string[]) {
  await place.getByRole("button", { name: "Add task" }).first().click();
  const input = place.getByRole("textbox", { name: "New task" });
  for (const name of names) {
    await input.fill(name);
    await input.press("Enter");
    await expect(
      place.getByRole("button", { name, exact: true }),
    ).toBeVisible();
  }
  await input.press("Escape");
}

export async function touch(
  cdp: CDPSession,
  from: { x: number; y: number },
  to: { x: number; y: number },
  hold: number,
) {
  const point = (p: { x: number; y: number }) => ({
    touchPoints: [{ x: p.x, y: p.y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    ...point(from),
  });
  await new Promise((resolve) => setTimeout(resolve, hold));
  for (let step = 1; step <= 10; step++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      ...point({
        x: from.x + ((to.x - from.x) * step) / 10,
        y: from.y + ((to.y - from.y) * step) / 10,
      }),
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}
