from app.services.visual_canvas_service import visual_canvas_service

def test_list_templates():
    templates = visual_canvas_service.list_templates()
    assert len(templates) >= 2
    assert any(t["id"] == "dag_ecommerce_recon" for t in templates)

def test_execute_visual_pipeline():
    templates = visual_canvas_service.list_templates()
    dag = templates[0]
    res = visual_canvas_service.execute_visual_pipeline(dag["id"], dag["nodes"], dag["edges"])
    assert res["status"] == "COMPLETED"
    assert len(res["execution_steps"]) == len(dag["nodes"])
