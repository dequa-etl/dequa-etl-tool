# =============================================================================
# Aegis ETL — Managed ElastiCache Redis Replication Group
# =============================================================================

# Security group for Redis Cache
resource "aws_security_group" "redis_sg" {
  name        = "aegis-redis-sg-${var.environment}"
  description = "Access to Redis ElastiCache from private subnets"
  vpc_id      = aws_vpc.main.id

  # Allow inbound Redis traffic from private subnets
  ingress {
    from_port   = 6379
    to_port     = 6379
    protocol    = "tcp"
    cidr_blocks = aws_subnet.private[*].cidr_block
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "aegis-redis-sg-${var.environment}"
  }
}

resource "aws_elasticache_subnet_group" "redis_group" {
  name       = "aegis-redis-subnet-group-${var.environment}"
  subnet_ids = aws_subnet.database[*].id
}

# Redis Replication Group
resource "aws_elasticache_replication_group" "redis" {
  replication_group_id          = "aegis-redis-${var.environment}"
  description                   = "Aegis Session and Schema caching group"
  node_type                     = var.redis_node_type
  port                          = 6379
  parameter_group_name          = "default.redis7.cluster.on"
  subnet_group_name             = aws_elasticache_subnet_group.redis_group.name
  security_group_ids            = [aws_security_group.redis_sg.id]
  
  # Clustering & Multi-AZ configurations
  automatic_failover_enabled    = var.redis_num_cache_clusters > 1 ? true : false
  multi_az_enabled              = var.redis_num_cache_clusters > 1 ? true : false
  num_cache_clusters            = var.redis_num_cache_clusters
  
  # Security Options
  at_rest_encryption_enabled    = true
  transit_encryption_enabled    = true
  auth_token                    = "AegisSuperSecureRedisTokenPass123!" # Ideally fetched from Secrets Manager

  tags = {
    Name = "aegis-redis-${var.environment}"
  }
}

# Output
output "redis_primary_endpoint" {
  value       = aws_elasticache_replication_group.redis.primary_endpoint_address
  description = "Connection endpoint of the primary Redis node"
}
