import { NextResponse } from "next/server";

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function jsonError(
  error: string,
  status = 400
): NextResponse<{ ok: false; error: string }> {
  return NextResponse.json({ ok: false, error }, { status });
}
