data "aws_availability_zones" "available" {
  state = "available"
}

# ==============================================================================
# HUB VPC (Public Edge: Application Load Balancer + Bastion Host)
# ==============================================================================
resource "aws_vpc" "hub" {
  cidr_block           = var.hub_vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-vpc"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_internet_gateway" "hub" {
  vpc_id = aws_vpc.hub.id

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-igw"
    Tier        = "Hub"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_subnet" "hub_public_a" {
  vpc_id                  = aws_vpc.hub.id
  cidr_block              = cidrsubnet(var.hub_vpc_cidr, 8, 1)
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-public-a"
    Tier        = "Hub-Public"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_subnet" "hub_public_b" {
  vpc_id                  = aws_vpc.hub.id
  cidr_block              = cidrsubnet(var.hub_vpc_cidr, 8, 2)
  availability_zone       = data.aws_availability_zones.available.names[1]
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-public-b"
    Tier        = "Hub-Public"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route_table" "hub_public" {
  vpc_id = aws_vpc.hub.id

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-public-rt"
    Tier        = "Hub-Public"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route" "hub_internet" {
  route_table_id         = aws_route_table.hub_public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.hub.id
}

resource "aws_route" "hub_to_spoke" {
  route_table_id            = aws_route_table.hub_public.id
  destination_cidr_block    = var.spoke_vpc_cidr
  vpc_peering_connection_id = aws_vpc_peering_connection.hub_to_spoke.id
}

resource "aws_route_table_association" "hub_public_a" {
  subnet_id      = aws_subnet.hub_public_a.id
  route_table_id = aws_route_table.hub_public.id
}

resource "aws_route_table_association" "hub_public_b" {
  subnet_id      = aws_subnet.hub_public_b.id
  route_table_id = aws_route_table.hub_public.id
}

# ==============================================================================
# SPOKE VPC (Private Workload + Dedicated NAT Gateway for ECR / AWS SSM Egress)
# ==============================================================================
resource "aws_vpc" "spoke" {
  cidr_block           = var.spoke_vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-vpc"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_internet_gateway" "spoke" {
  vpc_id = aws_vpc.spoke.id

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-igw"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

# Public egress-only subnet in Spoke VPC hosting the NAT Gateway (VPC Peering is non-transitive)
resource "aws_subnet" "spoke_public_nat" {
  vpc_id                  = aws_vpc.spoke.id
  cidr_block              = cidrsubnet(var.spoke_vpc_cidr, 8, 1)
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-public-nat"
    Tier        = "Spoke-Public-NAT"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route_table" "spoke_public" {
  vpc_id = aws_vpc.spoke.id

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-public-rt"
    Tier        = "Spoke-Public"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route" "spoke_public_internet" {
  route_table_id         = aws_route_table.spoke_public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.spoke.id
}

resource "aws_route_table_association" "spoke_public_nat" {
  subnet_id      = aws_subnet.spoke_public_nat.id
  route_table_id = aws_route_table.spoke_public.id
}

resource "aws_eip" "spoke_nat" {
  domain = "vpc"

  depends_on = [aws_internet_gateway.spoke]

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-nat-eip"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_nat_gateway" "spoke" {
  allocation_id = aws_eip.spoke_nat.id
  subnet_id     = aws_subnet.spoke_public_nat.id

  depends_on = [aws_internet_gateway.spoke]

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-nat-gw"
    Tier        = "Spoke"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_subnet" "spoke_private_app" {
  vpc_id                  = aws_vpc.spoke.id
  cidr_block              = cidrsubnet(var.spoke_vpc_cidr, 8, 10)
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-private-app"
    Tier        = "Spoke-Private-App"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_subnet" "spoke_private_db" {
  vpc_id                  = aws_vpc.spoke.id
  cidr_block              = cidrsubnet(var.spoke_vpc_cidr, 8, 20)
  availability_zone       = data.aws_availability_zones.available.names[1]
  map_public_ip_on_launch = false

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-private-db"
    Tier        = "Spoke-Private-DB"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route_table" "spoke_private" {
  vpc_id = aws_vpc.spoke.id

  tags = {
    Name        = "${var.project_name}-${var.environment}-spoke-private-rt"
    Tier        = "Spoke-Private"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_route" "spoke_private_internet" {
  route_table_id         = aws_route_table.spoke_private.id
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.spoke.id
}

resource "aws_route" "spoke_to_hub" {
  route_table_id            = aws_route_table.spoke_private.id
  destination_cidr_block    = var.hub_vpc_cidr
  vpc_peering_connection_id = aws_vpc_peering_connection.hub_to_spoke.id
}

resource "aws_route_table_association" "spoke_private_app" {
  subnet_id      = aws_subnet.spoke_private_app.id
  route_table_id = aws_route_table.spoke_private.id
}

resource "aws_route_table_association" "spoke_private_db" {
  subnet_id      = aws_subnet.spoke_private_db.id
  route_table_id = aws_route_table.spoke_private.id
}

# ==============================================================================
# VPC PEERING CONNECTION (Hub <-> Spoke)
# ==============================================================================
resource "aws_vpc_peering_connection" "hub_to_spoke" {
  vpc_id      = aws_vpc.hub.id
  peer_vpc_id = aws_vpc.spoke.id
  auto_accept = true

  tags = {
    Name        = "${var.project_name}-${var.environment}-hub-spoke-peering"
    Project     = "RoomieSmart"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_vpc_peering_connection_options" "hub_to_spoke" {
  vpc_peering_connection_id = aws_vpc_peering_connection.hub_to_spoke.id

  accepter {
    allow_remote_vpc_dns_resolution = true
  }

  requester {
    allow_remote_vpc_dns_resolution = true
  }
}
