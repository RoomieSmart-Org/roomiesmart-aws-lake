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

variable "hub_vpc_cidr" {
  description = "CIDR block for the Hub VPC (10.10.0.0/16 in QA, 10.20.0.0/16 in Prod)"
  type        = string
  default     = "10.10.0.0/16"
}

variable "spoke_vpc_cidr" {
  description = "CIDR block for the Spoke VPC (10.11.0.0/16 in QA, 10.21.0.0/16 in Prod)"
  type        = string
  default     = "10.11.0.0/16"
}

variable "bastion_instance_type" {
  description = "EC2 instance type for the public SSH Bastion Host in Hub VPC"
  type        = string
  default     = "t3.micro"
}

variable "instance_type" {
  description = "EC2 instance type for running the 4 RoomieSmart microservices + RabbitMQ/Keycloak/Jaeger in Spoke VPC (t3.medium in QA, t3.large in Prod)"
  type        = string
  default     = "t3.medium"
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
