const RETRY_DELAY_MS = 500;
const FALLBACK_PAGE = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>เชื่อมต่อ WardFlow ไม่สำเร็จ</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
      background: #f5f8fb; color: #162738; font: 1rem/1.6 system-ui, sans-serif; }
    main { max-width: 28rem; padding: 2rem; }
    h1 { font-size: 1.5rem; line-height: 1.4; }
    a { display: inline-block; padding: .65rem 1.15rem; border-radius: .65rem;
      background: #0c5da9; color: white; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <h1>เชื่อมต่อ WardFlow ไม่สำเร็จ</h1>
    <p>ตรวจสอบการเชื่อมต่อ แล้วลองโหลดหน้านี้อีกครั้ง</p>
    <a href="">ลองอีกครั้ง</a>
  </main>
</body>
</html>`;

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate" || request.destination !== "document") {
    return;
  }

  const url = new URL(request.url);
  // OAuth callbacks can consume one-time credentials even when the response is lost.
  if (url.origin !== self.location.origin || /^\/(?:api|auth|_next)(?:\/|$)/.test(url.pathname)) {
    return;
  }

  event.respondWith(loadPage(request));
});

async function loadPage(request) {
  try {
    return await fetch(request);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }

  try {
    return await fetch(request);
  } catch {
    return new Response(FALLBACK_PAGE, {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "Referrer-Policy": "no-referrer",
      },
    });
  }
}
