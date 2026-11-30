output "instance_id" {
  description = "ID of the RoomieSmart EC2 instance"
  value       = aws_instance.roomiesmart_server.id
}

output "public_ip" {
  description = "Public IPv4 address of the RoomieSmart EC2 instance"
  value       = aws_instance.roomiesmart_server.public_ip
}

output "application_url" {
  description = "Public HTTP URL of the RoomieSmart Nginx API Gateway"
  value       = "http://${aws_instance.roomiesmart_server.public_ip}"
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
  description = "Map of all RoomieSmart Amazon ECR repository URLs"
  value = {
    for key, repo in aws_ecr_repository.services : key => repo.repository_url
  }
}

