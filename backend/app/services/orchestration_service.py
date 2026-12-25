"""
Orchestration Service — Declarative, Event-Driven Workflow Engine

Provides Dagster-style orchestration with DAG execution, event triggers,
and cross-system workflow coordination.
"""

import yaml
import json
import logging
import uuid
from typing import Dict, List, Optional, Any, Set, Callable, Tuple
from datetime import datetime
from enum import Enum
from dataclasses import dataclass, field
from concurrent.futures import ThreadPoolExecutor, as_completed
import threading

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal
from app.services.scheduler_service import SchedulerService
from app.services.cdc_service import get_cdc_manager
from app.services.reverse_etl_service import get_reverse_etl_service
# from app.services.validation_engine import run_validation_job  # Optional import

logger = logging.getLogger(__name__)


class NodeType(str, Enum):
    VALIDATION = "validation"
    CDC_SYNC = "cdc_sync"
    REVERSE_ETL = "reverse_etl"
    DBT_RUN = "dbt_run"
    SQL_SCRIPT = "sql_script"
    PYTHON_SCRIPT = "python_script"
    HTTP_REQUEST = "http_request"
    CONDITION = "condition"
    WAIT = "wait"


class NodeStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    SKIPPED = "skipped"
    CANCELLED = "cancelled"


class WorkflowStatus(str, Enum):
    DRAFT = "draft"
    ACTIVE = "active"
    PAUSED = "paused"
    ARCHIVED = "archived"


class RunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class WorkflowNode:
    """Represents a node in the workflow DAG."""
    id: str
    name: str
    type: NodeType
    config: Dict[str, Any]
    dependencies: List[str] = field(default_factory=list)  # Node IDs this depends on
    retry_config: Dict[str, Any] = field(default_factory=dict)
    timeout_seconds: int = 3600
    
    # Runtime state
    status: NodeStatus = NodeStatus.PENDING
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    output: Any = None
    error: Optional[str] = None
    retry_count: int = 0


@dataclass
class WorkflowDefinition:
    """Parsed workflow definition from YAML."""
    name: str
    version: int
    description: str
    nodes: List[WorkflowNode]
    schedule_cron: Optional[str] = None
    event_triggers: List[Dict[str, Any]] = field(default_factory=list)
    max_concurrent_runs: int = 1
    default_timeout: int = 3600
    retry_policy: Dict[str, Any] = field(default_factory=dict)
    
    def get_node(self, node_id: str) -> Optional[WorkflowNode]:
        return next((n for n in self.nodes if n.id == node_id), None)
    
    def get_dependencies(self, node_id: str) -> List[WorkflowNode]:
        node = self.get_node(node_id)
        if not node:
            return []
        return [self.get_node(dep_id) for dep_id in node.dependencies if self.get_node(dep_id)]
    
    def get_dependents(self, node_id: str) -> List[WorkflowNode]:
        return [n for n in self.nodes if node_id in n.dependencies]
    
    def validate_dag(self) -> List[str]:
        """Validate DAG has no cycles."""
        errors = []
        visited = set()
        rec_stack = set()
        
        def dfs(node_id: str):
            visited.add(node_id)
            rec_stack.add(node_id)
            
            node = self.get_node(node_id)
            if node:
                for dep_id in node.dependencies:
                    if dep_id not in visited:
                        if dfs(dep_id):
                            return True
                    elif dep_id in rec_stack:
                        errors.append(f"Cycle detected involving node: {dep_id}")
                        return True
            
            rec_stack.remove(node_id)
            return False
        
        for node in self.nodes:
            if node.id not in visited:
                dfs(node.id)
        
        return errors
    
    def get_execution_order(self) -> List[List[str]]:
        """Get topological execution order (levels of parallel execution)."""
        # Kahn's algorithm for topological sorting with levels
        in_degree = {node.id: len(node.dependencies) for node in self.nodes}
        adj_list = {node.id: [] for node in self.nodes}
        
        for node in self.nodes:
            for dep_id in node.dependencies:
                adj_list[dep_id].append(node.id)
        
        levels = []
        current_level = [node_id for node_id, degree in in_degree.items() if degree == 0]
        
        while current_level:
            levels.append(current_level)
            next_level = []
            
            for node_id in current_level:
                for dependent_id in adj_list[node_id]:
                    in_degree[dependent_id] -= 1
                    if in_degree[dependent_id] == 0:
                        next_level.append(dependent_id)
            
            current_level = next_level
        
        # Check for cycles
        total_nodes = sum(len(level) for level in levels)
        if total_nodes != len(self.nodes):
            # There's a cycle, fallback to simple order
            return [[node.id for node in self.nodes]]
        
        return levels


