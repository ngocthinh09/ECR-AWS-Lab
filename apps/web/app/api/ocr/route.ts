export const runtime = "nodejs";

const MAX_BODY_BYTES = 10 * 1024 * 1024 + 64 * 1024;

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;") || !request.body) {
    return Response.json({ detail: "Upload an image file." }, { status: 415 });
  }

  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return Response.json({ detail: "The image exceeds the 10 MB limit." }, { status: 413 });
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;

      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return Response.json({ detail: "The image exceeds the 10 MB limit." }, { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return Response.json({ detail: "Could not read the uploaded file." }, { status: 400 });
  } finally {
    reader.releaseLock();
  }

  const apiUrl = process.env.OCR_API_URL || "http://127.0.0.1:8000";
  const timeout = AbortSignal.timeout(60_000);

  try {
    const upstream = await fetch(new URL("/v1/ocr/predict", apiUrl), {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: new Uint8Array(Buffer.concat(chunks, size)),
      signal: AbortSignal.any([request.signal, timeout]),
      cache: "no-store",
    });

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    if (timeout.aborted) {
      return Response.json({ detail: "OCR timed out. Try a smaller image." }, { status: 504 });
    }
    return Response.json({ detail: "Could not connect to the OCR server." }, { status: 502 });
  }
}
