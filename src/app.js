import express from "express";
import { config } from "./config.js";
import { getAutoValidatorStatus, runAutoValidationOnce } from "./autoValidator.js";
import {
  cancelGuestPass,
  listGuestPasses,
  listValidationRuns,
  upsertGuestPass,
} from "./store.js";

export const app = express();

app.use(express.json());
app.use(express.static("public"));

function sendBadRequest(res, message) {
  return res.status(400).json({
    ok: false,
    error: message,
  });
}

function sendNotFound(res, message) {
  return res.status(404).json({
    ok: false,
    error: message,
  });
}

function getMissingFields(body, requiredFields) {
  return requiredFields.filter((field) => !body[field]);
}

function requireApiKey(req, res, next) {
  if (!config.apiKey) {
    next();
    return;
  }

  const providedKey = req.header("x-api-key");

  if (providedKey !== config.apiKey) {
    res.status(401).json({
      ok: false,
      error: "Invalid API key",
    });
    return;
  }

  next();
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "parking-guest-pass-middleware",
    validator_base_url: config.validatorBaseUrl,
  });
});

app.use(requireApiKey);

app.post("/api/guest-pass", async (req, res, next) => {
  try {
    const requiredFields = ["plate_no", "valid_from", "valid_until"];
    const missingFields = getMissingFields(req.body, requiredFields);

    if (missingFields.length > 0) {
      return sendBadRequest(res, `Missing fields: ${missingFields.join(", ")}`);
    }

    const guestPass = await upsertGuestPass(req.body);

    res.status(201).json({
      ok: true,
      guest_pass: guestPass,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/guest-pass", async (_req, res, next) => {
  try {
    const guestPasses = await listGuestPasses();

    res.json({
      ok: true,
      guest_passes: guestPasses,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/guest-pass/:plate_no/cancel", async (req, res, next) => {
  try {
    const cancelledGuestPass = await cancelGuestPass(req.params.plate_no);

    if (!cancelledGuestPass) {
      return sendNotFound(res, "Active guest pass not found");
    }

    res.json({
      ok: true,
      guest_pass: cancelledGuestPass,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/validation-history", async (_req, res, next) => {
  try {
    const validationRuns = await listValidationRuns();

    res.json({
      ok: true,
      validation_runs: validationRuns,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/monitoring", (_req, res) => {
  res.json({
    ok: true,
    middleware: "online",
    validator_base_url: config.validatorBaseUrl,
    auto_validator: getAutoValidatorStatus(),
  });
});

app.post("/api/auto-validate/run", async (_req, res, next) => {
  try {
    const summary = await runAutoValidationOnce();

    res.json({
      ok: true,
      summary,
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);

  res.status(500).json({
    ok: false,
    error: error.message,
  });
});
