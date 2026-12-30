# ==============================================================================
# APPLICATION LOAD BALANCER (Hub VPC Public Subnets -> Spoke VPC Private App)
# ==============================================================================
resource "aws_security_group" "alb_sg" {
  name        = "${var.project_name}-${var.environment}-alb-sg"
  description = "Security group for RoomieSmart ${var.environment} Application Load Balancer in Hub VPC"
  vpc_id      = aws_vpc.hub.id

  ingress {
    description = "HTTP access from Internet"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS access from Internet"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Allow all outbound traffic (including to Spoke VPC over peering)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-alb-sg"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_lb" "roomiesmart_alb" {
  name               = "${var.project_name}-${var.environment}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb_sg.id]
  subnets            = [aws_subnet.hub_public_a.id, aws_subnet.hub_public_b.id]

  tags = {
    Name        = "${var.project_name}-${var.environment}-alb"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

# Cross-VPC routing (Hub ALB -> Spoke Private EC2 over VPC Peering) requires target_type = "ip"
resource "aws_lb_target_group" "app_tg" {
  name        = "${var.project_name}-${var.environment}-tg"
  port        = 80
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = aws_vpc.hub.id

  health_check {
    enabled             = true
    path                = "/"
    protocol            = "HTTP"
    matcher             = "200-399"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    interval            = 30
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-tg"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_lb_target_group_attachment" "app_ec2" {
  target_group_arn  = aws_lb_target_group.app_tg.arn
  target_id         = aws_instance.roomiesmart_server.private_ip
  port              = 80
  availability_zone = "all"

  depends_on = [aws_route.hub_to_spoke, aws_route.spoke_to_hub]
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.roomiesmart_alb.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app_tg.arn
  }
}
