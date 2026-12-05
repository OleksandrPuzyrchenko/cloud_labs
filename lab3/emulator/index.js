const TARGET_URL = process.env.TARGET_URL || 'http://localhost:3000/measurements';
const API_KEY = process.env.API_KEY || '';
const DURATION_SECONDS = parseInt(process.env.DURATION_SECONDS || '0');
const LOG_INTERVAL_SECONDS = parseInt(process.env.LOG_INTERVAL_SECONDS || '5');
const MIN_INTERVAL_MS = 20;
const MAX_INTERVAL_MS = 100;

const SENSORS = [
  {
    sensor_id: process.env.TEMP_SENSOR_ID || 'temp-001',
    sensor_type: 'temperature',
    unit: 'celsius',
    intervalMs: parseInt(process.env.TEMP_INTERVAL_MS || '50'),
    location: { lat: 50.4501, lon: 30.5234 },
    min: -10,
    max: 40,
    step: 0.3,
    start: 20,
  },
  {
    sensor_id: process.env.HUMIDITY_SENSOR_ID || 'hum-001',
    sensor_type: 'humidity',
    unit: 'percent',
    intervalMs: parseInt(process.env.HUMIDITY_INTERVAL_MS || '70'),
    location: { lat: 49.8397, lon: 24.0297 },
    min: 0,
    max: 100,
    step: 1,
    start: 55,
  },
  {
    sensor_id: process.env.LIGHT_SENSOR_ID || 'light-001',
    sensor_type: 'illuminance',
    unit: 'lux',
    intervalMs: parseInt(process.env.LIGHT_INTERVAL_MS || '100'),
    location: { lat: 46.4825, lon: 30.7233 },
    min: 0,
    max: 100000,
    step: 500,
    start: 20000,
  },
];

function validateConfig() {
  for (const s of SENSORS) {
    if (!Number.isInteger(s.intervalMs) || s.intervalMs < MIN_INTERVAL_MS || s.intervalMs > MAX_INTERVAL_MS) {
      console.error(`Invalid interval for ${s.sensor_id}: ${s.intervalMs} ms (allowed ${MIN_INTERVAL_MS}-${MAX_INTERVAL_MS})`);
      process.exit(1);
    }
  }
}

function nextValue(s) {
  let v = s.current !== undefined ? s.current : s.start;
  v += (Math.random() - 0.5) * 2 * s.step;
  v = Math.min(s.max, Math.max(s.min, v));
  s.current = v;
  if (Math.random() < 0.01) {
    return Number((s.max + (s.max - s.min) * 0.2).toFixed(2));
  }
  return Number(v.toFixed(2));
}

let sent = 0;
let errors = 0;
let inflight = 0;

async function send(s) {
  const body = {
    sensor_id: s.sensor_id,
    sensor_type: s.sensor_type,
    value: nextValue(s),
    unit: s.unit,
    location: s.location,
    measured_at: new Date().toISOString(),
  };
  inflight++;
  try {
    const res = await fetch(TARGET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY },
      body: JSON.stringify(body),
    });
    if (res.status === 202 || res.ok) sent++;
    else errors++;
    await res.arrayBuffer();
  } catch (e) {
    errors++;
  } finally {
    inflight--;
  }
}

function main() {
  validateConfig();
  console.log(`Emulator started. Target: ${TARGET_URL}`);
  for (const s of SENSORS) {
    console.log(`  ${s.sensor_id} (${s.sensor_type}, ${s.unit}) every ${s.intervalMs} ms`);
  }

  const timers = SENSORS.map((s) => setInterval(() => send(s), s.intervalMs));

  const logTimer = setInterval(() => {
    console.log(`[${new Date().toISOString()}] sent=${sent} errors=${errors} inflight=${inflight}`);
  }, LOG_INTERVAL_SECONDS * 1000);

  const stop = () => {
    timers.forEach(clearInterval);
    clearInterval(logTimer);
    setTimeout(() => {
      console.log(`Stopped. Total sent=${sent} errors=${errors}`);
      process.exit(0);
    }, 1500);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  if (DURATION_SECONDS > 0) setTimeout(stop, DURATION_SECONDS * 1000);
}

main();

