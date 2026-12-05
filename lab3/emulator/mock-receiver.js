const http = require('http');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || 'test-key';
const TYPES = ['temperature', 'humidity', 'illuminance'];
let accepted = 0;
let rejected = 0;

const server = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/measurements') {
    res.writeHead(404).end();
    return;
  }
  if (req.headers['x-api-key'] !== API_KEY) {
    rejected++;
    res.writeHead(401, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'invalid api key' }));
    return;
  }
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    try {
      const m = JSON.parse(data);
      const ok =
        typeof m.sensor_id === 'string' &&
        TYPES.includes(m.sensor_type) &&
        typeof m.value === 'number' &&
        typeof m.unit === 'string' &&
        m.location && typeof m.location.lat === 'number' && typeof m.location.lon === 'number' &&
        !Number.isNaN(Date.parse(m.measured_at));
      if (!ok) throw new Error('validation failed');
      accepted++;
      res.writeHead(202, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message_id: String(accepted) }));
    } catch (e) {
      rejected++;
      res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: e.message }));
    }
  });
});

server.listen(PORT, () => console.log(`Mock receiver on :${PORT}`));
setInterval(() => console.log(`accepted=${accepted} rejected=${rejected}`), 5000);

