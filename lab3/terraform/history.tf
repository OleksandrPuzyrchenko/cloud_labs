data "archive_file" "history" {
  type        = "zip"
  source_dir  = "${path.module}/../functions/history"
  output_path = "${path.module}/build/history.zip"
}

resource "aws_iam_role" "history" {
  name = "iot-history-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "history_vpc" {
  role       = aws_iam_role.history.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_cloudwatch_log_group" "history" {
  name              = "/aws/lambda/iot-history"
  retention_in_days = 7
}

resource "aws_lambda_function" "history" {
  function_name    = "iot-history"
  role             = aws_iam_role.history.arn
  runtime          = "nodejs20.x"
  handler          = "index.handler"
  filename         = data.archive_file.history.output_path
  source_code_hash = data.archive_file.history.output_base64sha256
  timeout          = 15
  memory_size      = 256

  vpc_config {
    subnet_ids         = aws_subnet.private[*].id
    security_group_ids = [aws_security_group.lambda.id]
  }

  environment {
    variables = {
      DB_HOST        = aws_db_instance.postgres.address
      DB_PORT        = "5432"
      DB_NAME        = aws_db_instance.postgres.db_name
      DB_USER        = var.db_username
      DB_PASSWORD    = var.db_password
      API_KEY        = var.api_key
      DYNAMODB_TABLE = aws_dynamodb_table.raw_measurements.name
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.history,
    aws_iam_role_policy_attachment.history_vpc,
  ]
}

resource "aws_apigatewayv2_integration" "history" {
  api_id                 = aws_apigatewayv2_api.ingest.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.history.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "history" {
  api_id    = aws_apigatewayv2_api.ingest.id
  route_key = "GET /sensors/{sensor_id}/history"
  target    = "integrations/${aws_apigatewayv2_integration.history.id}"
}

resource "aws_lambda_permission" "apigw_history" {
  statement_id  = "AllowAPIGatewayInvokeHistory"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.history.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.ingest.execution_arn}/*/*"
}

