import { expect, test, type Locator, type Page } from "./fixtures";
import { pinServerClock } from "./clock";
import { signIn } from "./mail";
import { addTasks, touch } from "./planner";

const bands = [
  "09 Mon",
  "10 Tue",
  "11 Wed",
  "12 Thu",
  "13 Fri",
  "14 Today",
  "15 Sun",
  "Someday",
];

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return rect!;
}

test("the current week is a two-page spread with today highlighted", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await pinServerClock(page.context(), "2026-11-14T10:00:00+03:00");
  await signIn(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Week 46");
  await expect(
    page.getByText("9–15 November 2026", { exact: true }),
  ).toBeVisible();
  for (const name of ["Previous week", "Today", "Next week"])
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  for (const name of ["Menu", "New task"])
    await expect(page.getByRole("button", { name })).toBeEnabled();

  await expect(page.getByRole("heading", { level: 2 })).toHaveText(bands);

  const saturday = page.getByRole("heading", { name: "14 Today" });
  await expect(saturday).toHaveAttribute("aria-current", "date");
  await expect(page.locator("[aria-current]:visible")).toHaveCount(1);

  const band = (name: string) =>
    page.getByRole("region", { name, exact: true });
  const pairs = [
    ["09 Mon", "13 Fri"],
    ["10 Tue", "14 Today"],
    ["11 Wed", "15 Sun"],
    ["12 Thu", "Someday"],
  ];
  for (const [left, right] of pairs) {
    const l = await box(band(left));
    const r = await box(band(right));
    expect(r.x).toBeGreaterThan(l.x + l.width / 2);
    expect(r.y).toBe(l.y);
    expect(r.height).toBe(l.height);
  }
});

