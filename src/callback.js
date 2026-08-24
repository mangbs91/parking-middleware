export async function sendCallback(callbackUrl, payload) {
  if (!callbackUrl) {
    return { skipped: true };
  }

  try {
    const response = await fetch(callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    return {
      skipped: false,
      ok: response.ok,
      status: response.status,
      body: await response.text(),
    };
  } catch (error) {
    return {
      skipped: false,
      ok: false,
      error: error.message,
    };
  }
}
