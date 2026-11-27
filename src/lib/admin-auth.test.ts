import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/db", () => ({ db: { getAdminPasswordHash: vi.fn() } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.get,
    set: mocks.set,
    delete: mocks.delete,
  }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { ADMIN_COOKIE, isAdminAuthed, setAdminCookie } from "@/lib/admin-auth";

describe("admin session cookies", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("creates an HTTP-only secure cookie with a signed, expiring token", async () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "test-session-secret");
    vi.stubEnv("NODE_ENV", "production");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    await setAdminCookie();

    const [name, value, options] = mocks.set.mock.calls[0];
    expect(name).toBe(ADMIN_COOKIE);
    expect(value).toMatch(/^\d+\.[a-f0-9]{64}$/);
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 12 * 60 * 60,
    });

    mocks.get.mockReturnValue({ value });
    expect(await isAdminAuthed()).toBe(true);

    vi.setSystemTime(new Date("2026-01-01T12:00:01.000Z"));
    expect(await isAdminAuthed()).toBe(false);
  });

  it("rejects a token with an invalid signature", async () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "test-session-secret");
    const expiresAt = Math.floor(Date.now() / 1000) + 60;
    mocks.get.mockReturnValue({ value: `${expiresAt}.${"0".repeat(64)}` });

    expect(await isAdminAuthed()).toBe(false);
  });
});
