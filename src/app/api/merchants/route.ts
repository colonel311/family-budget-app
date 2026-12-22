import { NextResponse } from "next/server";
import { merchantBreakdownYtd } from "@/lib/ledger";
import { referenceAsOfDate } from "@/lib/reference-date";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const asOf = url.searchParams.get("asOf") ?? referenceAsOfDate();
  const year = Number(url.searchParams.get("year") ?? asOf.slice(0, 4));
  const bucket = url.searchParams.get("bucket");
  if (!bucket) {
    return NextResponse.json({ error: "bucket required" }, { status: 400 });
  }
  const data = merchantBreakdownYtd(year, bucket, asOf);
  return NextResponse.json(data);
}