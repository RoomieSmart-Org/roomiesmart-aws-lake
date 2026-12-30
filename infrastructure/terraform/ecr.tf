locals {
  ecr_repositories = {
    ms_01         = "${var.project_name}-${var.environment}/ms-01-iot-ingestion"
    ms_03         = "${var.project_name}-${var.environment}/ms-03-identity-auth"
    ms_04         = "${var.project_name}-${var.environment}/ms-04-property-catalog"
    ms_05         = "${var.project_name}-${var.environment}/ms-05-billing"
    nginx_gateway = "${var.project_name}-${var.environment}/nginx-gateway"
  }
}

resource "aws_ecr_repository" "services" {
  for_each = local.ecr_repositories

  name                 = each.value
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name        = each.value
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_ecr_lifecycle_policy" "retention" {
  for_each = aws_ecr_repository.services

  repository = each.value.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep only the last ${var.ecr_image_retention_count} images for ${var.environment}"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = var.ecr_image_retention_count
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}
