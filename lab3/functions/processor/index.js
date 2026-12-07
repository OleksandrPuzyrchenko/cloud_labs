const { Pool } = require('pg');
const { DynamoDBClient, PutItemCommand } = require('@aws-sdk/client-dynamodb');
const { processMeasurement } = require('./processors');

const dynamo = process.env.DYNAMODB_TABLE ? new DynamoDBClient({}) : null;

let pool;
let schemaReady = false;

function getPool() {
  if (!pool) {
    pool = new Pool({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '5432'),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl: { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS measurements (
    message_id     TEXT PRIMARY KEY,
    sensor_id      TEXT NOT NULL,
    sensor_type    TEXT NOT NULL,
    value          DOUBLE PRECISION NOT NULL,
    unit           TEXT NOT NULL,
    lat            DOUBLE PRECISION NOT NULL,
    lon            DOUBLE PRECISION NOT NULL,
    measured_at    TIMESTAMPTZ NOT NULL,
    deviation      DOUBLE PRECISION,
    is_anomaly     BOOLEAN NOT NULL DEFAULT FALSE,
    anomaly_reason TEXT,
    processed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_measurements_sensor_time
    ON measurements (sensor_id, measured_at DESC);
`;

async function ensureSchema() {
  if (schemaReady) return;
  const client = await getPool().connect();
  try {
    await client.query('SELECT pg_advisory_lock(424242)');
    await client.query(SCHEMA_SQL);
    await client.query('SELECT pg_advisory_unlock(424242)');
    schemaReady = true;
  } finally {
    client.release();
  }
}

async function previousValue(sensorId, measuredAt) {
  const r = await getPool().query(
    `SELECT value FROM measurements
     WHERE sensor_id = $1 AND measured_at < $2 AND is_anomaly = FALSE
     ORDER BY measured_at DESC LIMIT 1`,
    [sensorId, measuredAt]
  );
  return r.rowCount > 0 ? r.rows[0].value : null;
}

async function saveRawMeasurement(record, m) {
  if (!dynamo) return;
  await dynamo.send(new PutItemCommand({
    TableName: process.env.DYNAMODB_TABLE,
    Item: {
      sensor_id: { S: m.sensor_id },
      measured_at: { S: m.measured_at },
      message_id: { S: record.messageId },
      sensor_type: { S: m.sensor_type },
      value: { N: String(m.value) },
      unit: { S: m.unit },
      location: {
        M: {
          lat: { N: String(m.location.lat) },
          lon: { N: String(m.location.lon) },
        },
      },
    },
  }));
}

async function handleRecord(record) {
  const m = JSON.parse(record.body);
  if (!m.sensor_id || typeof m.value !== 'number' || !m.location || !m.measured_at) {
    throw new Error('malformed message');
  }

  const prev = await previousValue(m.sensor_id, m.measured_at);
  const r = processMeasurement(m, prev);

  await saveRawMeasurement(record, m);

  const res = await getPool().query(
    `INSERT INTO measurements
       (message_id, sensor_id, sensor_type, value, unit, lat, lon, measured_at, deviation, is_anomaly, anomaly_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (message_id) DO NOTHING`,
    [
      record.messageId, m.sensor_id, m.sensor_type, r.value, r.unit,
      m.location.lat, m.location.lon, m.measured_at, r.deviation, r.is_anomaly, r.anomaly_reason,
    ]
  );
  return res.rowCount === 1;
}

exports.handler = async (event) => {
  await ensureSchema();

  let created = 0;
  let duplicates = 0;
  const batchItemFailures = [];

  for (const record of event.Records) {
    try {
      if (await handleRecord(record)) created++;
      else duplicates++;
    } catch (e) {
      console.error(`Failed message ${record.messageId}: ${e.message}`);
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  console.log(`batch=${event.Records.length} created=${created} duplicates=${duplicates} failed=${batchItemFailures.length}`);
  return { batchItemFailures };
};

