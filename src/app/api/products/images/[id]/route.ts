import { NextResponse } from "next/server";
import { db } from "@/db";

const IMAGE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!IMAGE_ID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Image storage is unavailable." }, { status: 503 });
  }

  try {
    const image = await db.getProductImage(id);
    if (!image || !ALLOWED_TYPES.has(image.contentType)) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    return new Response(Buffer.from(image.data), {
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        "Content-Type": image.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "Product image retrieval failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "Image storage is unavailable." }, { status: 503 });
  }
}
