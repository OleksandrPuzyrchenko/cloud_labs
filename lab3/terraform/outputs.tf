output "ingest_url" {
  description = "Публічна адреса приймача (TARGET_URL для емулятора)"
  value       = "${aws_apigatewayv2_api.ingest.api_endpoint}/measurements"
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

