import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function hasValidSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/gif") return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
  if (type === "image/webp") return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return false;
}

export async function POST(request: Request) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Product image storage is not configured." }, { status: 503 });
  }

  const formData = await request.formData();
  const files = formData.getAll("files").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length === 0) return NextResponse.json({ error: "Choose at least one image." }, { status: 400 });

  const results: Array<{ name: string; ok: boolean; url?: string; error?: string }> = [];

  for (const file of files) {
    if (!ALLOWED_TYPES.has(file.type)) {
      results.push({ name: file.name, ok: false, error: "Use JPEG, JPG, PNG, WebP, or GIF." });
      continue;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      results.push({ name: file.name, ok: false, error: "Image must be 5 MB or smaller." });
      continue;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidSignature(file.type, bytes)) {
      results.push({ name: file.name, ok: false, error: "The file contents do not match its image type." });
      continue;
    }
    const id = randomUUID();
    try {
      await db.saveProductImage(id, file.type, bytes);
    } catch (error) {
      console.error(
        "Product image storage failed:",
        error instanceof Error ? error.name : "Unknown error",
      );
      return NextResponse.json({ error: "Image storage is unavailable. Try again later." }, { status: 503 });
    }
    results.push({ name: file.name, ok: true, url: `/api/products/images/${id}` });
  }
  return NextResponse.json({ results });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (
    !body ||
    typeof body !== "object" ||
    !("url" in body) ||
    typeof body.url !== "string" ||
    !body.url.startsWith("/api/products/images/")
  ) {
    return NextResponse.json({ error: "Invalid image path." }, { status: 400 });
  }

  const imageId = body.url.slice("/api/products/images/".length);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imageId)) {
    return NextResponse.json({ error: "Invalid image path." }, { status: 400 });
  }
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Product image storage is not configured." }, { status: 503 });
  }

  try {
    if (!(await db.deleteProductImage(imageId))) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }
  } catch (error) {
    console.error(
      "Product image deletion failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "Image storage is unavailable. Try again later." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
