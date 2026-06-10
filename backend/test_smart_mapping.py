import sys
import os
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
# Add root path to Python path just in case
sys.path.insert(0, os.path.dirname(__file__))

from app.services.mapping_service import (
    suggest_column_mappings,
    jaccard_similarity,
    find_rule_based_matches
)

class TestSmartColumnMapping(unittest.TestCase):
    def test_jaccard_similarity(self):
        # Identical strings (case-insensitive) should match perfectly
        self.assertEqual(jaccard_similarity("amount", "amount"), 1.0)
        self.assertEqual(jaccard_similarity("Amount", "amount"), 1.0)
        
        # Similar strings
        sim1 = jaccard_similarity("created_at", "created_date")
        self.assertGreater(sim1, 0.4)
        
        # Completely different strings
        sim2 = jaccard_similarity("id", "total_revenue")
        self.assertLess(sim2, 0.2)

    def test_exact_matches(self):
        source = ["id", "name", "status"]
        target = ["id", "name", "status"]
        matches = find_rule_based_matches(source, target)
        
        self.assertEqual(len(matches), 3)
        for m in matches:
            self.assertEqual(m["source"], m["target"])
            self.assertEqual(m["confidence"], 1.0)
            self.assertEqual(m["reason"], "Exact case-insensitive match")

    def test_synonym_matching(self):
        source = ["amount", "created_date"]
        target = ["total_amount", "created_at"]
        matches = find_rule_based_matches(source, target)
        
        # 'amount' should pair with 'total_amount' via synonyms
        amount_match = next(m for m in matches if m["source"] == "amount")
        self.assertEqual(amount_match["target"], "total_amount")
        self.assertEqual(amount_match["confidence"], 0.85)
        self.assertEqual(amount_match["reason"], "Semantic synonyms match")
        
        # 'created_date' should pair with 'created_at' via synonyms/prefix
        date_match = next(m for m in matches if m["source"] == "created_date")
        self.assertEqual(date_match["target"], "created_at")
        self.assertGreaterEqual(date_match["confidence"], 0.85)

    def test_prefix_suffix_matching(self):
        source = ["first_phone"]
        target = ["first_phone_alt"]
        matches = find_rule_based_matches(source, target)
        
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0]["source"], "first_phone")
        self.assertEqual(matches[0]["target"], "first_phone_alt")
        self.assertEqual(matches[0]["reason"], "Shared prefix/suffix structure")

    @patch("app.services.mapping_service.Crew")
    def test_llm_failure_fallback(self, mock_crew):
        # Force Crew kickoff to raise connection error
        mock_crew.return_value.kickoff.side_effect = Exception("Failed to connect to OpenAI API: Connection error")
        
        source = ["id", "amount"]
        target = ["id", "total_amount"]
        
        # Call suggest_column_mappings. Since LLM fails, it must fall back to local rule matches.
        # Ensure setting provider="openai" to trigger the LLM block
        with patch("app.services.mapping_service.settings") as mock_settings:
            mock_settings.LLM_PROVIDER = "openai"
            mock_settings.OPENAI_API_KEY = "sk-valid-key-placeholder"
            
            results = suggest_column_mappings(source, target, provider="openai")
            
            # Assertions: results should still be successfully computed using rules
            self.assertEqual(len(results), 2)
            id_match = next(m for m in results if m["source"] == "id")
            self.assertEqual(id_match["target"], "id")
            self.assertEqual(id_match["confidence"], 1.0)
            
            amount_match = next(m for m in results if m["source"] == "amount")
            self.assertEqual(amount_match["target"], "total_amount")
            self.assertEqual(amount_match["confidence"], 0.85)

if __name__ == "__main__":
    unittest.main()
