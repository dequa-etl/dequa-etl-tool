from app.services.vector_rag_service import vector_rag_service


def test_list_collections():
    cols = vector_rag_service.list_collections()
    assert len(cols) >= 3
    assert any(c["id"] == "col_pgvector" for c in cols)

def test_calculate_drift():
    res = vector_rag_service.calculate_drift("enterprise_docs_v3")
    assert "current_drift_score" in res
    assert len(res["drift_trend_14d"]) == 15
    assert len(res["cosine_similarity_distribution"]) > 0

def test_semantic_query():
    res = vector_rag_service.evaluate_semantic_query("How does reconciliation work?", "enterprise_docs_v3")
    assert res["chunks_retrieved"] > 0
    assert "ndcg_score" in res
    assert res["top_similarity_score"] > 0.8

def test_hallucination_guard():
    chunks = ["Dequa ETL is a multi-database data reconciliation engine with automated quality rules."]
    ans = "Dequa ETL is a data reconciliation engine with automated quality rules."
    res = vector_rag_service.guard_hallucination(chunks, ans)
    assert res["is_grounded"] is True
    assert res["grounding_score"] >= 75.0

