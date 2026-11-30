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
