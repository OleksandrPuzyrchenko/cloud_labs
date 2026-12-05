const { SQSClient, SendMessageCommand } = require('@aws-sdk/client-sqs');

const sqs = new SQSClient({});
const QUEUE_URL = process.env.QUEUE_URL;
const API_KEY = process.env.API_KEY;

const SENSOR_TYPES = ['temperature', 'humidity', 'illuminance'];
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function response(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function validate(m) {
  const errors = [];
  if (m === null || typeof m !== 'object' || Array.isArray(m)) {
    return ['body must be a JSON object'];
  }
  if (typeof m.sensor_id !== 'string' || m.sensor_id.trim() === '') {
    errors.push('sensor_id must be a non-empty string');
  }
  if (!SENSOR_TYPES.includes(m.sensor_type)) {
    errors.push(`sensor_type must be one of: ${SENSOR_TYPES.join(', ')}`);
  }
  if (typeof m.value !== 'number' || !Number.isFinite(m.value)) {
    errors.push('value must be a number');
  }
  if (typeof m.unit !== 'string' || m.unit.trim() === '') {
    errors.push('unit must be a non-empty string');
  }
  const loc = m.location;
  if (loc === null || typeof loc !== 'object') {
    errors.push('location must be an object with lat and lon');
  } else {
    if (typeof loc.lat !== 'number' || loc.lat < -90 || loc.lat > 90) {
      errors.push('location.lat must be a number between -90 and 90');
    }
    if (typeof loc.lon !== 'number' || loc.lon < -180 || loc.lon > 180) {
      errors.push('location.lon must be a number between -180 and 180');
    }
  }
  if (typeof m.measured_at !== 'string' || !ISO_UTC.test(m.measured_at) || Number.isNaN(Date.parse(m.measured_at))) {
    errors.push('measured_at must be an ISO 8601 UTC timestamp, e.g. 2026-12-04T19:00:00Z');
  }
  return errors;
}

exports.handler = async (event) => {
  const key = event.headers && event.headers['x-api-key'];
  if (!API_KEY || key !== API_KEY) {
    return response(401, { error: 'Invalid or missing x-api-key' });
  }

  let message;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body;
    message = JSON.parse(raw);
  } catch (e) {
    return response(400, { errors: ['body is not valid JSON'] });
  }

  const errors = validate(message);
  if (errors.length > 0) {
    return response(400, { errors });
  }

  const clean = {
    sensor_id: message.sensor_id,
    sensor_type: message.sensor_type,
    value: message.value,
    unit: message.unit,
    location: { lat: message.location.lat, lon: message.location.lon },
    measured_at: message.measured_at,
  };

  try {
    const result = await sqs.send(
      new SendMessageCommand({ QueueUrl: QUEUE_URL, MessageBody: JSON.stringify(clean) })
    );
    return response(202, { message_id: result.MessageId });
  } catch (e) {
    console.error('SQS send failed:', e.message);
    return response(500, { error: 'Failed to enqueue message' });
  }
};

