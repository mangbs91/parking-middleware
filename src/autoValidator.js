import { config } from "./config.js";
import { findLprData, giveFreeParking } from "./validatorClient.js";
import { listActiveGuestPasses, recordValidationRun } from "./store.js";

let timer = null;
let running = false;
let lastRunAt = null;
let lastSummary = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createEmptySummary() {
  return {
    checked: 0,
    validated: 0,
    already_free: 0,
    not_found: 0,
    inactive: 0,
    failed: 0,
    batch_size: config.autoValidateBatchSize,
    batches: 0,
    results: [],
  };
}

function isActiveParkingRecord(record) {
  const hasEntryTime = Boolean(record?.EntryDateTime);
  const hasExitTime = Boolean(record?.ExitDateTime);

  return hasEntryTime && !hasExitTime;
}

function isAlreadyFree(record) {
  const isFreeParking = record.Validation === "Free Parking";
  const paymentAmount = Number(record.Payment || 0);

  return isFreeParking && paymentAmount === 0;
}

function addResult(summary, result) {
  summary.results.push(result);
}

async function saveValidationHistory(guestPass, parkingRecord, validatorResponse) {
  const isSuccess = validatorResponse.Result === "Successful";

  await recordValidationRun({
    plate_no: guestPass.plate_no,
    entry_date_time: parkingRecord.EntryDateTime,
    status: isSuccess ? "success" : "failed",
    action: "giveFreeParking",
    message: validatorResponse.Result,
    validator_result: validatorResponse,
  });
}

async function validateOneGuestPass(guestPass, summary) {
  summary.checked += 1;

  try {
    const lprResponse = await findLprData(guestPass.plate_no);
    const parkingRecord = lprResponse.Payload?.[0];

    if (lprResponse.Result !== "Successful" || !parkingRecord) {
      summary.not_found += 1;
      addResult(summary, {
        plate_no: guestPass.plate_no,
        status: "not_found",
      });
      return;
    }

    if (!isActiveParkingRecord(parkingRecord)) {
      summary.inactive += 1;
      addResult(summary, {
        plate_no: guestPass.plate_no,
        status: "inactive",
        entry_date_time: parkingRecord.EntryDateTime,
      });
      return;
    }

    if (isAlreadyFree(parkingRecord)) {
      summary.already_free += 1;
      addResult(summary, {
        plate_no: guestPass.plate_no,
        status: "already_free",
        entry_date_time: parkingRecord.EntryDateTime,
      });
      return;
    }

    const validatorResponse = await giveFreeParking({
      plateNo: guestPass.plate_no,
      entryDateTime: parkingRecord.EntryDateTime,
    });

    await saveValidationHistory(guestPass, parkingRecord, validatorResponse);

    if (validatorResponse.Result === "Successful") {
      summary.validated += 1;
      addResult(summary, {
        plate_no: guestPass.plate_no,
        status: "validated",
        entry_date_time: parkingRecord.EntryDateTime,
      });
      return;
    }

    summary.failed += 1;
    addResult(summary, {
      plate_no: guestPass.plate_no,
      status: "failed",
      entry_date_time: parkingRecord.EntryDateTime,
      validator_result: validatorResponse.Result,
    });
  } catch (error) {
    summary.failed += 1;
    addResult(summary, {
      plate_no: guestPass.plate_no,
      status: "error",
      error: error.message,
    });
  }
}

async function processOneBatch(batch, summary) {
  summary.batches += 1;

  for (const guestPass of batch) {
    await validateOneGuestPass(guestPass, summary);
  }
}

async function processAllBatches(guestPasses, summary) {
  const batchSize = Math.max(1, config.autoValidateBatchSize);

  for (let start = 0; start < guestPasses.length; start += batchSize) {
    const batch = guestPasses.slice(start, start + batchSize);
    const hasMoreBatches = start + batchSize < guestPasses.length;

    await processOneBatch(batch, summary);

    if (hasMoreBatches && config.autoValidateBatchDelayMs > 0) {
      await sleep(config.autoValidateBatchDelayMs);
    }
  }
}

export async function runAutoValidationOnce() {
  if (running) {
    return {
      skipped: true,
      reason: "Previous auto validation run still active",
    };
  }

  running = true;

  try {
    const summary = createEmptySummary();
    const activeGuestPasses = await listActiveGuestPasses();

    await processAllBatches(activeGuestPasses, summary);

    lastRunAt = new Date().toISOString();
    lastSummary = summary;

    return summary;
  } finally {
    running = false;
  }
}

export function getAutoValidatorStatus() {
  return {
    enabled: config.autoValidateEnabled,
    running,
    interval_ms: config.autoValidateIntervalMs,
    batch_size: config.autoValidateBatchSize,
    batch_delay_ms: config.autoValidateBatchDelayMs,
    last_run_at: lastRunAt,
    last_summary: lastSummary,
  };
}

function writeSummaryLog(summary) {
  console.log(
    `Auto validation checked=${summary.checked} batches=${summary.batches} batch_size=${summary.batch_size} validated=${summary.validated} already_free=${summary.already_free} not_found=${summary.not_found} failed=${summary.failed}`,
  );
}

export function startAutoValidator() {
  if (!config.autoValidateEnabled) {
    console.log("Auto validation disabled.");
    return null;
  }

  if (timer) {
    return timer;
  }

  console.log(`Auto validation enabled. Interval: ${config.autoValidateIntervalMs}ms`);

  timer = setInterval(async () => {
    const summary = await runAutoValidationOnce();

    if (!summary.skipped) {
      writeSummaryLog(summary);
    }
  }, config.autoValidateIntervalMs);

  timer.unref?.();

  return timer;
}
