export const config = {
  port: Number(process.env.PORT || 3000),
  validatorBaseUrl:
  process.env.VALIDATOR_BASE_URL || "http://175.143.55.134:33333/lpr/validator_pb",
  staffName: process.env.STAFF_NAME || "1",
  staffId: process.env.STAFF_ID || "1",
  apiKey: process.env.API_KEY || "",
  timezone: process.env.TIMEZONE || "Asia/Kuala_Lumpur",
  autoValidateEnabled: process.env.AUTO_VALIDATE_ENABLED !== "false",
  autoValidateIntervalMs: Number(process.env.AUTO_VALIDATE_INTERVAL_MS || 180000),
  autoValidateBatchSize: Number(process.env.AUTO_VALIDATE_BATCH_SIZE || 30),
  autoValidateBatchDelayMs: Number(process.env.AUTO_VALIDATE_BATCH_DELAY_MS || 10000),
};
