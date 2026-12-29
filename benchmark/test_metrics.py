import unittest
from run_speech import normalize, distance, metrics, summarize, nearest_rank

class SpeechMetricTest(unittest.TestCase):
    def test_unicode_and_punctuation(self):
        self.assertEqual(normalize("Hello, WORLD!"), "hello world")
        self.assertEqual(normalize("नमस्ते, दुनिया।"), "नमस्ते दुनिया")
        self.assertEqual(normalize("ନମସ୍କାର, ବିଶ୍ୱ।"), "ନମସ୍କାର ବିଶ୍ୱ")
    def test_known_edit_counts(self):
        self.assertEqual(distance("kitten", "sitting"),3)
        self.assertEqual(metrics("book a slot","book slot")["word_edits"],1)
        self.assertEqual(metrics("book","bookings")["character_edits"],4)
        self.assertEqual(metrics("one","one two three")["word_edits"],2)
    def test_empty_hypothesis(self):
        m=metrics("hello world","")
        self.assertEqual(m["word_edits"],m["reference_words"])
        self.assertEqual(m["character_edits"],m["reference_characters"])
    def test_micro_and_nearest_rank(self):
        rows=[dict(metrics("a b","a"),stt_ms=100,audio_seconds=1,detected_language="en",expected_language="en"),
              dict(metrics("x","x y z"),stt_ms=300,audio_seconds=2,detected_language="en",expected_language="hi")]
        s=summarize(rows)
        self.assertEqual(s["wer"],1)
        self.assertEqual(s["stt_p50_ms"],100)
        self.assertEqual(s["stt_p95_ms"],300)
        self.assertEqual(s["language_detection_accuracy"],.5)
        self.assertIsNone(nearest_rank([],0.95))

if __name__=="__main__":
    unittest.main()
