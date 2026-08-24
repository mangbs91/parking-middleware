import { config } from "./config.js";

// This file calls the parking vendor API using normal Node.js fetch.

function getValidatorBaseUrl() {
  return config.validatorBaseUrl.replace(/\/$/, "");
}

function createVendorUrl(endpoint, params = {}) {
  const baseUrl = getValidatorBaseUrl();
  const url = new URL(`${baseUrl}/${endpoint}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, value);
    }
  }

  return url;
}

async function callVendorApi(endpoint, params = {}) {
  const url = createVendorUrl(endpoint, params);

  const response = await fetch(url, {
    signal: AbortSignal.timeout(10000),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Validator HTTP ${response.status}: ${responseText.slice(0, 200)}`);
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`Validator returned non-JSON response: ${responseText.slice(0, 200)}`);
  }
}

export async function findLprData(plateNo) {
  return callVendorApi("findLPRData.php", {
    LicensePlate: plateNo,
  });
}

export async function giveFreeParking({ plateNo, entryDateTime }) {
  return callVendorApi("giveFreeParking.php", {
    LicensePlate: plateNo,
    EntryDateTime: entryDateTime,
    Name: config.staffName,
    Id: config.staffId,
  });
}
