import { NextResponse, type NextRequest } from "next/server";

/**
 * What the phone shares is normally caught by the service worker before it gets here. If the worker is not
 * running yet, the file cannot be kept, and the person is taken to the screen that explains how to send it by hand.
 */
export function POST(request: NextRequest) {
  return NextResponse.redirect(new URL("/compartilhar?aviso=nao-recebido", request.url), 303);
}
