# =============================================================================
# Dequa ETL — Terraform Providers Configuration
# =============================================================================
terraform {
  required_version = ">= 1.5.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.23"
    }
  }

  # Backend template — state can be stored in S3 for staging and production
  # backend "s3" {
  #   bucket         = "dequa-terraform-state"
  #   key            = "states/dequa-infra.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "dequa-terraform-locks"
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Environment = var.environment
      Project     = "DequaETL"
      ManagedBy   = "Terraform"
    }
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}
