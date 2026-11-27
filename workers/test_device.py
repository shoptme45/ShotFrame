import unittest
from workers.transcribe import get_hardware_profile

class DeviceSelectionTests(unittest.TestCase):
    def test_hardware_profile_returns_valid_structure(self):
        profile = get_hardware_profile()
        self.assertIn('gpu', profile)
        self.assertIn('cuda', profile)
        self.assertIn('cpu_threads', profile)
        self.assertIsInstance(profile['cuda'], bool)
        self.assertGreaterEqual(profile['cpu_threads'], 1)

if __name__ == '__main__':
    unittest.main()
