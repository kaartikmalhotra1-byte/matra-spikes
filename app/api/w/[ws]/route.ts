import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const workspace = await db.workspaces.get(ws);
  if (!workspace) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ workspace });
}
