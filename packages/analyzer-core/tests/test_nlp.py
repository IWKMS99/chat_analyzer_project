from chat_analyzer_core.engine import nlp_processor
from chat_analyzer_core.engine.nlp_processor import extract_emojis_from_text, process_texts_spacy


def test_spacy_processing_returns_lemmas_or_tokens():
    result = process_texts_spacy(
        ["Я делал и она делала, будем делать.", "This is very good and awesome"], batch_size=8, n_process=1
    )
    assert len(result.tokens_per_text) == 2
    assert any(token.startswith("дел") for token in result.tokens_per_text[0]) or result.tokens_per_text[0]


def test_emoji_extraction_handles_combined_emoji():
    items = extract_emojis_from_text("Ок 👍🏽 и 😄")
    assert "👍🏽" in items
    assert "😄" in items


def test_sentiment_keeps_negations():
    result = process_texts_spacy(["не хорошо", "not good"], batch_size=8, n_process=1)
    assert result.sentiment_scores[0] < 0
    assert result.sentiment_scores[1] < 0


def test_missing_english_model_still_tokenizes_when_russian_is_installed(monkeypatch):
    ru = nlp_processor.spacy.blank("ru")
    monkeypatch.setattr(nlp_processor, "_load_model", lambda name: ru if name.startswith("ru") else None)
    nlp_processor.get_nlp_models.cache_clear()
    try:
        result = process_texts_spacy(["хорошо", "awesome"])
        assert result.tokens_per_text[1] == ["awesome"]
        assert all(score > 0 for score in result.sentiment_scores)
    finally:
        nlp_processor.get_nlp_models.cache_clear()
