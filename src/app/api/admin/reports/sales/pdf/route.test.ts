import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({
  isAdminAuthed: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    listSalesReportOrders: vi.fn().mockResolvedValue([]),
    listSalesReportRefunds: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/lib/sales-report-pdf", () => ({
  createSalesReportPdf: vi.fn().mockReturnValue(new Uint8Array([37, 80, 68, 70, 45])),
}));

import { isAdminAuthed } from "@/lib/admin-auth";
import { GET } from "./route";

describe("sales report PDF route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns unauthorized for unauthenticated API requests", async () => {
    vi.mocked(isAdminAuthed).mockResolvedValue(false);
    const response = await GET(new Request("http://localhost/api/admin/reports/sales/pdf", {
      headers: { accept: "application/json" },
    }));
    expect(response.status).toBe(401);
  });

  it("redirects browser navigation to admin login", async () => {
    vi.mocked(isAdminAuthed).mockResolvedValue(false);
    const response = await GET(new Request("http://localhost/api/admin/reports/sales/pdf", {
      headers: { accept: "text/html" },
    }));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/admin/login");
  });

  it("returns application/pdf for authenticated requests", async () => {
    vi.mocked(isAdminAuthed).mockResolvedValue(true);
    const response = await GET(new Request("http://localhost/api/admin/reports/sales/pdf"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain(".pdf");
    expect(response.headers.get("content-length")).toBe("5");
  });
});
