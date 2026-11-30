variable "aws_region" {
  description = "AWS region where RoomieSmart infrastructure will be deployed"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project identifier used for resource naming and tags"
  type        = string
  default     = "roomiesmart"
}

variable "environment" {
  description = "Deployment environment label (e.g., dev, qa, prod)"
  type        = string
  default     = "prod"
}

variable "instance_type" {
  description = "EC2 instance type for running RoomieSmart containers"
  type        = string
  default     = "t3.small"
}

variable "key_name" {
  description = "Name of an existing AWS EC2 Key Pair for SSH access"
  type        = string
}

variable "allowed_ssh_cidr" {
  description = "CIDR block allowed to connect via SSH (port 22)"
  type        = string
  default     = "0.0.0.0/0"
}

variable "iam_instance_profile" {
  description = "Existing IAM Instance Profile attached to EC2 for AWS ECR pull and AWS SSM (default compatible with AWS Academy Learner Lab)"
  type        = string
  default     = "LabInstanceProfile"
}

