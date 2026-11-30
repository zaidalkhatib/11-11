import { NextRequest, NextResponse } from "next/server";

const API_BASE = (process.env.ADMIN_API_BASE_URL
  || process.env.NEXT_PUBLIC_API_BASE_URL
  || (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:8081" : "https://11-11-production-1c5d8b46.up.railway.app")
).replace(/\/$/, "");

async function proxy(req: NextRequest, path: string[]) {
  const key = req.headers.get("x-admin-key") || "";
  if (!key.trim()) {
    return NextResponse.json({ code: "ADMIN_UNAUTHORIZED" }, { status: 401 });
  }
  const search = req.nextUrl.search || "";
  const url = `${API_BASE}/api/v1/admin/${path.map(encodeURIComponent).join("/")}${search}`;
  const init: RequestInit = {
    method: req.method,
    headers: {
      "X-Admin-Key": key.trim(),
      Accept: "application/json",
    },
    cache: "no-store",
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    const body = await req.text();
    if (body) {
      init.body = body;
      (init.headers as Record<string, string>)["Content-Type"] = "application/json";
    }
  }
  const upstream = await fetch(url, init);
  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") || "application/json",
      "Cache-Control": "no-store",
    },
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function POST(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
