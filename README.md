# Parking Guest Pass Middleware

Local proof of concept middleware for Plaza Bangi parking validator.

## Setup

```bash
npm install
copy .env.example .env
npm run dev
```

## Beginner Project Structure

```text
src/app.js              Express routes for the middleware API
src/server.js           Starts the Node.js server
src/config.js           Reads settings from .env
src/autoValidator.js    Auto validation worker
src/store.js            Reads and writes guest-passes.json
src/validatorClient.js  Calls the parking vendor API

public/index.html       Admin page structure
public/styles.css       Admin page design
public/app.js           Admin page browser logic
data/guest-passes.json  Local data storage
```

Default validator:

```text
http://175.143.55.134:33333/lpr/validator_pb
```

Default staff credential used for validator calls:

```text
Name = 1
Id = 1
```

## Register Guest Pass

```bash
curl -X POST http://localhost:3000/api/guest-pass ^
  -H "content-type: application/json" ^
  -H "x-api-key: change-me" ^
  -d "{\"plate_no\":\"ABC1234\",\"valid_from\":\"2026-06-23T00:00:00+08:00\",\"valid_until\":\"2026-06-25T23:59:59+08:00\",\"guest_name\":\"ALI\"}"
```

## Validate Parking

Auto mode applies free parking to the active parking session:

```bash
curl -X POST http://localhost:3000/api/parking/validate ^
  -H "content-type: application/json" ^
  -H "x-api-key: change-me" ^
  -d "{\"plate_no\":\"ABC1234\",\"movement\":\"AUTO\",\"event_time\":\"2026-06-24T10:00:00+08:00\"}"
```

Use explicit movement when the caller knows entry/exit:

```json
{
  "plate_no": "ABC1234",
  "movement": "ENTRY",
  "event_time": "2026-06-24T10:00:00+08:00"
}
```

```json
{
  "plate_no": "ABC1234",
  "movement": "EXIT",
  "event_time": "2026-06-24T18:00:00+08:00"
}
```

## Guest Pass Rule

A guest pass stays active until `valid_until`. A `guestCheckOut` action does not cancel the guest pass, so the same plate can enter and exit many times during the valid period.

## Auto Validation

Auto validation is enabled by default:

```env
AUTO_VALIDATE_ENABLED=true
AUTO_VALIDATE_INTERVAL_MS=180000
AUTO_VALIDATE_BATCH_SIZE=30
AUTO_VALIDATE_BATCH_DELAY_MS=10000
```

When the server is running, it checks active guest passes every 3 minutes. Active guest passes are processed in batches of 30, with a 10 second pause between batches:

1. Search the plate in the parking validator.
2. If there is no active parking record, skip.
3. If the active parking record is already `Free Parking`, skip.
4. If the active parking record is not free yet, call `giveFreeParking.php`.

This lets a hotel app register the guest pass once during check-in. The middleware will keep applying free parking to new active parking sessions until `valid_until`.

Run one auto-validation cycle manually:

```bash
curl -X POST http://localhost:3001/api/auto-validate/run ^
  -H "x-api-key: change-me"
```

## Hotel App Integration

Hotel check-in:

```http
POST /api/guest-pass
```

Hotel check-out:

```http
POST /api/guest-pass/:plate_no/cancel
```

The hotel app does not need to call `/api/parking/validate` for every entry/exit if auto validation is enabled.
