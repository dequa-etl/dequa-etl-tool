# =============================================================================
# Dequa ETL — Terraform Input Variables
# =============================================================================

variable "environment" {
  type        = string
  description = "Target deployment environment (staging or prod)"
  default     = "staging"
  
  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "Environment must be either 'staging' or 'prod'."
  }
}

variable "aws_region" {
  type        = string
  description = "AWS Target Region"
  default     = "us-east-1"
}

variable "domain_name" {
  type        = string
  description = "Public domain name of the Dequa application"
  default     = "dequa-etl.io"
}

variable "vpc_cidr" {
  type        = string
  description = "CIDR block for the custom VPC"
  default     = "10.0.0.0/16"
}

# ── Database variables ──
variable "db_name" {
  type        = string
  description = "Database name"
  default     = "dequa_saas"
}

variable "db_username" {
  type        = string
  description = "PostgreSQL Master Username"
  default     = "dequa_admin"
}

variable "db_password" {
  type        = string
  description = "PostgreSQL Master Password"
  sensitive   = true
}

variable "db_instance_class" {
  type        = string
  description = "Instance type for RDS database nodes"
  default     = "db.t3.medium"
}

# ── Redis variables ──
variable "redis_node_type" {
  type        = string
  description = "Node size for ElastiCache Redis replication group"
  default     = "cache.t3.medium"
}

variable "redis_num_cache_clusters" {
  type        = number
  description = "Number of cache clusters (1 for dev/staging, 2+ for high availability prod)"
  default     = 1
}

# ── Kubernetes variables ──
variable "eks_instance_types" {
  type        = list(string)
  description = "EC2 instance types for EKS managed node groups"
  default     = ["t3.medium"]
}

variable "eks_min_size" {
  type        = number
  description = "Minimum count of EKS worker nodes"
  default     = 2
}

variable "eks_max_size" {
  type        = number
  description = "Maximum count of EKS worker nodes"
  default     = 5
}
