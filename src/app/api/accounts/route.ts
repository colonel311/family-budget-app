import { NextResponse } from "next/server";
import { getAccounts } from "@/lib/accounts";

export async function GET() {
  return NextResponse.json({ accounts: getAccounts() });
}