output "environment" {
  description = "Active deployment environment (qa or prod)"
  value       = var.environment
}

output "hub_vpc_id" {
  description = "ID of the Hub VPC hosting the ALB and Bastion Host"
  value       = aws_vpc.hub.id
}

output "spoke_vpc_id" {
  description = "ID of the Spoke VPC hosting private application and database subnets"
  value       = aws_vpc.spoke.id
}

output "vpc_peering_connection_id" {
  description = "ID of the VPC Peering Connection between Hub VPC and Spoke VPC"
  value       = aws_vpc_peering_connection.hub_to_spoke.id
}

output "alb_dns_name" {
  description = "Public DNS name of the RoomieSmart Application Load Balancer in Hub VPC (CNAME target for Cloudflare 443)"
  value       = aws_lb.roomiesmart_alb.dns_name
}

output "alb_url" {
  description = "Public HTTP URL of the RoomieSmart Application Load Balancer"
  value       = "http://${aws_lb.roomiesmart_alb.dns_name}"
}

output "application_url" {
  description = "Primary HTTP URL of the RoomieSmart application via Hub ALB"
  value       = "http://${aws_lb.roomiesmart_alb.dns_name}"
}

output "api_gateway_url" {
  description = "Invoke URL of the Amazon API Gateway HTTP API v2 stage"
  value       = aws_apigatewayv2_stage.env.invoke_url
}

output "bastion_instance_id" {
  description = "ID of the Bastion Host EC2 instance in Hub VPC"
  value       = aws_instance.bastion.id
}

output "bastion_public_ip" {
  description = "Public IPv4 address of the Bastion Host in Hub VPC"
  value       = aws_instance.bastion.public_ip
}

output "instance_id" {
  description = "ID of the RoomieSmart private application EC2 instance in Spoke VPC"
  value       = aws_instance.roomiesmart_server.id
}

output "ec2_private_ip" {
  description = "Private IPv4 address of the RoomieSmart application EC2 instance in Spoke VPC (target for Bastion SSH jump)"
  value       = aws_instance.roomiesmart_server.private_ip
}

output "ssh_command" {
  description = "SSH ProxyJump command to connect to the private application server through the Bastion Host"
  value       = "ssh -i ${var.key_name}.pem -J ubuntu@${aws_instance.bastion.public_ip} ubuntu@${aws_instance.roomiesmart_server.private_ip}"
}

output "bastion_ssh_jump_command" {
  description = "SSH jump command through the Bastion Host to reach the private application EC2 (alias)"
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
