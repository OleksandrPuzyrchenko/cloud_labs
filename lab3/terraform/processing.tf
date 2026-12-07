data "archive_file" "processor" {
  type        = "zip"
  source_dir  = "${path.module}/../functions/processor"
  output_path = "${path.module}/build/processor.zip"
}

resource "aws_iam_role" "processor" {
  name = "iot-processor-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "processor_vpc" {
  role       = aws_iam_role.processor.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_iam_role_policy_attachment" "processor_sqs" {
  role       = aws_iam_role.processor.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaSQSQueueExecutionRole"
}

resource "aws_cloudwatch_log_group" "processor" {
  name              = "/aws/lambda/iot-processor"
  retention_in_days = 7
}

resource "aws_lambda_function" "processor" {
  function_name    = "iot-processor"
  role             = aws_iam_role.processor.arn
  runtime          = "nodejs20.x"
  handler          = "index.handler"
  filename         = data.archive_file.processor.output_path
  source_code_hash = data.archive_file.processor.output_base64sha256
  timeout          = 30 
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
      DYNAMODB_TABLE = aws_dynamodb_table.raw_measurements.name
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.processor,
    aws_iam_role_policy_attachment.processor_vpc,
  ]
}

resource "aws_lambda_event_source_mapping" "processor" {
  event_source_arn                   = aws_sqs_queue.measurements.arn
  function_name                      = aws_lambda_function.processor.arn
  batch_size                         = 10
  maximum_batching_window_in_seconds = 1
  function_response_types            = ["ReportBatchItemFailures"]

  scaling_config {
    maximum_concurrency = 5
  }

  depends_on = [aws_iam_role_policy_attachment.processor_sqs]
}

