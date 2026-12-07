output "environment" {
  description = "Active deployment environment (qa or prod)"
  value       = var.environment
}

output "instance_id" {
  description = "ID of the RoomieSmart EC2 instance"
  value       = aws_instance.roomiesmart_server.id
}

output "ec2_public_ip" {
  description = "Public IPv4 address of the RoomieSmart EC2 instance"
  value       = aws_instance.roomiesmart_server.public_ip
}

output "public_ip" {
  description = "Public IPv4 address of the RoomieSmart EC2 instance (legacy alias)"
  value       = aws_instance.roomiesmart_server.public_ip
}

output "application_url" {
  description = "Direct HTTP URL of the RoomieSmart Nginx Gateway on EC2"
  value       = "http://${aws_instance.roomiesmart_server.public_ip}"
}

output "api_gateway_url" {
  description = "Invoke URL of the Amazon API Gateway HTTP API v2 stage"
  value       = aws_apigatewayv2_stage.env.invoke_url
}

output "ssh_command" {
  description = "SSH command to connect to the RoomieSmart EC2 instance"
  value       = "ssh -i ${var.key_name}.pem ubuntu@${aws_instance.roomiesmart_server.public_ip}"
}

output "ecr_ms_03_repository_url" {
  description = "Amazon ECR repository URL for ms-03-identity-auth"
  value       = aws_ecr_repository.services["ms_03"].repository_url
}

output "ecr_ms_04_repository_url" {
  description = "Amazon ECR repository URL for ms-04-property-catalog"
  value       = aws_ecr_repository.services["ms_04"].repository_url
}

output "ecr_nginx_gateway_repository_url" {
  description = "Amazon ECR repository URL for nginx-gateway"
  value       = aws_ecr_repository.services["nginx_gateway"].repository_url
}

output "ecr_repository_urls" {
  description = "Map of all RoomieSmart Amazon ECR repository URLs for the current environment"
  value = {
    for key, repo in aws_ecr_repository.services : key => repo.repository_url
  }
}

output "datalake_bucket_name" {
  description = "Name of the environment-specific Amazon S3 Data Lake bucket"
  value       = aws_s3_bucket.datalake.bucket
}
