# Лабораторна робота 3: обробка даних IoT-сенсорів (serverless)

Конвеєр: емулятор датчиків → REST → черга повідомлень → serverless-функції → база даних → REST-запит історії.
Хмара: AWS (регіон `eu-central-1`), інфраструктура повністю в Terraform.

## Публічна адреса приймача
```
POST https://8m2iy7t5m1.execute-api.eu-central-1.amazonaws.com/measurements
```
Потрібен заголовок `x-api-key` (значення не зберігається в репозиторії). Історія вимірювань: `GET <база API>/sensors/{sensor_id}/history?from=&to=&limit=`.

## Архітектура
```mermaid
flowchart LR
    E["Емулятор"] -->|"POST /measurements"| G["API Gateway"]
    G --> I["Lambda iot-ingest"] --> Q[("SQS")]
    Q --> P["Lambda iot-processor"] --> D[("RDS PostgreSQL")]
    P --> N[("DynamoDB (сирі дані)")]
    Q -. "3 невдалі спроби" .-> L[("DLQ")]
    G -->|"GET /sensors/id/history"| H["Lambda iot-history"] --> D
    H -->|"source=nosql"| N
```
Докладно: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Структура
```
lab3/
  emulator/     емулятор трьох датчиків (Node.js, Dockerfile, інструкція)
  functions/
    ingest/     приймач: перевірка ключа, валідація, запис у SQS
    processor/  обробка повідомлень з SQS і запис у PostgreSQL та DynamoDB
    history/    читання історії (RDS або DynamoDB)
  terraform/    уся інфраструктура
  docs/         ARCHITECTURE, INGEST, PROCESSING, DATA, DLQ, NOSQL
```

## Запуск
1. Залежності функцій:
   ```bash
   (cd lab3/functions/processor && npm install)
   (cd lab3/functions/history && npm install)
   ```
2. Файл `lab3/terraform/terraform.tfvars` (не комітиться):
   ```
   api_key     = "<ключ>"
   db_password = "<пароль>"
   ```
3. Розгортання:
   ```bash
   cd lab3/terraform
   terraform init
   terraform apply
   export INGEST_URL=$(terraform output -raw ingest_url)
   export API_BASE_URL=$(terraform output -raw api_base_url)
   ```
4. Емулятор (5–10 хв для демонстрації, інструкція в [emulator/README.md](emulator/README.md)):
   ```bash
   cd ../emulator
   TARGET_URL=$INGEST_URL API_KEY=<ключ> DURATION_SECONDS=300 node index.js
   ```
5. Журнал обробки: `aws logs tail /aws/lambda/iot-processor --follow`
6. Історія: `curl -H "x-api-key: <ключ>" "$API_BASE_URL/sensors/temp-001/history?limit=5"`

## Виконані завдання
| № | Завдання | Документ |
|---|---|---|
| 1 | Емулятор датчиків | [emulator/README.md](emulator/README.md) |
| 2 | Приймання даних у чергу | [docs/INGEST.md](docs/INGEST.md) |
| 3 | Обробка функціями | [docs/PROCESSING.md](docs/PROCESSING.md) |
| 4 | Збереження і читання історії | [docs/DATA.md](docs/DATA.md) |
| 5 (бонус) | Черга недоставлених повідомлень | [docs/DLQ.md](docs/DLQ.md) |
| 6 (бонус) | Нереляційна база для сирих даних | [docs/NOSQL.md](docs/NOSQL.md) |

