variable "aws_region" {
  description = "AWS region where RoomieSmart infrastructure will be deployed"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project identifier used for resource naming"
  type        = string
  default     = "roomiesmart"
}

variable "environment" {
  description = "Target deployment environment (qa or prod)"
  type        = string
  default     = "qa"

  validation {
    condition     = contains(["qa", "prod"], var.environment)
    error_message = "La variable environment solo acepta los valores \"qa\" o \"prod\"."
  }
}

variable "instance_type" {
  description = "EC2 instance type for running the 4 RoomieSmart microservices + RabbitMQ/Keycloak/Jaeger (minimum t3.medium / 4 GB RAM)"
  type        = string
  default     = "t3.medium"
}

variable "bastion_instance_type" {
  description = "EC2 instance type for the public SSH Bastion Host"
  type        = string
  default     = "t3.micro"
}

variable "key_name" {
  description = "Name of an existing AWS EC2 Key Pair for SSH access"
  type        = string
}

variable "allowed_ssh_cidr" {
  description = "CIDR block allowed to connect via SSH (port 22) to the Bastion Host"
  type        = string
  default     = "0.0.0.0/0"
}

variable "iam_instance_profile" {
  description = "Existing IAM Instance Profile attached to EC2 for AWS ECR pull and AWS SSM (default compatible with AWS Academy Learner Lab)"
  type        = string
  default     = "LabInstanceProfile"
}

variable "ecr_image_retention_count" {
  description = "Maximum number of images retained per Amazon ECR repository"
  type        = number
  default     = 5

  validation {
    condition     = var.ecr_image_retention_count >= 1
    error_message = "ecr_image_retention_count debe ser mayor o igual a 1."
  }
}

variable "api_throttling_burst_limit" {
  description = "Amazon API Gateway HTTP API stage throttling burst limit"
  type        = number
  default     = 50

  validation {
    condition     = var.api_throttling_burst_limit >= 1
    error_message = "api_throttling_burst_limit debe ser mayor o igual a 1."
  }
}

variable "api_throttling_rate_limit" {
  description = "Amazon API Gateway HTTP API stage throttling steady-state rate limit (requests per second)"
  type        = number
  default     = 25

  validation {
    condition     = var.api_throttling_rate_limit >= 1
    error_message = "api_throttling_rate_limit debe ser mayor o igual a 1."
  }
}

variable "manage_datalake_bucket" {
  description = "Whether Terraform manages the S3 Data Lake bucket (disable in AWS Academy QA if SCP denies GetBucketObjectLockConfiguration)"
  type        = bool
  default     = true
}
