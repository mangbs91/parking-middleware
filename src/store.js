import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentFolder = path.dirname(currentFile);
const dataFolder = path.resolve(currentFolder, "../data");
const databaseFile = path.join(dataFolder, "guest-passes.json");
const maxValidationHistory = 250;

function createEmptyDatabase() {
  return {
    guestPasses: [],
    validationRuns: [],
  };
}

function cleanValidationRun(run) {
  return {
    id: run.id,
    plate_no: run.plate_no,
    entry_date_time: run.entry_date_time,
    action: run.action,
    status: run.status,
    message: run.message,
    created_at: run.created_at,
  };
}

async function ensureDatabaseFileExists() {
  await fs.mkdir(dataFolder, {
    recursive: true,
  });

  try {
    await fs.access(databaseFile);
  } catch {
    const emptyDatabase = createEmptyDatabase();
    await fs.writeFile(databaseFile, JSON.stringify(emptyDatabase, null, 2));
  }
}

async function readDatabase() {
  await ensureDatabaseFileExists();

  const rawText = await fs.readFile(databaseFile, "utf8");
  const database = JSON.parse(rawText);

  database.guestPasses ||= [];
  database.validationRuns ||= [];

  return database;
}

async function writeDatabase(database) {
  await ensureDatabaseFileExists();

  const recentRuns = database.validationRuns.slice(-maxValidationHistory);
  database.validationRuns = recentRuns.map(cleanValidationRun);

  await fs.writeFile(databaseFile, JSON.stringify(database, null, 2));
}

export function normalizePlate(plateNo) {
  return String(plateNo || "")
    .toUpperCase()
    .replace(/\s+/g, "");
}

function createGuestPass(input, plateNo, now) {
  return {
    id: input.id || `GP-${Date.now()}`,
    plate_no: plateNo,
    guest_name: input.guest_name || "",
    valid_from: input.valid_from,
    valid_until: input.valid_until,
    callback_url: input.callback_url || "",
    status: "active",
    created_at: input.created_at || now,
    updated_at: now,
  };
}

function isActiveGuestPassForPlate(guestPass, plateNo) {
  const samePlate = guestPass.plate_no === plateNo;
  const isActive = guestPass.status === "active";

  return samePlate && isActive;
}

export async function upsertGuestPass(input) {
  const database = await readDatabase();
  const plateNo = normalizePlate(input.plate_no);
  const now = new Date().toISOString();
  const newGuestPass = createGuestPass(input, plateNo, now);

  const existingIndex = database.guestPasses.findIndex((guestPass) => {
    return isActiveGuestPassForPlate(guestPass, plateNo);
  });

  if (existingIndex >= 0) {
    const existingGuestPass = database.guestPasses[existingIndex];

    database.guestPasses[existingIndex] = {
      ...existingGuestPass,
      ...newGuestPass,
      id: existingGuestPass.id,
      created_at: existingGuestPass.created_at,
    };

    await writeDatabase(database);
    return database.guestPasses[existingIndex];
  }

  database.guestPasses.push(newGuestPass);

  await writeDatabase(database);
  return newGuestPass;
}

export async function listGuestPasses() {
  const database = await readDatabase();
  return database.guestPasses;
}

function isWithinValidPeriod(guestPass, eventDate) {
  const validFrom = new Date(guestPass.valid_from);
  const validUntil = new Date(guestPass.valid_until);

  return eventDate >= validFrom && eventDate <= validUntil;
}

export async function listActiveGuestPasses(eventTime = new Date()) {
  const database = await readDatabase();
  const eventDate = new Date(eventTime);

  return database.guestPasses.filter((guestPass) => {
    const isActive = guestPass.status === "active";

    return isActive && isWithinValidPeriod(guestPass, eventDate);
  });
}

export async function cancelGuestPass(plateNo) {
  const database = await readDatabase();
  const normalizedPlate = normalizePlate(plateNo);
  const now = new Date().toISOString();
  let cancelledGuestPass = null;

  database.guestPasses = database.guestPasses.map((guestPass) => {
    if (!isActiveGuestPassForPlate(guestPass, normalizedPlate)) {
      return guestPass;
    }

    cancelledGuestPass = {
      ...guestPass,
      status: "cancelled",
      updated_at: now,
    };

    return cancelledGuestPass;
  });

  await writeDatabase(database);
  return cancelledGuestPass;
}

export async function findActiveGuestPass(plateNo, eventTime = new Date()) {
  const database = await readDatabase();
  const normalizedPlate = normalizePlate(plateNo);
  const eventDate = new Date(eventTime);

  return database.guestPasses.find((guestPass) => {
    const samePlate = guestPass.plate_no === normalizedPlate;
    const isActive = guestPass.status === "active";

    return samePlate && isActive && isWithinValidPeriod(guestPass, eventDate);
  });
}

export async function hasSuccessfulValidationRun(plateNo, entryDateTime) {
  const database = await readDatabase();
  const normalizedPlate = normalizePlate(plateNo);

  return database.validationRuns.some((run) => {
    const samePlate = run.plate_no === normalizedPlate;
    const sameEntryTime = run.entry_date_time === entryDateTime;
    const isSuccess = run.status === "success";

    return samePlate && sameEntryTime && isSuccess;
  });
}

export async function recordValidationRun(input) {
  const database = await readDatabase();

  const validationRun = {
    id: `VR-${Date.now()}`,
    plate_no: normalizePlate(input.plate_no),
    entry_date_time: input.entry_date_time || null,
    action: input.action || "giveFreeParking",
    status: input.status,
    message: input.message || "",
    created_at: new Date().toISOString(),
  };

  database.validationRuns.push(validationRun);
  database.validationRuns = database.validationRuns.slice(-maxValidationHistory);

  await writeDatabase(database);
  return validationRun;
}

export async function listValidationRuns() {
  const database = await readDatabase();
  return [...database.validationRuns].reverse();
}

export async function compactStore() {
  const database = await readDatabase();
  await writeDatabase(database);
}
