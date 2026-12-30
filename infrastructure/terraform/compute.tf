data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

# ==============================================================================
# BASTION HOST (Hub VPC Public Subnet)
# ==============================================================================
resource "aws_security_group" "bastion_sg" {
  name        = "${var.project_name}-${var.environment}-bastion-sg"
  description = "Security group for RoomieSmart ${var.environment} Bastion Host in Hub VPC (SSH only)"
  vpc_id      = aws_vpc.hub.id

  ingress {
    description = "SSH access to Bastion Host"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.allowed_ssh_cidr]
  }

  egress {
    description = "Allow all outbound traffic (including SSH to Spoke VPC over peering)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-bastion-sg"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_instance" "bastion" {
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.bastion_instance_type
  key_name                    = var.key_name
  subnet_id                   = aws_subnet.hub_public_a.id
  vpc_security_group_ids      = [aws_security_group.bastion_sg.id]
  associate_public_ip_address = true

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    encrypted             = true
    delete_on_termination = true
  }

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-bastion"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }

  lifecycle {
    ignore_changes = [ami]
  }
}

# ==============================================================================
# APPLICATION SERVER (Spoke VPC Private Subnet)
# ==============================================================================
resource "aws_security_group" "roomiesmart_sg" {
  name        = "${var.project_name}-${var.environment}-app-sg"
  description = "Security group for RoomieSmart ${var.environment} private EC2 app server (HTTP from Hub VPC/ALB, SSH from Bastion private IP only)"
  vpc_id      = aws_vpc.spoke.id

  ingress {
    description = "HTTP traffic exclusively from Hub VPC (ALB over VPC Peering)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = [var.hub_vpc_cidr]
  }

  ingress {
    description = "SSH access exclusively from Hub Bastion Host private IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["${aws_instance.bastion.private_ip}/32"]
  }

  egress {
    description = "Allow all outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-app-sg"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_instance" "roomiesmart_server" {
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.instance_type
  key_name                    = var.key_name
  iam_instance_profile        = var.iam_instance_profile
  subnet_id                   = aws_subnet.spoke_private_app.id
  vpc_security_group_ids      = [aws_security_group.roomiesmart_sg.id]
  associate_public_ip_address = false
  user_data                   = file("${path.module}/user_data.sh")
  user_data_replace_on_change = true

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 20
    encrypted             = true
    delete_on_termination = true
  }

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-ec2"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }

  lifecycle {
    ignore_changes = [ami, user_data]
  }
}
