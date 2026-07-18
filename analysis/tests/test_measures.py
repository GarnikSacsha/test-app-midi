from piano_analysis.measures import MeasureMapper, TempoPoint, TimeSignaturePoint


def test_measure_mapping_advances_at_an_exact_barline_and_applies_offset_once() -> None:
    mapper = MeasureMapper([TempoPoint(0, 120)], [TimeSignaturePoint(0, 4, 4)], measure_offset=2)

    assert mapper.measure_at(0) == 3
    assert mapper.measure_at(1.999) == 3
    assert mapper.measure_at(2) == 4


def test_measure_mapping_integrates_tempo_and_time_signature_changes() -> None:
    mapper = MeasureMapper(
        [TempoPoint(0, 120), TempoPoint(2, 60)],
        [TimeSignaturePoint(0, 4, 4), TimeSignaturePoint(4, 3, 4)],
    )
    assert mapper.measure_at(2) == 2  # Four quarter-note beats elapsed at 120 bpm.
    assert mapper.measure_at(4) == 3  # Time signature change starts a new measure.
