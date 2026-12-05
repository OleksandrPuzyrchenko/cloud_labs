variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "eu-central-1"
}

variable "db_username" {
  description = "Ім'я адміністратора PostgreSQL"
  type        = string
  default     = "iotadmin"
}

variable "db_password" {
  description = "Пароль PostgreSQL."
  type        = string
  sensitive   = true
}

variable "api_key" {
  description = "Ключ доступу до приймача"
  type        = string
  sensitive   = true
}

