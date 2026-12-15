output "environment" {
  description = "Active deployment environment (qa or prod)"
  value       = var.environment
}

output "instance_id" {
  description = "ID of the RoomieSmart application EC2 instance"
  value       = aws_instance.roomiesmart_server.id
}

output "ec2_public_ip" {
  description = "Public IPv4 address of the RoomieSmart application EC2 instance"
  value       = aws_instance.roomiesmart_server.public_ip
}

output "ec2_private_ip" {
  description = "Private IPv4 address of the RoomieSmart application EC2 instance (target for Bastion SSH jump)"
  value       = aws_instance.roomiesmart_server.private_ip
}

output "public_ip" {
  description = "Public IPv4 address of the RoomieSmart EC2 instance (legacy alias)"
  value       = aws_instance.roomiesmart_server.public_ip
}

output "alb_dns_name" {
  description = "DNS name of the RoomieSmart Application Load Balancer (CNAME target for Cloudflare 443)"
  value       = aws_lb.roomiesmart_alb.dns_name
}

output "alb_url" {
  description = "HTTP URL exposed by the RoomieSmart Application Load Balancer"
  value       = "http://${aws_lb.roomiesmart_alb.dns_name}"
}

output "bastion_public_ip" {
  description = "Public IPv4 address of the RoomieSmart Bastion Host"
  value       = aws_instance.bastion.public_ip
}

output "bastion_ssh_jump_command" {
  description = "SSH jump command through the Bastion Host to reach the application EC2"
  value       = "ssh -i ${var.key_name}.pem -J ubuntu@${aws_instance.bastion.public_ip} ubuntu@${aws_instance.roomiesmart_server.private_ip}"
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
  description = "SSH command via Bastion Host (direct SSH to app EC2 is blocked by Security Group)"
  value       = "ssh -i ${var.key_name}.pem -J ubuntu@${aws_instance.bastion.public_ip} ubuntu@${aws_instance.roomiesmart_server.private_ip}"
}

output "ecr_ms_01_repository_url" {
  description = "Amazon ECR repository URL for ms-01-iot-ingestion"
  value       = aws_ecr_repository.services["ms_01"].repository_url
}

output "ecr_ms_03_repository_url" {
  description = "Amazon ECR repository URL for ms-03-identity-auth"
  value       = aws_ecr_repository.services["ms_03"].repository_url
}

output "ecr_ms_04_repository_url" {
  description = "Amazon ECR repository URL for ms-04-property-catalog"
  value       = aws_ecr_repository.services["ms_04"].repository_url
}

output "ecr_ms_05_repository_url" {
  description = "Amazon ECR repository URL for ms-05-billing"
  value       = aws_ecr_repository.services["ms_05"].repository_url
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
  value       = var.manage_datalake_bucket ? aws_s3_bucket.datalake[0].bucket : "${var.project_name}-datalake-${var.environment}-${data.aws_caller_identity.current.account_id}"
}
