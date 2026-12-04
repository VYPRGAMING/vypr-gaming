import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const valid = request.cookies.get("vypr_recovery")?.value === "1";
  return NextResponse.json(
    { valid },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Vary": "Cookie",
      },
    }
  );
}

export async function DELETE() {
  const response = NextResponse.json({ cleared: true });
  response.cookies.set("vypr_recovery", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
