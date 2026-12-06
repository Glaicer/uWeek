import { afterEach, beforeEach, expect, test, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

async function mailModule() {
  vi.resetModules();
  return import("./mail");
}

beforeEach(() => {
  vi.stubEnv("MAIL_OUTBOX_DIR", "");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("MAIL_FROM", "uWeek <login@example.com>");
  send.mockReset();
  send.mockResolvedValue({ data: { id: "sent" }, error: null });
});

afterEach(() => vi.unstubAllEnvs());

test("a sign-in link goes out through Resend from MAIL_FROM", async () => {
  const { sendSignInLink } = await mailModule();
  const url = "https://uweek.test/sign-in/confirm?token=abc&next=1";

  await sendSignInLink("person@example.com", url, 5);

  expect(send).toHaveBeenCalledOnce();
  const mail = send.mock.calls[0][0];
  expect(mail).toMatchObject({
    from: "uWeek <login@example.com>",
    to: "person@example.com",
    subject: "Sign in to uWeek",
  });
  expect(mail.text).toContain(url);
  expect(mail.text).toContain("expires in 5 minutes");
  expect(mail.html).toContain(
    'href="https://uweek.test/sign-in/confirm?token=abc&amp;next=1"',
  );
});

test("sending without Resend settings fails before calling Resend", async () => {
  vi.stubEnv("RESEND_API_KEY", "");
  const { sendSignInLink } = await mailModule();

  await expect(
    sendSignInLink("person@example.com", "https://uweek.test", 5),
  ).rejects.toThrow("RESEND_API_KEY and MAIL_FROM are required to send mail");
  expect(send).not.toHaveBeenCalled();
});

test("a Resend refusal reaches the caller", async () => {
  send.mockResolvedValue({
    data: null,
    error: { message: "Domain not verified" },
  });
  const { sendSignInLink } = await mailModule();

  await expect(
    sendSignInLink("person@example.com", "https://uweek.test", 5),
  ).rejects.toThrow("Resend: Domain not verified");
});

test("the file outbox refuses to load in production", async () => {
  vi.stubEnv("MAIL_OUTBOX_DIR", "outbox");
  vi.stubEnv("NODE_ENV", "production");

  await expect(mailModule()).rejects.toThrow(
    "MAIL_OUTBOX_DIR is for development and tests only",
  );
});
