resource "aws_dynamodb_table" "raw_measurements" {
  name         = "iot-raw-measurements"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "sensor_id"
  range_key    = "measured_at"

  attribute {
    name = "sensor_id"
    type = "S"
  }

  attribute {
    name = "measured_at"
    type = "S"
  }
}

resource "aws_vpc_endpoint" "dynamodb" {
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.aws_region}.dynamodb"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = [aws_vpc.main.main_route_table_id]

  tags = { Name = "iot-dynamodb-endpoint" }
}

resource "aws_iam_role_policy" "processor_dynamodb" {
  name = "iot-processor-dynamodb-write"
  role = aws_iam_role.processor.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:PutItem"]
      Resource = aws_dynamodb_table.raw_measurements.arn
    }]
  })
}

resource "aws_iam_role_policy" "history_dynamodb" {
  name = "iot-history-dynamodb-read"
  role = aws_iam_role.history.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:Query"]
      Resource = aws_dynamodb_table.raw_measurements.arn
    }]
  })
}

