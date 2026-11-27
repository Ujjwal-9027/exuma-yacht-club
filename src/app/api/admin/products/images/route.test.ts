import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteProductImage: vi.fn(),
  isAdminAuthed: vi.fn(),
  saveProductImage: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    deleteProductImage: mocks.deleteProductImage,
    saveProductImage: mocks.saveProductImage,
  },
}));
vi.mock("@/lib/admin-auth", () => ({
  isAdminAuthed: mocks.isAdminAuthed,
}));

import { DELETE, POST } from "@/app/api/admin/products/images/route";

describe("admin product image storage", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("saves accepted image bytes to the database and returns a public image URL", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    mocks.isAdminAuthed.mockResolvedValue(true);
    mocks.saveProductImage.mockResolvedValue(undefined);
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const formData = new FormData();
    formData.append("files", new File([bytes], "cap.png", { type: "image/png" }));

    const response = await POST(
      new Request("http://localhost/api/admin/products/images", {
        method: "POST",
        body: formData,
      }),
    );
    const body = await response.json();
    const id = body.results[0].url.split("/").pop();

    expect(response.status).toBe(200);
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(mocks.saveProductImage).toHaveBeenCalledWith(id, "image/png", bytes);
    expect(body.results[0]).toMatchObject({
      ok: true,
      url: `/api/products/images/${id}`,
    });
  });

  it("returns an error when the database cannot store an image", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    mocks.isAdminAuthed.mockResolvedValue(true);
    mocks.saveProductImage.mockRejectedValue(new Error("private database detail"));
    const formData = new FormData();
    formData.append(
      "files",
      new File([new Uint8Array([0xff, 0xd8])], "cap.jpg", { type: "image/jpeg" }),
    );

    const response = await POST(
      new Request("http://localhost/api/admin/products/images", {
        method: "POST",
        body: formData,
      }),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Image storage is unavailable. Try again later.",
    });
  });

  it("returns not found when a database image does not exist", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    mocks.isAdminAuthed.mockResolvedValue(true);
    mocks.deleteProductImage.mockResolvedValue(false);

    const response = await DELETE(
      new Request("http://localhost/api/admin/products/images", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "/api/products/images/11111111-1111-4111-8111-111111111111",
        }),
      }),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Image not found." });
  });
});
