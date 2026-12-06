const { Pool } = require('pg');

const API_KEY = process.env.API_KEY;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

let pool;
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

function response(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function parseTime(value, name, errors) {
  if (value === undefined) return null;
  const t = Date.parse(value);
  if (Number.isNaN(t)) {
    errors.push(`${name} must be an ISO 8601 timestamp`);
    return null;
  }
  return new Date(t);
}

exports.handler = async (event) => {
  const key = event.headers && event.headers['x-api-key'];
  if (!API_KEY || key !== API_KEY) {
    return response(401, { error: 'Invalid or missing x-api-key' });
  }

  const sensorId = event.pathParameters && event.pathParameters.sensor_id;
  const q = event.queryStringParameters || {};
  const errors = [];

  if (!sensorId) errors.push('sensor_id is required');

  const from = parseTime(q.from, 'from', errors) || new Date(0);
  const to = parseTime(q.to, 'to', errors) || new Date();
  if (errors.length === 0 && from > to) errors.push('from must not be later than to');

  let limit = DEFAULT_LIMIT;
  if (q.limit !== undefined) {
    limit = Number(q.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      errors.push(`limit must be an integer between 1 and ${MAX_LIMIT}`);
    }
  }

  if (errors.length > 0) return response(400, { errors });

  try {
    const result = await getPool().query(
      `SELECT message_id, sensor_id, sensor_type, value, unit, lat, lon, measured_at,
              deviation, is_anomaly, anomaly_reason
       FROM measurements
       WHERE sensor_id = $1 AND measured_at >= $2 AND measured_at <= $3
       ORDER BY measured_at DESC
       LIMIT $4`,
      [sensorId, from, to, limit]
    );

    const items = result.rows.map((r) => ({
      message_id: r.message_id,
      sensor_id: r.sensor_id,
      sensor_type: r.sensor_type,
      value: r.value,
      unit: r.unit,
      location: { lat: r.lat, lon: r.lon },
      measured_at: r.measured_at.toISOString(),
      deviation: r.deviation,
      is_anomaly: r.is_anomaly,
      anomaly_reason: r.anomaly_reason,
    }));
    return response(200, items);
  } catch (e) {
    if (e.code === '42P01') return response(200, []);
    console.error('History query failed:', e.message);
    return response(500, { error: 'Failed to read history' });
  }
};

