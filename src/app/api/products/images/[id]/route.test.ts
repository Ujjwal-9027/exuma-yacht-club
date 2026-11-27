import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProductImage: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: { getProductImage: mocks.getProductImage },
}));

import { GET } from "@/app/api/products/images/[id]/route";

const imageId = "11111111-1111-4111-8111-111111111111";

describe("public product image route", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("serves persisted image bytes with safe caching and content headers", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    const data = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    mocks.getProductImage.mockResolvedValue({ contentType: "image/png", data });

    const response = await GET(
      new Request(`http://localhost/api/products/images/${imageId}`),
      { params: Promise.resolve({ id: imageId }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(data);
  });

  it("does not query the database for malformed image IDs", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");

    const response = await GET(
      new Request("http://localhost/api/products/images/not-an-id"),
      { params: Promise.resolve({ id: "not-an-id" }) },
    );

    expect(response.status).toBe(404);
    expect(mocks.getProductImage).not.toHaveBeenCalled();
  });

  it("returns not found for unknown image IDs", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    mocks.getProductImage.mockResolvedValue(null);

    const response = await GET(
      new Request(`http://localhost/api/products/images/${imageId}`),
      { params: Promise.resolve({ id: imageId }) },
    );

    expect(response.status).toBe(404);
  });
});