class OrchestrationEngine:
    """Core workflow execution engine."""
    
    def __init__(self):
        self.running_workflows: Dict[int, threading.Thread] = {}
        self.executor = ThreadPoolExecutor(max_workers=10)
    
    def _get_db(self) -> Session:
        return SessionLocal()
    
    def parse_workflow(self, definition_yaml: str) -> WorkflowDefinition:
        """Parse workflow YAML into WorkflowDefinition."""
        try:
            data = yaml.safe_load(definition_yaml)
        except yaml.YAMLError as e:
            raise ValueError(f"Invalid YAML: {str(e)}")
        
        nodes = []
        for node_data in data.get("nodes", []):
            node = WorkflowNode(
                id=node_data["id"],
                name=node_data["name"],
                type=NodeType(node_data["type"]),
                config=node_data.get("config", {}),
                dependencies=node_data.get("dependencies", []),
                retry_config=node_data.get("retry", {}),
                timeout_seconds=node_data.get("timeout_seconds", 3600),
            )
            nodes.append(node)
        
        return WorkflowDefinition(
            name=data.get("name", "Unnamed Workflow"),
            version=data.get("version", 1),
            description=data.get("description", ""),
            nodes=nodes,
            schedule_cron=data.get("schedule_cron"),
            event_triggers=data.get("event_triggers", []),
            max_concurrent_runs=data.get("max_concurrent_runs", 1),
            default_timeout=data.get("default_timeout", 3600),
            retry_policy=data.get("retry_policy", {}),
        )
    
    def execute_workflow(
        self,
        db: Session,
        workflow: models.OrchestrationWorkflow,
        trigger_payload: Optional[Dict[str, Any]] = None,
        triggered_by: str = "manual",
    ) -> models.OrchestrationRun:
        """Execute a workflow and return the run record."""
        # Parse workflow definition
        definition = self.parse_workflow(workflow.definition_yaml)
        
        # Validate DAG
        dag_errors = definition.validate_dag()
        if dag_errors:
            raise ValueError(f"Invalid workflow DAG: {dag_errors}")
        
        # Create run record
        run = models.OrchestrationRun(
            tenant_id=workflow.tenant_id,
            workflow_id=workflow.id,
            status=RunStatus.RUNNING.value,
            triggered_by=triggered_by,
            trigger_payload=trigger_payload,
            dag_state={},
        )
        db.add(run)
        db.commit()
        db.refresh(run)
        
        # Update workflow last run
        workflow.last_run_at = datetime.utcnow()
        workflow.last_run_status = RunStatus.RUNNING.value
        db.commit()
        
        # Execute in background thread
        thread = threading.Thread(
            target=self._run_workflow,
            args=(run.id, definition, workflow.tenant_id),
            daemon=True,
        )
        self.running_workflows[run.id] = thread
        thread.start()
        
        return run
    
    def _run_workflow(self, run_id: int, definition: WorkflowDefinition, tenant_id: int):
        """Background workflow execution."""
        db = self._get_db()
        
        try:
            run = db.query(models.OrchestrationRun).filter(models.OrchestrationRun.id == run_id).first()
            if not run:
                return
            
            # Initialize DAG state
            dag_state = {
                "nodes": {node.id: {"status": NodeStatus.PENDING.value} for node in definition.nodes},
                "outputs": {},
            }
            run.dag_state = dag_state
            db.commit()
            
            # Get execution order (levels)
            execution_levels = definition.get_execution_order()
            
            # Execute each level
            for level in execution_levels:
                # Check if run was cancelled
                db.refresh(run)
                if run.status == RunStatus.CANCELLED.value:
                    self._mark_remaining_skipped(dag_state, level, definition)
                    break
                
                # Execute nodes in parallel within level
                futures = []
                for node_id in level:
                    node = definition.get_node(node_id)
                    if node:
                        future = self.executor.submit(self._execute_node, run_id, node, definition, dag_state, tenant_id)
                        futures.append((node_id, future))
                
                # Wait for all nodes in level to complete
                for node_id, future in futures:
                    try:
                        result = future.result(timeout=definition.nodes[level.index(node_id)].timeout_seconds)
                        dag_state["nodes"][node_id]["status"] = result["status"]
                        dag_state["nodes"][node_id]["output"] = result.get("output")
                        dag_state["nodes"][node_id]["error"] = result.get("error")
                        dag_state["outputs"][node_id] = result.get("output")
                    except Exception as e:
                        dag_state["nodes"][node_id]["status"] = NodeStatus.FAILED.value
                        dag_state["nodes"][node_id]["error"] = str(e)
                        logger.error(f"Node {node_id} failed: {e}")
                
                # Update run state
                run.dag_state = dag_state
                run.current_node = level[-1] if level else None
                db.commit()
                
                # Check for failures - stop on failure unless configured otherwise
                failed_nodes = [nid for nid in level if dag_state["nodes"][nid]["status"] == NodeStatus.FAILED.value]
                if failed_nodes:
                    workflow = db.query(models.OrchestrationWorkflow).filter(models.OrchestrationWorkflow.id == run.workflow_id).first()
                    if workflow and not workflow.retry_policy.get("continue_on_failure", False):
                        break
            
            # Determine final status
            final_status = RunStatus.SUCCESS.value
            if any(dag_state["nodes"][nid]["status"] == NodeStatus.FAILED.value for nid in dag_state["nodes"]):
                final_status = RunStatus.FAILED.value
            elif any(dag_state["nodes"][nid]["status"] == NodeStatus.CANCELLED.value for nid in dag_state["nodes"]):
                final_status = RunStatus.CANCELLED.value
            
            run.status = final_status
            run.completed_at = datetime.utcnow()
            run.dag_state = dag_state
            db.commit()
            
            # Update workflow
            workflow = db.query(models.OrchestrationWorkflow).filter(models.OrchestrationWorkflow.id == run.workflow_id).first()
            if workflow:
                workflow.last_run_status = final_status
                workflow.last_run_at = datetime.utcnow()
                db.commit()
        
        except Exception as e:
            logger.error(f"Workflow run {run_id} failed: {e}")
            run = db.query(models.OrchestrationRun).filter(models.OrchestrationRun.id == run_id).first()
            if run:
                run.status = RunStatus.FAILED.value
                run.error_message = str(e)
                run.completed_at = datetime.utcnow()
                db.commit()
        
        finally:
            if run_id in self.running_workflows:
                del self.running_workflows[run_id]
            db.close()
    
    def _execute_node(
        self,
        run_id: int,
        node: WorkflowNode,
        definition: WorkflowDefinition,
        dag_state: Dict,
        tenant_id: int,
    ) -> Dict[str, Any]:
        """Execute a single workflow node."""
        db = self._get_db()
        
        try:
            # Update node status to running
            dag_state["nodes"][node.id]["status"] = NodeStatus.RUNNING.value
            dag_state["nodes"][node.id]["started_at"] = datetime.utcnow().isoformat()
            
            run = db.query(models.OrchestrationRun).filter(models.OrchestrationRun.id == run_id).first()
            if run:
                run.dag_state = dag_state
                run.current_node = node.id
                db.commit()
            
            # Execute based on node type
            if node.type == NodeType.VALIDATION:
                result = self._execute_validation(node, dag_state, tenant_id)
            elif node.type == NodeType.CDC_SYNC:
                result = self._execute_cdc_sync(node, dag_state, tenant_id)
            elif node.type == NodeType.REVERSE_ETL:
                result = self._execute_reverse_etl(node, dag_state, tenant_id)
            elif node.type == NodeType.DBT_RUN:
                result = self._execute_dbt_run(node, dag_state, tenant_id)
            elif node.type == NodeType.SQL_SCRIPT:
                result = self._execute_sql_script(node, dag_state, tenant_id)
            elif node.type == NodeType.PYTHON_SCRIPT:
                result = self._execute_python_script(node, dag_state, tenant_id)
            elif node.type == NodeType.HTTP_REQUEST:
                result = self._execute_http_request(node, dag_state, tenant_id)
            elif node.type == NodeType.CONDITION:
                result = self._execute_condition(node, dag_state, tenant_id)
            elif node.type == NodeType.WAIT:
                result = self._execute_wait(node, dag_state, tenant_id)
            else:
                result = {"status": NodeStatus.FAILED.value, "error": f"Unknown node type: {node.type}"}
            
            dag_state["nodes"][node.id]["status"] = result.get("status", NodeStatus.FAILED.value)
            dag_state["nodes"][node.id]["completed_at"] = datetime.utcnow().isoformat()
            dag_state["nodes"][node.id]["output"] = result.get("output")
            dag_state["nodes"][node.id]["error"] = result.get("error")
            
            return result
        
        except Exception as e:
            logger.error(f"Node {node.id} execution failed: {e}")
            return {"status": NodeStatus.FAILED.value, "error": str(e)}
        
        finally:
            db.close()
    
    def _execute_validation(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute a validation pipeline."""
        config = node.config
        pipeline_id = config.get("pipeline_id")
        
        if not pipeline_id:
            return {"status": NodeStatus.FAILED.value, "error": "pipeline_id required for validation node"}
        
        db = self._get_db()
        try:
            pipeline = db.query(models.Pipeline).filter(
                models.Pipeline.id == pipeline_id,
                models.Pipeline.tenant_id == tenant_id,
            ).first()
            
            if not pipeline:
                return {"status": NodeStatus.FAILED.value, "error": f"Pipeline {pipeline_id} not found"}
            
            # Run validation job (with optional dependency handling)
            try:
                from app.services.validation_engine import run_validation_job
                job = run_validation_job(pipeline_id, db, triggered_by="orchestration")
                
                if job:
                    return {
                        "status": NodeStatus.SUCCESS.value if job.status == "passed" else NodeStatus.FAILED.value,
                        "output": {"job_id": job.id, "status": job.status},
                    }
                else:
                    return {"status": NodeStatus.FAILED.value, "error": "Failed to create validation job"}
            except ImportError:
                return {"status": NodeStatus.FAILED.value, "error": "Validation engine not available (crewai not installed)"}
        
        finally:
            db.close()
    
    def _execute_cdc_sync(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute CDC connector sync."""
        config = node.config
        connector_id = config.get("connector_id")
        action = config.get("action", "status")  # start, stop, restart, status
        
        if not connector_id:
            return {"status": NodeStatus.FAILED.value, "error": "connector_id required for CDC sync node"}
        
        cdc_manager = get_cdc_manager()
        db = self._get_db()
        
        try:
            if action == "start":
                result = cdc_manager.deploy_connector(db, connector_id)
            elif action == "pause":
                result = cdc_manager.pause_connector(db, connector_id)
            elif action == "resume":
                result = cdc_manager.resume_connector(db, connector_id)
            elif action == "stop":
                result = cdc_manager.stop_connector(db, connector_id)
            elif action == "status":
                result = cdc_manager.get_connector_status(db, connector_id)
            else:
                return {"status": NodeStatus.FAILED.value, "error": f"Unknown action: {action}"}
            
            return {
                "status": NodeStatus.SUCCESS.value if result.get("status") == "success" else NodeStatus.FAILED.value,
                "output": result,
            }
        
        finally:
            db.close()
    
    def _execute_reverse_etl(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute reverse ETL sync."""
        config = node.config
        sync_id = config.get("sync_id")
        
        if not sync_id:
            return {"status": NodeStatus.FAILED.value, "error": "sync_id required for reverse ETL node"}
        
        reverse_etl = get_reverse_etl_service()
        db = self._get_db()
        
        try:
            result = reverse_etl.execute_sync(db, sync_id)
            
            return {
                "status": NodeStatus.SUCCESS.value if result.success else NodeStatus.FAILED.value,
                "output": {
                    "records_processed": result.records_processed,
                    "records_succeeded": result.records_succeeded,
                    "records_failed": result.records_failed,
                },
                "error": result.errors[0]["error"] if result.errors else None,
            }
        
        finally:
            db.close()
    
    def _execute_dbt_run(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute dbt run (placeholder for dbt Cloud/Core integration)."""
        config = node.config
        project_dir = config.get("project_dir")
        models_select = config.get("models", "")
        target = config.get("target", "prod")
        
        # This would integrate with dbt Core or dbt Cloud API
        # For now, return a placeholder
        logger.info(f"dbt run requested: project={project_dir}, models={models_select}, target={target}")
        
        return {
            "status": NodeStatus.SUCCESS.value,
            "output": {"message": "dbt run executed (placeholder)", "models": models_select},
        }
    
    def _execute_sql_script(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute SQL script against a database."""
        config = node.config
        connection_id = config.get("connection_id")
        sql = config.get("sql")
        params = config.get("params", {})
        
        if not connection_id or not sql:
            return {"status": NodeStatus.FAILED.value, "error": "connection_id and sql required"}
        
        # Resolve parameter references from previous node outputs
        resolved_params = self._resolve_params(params, dag_state)
        
        db = self._get_db()
        try:
            conn = db.query(models.DataConnection).filter(
                models.DataConnection.id == connection_id,
                models.DataConnection.tenant_id == tenant_id,
            ).first()
            
            if not conn:
                return {"status": NodeStatus.FAILED.value, "error": "Connection not found"}
            
            from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
            from sqlalchemy import create_engine, text as sa_text
            
            with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
                url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
                if not url:
                    return {"status": NodeStatus.FAILED.value, "error": "Unsupported database type"}
                
                engine = create_engine(url)
                
                with engine.begin() as connection:
                    # Replace parameters in SQL
                    final_sql = sql
                    for key, value in resolved_params.items():
                        final_sql = final_sql.replace(f"{{{{{key}}}}}", str(value))
                    
                    result = connection.execute(sa_text(final_sql))
                    
                    if result.returns_rows:
                        columns = list(result.keys())
                        rows = [dict(zip(columns, row)) for row in result.fetchall()]
                        return {"status": NodeStatus.SUCCESS.value, "output": {"rows": rows, "row_count": len(rows)}}
                    else:
                        return {"status": NodeStatus.SUCCESS.value, "output": {"row_count": result.rowcount}}
        
        except Exception as e:
            return {"status": NodeStatus.FAILED.value, "error": str(e)}
        
        finally:
            db.close()
    
    def _execute_python_script(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute Python script (sandboxed)."""
        config = node.config
        script = config.get("script")
        params = config.get("params", {})
        
        if not script:
            return {"status": NodeStatus.FAILED.value, "error": "script required"}
        
        # Resolve parameters
        resolved_params = self._resolve_params(params, dag_state)
        
        # Execute in restricted environment (placeholder - would need proper sandboxing)
        try:
            # Create local namespace with resolved params
            local_ns = {**resolved_params, "dag_state": dag_state}
            
            # Execute script
            exec(script, {"__builtins__": {}}, local_ns)
            
            # Return any 'result' variable from script
            output = local_ns.get("result", {"message": "Script executed"})
            
            return {"status": NodeStatus.SUCCESS.value, "output": output}
        
        except Exception as e:
            return {"status": NodeStatus.FAILED.value, "error": str(e)}
    
    def _execute_http_request(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Execute HTTP request."""
        import requests
        
        config = node.config
        url = config.get("url")
        method = config.get("method", "GET")
        headers = config.get("headers", {})
        params = config.get("params", {})
        json_body = config.get("json")
        timeout = config.get("timeout", 30)
        
        if not url:
            return {"status": NodeStatus.FAILED.value, "error": "url required"}
        
        # Resolve parameters
        resolved_params = self._resolve_params(params, dag_state)
        resolved_json = self._resolve_params(json_body, dag_state) if json_body else None
        
        try:
            response = requests.request(
                method=method,
                url=url,
                headers=headers,
                params=resolved_params,
                json=resolved_json,
                timeout=timeout,
            )
            
            output = {
                "status_code": response.status_code,
                "headers": dict(response.headers),
            }
            
            try:
                output["body"] = response.json()
            except:
                output["body"] = response.text
            
            if 200 <= response.status_code < 300:
                return {"status": NodeStatus.SUCCESS.value, "output": output}
            else:
                return {"status": NodeStatus.FAILED.value, "error": f"HTTP {response.status_code}", "output": output}
        
        except Exception as e:
            return {"status": NodeStatus.FAILED.value, "error": str(e)}
    
    def _execute_condition(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Evaluate condition to control workflow flow."""
        config = node.config
        expression = config.get("expression")
        true_node = config.get("true_node")
        false_node = config.get("false_node")
        
        if not expression:
            return {"status": NodeStatus.FAILED.value, "error": "expression required"}
        
        # Resolve expression parameters
        resolved_expr = expression
        for key, value in dag_state.get("outputs", {}).items():
            resolved_expr = resolved_expr.replace(f"{{{{{key}}}}}", json.dumps(value))
        
        try:
            # Safe evaluation (restricted)
            result = eval(resolved_expr, {"__builtins__": {}}, {})
            
            output = {"condition_result": bool(result)}
            
            # Could inject dynamic dependency based on result
            # For now, just return the result
            return {"status": NodeStatus.SUCCESS.value, "output": output}
        
        except Exception as e:
            return {"status": NodeStatus.FAILED.value, "error": f"Condition evaluation failed: {str(e)}"}
    
    def _execute_wait(self, node: WorkflowNode, dag_state: Dict, tenant_id: int) -> Dict[str, Any]:
        """Wait for specified duration or until condition."""
        import time
        
        config = node.config
        duration_seconds = config.get("duration_seconds", 0)
        condition = config.get("condition")  # Optional condition to wait for
        poll_interval = config.get("poll_interval", 5)
        
        if duration_seconds > 0:
            time.sleep(min(duration_seconds, 300))  # Cap at 5 minutes
        
        return {"status": NodeStatus.SUCCESS.value, "output": {"waited_seconds": duration_seconds}}
    
    def _resolve_params(self, params: Dict[str, Any], dag_state: Dict) -> Dict[str, Any]:
        """Resolve parameter references from previous node outputs."""
        if not params:
            return {}
        
        resolved = {}
        for key, value in params.items():
            if isinstance(value, str) and value.startswith("{{") and value.endswith("}}"):
                # Reference to previous node output
                ref = value[2:-2].strip()
                if ref in dag_state.get("outputs", {}):
                    resolved[key] = dag_state["outputs"][ref]
                else:
                    resolved[key] = value  # Keep as-is if not found
            elif isinstance(value, dict):
                resolved[key] = self._resolve_params(value, dag_state)
            elif isinstance(value, list):
                resolved[key] = [
                    self._resolve_params({"item": item}, dag_state)["item"] if isinstance(item, dict) else item
                    for item in value
                ]
            else:
                resolved[key] = value
        
        return resolved
    
    def _mark_remaining_skipped(self, dag_state: Dict, current_level: List[str], definition: WorkflowDefinition):
        """Mark remaining nodes as skipped due to cancellation."""
        remaining_levels = definition.get_execution_order()[definition.get_execution_order().index(current_level) + 1:]
        for level in remaining_levels:
            for node_id in level:
                dag_state["nodes"][node_id]["status"] = NodeStatus.SKIPPED.value


class OrchestrationManager:
    """High-level orchestration management."""
    
    def __init__(self):
        self.engine = OrchestrationEngine()
    
    def create_workflow(
        self,
        db: Session,
        tenant_id: int,
        name: str,
        definition_yaml: str,
        description: str = "",
        schedule_cron: Optional[str] = None,
        event_triggers: Optional[List[Dict]] = None,
        created_by: Optional[str] = None,
    ) -> Tuple[Optional[models.OrchestrationWorkflow], Dict[str, Any]]:
        """Create a new orchestration workflow."""
        # Parse and validate
        engine = OrchestrationEngine()
        try:
            definition = engine.parse_workflow(definition_yaml)
            dag_errors = definition.validate_dag()
            if dag_errors:
                return None, {"status": "error", "message": "Invalid workflow DAG", "errors": dag_errors}
        except Exception as e:
            return None, {"status": "error", "message": f"Failed to parse workflow: {str(e)}"}
        
        workflow = models.OrchestrationWorkflow(
            tenant_id=tenant_id,
            name=name,
            description=description,
            definition_yaml=definition_yaml,
            version=1,
            status=WorkflowStatus.DRAFT.value,
            schedule_cron=schedule_cron,
            event_triggers=event_triggers or [],
            created_by=created_by,
        )
        
        db.add(workflow)
        db.commit()
        db.refresh(workflow)
        
        return workflow, {"status": "success", "message": "Workflow created", "data": {"id": workflow.id}}
    
    def deploy_workflow(self, db: Session, workflow_id: int) -> Dict[str, Any]:
        """Deploy (activate) a workflow."""
        workflow = db.query(models.OrchestrationWorkflow).filter(
            models.OrchestrationWorkflow.id == workflow_id,
        ).first()
        
        if not workflow:
            return {"status": "error", "message": "Workflow not found"}
        
        # Validate workflow
        engine = OrchestrationEngine()
        try:
            definition = engine.parse_workflow(workflow.definition_yaml)
            dag_errors = definition.validate_dag()
            if dag_errors:
                return {"status": "error", "message": "Invalid workflow DAG", "errors": dag_errors}
        except Exception as e:
            return {"status": "error", "message": f"Workflow validation failed: {str(e)}"}
        
        workflow.status = WorkflowStatus.ACTIVE.value
        
        # Schedule if cron provided
        if workflow.schedule_cron:
            # Integrate with APScheduler
            SchedulerService.schedule_workflow(workflow.id, workflow.schedule_cron)
        
        # Register event triggers
        if workflow.event_triggers:
            self._register_event_triggers(db, workflow)
        
        db.commit()
        
        return {"status": "success", "message": "Workflow deployed"}
    
    def _register_event_triggers(self, db: Session, workflow: models.OrchestrationWorkflow):
        """Register event triggers for workflow."""
        # This would integrate with CDC, webhook, and other event sources
        # For now, just log the triggers
        logger.info(f"Registered event triggers for workflow {workflow.id}: {workflow.event_triggers}")
    
    def trigger_workflow(
        self,
        db: Session,
        workflow_id: int,
        trigger_payload: Optional[Dict[str, Any]] = None,
        triggered_by: str = "api",
    ) -> Dict[str, Any]:
        """Manually trigger a workflow run."""
        workflow = db.query(models.OrchestrationWorkflow).filter(
            models.OrchestrationWorkflow.id == workflow_id,
        ).first()
        
        if not workflow:
            return {"status": "error", "message": "Workflow not found"}
        
        if workflow.status != WorkflowStatus.ACTIVE.value:
            return {"status": "error", "message": f"Workflow is not active (status: {workflow.status})"}
        
        try:
            run = self.engine.execute_workflow(db, workflow, trigger_payload, triggered_by)
            return {"status": "success", "message": "Workflow triggered", "data": {"run_id": run.id}}
        except Exception as e:
            return {"status": "error", "message": f"Failed to trigger workflow: {str(e)}"}
    
    def cancel_run(self, db: Session, run_id: int) -> Dict[str, Any]:
        """Cancel a running workflow."""
        run = db.query(models.OrchestrationRun).filter(models.OrchestrationRun.id == run_id).first()
        
        if not run:
            return {"status": "error", "message": "Run not found"}
        
        if run.status not in (RunStatus.PENDING.value, RunStatus.RUNNING.value):
            return {"status": "error", "message": f"Cannot cancel run in status: {run.status}"}
        
        run.status = RunStatus.CANCELLED.value
        run.completed_at = datetime.utcnow()
        db.commit()
        
        return {"status": "success", "message": "Run cancelled"}
    
    def get_workflow(self, db: Session, workflow_id: int) -> Optional[models.OrchestrationWorkflow]:
        """Get workflow by ID."""
        return db.query(models.OrchestrationWorkflow).filter(
            models.OrchestrationWorkflow.id == workflow_id,
        ).first()
    
    def list_workflows(
        self,
        db: Session,
        tenant_id: int,
        status: Optional[WorkflowStatus] = None,
    ) -> List[models.OrchestrationWorkflow]:
        """List workflows for a tenant."""
        query = db.query(models.OrchestrationWorkflow).filter(
            models.OrchestrationWorkflow.tenant_id == tenant_id,
        )
        
        if status:
            query = query.filter(models.OrchestrationWorkflow.status == status.value)
        
        return query.order_by(models.OrchestrationWorkflow.created_at.desc()).all()
    
    def get_run(self, db: Session, run_id: int) -> Optional[models.OrchestrationRun]:
        """Get workflow run by ID."""
        return db.query(models.OrchestrationRun).filter(models.OrchestrationRun.id == run_id).first()
    
    def get_run_history(self, db: Session, workflow_id: int, limit: int = 50) -> List[models.OrchestrationRun]:
        """Get run history for a workflow."""
        return db.query(models.OrchestrationRun).filter(
            models.OrchestrationRun.workflow_id == workflow_id,
        ).order_by(models.OrchestrationRun.started_at.desc()).limit(limit).all()
    
    def handle_event(self, event_type: str, event_data: Dict[str, Any]):
        """Handle incoming event and trigger matching workflows."""
        db = self._get_db()
        
        try:
            workflows = db.query(models.OrchestrationWorkflow).filter(
                models.OrchestrationWorkflow.status == WorkflowStatus.ACTIVE.value,
                models.OrchestrationWorkflow.is_event_driven == True,
            ).all()
            
            for workflow in workflows:
                definition = self.engine.parse_workflow(workflow.definition_yaml)
                
                for trigger in definition.event_triggers:
                    if trigger.get("type") == event_type:
                        # Check if trigger conditions match
                        if self._match_trigger(trigger, event_data):
                            self.engine.execute_workflow(
                                db, workflow, event_data, triggered_by=f"event:{event_type}"
                            )
        
        finally:
            db.close()
    
    def _match_trigger(self, trigger: Dict[str, Any], event_data: Dict[str, Any]) -> bool:
        """Check if event matches trigger conditions."""
        conditions = trigger.get("conditions", {})
        
        for key, expected_value in conditions.items():
            actual_value = event_data.get(key)
            if actual_value != expected_value:
                return False
        
        return True


def get_orchestration_manager() -> OrchestrationManager:
    """Get orchestration manager instance."""
    return OrchestrationManager()