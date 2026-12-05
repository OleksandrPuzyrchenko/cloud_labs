variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "eu-central-1"
}

variable "api_key" {
  description = "Ключ доступу до приймача"
  type        = string
  sensitive   = true
}

