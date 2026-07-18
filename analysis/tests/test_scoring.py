from piano_analysis.scoring import calculate_score


def test_published_score_formula_rounds_and_weights_metrics() -> None:
    score = calculate_score(reference_count=10, performed_count=8, note_error_count=2, on_time_correct_pitch_count=5, correct_pitch_match_count=6)
    assert score.note_accuracy == 80.0
    assert score.timing_accuracy == 83.3
    assert score.overall_accuracy == 81.0


def test_score_clamps_invalid_counts() -> None:
    score = calculate_score(reference_count=0, performed_count=0, note_error_count=9, on_time_correct_pitch_count=7, correct_pitch_match_count=1)
    assert score.note_accuracy == 0.0
    assert score.timing_accuracy == 100.0
    assert score.overall_accuracy == 30.0
