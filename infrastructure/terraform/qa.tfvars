# Variables de entorno para el ambiente QA (sin credenciales)
# Backend remoto S3: key="roomiesmart/qa/terraform.tfstate"
aws_region                 = "us-east-1"
project_name               = "roomiesmart"
environment                = "qa"
instance_type              = "t3.medium"
bastion_instance_type      = "t3.micro"
key_name                   = "roomiesmart-ec2-key"
allowed_ssh_cidr           = "0.0.0.0/0"
iam_instance_profile       = "LabInstanceProfile"
ecr_image_retention_count  = 5
api_throttling_burst_limit = 50
api_throttling_rate_limit  = 25
manage_datalake_bucket     = false
