# Емулятор IoT-датчиків

Емулює три датчики (Node.js). Кожен надсилає вимірювання окремим `POST` зі своєю частотою.

| Датчик | Тип (`sensor_type`) | Одиниця (`unit`) | Інтервал за замовчуванням |
|---|---|---|---|
| `temp-001` | `temperature` | `celsius` | 50 мс |
| `hum-001` | `humidity` | `percent` | 70 мс |
| `light-001` | `illuminance` | `lux` | 100 мс |

## Повідомлення
```json
{
  "sensor_id": "temp-001",
  "sensor_type": "temperature",
  "value": 21.37,
  "unit": "celsius",
  "location": { "lat": 50.4501, "lon": 30.5234 },
  "measured_at": "2026-12-04T19:00:00.000Z"
}
```
Приблизно 1% значень — викиди за межі діапазону (для демонстрації позначення аномалій).

## Конфігурація (змінні середовища)

| Змінна | За замовчуванням | Опис |
|---|---|---|
| `TARGET_URL` | `http://localhost:3000/measurements` | Адреса приймача |
| `API_KEY` | порожньо | Ключ доступу, передається в заголовку `x-api-key` |
| `TEMP_INTERVAL_MS` | 50 | Інтервал датчика температури (20–100) |
| `HUMIDITY_INTERVAL_MS` | 70 | Інтервал датчика вологості (20–100) |
| `LIGHT_INTERVAL_MS` | 100 | Інтервал датчика освітленості (20–100) |
| `DURATION_SECONDS` | 0 | Автозупинка через N секунд (0 — до Ctrl+C) |
| `LOG_INTERVAL_SECONDS` | 5 | Як часто писати в журнал лічильники |

Інтервал поза діапазоном 20–100 мс — емулятор не запуститься.
Ключ не зберігається в репозиторії: передавайте його змінною середовища.

## Локальна перевірка
Термінал 1 (локальний приймач):
```bash
cd lab3/emulator
API_KEY=test-key node mock-receiver.js
```
Термінал 2 (емулятор):
```bash
cd lab3/emulator
API_KEY=test-key DURATION_SECONDS=20 node index.js
```
У журналі емулятора: `sent=... errors=0`. У журналі приймача `accepted=...` зростає.
Перевірка помилок: запустіть емулятор з неправильним ключем (`API_KEY=wrong`), `errors` зростатиме.

## Docker
```bash
cd lab3/emulator
docker build -t iot-emulator .
docker run --rm -e TARGET_URL=http://host.docker.internal:3000/measurements -e API_KEY=test-key iot-emulator
```

