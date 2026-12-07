output "ingest_url" {
  description = "Публічна адреса приймача (TARGET_URL для емулятора)"
  value       = "${aws_apigatewayv2_api.ingest.api_endpoint}/measurements"
}

output "api_base_url" {
  description = "Базова адреса API (до неї додається /sensors/{sensor_id}/history)"
  value       = aws_apigatewayv2_api.ingest.api_endpoint
}

output "queue_url" {
  value = aws_sqs_queue.measurements.url
}

output "dlq_url" {
  value = aws_sqs_queue.dlq.url
}

output "db_endpoint" {
  value = aws_db_instance.postgres.address
}

output "dynamodb_table" {
  value = aws_dynamodb_table.raw_measurements.name
}

