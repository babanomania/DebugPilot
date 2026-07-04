import { NextResponse } from "next/server";
import { redeemMagicLink } from "@/lib/auth";

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token");
  const email = token ? await redeemMagicLink(token) : null;

  const redirectTo = email ? "/" : "/login?error=invalid_or_expired";
  return NextResponse.redirect(new URL(redirectTo, request.url));
}
