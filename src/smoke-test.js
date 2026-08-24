import { app } from "./app.js";

function listen() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.API_KEY || "change-me",
      ...(options.headers || {}),
    },
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

const server = await listen();
const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;

try {
  const health = await request(baseUrl, "/health", { headers: {} });
  const register = await request(baseUrl, "/api/guest-pass", {
    method: "POST",
    body: JSON.stringify({
      plate_no: "TEST123",
      valid_from: "2026-06-23T00:00:00+08:00",
      valid_until: "2026-06-25T23:59:59+08:00",
      guest_name: "TEST",
    }),
  });
  const list = await request(baseUrl, "/api/guest-pass");

  console.log(JSON.stringify({ health, register, listCount: list.body.guest_passes.length }, null, 2));
} finally {
  server.close();
}
