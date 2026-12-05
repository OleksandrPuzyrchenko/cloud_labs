function toCelsius(value, unit) {
  switch (unit) {
    case 'celsius': return value;
    case 'fahrenheit': return (value - 32) * 5 / 9;
    case 'kelvin': return value - 273.15;
    default: throw new Error(`unsupported temperature unit: ${unit}`);
  }
}

function toLux(value, unit) {
  switch (unit) {
    case 'lux': return value;
    case 'klux': return value * 1000;
    default: throw new Error(`unsupported illuminance unit: ${unit}`);
  }
}

function rangeCheck(value, min, max, label) {
  if (value < min || value > max) {
    return `${label} ${value} is outside valid range [${min}, ${max}]`;
  }
  return null;
}

const PROCESSORS = {
  temperature: {
    maxJump: 10,
    process(m) {
      const value = Number(toCelsius(m.value, m.unit).toFixed(2));
      return { value, unit: 'celsius', reason: rangeCheck(value, -40, 60, 'temperature') };
    },
  },
  humidity: {
    maxJump: 30,
    process(m) {
      if (m.unit !== 'percent') throw new Error(`unsupported humidity unit: ${m.unit}`);
      return { value: m.value, unit: 'percent', reason: rangeCheck(m.value, 0, 100, 'humidity') };
    },
  },
  illuminance: {
    maxJump: 50000,
    process(m) {
      const value = Number(toLux(m.value, m.unit).toFixed(2));
      return { value, unit: 'lux', reason: rangeCheck(value, 0, 100000, 'illuminance') };
    },
  },
};

function processMeasurement(m, previousValue) {
  const p = PROCESSORS[m.sensor_type];
  if (!p) throw new Error(`unknown sensor_type: ${m.sensor_type}`);

  const result = p.process(m);
  const reasons = [];
  if (result.reason) reasons.push(result.reason);

  let deviation = null;
  if (previousValue !== null && previousValue !== undefined) {
    deviation = Number((result.value - previousValue).toFixed(2));
    if (Math.abs(deviation) > p.maxJump) {
      reasons.push(`jump of ${deviation} exceeds ${p.maxJump}`);
    }
  }

  return {
    value: result.value,
    unit: result.unit,
    deviation,
    is_anomaly: reasons.length > 0,
    anomaly_reason: reasons.length > 0 ? reasons.join('; ') : null,
  };
}

module.exports = { processMeasurement };

