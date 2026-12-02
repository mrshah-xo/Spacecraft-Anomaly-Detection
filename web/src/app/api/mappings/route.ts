import { NextResponse } from "next/server";
import { summarizeRegistry } from "@/lib/component-mappings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(summarizeRegistry());
  } catch (error) {
    console.error("[api/mappings] failed to summarize registry", error);
    return NextResponse.json(
      { error: "mapping registry unavailable" },
      { status: 500 },
    );
  }
}