test("a 1080p window shows the whole week below the header, and a long day scrolls under it with today in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 908 });
  await pinServerClock(page.context(), "2026-11-15T10:00:00+03:00");
  await signIn(page);
  for (const name of ["12 Thu", "Someday"])
    await expect(
      page.getByRole("region", { name, exact: true }),
    ).toBeInViewport({ ratio: 1 });
  const fill = await page.evaluate(() => ({
    scroll: document.documentElement.scrollHeight,
    client: innerHeight,
  }));
  expect(fill.scroll).toBeLessThanOrEqual(fill.client);
  const title = await box(page.getByRole("heading", { level: 1 }));
  const thursday = await box(page.getByRole("region", { name: "12 Thu" }));
  expect(thursday.y + thursday.height).toBeGreaterThan(908 - 120);

  await page.setViewportSize({ width: 1440, height: 900 });
  const today = page.getByRole("region", { name: "15 Today", exact: true });
  const chores = Array.from({ length: 12 }, (_, n) => `Chore ${n + 1}`);
  await addTasks(today, chores);
  await page.reload();
  await expect(
    today.getByRole("button", { name: "Chore 12", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const header = await box(page.locator("header"));
  expect(header.y).toBe(0);
  expect((await box(page.getByRole("heading", { level: 1 }))).y).toBe(title.y);
  const top = await box(today);
  expect(top.y).toBeGreaterThanOrEqual(header.height);
  const gap = 900 - (top.y + top.height + 1);
  expect(gap).toBeGreaterThanOrEqual(8);
  expect(gap).toBeLessThan(9);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  const day = (page: Page, name: string) =>
    page.getByRole("region", { name, exact: true });
  const chip = (page: Page, name: string) =>
    page.getByRole("group", { name: "Days" }).getByRole("button", { name });

  async function swipe(page: Page, dx: number) {
    const cdp = await page.context().newCDPSession(page);
    await touch(
      cdp,
      { x: 195 - dx / 2, y: 500 },
      { x: 195 + dx / 2, y: 510 },
      0,
    );
  }

  test.beforeEach(async ({ page }) => {
    await pinServerClock(page.context(), "2026-11-14T10:00:00+03:00");
    await signIn(page);
  });

  test("a narrow phone has balanced toolbar buttons with arrows at the edges", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    const toolbar = page.getByRole("navigation", { name: "Planner" });
    const strip = await box(page.getByRole("group", { name: "Days" }));
    const bounds = await box(toolbar);
    expect(bounds.x).toBe(strip.x);
    expect(bounds.width).toBe(strip.width);

    const previous = await box(
      toolbar.getByRole("link", { name: "Previous week" }),
    );
    const next = await box(toolbar.getByRole("link", { name: "Next week" }));
    const today = await box(toolbar.getByRole("link", { name: "Today" }));
    expect(previous.x).toBe(bounds.x);
    expect(next.x + next.width).toBeCloseTo(bounds.x + bounds.width, 1);
    expect(previous.width).toBeCloseTo(next.width, 1);
    for (const arrow of [previous, next]) {
      expect(arrow.height).toBeGreaterThanOrEqual(44);
      expect(arrow.width).toBeLessThan(today.width);
    }
    for (const name of ["Go to week", "Search tasks", "Menu"]) {
      const button = await box(
        toolbar.getByRole("button", { name, exact: true }),
      );
      expect(button.width).toBeCloseTo(today.width, 1);
    }

    await toolbar.getByRole("button", { name: "Go to week" }).click();
    await expect(
      page.getByRole("dialog", { name: "Go to week" }),
    ).toBeInViewport({
      ratio: 1,
    });
  });

  test("a user sees only today, taps or swipes to other days and weeks, and adds a task to the day on screen", async ({
    page,
  }) => {
    await expect(day(page, "14 Today")).toBeVisible();
    for (const name of bands.filter((band) => band !== "14 Today"))
      await expect(day(page, name)).toBeHidden();
    await expect(chip(page, "Sat 14")).toHaveAttribute("aria-pressed", "true");

    await chip(page, "Fri 13").click();
    await expect(day(page, "13 Fri")).toBeVisible();
    await expect(day(page, "14 Today")).toBeHidden();
    await page.getByRole("button", { name: "New task" }).click();
    const input = day(page, "13 Fri").getByRole("textbox", {
      name: "New task",
    });
    await input.fill("Pack");
    await input.press("Enter");
    await input.press("Escape");
    await expect(
      day(page, "13 Fri").getByRole("button", { name: "Pack", exact: true }),
    ).toBeVisible();

    await chip(page, "Someday").click();
    await expect(day(page, "Someday")).toBeVisible();
    await chip(page, "Sun 15").click();

    await swipe(page, 160);
    await expect(day(page, "14 Today")).toBeVisible();
    await swipe(page, -160);
    await expect(day(page, "15 Sun")).toBeVisible();
    await swipe(page, -160);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Week 47");
    await expect(day(page, "16 Mon")).toBeVisible();
    await expect(day(page, "17 Tue")).toBeHidden();
    await swipe(page, 160);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Week 46");
    await expect(day(page, "15 Sun")).toBeVisible();
    await expect(day(page, "14 Today")).toBeHidden();
  });

  test("a user drags a task onto a day in the strip and finds it at the end of that day", async ({
    page,
  }) => {
    await chip(page, "Mon 9").click();
    await addTasks(day(page, "09 Mon"), ["Gym"]);
    await chip(page, "Sat 14").click();
    await addTasks(day(page, "14 Today"), ["Milk"]);
    const milk = await box(
      day(page, "14 Today").getByRole("button", { name: "Milk", exact: true }),
    );
    const monday = await box(chip(page, "Mon 9"));
    const cdp = await page.context().newCDPSession(page);
    const moved = page.waitForResponse(
      (response) => response.request().method() === "POST",
    );
    await touch(
      cdp,
      { x: milk.x + 20, y: milk.y + milk.height / 2 },
      { x: monday.x + monday.width / 2, y: monday.y + monday.height / 2 },
      500,
    );
    await moved;
    await expect(
      day(page, "14 Today").getByRole("button", { name: "Milk", exact: true }),
    ).toHaveCount(0);
    await chip(page, "Mon 9").click();
    const titles = day(page, "09 Mon").getByRole("button", {
      name: /^(Gym|Milk)$/,
    });
    await expect(titles).toHaveText(["Gym", "Milk"]);
  });
});

test("the week number follows ISO 8601 across the new year", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await pinServerClock(page.context(), "2027-01-01T10:00:00+03:00");
  await signIn(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Week 53");
  await expect(
    page.getByText("28 December 2026 – 3 January 2027", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "01 Today" })).toBeVisible();
  await page.goto("/?week=2026-10-26");
  await expect(
    page.getByText("26 October – 1 November 2026", { exact: true }),
  ).toBeVisible();
  expect(errors.filter((error) => error.includes("hydrat"))).toEqual([]);
});
