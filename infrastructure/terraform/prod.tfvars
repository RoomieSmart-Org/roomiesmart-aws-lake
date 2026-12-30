# Variables de entorno para el ambiente PROD (sin credenciales)
# Backend remoto S3: key="roomiesmart/prod/terraform.tfstate"
aws_region                 = "us-east-1"
project_name               = "roomiesmart"
environment                = "prod"
hub_vpc_cidr               = "10.20.0.0/16"
spoke_vpc_cidr             = "10.21.0.0/16"
bastion_instance_type      = "t3.micro"
instance_type              = "t3.large"
key_name                   = "roomiesmart-ec2-key"
allowed_ssh_cidr           = "0.0.0.0/0"
iam_instance_profile       = "LabInstanceProfile"
ecr_image_retention_count  = 15
api_throttling_burst_limit = 200
api_throttling_rate_limit  = 100
