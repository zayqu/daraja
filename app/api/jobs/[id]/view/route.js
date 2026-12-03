import { NextResponse } from "next/server";
import { isLikelyBot, queueJobView } from "@/lib/job-views";

// The job page calls this once per browser per job per day (see
// JobViewBeacon). Views are buffered and written in batches (lib/job-views.js)
// so a page view never wakes the database; only published jobs are counted
// when the batch is written, and nothing about the visitor is stored.
export async function POST(request, context) {
  try {
    if (isLikelyBot(request.headers.get("user-agent"))) {
      return new NextResponse(null, { status: 204 });
    }
    const { id } = await context.params;
    queueJobView(String(id || "").slice(0, 64));
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Job view error:", error);
    return new NextResponse(null, { status: 204 });
  }
}
